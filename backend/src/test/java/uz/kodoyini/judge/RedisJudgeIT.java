package uz.kodoyini.judge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import io.lettuce.core.ClientOptions;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceClientConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import uz.kodoyini.judge.JudgeResult.Graded;
import uz.kodoyini.judge.JudgeResult.Unavailable;
import uz.kodoyini.judge.TestOutcome.Reason;

/** Navbatning backend tomoni. Tekshiruvchi o'rnida testning o'zi. Haqiqiysi: judge/tests. */
@Testcontainers
@ExtendWith(OutputCaptureExtension.class)
class RedisJudgeIT {

    @Container
    private static final GenericContainer<?> REDIS = new GenericContainer<>("redis:8-alpine").withExposedPorts(6379);

    private final JsonMapper json = JsonMapper.builder().build();
    private final List<Object> events = new CopyOnWriteArrayList<>();
    private LettuceConnectionFactory connections;
    private StringRedisTemplate redis;
    private RedisJudge judge;

    @BeforeEach
    void setUp() {
        connections = connect(REDIS.getMappedPort(6379));
        redis = new StringRedisTemplate(connections);
        flush();
        judge = start(events::add);
    }

    @AfterEach
    void tearDown() {
        judge.stop();
        connections.destroy();
    }

    private static LettuceConnectionFactory connect(int port) {
        LettuceConnectionFactory factory = new LettuceConnectionFactory(
                new RedisStandaloneConfiguration(REDIS.getHost(), port),
                LettuceClientConfiguration.builder().commandTimeout(Duration.ofSeconds(2)).clientOptions(
                        ClientOptions.builder().disconnectedBehavior(
                                ClientOptions.DisconnectedBehavior.REJECT_COMMANDS).build()).build());
        factory.afterPropertiesSet();
        factory.start();
        return factory;
    }

    private RedisJudge start(ApplicationEventPublisher publisher) {
        RedisJudge created = new RedisJudge(redis, json, publisher);
        created.start();
        return created;
    }

    private void flush() {
        redis.execute((RedisCallback<Void>) connection -> {
            connection.serverCommands().flushAll();
            return null;
        });
    }

    private static JudgeRequest request(UUID id) {
        return new JudgeRequest(id, "print('o‘zbek 😀')",
                List.of(new JudgeTest("print(1)", "1"), new JudgeTest("print(2)", "2")), "YECHIM");
    }

    private List<MapRecord<String, Object, Object>> jobs() {
        return redis.opsForStream().read(StreamOffset.fromStart(RedisJudge.JOBS));
    }

    private void publish(String data) {
        redis.opsForStream().add(RedisJudge.RESULTS, Map.of("data", data));
    }

    private void publishGraded(UUID id, int passed, int total) {
        publish("""
                {"v": 1, "id": "%s", "status": "graded", "passed": %d, "total": %d}""".formatted(id, passed, total));
    }

    private void awaitNoResultsLeft() {
        await().atMost(Duration.ofSeconds(10)).untilAsserted(
                () -> assertThat(redis.opsForStream().size(RedisJudge.RESULTS)).isZero());
        assertThat(redis.opsForStream().pending(RedisJudge.RESULTS, RedisJudge.GROUP).getTotalPendingMessages())
                .isZero();
    }

    @Test
    void jobIsQueuedAndTheResultCompletesIt() {
        UUID id = UUID.randomUUID();

        CompletableFuture<JudgeResult> future = judge.judge(request(id));

        JsonNode entry = json.readTree((String) jobs().getFirst().getValue().get("data"));
        assertThat(entry).isEqualTo(json.readTree("{\"v\": 1, \"id\": \"" + id + "\"}"));
        String payload = redis.opsForValue().get(RedisJudge.JOB_PREFIX + id);
        assertThat(json.readTree(payload)).isEqualTo(json.readTree("""
                {"v": 1, "code": "print('o‘zbek 😀')",
                 "tests": [{"check": "print(1)", "output": "1"}, {"check": "print(2)", "output": "2"}]}"""));
        assertThat(payload).doesNotContain("YECHIM");
        assertThat(redis.getExpire(RedisJudge.JOB_PREFIX + id)).isBetween(50L, 60L);
        assertThat(future).isNotDone();

        publishGraded(id, 1, 2);

        await().atMost(Duration.ofSeconds(10)).until(future::isDone);
        assertThat(future.join()).isEqualTo(new Graded(1, 2));
        awaitNoResultsLeft();
        assertThat(events).isEmpty();
    }

