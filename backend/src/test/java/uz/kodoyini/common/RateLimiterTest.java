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
    void sixtyWrongPinsBlockFurtherJoins() {
        for (int i = 0; i < 60; i++) {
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
    void tenLoginFailuresPerEmailAndIp() {
        for (int i = 0; i < 10; i++) {
            limiter.onLoginAttempt("a@b.uz", "1.1.1.1");
        }

        assertLimited(() -> limiter.onLoginAttempt("a@b.uz", "1.1.1.1"), 15 * 60);
        assertThatCode(() -> limiter.onLoginAttempt("c@b.uz", "1.1.1.1")).doesNotThrowAnyException();
    }

    /** Bitta odam emailni bilsa ham o'qituvchini boshqa joydan kira olmaydigan qilib qo'ya olmaydi. */
    @Test
    void oneAddressCannotLockTheTeacherOut() {
        for (int i = 0; i < 500; i++) {
            try {
                limiter.onLoginAttempt("a@b.uz", "6.6.6.6");
            } catch (ApiException e) {
                assertThat(e.code()).isEqualTo(ErrorCode.RATE_LIMITED);
            }
        }

        assertThatCode(() -> limiter.onLoginAttempt("a@b.uz", "1.1.1.1")).doesNotThrowAnyException();
    }

    @Test
    void manyAddressesTogetherGetAHundredTries() {
        for (int i = 0; i < 100; i++) {
            limiter.onLoginAttempt("a@b.uz", "6.6.6." + i);
        }

        assertLimited(() -> limiter.onLoginAttempt("a@b.uz", "1.1.1.1"), 15 * 60);
    }

    @Test
    void successfulLoginClearsOwnFailuresOnly() {
        for (int i = 0; i < 99; i++) {
            limiter.onLoginAttempt("a@b.uz", "6.6.6." + i);
        }
        limiter.onLoginAttempt("a@b.uz", "1.1.1.1");
        limiter.onLoginSuccess("a@b.uz", "1.1.1.1");

        assertThatCode(() -> limiter.onLoginAttempt("a@b.uz", "1.1.1.1")).doesNotThrowAnyException();
        assertLimited(() -> limiter.onLoginAttempt("a@b.uz", "1.1.1.1"), 15 * 60);
    }

    /** Bitta maktabdagi 60 o'qituvchi dars boshida bir daqiqada kiradi, har biri parolni bir marta xato yozadi. */
    @Test
    void teachersOfOneSchoolCanAllLogIn() {
        assertThatCode(() -> {
            for (int teacher = 0; teacher < 60; teacher++) {
                for (int attempt = 0; attempt < 2; attempt++) {
                    limiter.onAuthRequest("1.1.1.1");
                    limiter.onLoginAttempt(teacher + "@b.uz", "1.1.1.1");
                }
            }
        }).doesNotThrowAnyException();
        assertLimited(() -> limiter.onAuthRequest("1.1.1.1"), 60);
    }

    @Test
    void resetMailsAreLimitedSilently() {
        for (int i = 0; i < 3; i++) {
            assertThat(limiter.allowPasswordReset("a@b.uz")).isTrue();
        }

        assertThat(limiter.allowPasswordReset("a@b.uz")).isFalse();
        assertThat(limiter.allowPasswordReset("c@b.uz")).isTrue();
    }

    @Test
    void resetRequestsDoNotUseUpTheLogins() {
        for (int i = 0; i < 60; i++) {
            assertThat(limiter.allowPasswordResetFrom("1.1.1.1")).isTrue();
        }

        assertThat(limiter.allowPasswordResetFrom("1.1.1.1")).isFalse();
        assertThatCode(() -> limiter.onAuthRequest("1.1.1.1")).doesNotThrowAnyException();
    }

    /** Bir maktabda bir necha sinf birdan ochsa ham yetadi, kirishga esa ta'sir qilmaydi. */
    @Test
    void openCatalogHasItsOwnLimit() {
        for (int i = 0; i < 300; i++) {
            limiter.onCatalog("1.1.1.1");
        }

        assertLimited(() -> limiter.onCatalog("1.1.1.1"), 60);
        assertThatCode(() -> limiter.onCatalog("2.2.2.2")).doesNotThrowAnyException();
        assertThatCode(() -> limiter.onAuthRequest("1.1.1.1")).doesNotThrowAnyException();
        assertThatCode(() -> limiter.onJoin("1.1.1.1")).doesNotThrowAnyException();
    }

    @Test
    void playersAreLimitedOneByOne() {
        UUID player = UUID.randomUUID();
        for (int i = 0; i < 10; i++) {
            limiter.onSubmission(player);
        }
        store.now = 4_000;

        assertLimited(() -> limiter.onSubmission(player), 6);
        assertThatCode(() -> limiter.onSubmission(UUID.randomUUID())).doesNotThrowAnyException();
        store.now = 10_000;
        assertThatCode(() -> limiter.onSubmission(player)).doesNotThrowAnyException();
    }

    /** Mijozning eng ko'p so'raydigan holatlari (client.ts, answers.ts) chegaraga yetmaydi. */
    @Test
    void realClientNeverReachesTheLimits() {
        UUID player = UUID.randomUUID();
        assertThatCode(() -> {
            // Server 10 soniya xato qaytardi: javob har soniyada qayta ketadi. Aloqa har 0,5 soniyada uzilib ulandi.
            for (int i = 0; i < 10; i++) {
                limiter.onSubmission(player);
            }
            for (int i = 0; i < 20 * 3; i++) {
                limiter.onPlayerState(player);
            }
            for (int i = 0; i < 4; i++) {
                limiter.onPlayerReady(player);
            }
        }).doesNotThrowAnyException();
    }

    @Test
    void floodsOfStateAndReadyAreStopped() {
        UUID player = UUID.randomUUID();
        for (int i = 0; i < 120; i++) {
            limiter.onPlayerState(player);
        }
        for (int i = 0; i < 20; i++) {
            limiter.onPlayerReady(player);
        }

        assertLimited(() -> limiter.onPlayerState(player), 10);
        assertLimited(() -> limiter.onPlayerReady(player), 10);
    }

    @Test
    void creatingGamesAndQuizzesIsLimitedPerTeacher() {
        UUID teacher = UUID.randomUUID();
        for (int i = 0; i < 30; i++) {
            limiter.onGameCreation(teacher);
        }
        for (int i = 0; i < 60; i++) {
            limiter.onQuizCreation(teacher);
        }

        assertLimited(() -> limiter.onGameCreation(teacher), 15 * 60);
        assertLimited(() -> limiter.onQuizCreation(teacher), 15 * 60);
        assertThatCode(() -> limiter.onGameCreation(UUID.randomUUID())).doesNotThrowAnyException();
    }

    @Test
    void emailIsNotStoredInKeys() {
        limiter.onLoginAttempt("a@b.uz", "1.1.1.1");
        limiter.allowPasswordReset("a@b.uz");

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
            broken.onLoginSuccess("a@b.uz", "1.1.1.1");
            broken.onSubmission(UUID.randomUUID());
        }).doesNotThrowAnyException();
    }
}
