package uz.kodoyini.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.QueryTimeoutException;

class RateLimiterTest {

    /** Redis'dagi kabi: oyna birinchi urinishdan boshlanadi. */
    private static final class MemoryStore implements RateLimitStore {

        private final Map<String, long[]> counters = new HashMap<>();
        private long now;

        @Override
        public Counter increment(String key, Duration window) {
            long[] c = counters.get(key);
            if (c == null || c[1] <= now) {
                c = new long[] {0, now + window.toMillis()};
                counters.put(key, c);
            }
            c[0]++;
            return new Counter(c[0], Duration.ofMillis(c[1] - now));
        }

        @Override
        public void decrement(String key) {
            counters.computeIfPresent(key, (k, c) -> new long[] {c[0] - 1, c[1]});
        }

        @Override
        public Counter current(String key) {
            long[] c = counters.get(key);
            return c == null || c[1] <= now ? new Counter(0, Duration.ZERO)
                    : new Counter(c[0], Duration.ofMillis(c[1] - now));
        }

        @Override
        public void reset(String key) {
            counters.remove(key);
        }
    }

    private final MemoryStore store = new MemoryStore();
    private final RateLimiter limiter = new RateLimiter(store);

    private static void assertLimited(Runnable call, long retryAfterSeconds) {
        assertThatThrownBy(call::run).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.code()).isEqualTo(ErrorCode.RATE_LIMITED);
            assertThat(e.retryAfter()).isEqualTo(Duration.ofSeconds(retryAfterSeconds));
        });
    }

    @Test
    void hundredJoinsPerMinuteFromOneIp() {
        for (int i = 0; i < 100; i++) {
            limiter.onJoin("1.1.1.1");
        }
        store.now = 20_000;

        assertLimited(() -> limiter.onJoin("1.1.1.1"), 40);
        assertThatCode(() -> limiter.onJoin("2.2.2.2")).doesNotThrowAnyException();
        store.now = 60_000;
        assertThatCode(() -> limiter.onJoin("1.1.1.1")).doesNotThrowAnyException();
    }

    @Test
    void twentyWrongPinsBlockFurtherJoins() {
        for (int i = 0; i < 20; i++) {
            limiter.onJoin("1.1.1.1");
            limiter.onWrongPin("1.1.1.1");
        }

        assertLimited(() -> limiter.onJoin("1.1.1.1"), 60);
    }

    /** 60 o'quvchi: har biri PIN ni tekshiradi, keyin kiradi. */
    @Test
    void rightPinChecksDoNotUseUpTheJoins() {
        for (int i = 0; i < 100; i++) {
            limiter.onJoin("1.1.1.1");
            limiter.onRightPin("1.1.1.1");
        }
        for (int i = 0; i < 100; i++) {
            limiter.onJoin("1.1.1.1");
        }

        assertLimited(() -> limiter.onJoin("1.1.1.1"), 60);
    }

    @Test
    void twentySolutionChecksPerTeacher() {
        UUID teacher = UUID.randomUUID();
        for (int i = 0; i < 20; i++) {
            limiter.onSolutionCheck(teacher);
        }

        assertLimited(() -> limiter.onSolutionCheck(teacher), 60);
        assertThatCode(() -> limiter.onSolutionCheck(UUID.randomUUID())).doesNotThrowAnyException();
    }

    @Test
    void tenLoginFailuresPerEmail() {
        for (int i = 0; i < 10; i++) {
            limiter.onLoginAttempt("a@b.uz");
        }

        assertLimited(() -> limiter.onLoginAttempt("a@b.uz"), 15 * 60);
        assertThatCode(() -> limiter.onLoginAttempt("c@b.uz")).doesNotThrowAnyException();
    }

    @Test
    void successfulLoginClearsFailures() {
        for (int i = 0; i < 10; i++) {
            limiter.onLoginAttempt("a@b.uz");
        }
        limiter.onLoginSuccess("a@b.uz");

        assertThatCode(() -> limiter.onLoginAttempt("a@b.uz")).doesNotThrowAnyException();
    }

    @Test
    void resetMailsAreLimitedSilently() {
        for (int i = 0; i < 3; i++) {
            assertThat(limiter.allowPasswordReset("a@b.uz", "1.1.1.1")).isTrue();
        }

        assertThat(limiter.allowPasswordReset("a@b.uz", "1.1.1.1")).isFalse();
        assertThat(limiter.allowPasswordReset("c@b.uz", "1.1.1.1")).isTrue();
    }

    @Test
    void emailIsNotStoredInKeys() {
        limiter.onLoginAttempt("a@b.uz");
        limiter.allowPasswordReset("a@b.uz", "1.1.1.1");

        assertThat(store.counters.keySet()).noneMatch(k -> k.contains("a@b.uz"));
    }

    @Test
    void gameContinuesWhenRedisIsDown() {
        RateLimiter broken = new RateLimiter(new RateLimitStore() {
            @Override
            public Counter increment(String key, Duration window) {
                throw new QueryTimeoutException("yo'q");
            }

            @Override
            public void decrement(String key) {
                throw new QueryTimeoutException("yo'q");
            }

            @Override
            public Counter current(String key) {
                throw new QueryTimeoutException("yo'q");
            }

            @Override
            public void reset(String key) {
                throw new QueryTimeoutException("yo'q");
            }
        });

        assertThatCode(() -> {
            broken.onJoin("1.1.1.1");
            broken.onRightPin("1.1.1.1");
            broken.onLoginSuccess("a@b.uz");
        }).doesNotThrowAnyException();
    }
}