    @Test
    void queuedJobIsNotAddedTwiceButAFinishedOneIs() {
        UUID id = UUID.randomUUID();
        judge.judge(request(id));
        judge.judge(request(id));
        assertThat(jobs()).hasSize(1);
        assertThat(judge.lost(List.of(id))).isEmpty();

        // Tekshirildi, natijasi hali yozilmagan: yo'qolgan emas, lekin server qayta yonsa yana berish mumkin.
        redis.opsForValue().set(RedisJudge.JOB_PREFIX + id, "", Duration.ofSeconds(60));
        assertThat(judge.lost(List.of(id))).isEmpty();
        judge.judge(request(id));
        assertThat(jobs()).hasSize(2);
    }

    @Test
    void lostJobsAreFoundAfterRedisIsWiped() {
        UUID id = UUID.randomUUID();
        CompletableFuture<JudgeResult> future = judge.judge(request(id));
        flush();

        assertThat(judge.lost(List.of(id))).containsExactly(id);
        assertThat(judge.lost(List.of())).isEmpty();
        judge.judge(request(id));
        assertThat(jobs()).hasSize(1);

        // Natijalar guruhi ham yo'qolgan edi, u qayta yaratiladi.
        publishGraded(id, 2, 2);
        await().atMost(Duration.ofSeconds(10)).until(future::isDone);
        assertThat(future.join()).isEqualTo(new Graded(2, 2));
    }

    @Test
    void redisFailureIsNotTheStudentsFault() {
        LettuceConnectionFactory nowhere = connect(1);
        try {
            RedisJudge offline = new RedisJudge(new StringRedisTemplate(nowhere), json, events::add);

            assertThat(offline.judge(request(UUID.randomUUID()))).isNotDone();
            assertThat(offline.lost(List.of(UUID.randomUUID()))).isEmpty();
        } finally {
            nowhere.destroy();
        }
    }

    @Test
    void resultsThatArrivedWhileTheServerWasDownAreProcessed() {
        judge.stop();
        UUID id = UUID.randomUUID();
        publishGraded(id, 2, 2);

        judge = start(events::add);

        await().atMost(Duration.ofSeconds(10)).until(() -> !events.isEmpty());
        assertThat(events).containsExactly(new RedisJudge.LateResult(id, new Graded(2, 2)));
        awaitNoResultsLeft();
    }

