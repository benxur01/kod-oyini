package uz.kodoyini.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import uz.kodoyini.auth.AuthDtos.LoginRequest;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.common.RateLimiter;

class AuthServiceTest {

    private final TeacherRepository teachers = mock();
    private final RefreshTokenService refreshTokens = mock();
    private final PasswordEncoder encoder = mock();
    private final RateLimiter limiter = mock();

    private AuthService service() {
        when(encoder.encode(any())).thenReturn("soxta-xesh");
        return new AuthService(teachers, refreshTokens, encoder, mock(), limiter, Clock.systemUTC());
    }

    private void assertBadCredentials(AuthService service, String password) {
        assertThatThrownBy(() -> service.login(new LoginRequest(" A@B.uz ", password), "1.1.1.1"))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.BAD_CREDENTIALS));
        verify(limiter).onLoginAttempt("a@b.uz", "1.1.1.1");
        verify(limiter, never()).onLoginSuccess(anyString(), anyString());
        verify(refreshTokens, never()).issue(any(), any());
    }

    @Test
    void unknownEmailCostsOneHashCheckToo() {
        AuthService service = service();
        when(teachers.findByEmail("a@b.uz")).thenReturn(Optional.empty());
        when(encoder.matches(any(), any())).thenReturn(true);

        assertBadCredentials(service, "juda-maxfiy-parol");

        verify(encoder).matches(eq("juda-maxfiy-parol"), eq("soxta-xesh"));
    }

    @Test
    void passwordLongerThanBcryptLimitNeverMatches() {
        AuthService service = service();
        when(teachers.findByEmail("a@b.uz")).thenReturn(Optional.of(
                new Teacher("a@b.uz", "xesh", "Ali", Clock.systemUTC().instant())));
        when(encoder.matches(any(), any())).thenReturn(true);

        assertBadCredentials(service, "a".repeat(73));
    }
}
