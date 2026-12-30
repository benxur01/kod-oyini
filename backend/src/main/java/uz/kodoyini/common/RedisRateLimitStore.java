package uz.kodoyini.common;

import java.time.Duration;
import java.util.List;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

@Component
class RedisRateLimitStore implements RateLimitStore {

    // INCR va PEXPIRE bitta amalda: orada uzilib, muddatsiz kalit qolib ketmaydi.
    @SuppressWarnings("rawtypes")
    private static final RedisScript<List> INCREMENT = new DefaultRedisScript<>("""
            local c = redis.call('INCR', KEYS[1])
            if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
            return {c, redis.call('PTTL', KEYS[1])}
            """, List.class);

    // Muddati tugagan kalitga DECR muddatsiz -1 yozib qo'yardi.
    private static final RedisScript<Long> DECREMENT = new DefaultRedisScript<>("""
            if redis.call('EXISTS', KEYS[1]) == 1 then return redis.call('DECR', KEYS[1]) end
            return 0
            """, Long.class);

    private final StringRedisTemplate redis;

    RedisRateLimitStore(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public Counter increment(String key, Duration window) {
        List<?> result = redis.execute(INCREMENT, List.of(key), String.valueOf(window.toMillis()));
        return new Counter(((Number) result.get(0)).longValue(), Duration.ofMillis(((Number) result.get(1)).longValue()));
    }

    @Override
    public void decrement(String key) {
        redis.execute(DECREMENT, List.of(key));
    }

    @Override
    public Counter current(String key) {
        String value = redis.opsForValue().get(key);
        if (value == null) {
            return new Counter(0, Duration.ZERO);
        }
        long ttl = redis.getExpire(key, java.util.concurrent.TimeUnit.MILLISECONDS);
        return new Counter(Long.parseLong(value), Duration.ofMillis(Math.max(0, ttl)));
    }

    @Override
    public void reset(String key) {
        redis.delete(key);
    }
}