    @Test
    void resultIsReadAgainWhenSavingFails() {
        judge.stop();
        AtomicInteger calls = new AtomicInteger();
        judge = start(event -> {
            if (calls.incrementAndGet() == 1) {
                throw new IllegalStateException("baza yo'q");
            }
        });

        publishGraded(UUID.randomUUID(), 0, 2);

        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(calls).hasValue(2));
        awaitNoResultsLeft();
    }

    @Test
    void malformedResultsAreDropped() {
        UUID id = UUID.randomUUID();
        CompletableFuture<JudgeResult> future = judge.judge(request(id));
        publish("");
        publish("{");
        publish("[]");
        publish("{\"v\": 2, \"id\": \"" + id + "\", \"status\": \"unavailable\"}");
        publish("{\"v\": 1, \"id\": \"emas\", \"status\": \"unavailable\"}");
        publish("{\"v\": 1, \"id\": \"" + id + "\", \"status\": \"boshqa\"}");
        publish("{\"v\": 1, \"id\": \"" + id + "\", \"status\": \"graded\"}");
        publishGraded(id, 3, 2);
        publishGraded(id, -1, 2);
        publishGraded(id, 0, 0);
        redis.opsForStream().add(RedisJudge.RESULTS, Map.of("boshqa", "x"));
        awaitNoResultsLeft();
        assertThat(future).isNotDone();

        publish("{\"v\": 1, \"id\": \"" + id + "\", \"status\": \"unavailable\"}");
        await().atMost(Duration.ofSeconds(10)).until(future::isDone);
        assertThat(future.join()).isEqualTo(new Unavailable());
    }

    @Test
    void checkUsesItsOwnQueueAndReturnsDetail() {
        UUID id = UUID.randomUUID();

        CompletableFuture<List<TestOutcome>> future = judge.check(request(id));

        assertThat(redis.opsForStream().size(RedisJudge.JOBS)).isZero();
        assertThat(redis.opsForStream().read(StreamOffset.fromStart(RedisJudge.CHECKS))).hasSize(1);
        assertThat(redis.getExpire(RedisJudge.JOB_PREFIX + id)).isBetween(20L, 25L);

        publish("""
                {"v": 1, "id": "%s", "status": "graded", "passed": 1, "total": 2, "tests": [
                 {"reason": "OK", "actual": "1"}, {"reason": "ERROR", "actual": "NameError: name 'x' is not defined"}]}"""
                .formatted(id));
        await().atMost(Duration.ofSeconds(10)).until(future::isDone);
        assertThat(future.join()).containsExactly(new TestOutcome(Reason.OK, "1"),
                new TestOutcome(Reason.ERROR, "NameError: name 'x' is not defined"));
        awaitNoResultsLeft();
        assertThat(events).isEmpty();
    }

    /** Eski worker tafsilot bermaydi, buzuq xabar ham kelishi mumkin: ikkalasi ham "tekshirib bo'lmadi". */
    @Test
    void checkWithoutUsableDetailIsUnavailable() {
        for (String rest : List.of("\"status\": \"unavailable\"",
                "\"status\": \"graded\", \"passed\": 2, \"total\": 2",
                "\"status\": \"graded\", \"passed\": 1, \"total\": 2, \"tests\": [{\"reason\": \"OK\"}]",
                "\"status\": \"graded\", \"passed\": 0, \"total\": 2, \"tests\": [{\"reason\": \"X\"}, {}]")) {
            UUID id = UUID.randomUUID();
            CompletableFuture<List<TestOutcome>> future = judge.check(request(id));
            publish("{\"v\": 1, \"id\": \"" + id + "\", " + rest + "}");
            await().atMost(Duration.ofSeconds(10)).until(future::isDone);
            assertThat(future.join()).as(rest).isEmpty();
        }
    }

    @Test
    void checkDoesNotWaitWhenRedisIsDown() {
        LettuceConnectionFactory nowhere = connect(1);
        try {
            RedisJudge offline = new RedisJudge(new StringRedisTemplate(nowhere), json, events::add);

            assertThat(offline.check(request(UUID.randomUUID()))).isCompletedWithValue(List.of());
        } finally {
            nowhere.destroy();
        }
    }

    /** O'quvchi javobi: xabarda tafsilot bo'lsa ham undan faqat o'tgan testlar soni olinadi, logga ham tushmaydi. */
    @Test
    void submissionDetailIsNeverReadStoredOrLogged(CapturedOutput output) {
        UUID id = UUID.randomUUID();
        UUID late = UUID.randomUUID();
        CompletableFuture<JudgeResult> future = judge.judge(request(id));
        assertThat(redis.hasKey(RedisJudge.CHECKS)).isFalse();
        assertThat(redis.opsForValue().get(RedisJudge.JOB_PREFIX + id)).doesNotContain("detail");

        for (UUID each : List.of(id, late)) {
            publish("""
                    {"v": 1, "id": "%s", "status": "graded", "passed": 1, "total": 2,
                     "tests": [{"reason": "OK", "actual": "SIRLI"}, {"reason": "ERROR", "actual": "SIRLI"}]}"""
                    .formatted(each));
        }
        await().atMost(Duration.ofSeconds(10)).until(() -> future.isDone() && !events.isEmpty());

        assertThat(future.join()).isEqualTo(new Graded(1, 2));
        assertThat(events).containsExactly(new RedisJudge.LateResult(late, new Graded(1, 2)));
        awaitNoResultsLeft();
        assertThat(output).doesNotContain("SIRLI");
        assertThat(new TestOutcome(Reason.ERROR, "SIRLI").toString()).doesNotContain("SIRLI");
    }

    @Test
    void monitorShowsQueueAndSilence() {
        SimpleMeterRegistry meters = new SimpleMeterRegistry();
        JudgeMonitor monitor = new JudgeMonitor(redis, meters);
        judge.judge(request(UUID.randomUUID()));

        monitor.check();
        assertThat(meters.get("judge.queue.size").gauge().value()).isEqualTo(1);
        assertThat(meters.get("judge.worker.silence.seconds").gauge().value()).isEqualTo(-1);

        assertThat(judge.isWorking()).isFalse();

        redis.opsForZSet().add(RedisJudge.WORKERS, "judge-1", System.currentTimeMillis() - 30_000);
        monitor.check();
        assertThat(meters.get("judge.worker.silence.seconds").gauge().value()).isBetween(25.0, 35.0);
        assertThat(judge.isWorking()).isFalse();

        // Bitta worker jim, ikkinchisi tirik.
        redis.opsForZSet().add(RedisJudge.WORKERS, "judge-2", System.currentTimeMillis());
        assertThat(judge.isWorking()).isTrue();
    }
}
