package uz.kodoyini.judge;

import io.micrometer.core.instrument.MeterRegistry;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ZSetOperations.TypedTuple;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tekshiruvchi tirikmi va navbat qancha. Logda faqat o'zgarish yoziladi, qiymatlar Micrometer'da
 * ({@code judge.queue.size}, {@code judge.worker.silence.seconds}). Metrikalar HTTP orqali ochilmagan.
 */
@Component
@ConditionalOnProperty(name = "app.judge", havingValue = "redis")
class JudgeMonitor {

    static final String WORKERS = "judge:workers";
    private static final Logger log = LoggerFactory.getLogger(JudgeMonitor.class);
    private static final long SILENT_SECONDS = 10;
    private static final long NEVER = -1;

    private final StringRedisTemplate redis;
    private final AtomicLong queueSize = new AtomicLong();
    private final AtomicLong silence = new AtomicLong(NEVER);
    private Boolean alive;

    JudgeMonitor(StringRedisTemplate redis, MeterRegistry meters) {
        this.redis = redis;
        meters.gauge("judge.queue.size", queueSize);
        meters.gauge("judge.worker.silence.seconds", silence);
    }

    @Scheduled(fixedDelay = 10_000, initialDelay = 3_000)
    void check() {
        try {
            Long size = redis.opsForStream().size(RedisJudge.JOBS);
            queueSize.set(size == null ? 0 : size);
            silence.set(secondsSinceLastSign());
        } catch (DataAccessException e) {
            silence.set(NEVER);
        }
        boolean now = silence.get() != NEVER && silence.get() <= SILENT_SECONDS;
        if (alive == null || alive != now) {
            alive = now;
            if (now) {
                log.info("Kod tekshiruvchi ulangan, navbatda {} ta javob", queueSize);
            } else {
                log.warn("Kod tekshiruvchi javob bermayapti, navbatda {} ta javob. 60 soniyada tekshirilmagan "
                        + "javoblar UNGRADED bo'ladi.", queueSize);
            }
        }
    }

    /** Ikkala vaqt ham Redis soatidan: serverlar soati farq qilsa ham to'g'ri. */
    private long secondsSinceLastSign() {
        Set<TypedTuple<String>> last = redis.opsForZSet().reverseRangeWithScores(WORKERS, 0, 0);
        Long now = redis.execute((RedisCallback<Long>) connection -> connection.serverCommands().time());
        if (last == null || last.isEmpty() || now == null) {
            return NEVER;
        }
        return Math.max(0, (now - last.iterator().next().getScore().longValue()) / 1000);
    }
}
