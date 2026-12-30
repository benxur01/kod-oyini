package uz.kodoyini.auth;

import java.time.Clock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Muddati o'tgan tokenlar jadvalda yig'ilib qolmasin. */
@Component
class TokenCleanup {

    private final RefreshTokenRepository refreshTokens;
    private final PasswordResetRepository resets;
    private final Clock clock;

    TokenCleanup(RefreshTokenRepository refreshTokens, PasswordResetRepository resets, Clock clock) {
        this.refreshTokens = refreshTokens;
        this.resets = resets;
        this.clock = clock;
    }

    @Scheduled(cron = "0 30 3 * * *", zone = "UTC")
    @Transactional
    public void deleteExpired() {
        refreshTokens.deleteExpired(clock.instant());
        resets.deleteExpired(clock.instant());
    }
}
