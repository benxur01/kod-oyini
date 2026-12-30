package uz.kodoyini.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.Executor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.common.RateLimiter;
import uz.kodoyini.common.Tokens;

@Service
public class PasswordResetService {

    static final Duration LIFETIME = Duration.ofMinutes(30);
    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    private final TeacherRepository teachers;
    private final PasswordResetRepository resets;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordResetMailer mailer;
    private final PasswordEncoder encoder;
    private final RateLimiter limiter;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final Executor executor;
    private final ApplicationEventPublisher events;

    PasswordResetService(TeacherRepository teachers, PasswordResetRepository resets,
            RefreshTokenRepository refreshTokens, PasswordResetMailer mailer, PasswordEncoder encoder,
            RateLimiter limiter, TransactionTemplate tx, Clock clock, @Qualifier("mailExecutor") Executor executor,
            ApplicationEventPublisher events) {
        this.teachers = teachers;
        this.resets = resets;
        this.refreshTokens = refreshTokens;
        this.mailer = mailer;
        this.encoder = encoder;
        this.limiter = limiter;
        this.tx = tx;
        this.clock = clock;
        this.executor = executor;
        this.events = events;
    }

    /**
     * Emailga bog'liq hamma ish orqa fonda: javob matni ham, vaqti ham email bor-yo'qligini bildirmaydi. SMTP
     * sozlanmagani esa har qanday emailga bir xil aytiladi.
     */
    void requestReset(String rawEmail, String ip) {
        if (!mailer.isAvailable()) {
            throw new ApiException(ErrorCode.MAIL_UNAVAILABLE);
        }
        if (rawEmail == null || rawEmail.isBlank() || !limiter.allowPasswordResetFrom(ip)) {
            return;
        }
        String email = AuthService.normalizeEmail(rawEmail);
        try {
            executor.execute(() -> send(email));
        } catch (TaskRejectedException e) {
            log.warn("Parolni tiklash xatlari navbati to'lgan, so'rov tashlab yuborildi");
        }
    }

    private void send(String email) {
        try {
            if (limiter.allowPasswordReset(email)) {
                teachers.findByEmail(email).ifPresent(this::createAndSend);
            }
        } catch (RuntimeException e) {
            log.error("Parolni tiklash xati yuborilmadi: {}", e.getClass().getSimpleName());
        }
    }

    /** Parol tiklandi: eski kirishlar bilan ochilgan WebSocket ulanishlari yopiladi. */
    public record PasswordChanged(UUID teacherId) {
    }

    private void createAndSend(Teacher teacher) {
        String token = Tokens.random();
        Instant now = clock.instant();
        resets.save(new PasswordReset(teacher.getId(), Tokens.hash(token), now, now.plus(LIFETIME)));
        mailer.send(teacher.getEmail(), token);
    }

    void reset(String token, String password, String ip) {
        limiter.onAuthRequest(ip);
        String newHash = encoder.encode(password);
        String tokenHash = Tokens.hash(token);
        tx.executeWithoutResult(status -> {
            UUID teacherId = resets.findTeacherId(tokenHash).orElseThrow(PasswordResetService::invalid);
            Teacher teacher = teachers.lockById(teacherId).orElseThrow(PasswordResetService::invalid);
            Instant now = clock.instant();
            // Qulfdan keyin o'qiladi: bitta havola bilan ikki parallel so'rovdan faqat bittasi o'tadi.
            if (resets.findByTokenHash(tokenHash).filter(r -> r.isActive(now)).isEmpty()) {
                throw invalid();
            }
            teacher.changePassword(newHash);
            resets.useAll(teacherId, now);
            refreshTokens.revokeAll(teacherId, now);
            events.publishEvent(new PasswordChanged(teacherId));
        });
    }

    private static ApiException invalid() {
        return new ApiException(ErrorCode.RESET_TOKEN_INVALID);
    }
}
