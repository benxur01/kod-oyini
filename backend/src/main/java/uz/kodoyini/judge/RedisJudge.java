package uz.kodoyini.judge;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.SmartLifecycle;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.connection.stream.Consumer;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.ReadOffset;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.connection.stream.StreamReadOptions;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations.TypedTuple;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Kodni Redis navbati orqali alohida serverdagi tekshiruvchiga beradi. Xabarlar shakli: docs/judge.md.
 *
 * <p>Redis diskka yozilmaydi, shuning uchun navbatga ishonib qolinmaydi: baholanmagan javoblar bazada turadi,
 * {@link #lost} yo'qolganini topadi va {@link JudgeDispatcher} uni qayta beradi.
 */
class RedisJudge implements Judge, SmartLifecycle {

    static final String JOBS = "judge:jobs";
    /** O'qituvchi yechimlari: worker ularni javoblardan keyin oladi va natijasiga test tafsilotini qo'shadi. */
    static final String CHECKS = "judge:checks";
    static final String RESULTS = "judge:results";
    static final String WORKERS = "judge:workers";
    static final long SILENT_SECONDS = 10;
    /** Hech qaysi worker ro'yxatda yo'q. */
    static final long NEVER = -1;
    static final String JOB_PREFIX = "judge:job:";
    static final String GROUP = "backend";
    static final int VERSION = 1;
    /** Baholash muddati bilan teng: undan eski ish Redis'dan o'zi o'chadi, kerak bo'lsa qayta beriladi. */
    static final Duration JOB_TTL = Duration.ofSeconds(60);

    private static final Logger log = LoggerFactory.getLogger(RedisJudge.class);
    private static final int STREAM_LIMIT = 10_000;
    /** Eng uzun savol (600 s) va baholash (60 s) dan keyin natija hech kimga kerak emas. */
    private static final Duration FORGET_AFTER = Duration.ofMinutes(12);
    private static final Duration BLOCK = Duration.ofSeconds(1);

    // Navbatda turgan javob ikkinchi marta qo'yilmaydi. Bo'sh qiymat: tekshirilgan, natijasi kelgan bo'lishi kerak.
    private static final RedisScript<Long> ENQUEUE = new DefaultRedisScript<>("""
            if redis.call('STRLEN', KEYS[2]) > 0 then return 0 end
            redis.call('SET', KEYS[2], ARGV[1], 'PX', ARGV[2])
            redis.call('XADD', KEYS[1], 'MAXLEN', '~', ARGV[3], '*', 'data', ARGV[4])
            return 1
            """, Long.class);
    @SuppressWarnings("rawtypes")
    private static final RedisScript<List> MISSING = new DefaultRedisScript<>("""
            local missing = {}
            for i, key in ipairs(KEYS) do
              if redis.call('EXISTS', key) == 0 then missing[#missing + 1] = ARGV[i] end
            end
            return missing
            """, List.class);

    private final StringRedisTemplate redis;
    private final JsonMapper json;
    private final ApplicationEventPublisher events;
    private final Map<UUID, CompletableFuture<JudgeResult>> waiting = new ConcurrentHashMap<>();
    private final Map<UUID, Check> checks = new ConcurrentHashMap<>();
    private volatile Thread listener;

    RedisJudge(StringRedisTemplate redis, JsonMapper json, ApplicationEventPublisher events) {
        this.redis = redis;
        this.json = json;
        this.events = events;
    }

    /** Natijasi kelgan javobni bu server navbatga qo'ymagan: u orada qayta ishga tushgan. */
    record LateResult(UUID submissionId, JudgeResult result) {
    }

    /** Natijasi kutilayotgan yechim. */
    private record Check(int total, CompletableFuture<List<TestOutcome>> future) {
    }

    @Override
    public CompletableFuture<JudgeResult> judge(JudgeRequest request) {
        UUID id = request.submissionId();
        CompletableFuture<JudgeResult> future = waiting.computeIfAbsent(id, key -> new CompletableFuture<>());
        future.completeOnTimeout(new JudgeResult.Unavailable(), FORGET_AFTER.toSeconds(), TimeUnit.SECONDS)
                .whenComplete((result, error) -> waiting.remove(id, future));
        try {
            enqueue(JOBS, request, JOB_TTL);
        } catch (RuntimeException e) {
            // O'quvchi aybdor emas: Redis qaytgach (yoki server qayta yongach) javob yana beriladi.
            log.warn("Javob {} navbatga qo'yilmadi, qayta uriniladi: {}", id, e.getClass().getSimpleName());
        }
        return future;
    }

    @Override
    public CompletableFuture<List<TestOutcome>> check(JudgeRequest request) {
        UUID id = request.submissionId();
        Check check = new Check(request.tests().size(), new CompletableFuture<>());
        checks.put(id, check);
        try {
            // Hech kim olmagan yechim muddati tugagach o'zi o'chadi: natijasini endi hech kim kutmaydi.
            enqueue(CHECKS, request, CHECK_TIMEOUT);
        } catch (RuntimeException e) {
            log.warn("Yechim navbatga qo'yilmadi: {}", e.getClass().getSimpleName());
            check.future().complete(List.of());
        }
        return check.future().completeOnTimeout(List.of(), CHECK_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS)
                .whenComplete((result, error) -> checks.remove(id));
    }

    private void enqueue(String stream, JudgeRequest request, Duration ttl) {
        String payload = json.writeValueAsString(
                Map.of("v", VERSION, "code", request.code(), "tests", request.tests()));
        String entry = json.writeValueAsString(Map.of("v", VERSION, "id", request.submissionId()));
        redis.execute(ENQUEUE, List.of(stream, JOB_PREFIX + request.submissionId()), payload,
                String.valueOf(ttl.toMillis()), String.valueOf(STREAM_LIMIT), entry);
    }

    @Override
    public List<UUID> lost(List<UUID> submissionIds) {
        if (submissionIds.isEmpty()) {
            return List.of();
        }
        try {
            List<?> missing = redis.execute(MISSING, submissionIds.stream().map(id -> JOB_PREFIX + id).toList(),
                    submissionIds.stream().map(UUID::toString).toArray());
            return missing.stream().map(id -> UUID.fromString((String) id)).toList();
        } catch (DataAccessException e) {
            log.debug("Redis ishlamayapti", e);
            return List.of();
        }
    }

    @Override
    public boolean isWorking() {
        try {
            long silence = workerSilence(redis);
            return silence != NEVER && silence <= SILENT_SECONDS;
        } catch (DataAccessException e) {
            return false;
        }
    }

    /** Oxirgi belgidan beri o'tgan soniyalar yoki {@link #NEVER}. Ikkala vaqt ham Redis soatidan: serverlar soati farq qilsa ham to'g'ri. */
    static long workerSilence(StringRedisTemplate redis) {
        Set<TypedTuple<String>> last = redis.opsForZSet().reverseRangeWithScores(WORKERS, 0, 0);
        Long now = redis.execute((RedisCallback<Long>) connection -> connection.serverCommands().time());
        if (last == null || last.isEmpty() || now == null) {
            return NEVER;
        }
        return Math.max(0, (now - last.iterator().next().getScore().longValue()) / 1000);
    }

    @Override
    public void start() {
        Thread thread = new Thread(this::listen, "tekshiruv-natija");
        listener = thread;
        thread.start();
    }

    @Override
    public void stop() {
        Thread thread = listener;
        listener = null;
        if (thread != null) {
            try {
                thread.join(BLOCK.plusSeconds(4));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    @Override
    public boolean isRunning() {
        return listener != null;
    }

    private void listen() {
        // Avval oldin olingan, lekin yozilmay qolgan natijalar, keyin yangilari.
        boolean unfinished = true;
        boolean working = true;
        while (listener == Thread.currentThread()) {
            try {
                List<MapRecord<String, String, String>> records = read(unfinished);
                unfinished &= !records.isEmpty();
                records.forEach(this::accept);
                working = true;
            } catch (RuntimeException e) {
                if (working) {
                    log.warn("Tekshiruv natijalari o'qilmayapti, qayta uriniladi: {}", e.getClass().getSimpleName());
                }
                working = false;
                unfinished = true;
                pause();
            }
        }
    }

    private List<MapRecord<String, String, String>> read(boolean unfinished) {
        if (unfinished) {
            createGroup();
        }
        StreamReadOptions options = StreamReadOptions.empty().count(100);
        List<MapRecord<String, String, String>> records = redis.<String, String>opsForStream().read(
                Consumer.from(GROUP, "backend"), unfinished ? options : options.block(BLOCK),
                StreamOffset.create(RESULTS, unfinished ? ReadOffset.from("0") : ReadOffset.lastConsumed()));
        return records == null ? List.of() : records;
    }

    private void createGroup() {
        try {
            redis.execute((RedisCallback<String>) connection ->
                    connection.streamCommands().xGroupCreate(
                            RESULTS.getBytes(StandardCharsets.UTF_8), GROUP, ReadOffset.from("0"), true));
        } catch (DataAccessException e) {
            if (!String.valueOf(e.getMostSpecificCause().getMessage()).contains("BUSYGROUP")) {
                throw e;
            }
        }
    }

    /** Xato bilan chiqsa, natija o'qilmagan hisoblanadi va qayta olinadi. */
    private void accept(MapRecord<String, String, String> record) {
        JsonNode message = read(record.getValue() == null ? null : record.getValue().get("data"));
        LateResult parsed = parse(message);
        Check check = parsed == null ? null : checks.get(parsed.submissionId());
        if (parsed == null) {
            log.error("Tekshiruvchidan tushunarsiz xabar: {}", record.getId());
        } else if (check != null) {
            check.future().complete(outcomes(message.path("tests"), check.total()));
        } else {
            // Javobdan faqat o'tgan testlar soni olinadi, xabarda tafsilot bo'lsa ham.
            CompletableFuture<JudgeResult> future = waiting.remove(parsed.submissionId());
            if (future == null || !future.complete(parsed.result())) {
                events.publishEvent(parsed);
            }
        }
        redis.opsForStream().acknowledge(RESULTS, GROUP, record.getId());
        redis.opsForStream().delete(RESULTS, record.getId());
    }

    /** Tekshirib bo'lmagan yoki shakli noto'g'ri bo'lsa bo'sh. */
    private static List<TestOutcome> outcomes(JsonNode tests, int total) {
        if (tests.size() != total) {
            return List.of();
        }
        try {
            return tests.valueStream().map(t -> new TestOutcome(
                    TestOutcome.Reason.valueOf(t.path("reason").asString("")), t.path("actual").asString(""))).toList();
        } catch (IllegalArgumentException e) {
            return List.of();
        }
    }

    private JsonNode read(String data) {
        try {
            return json.readTree(data == null ? "" : data);
        } catch (JacksonException e) {
            return json.missingNode();
        }
    }

    private static LateResult parse(JsonNode node) {
        try {
            if (node.path("v").asInt(0) != VERSION) {
                return null;
            }
            UUID id = UUID.fromString(node.path("id").asString(""));
            int passed = node.path("passed").asInt(-1);
            int total = node.path("total").asInt(-1);
            return switch (node.path("status").asString("")) {
                case "unavailable" -> new LateResult(id, new JudgeResult.Unavailable());
                case "graded" -> 0 <= passed && passed <= total && total > 0
                        ? new LateResult(id, new JudgeResult.Graded(passed, total)) : null;
                default -> null;
            };
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static void pause() {
        try {
            Thread.sleep(1_000);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
