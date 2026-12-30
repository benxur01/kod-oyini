package uz.kodoyini.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import org.junit.jupiter.api.Test;
import org.springframework.core.task.TaskRejectedException;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.common.RateLimiter;

/** Tiklash so'rovi javobi email borligiga ham, navbat holatiga ham bog'liq emas. Tiklashning o'zi AuthIT da. */
class PasswordResetServiceTest {

    private final PasswordResetMailer mailer = mock();
    private final RateLimiter limiter = mock();
    private final List<Runnable> queue = new ArrayList<>();

    private PasswordResetService service(Executor executor) {
        when(mailer.isAvailable()).thenReturn(true);
        when(limiter.allowPasswordResetFrom(any())).thenReturn(true);
        return new PasswordResetService(mock(), mock(), mock(), mailer, mock(), limiter, mock(), Clock.systemUTC(),
                executor, mock());
    }

    @Test
    void fullQueueIsNotAnErrorForTheVisitor() {
        PasswordResetService service = service(task -> {
            throw new TaskRejectedException("navbat to'la");
        });

        assertThatCode(() -> service.requestReset("a@b.uz", "1.1.1.1")).doesNotThrowAnyException();
    }

    @Test
    void addressOverTheLimitDoesNotFillTheQueue() {
        PasswordResetService service = service(queue::add);
        when(limiter.allowPasswordResetFrom("6.6.6.6")).thenReturn(false);

        service.requestReset("a@b.uz", "6.6.6.6");
        assertThat(queue).isEmpty();
        service.requestReset("a@b.uz", "1.1.1.1");
        assertThat(queue).hasSize(1);
    }

    @Test
    void withoutMailTheAnswerIsTheSameForEveryone() {
        PasswordResetService service = service(queue::add);
        when(mailer.isAvailable()).thenReturn(false);

        for (String email : new String[] {"bor@b.uz", "yoq@b.uz", "", null}) {
            assertThatThrownBy(() -> service.requestReset(email, "1.1.1.1")).isInstanceOfSatisfying(
                    ApiException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.MAIL_UNAVAILABLE));
        }
        assertThat(queue).isEmpty();
    }
}
