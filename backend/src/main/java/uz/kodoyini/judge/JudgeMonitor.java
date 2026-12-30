package uz.kodoyini.judge;

import io.micrometer.core.instrument.MeterRegistry;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Tekshiruvchi tirikmi va navbat qancha. Logda faqat o'zgarish yoziladi, qiymatlar Micrometer'da
 * ({@code judge.queue.size}, {@code judge.worker.silence.seconds}). Metrikalar HTTP orqali ochilmagan.
 */
@Component
@ConditionalOnProperty(name = "app.judge", havingValue = "redis")
class JudgeMonitor {

    private static final Logger log = LoggerFactory.getLogger(JudgeMonitor.class);

    private final StringRedisTemplate redis;
    private final AtomicLong queueSize = new AtomicLong();
    private final AtomicLong silence = new AtomicLong(RedisJudge.NEVER);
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
            silence.set(RedisJudge.workerSilence(redis));
        } catch (DataAccessException e) {
            silence.set(RedisJudge.NEVER);
        }
        boolean now = silence.get() != RedisJudge.NEVER && silence.get() <= RedisJudge.SILENT_SECONDS;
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
}
