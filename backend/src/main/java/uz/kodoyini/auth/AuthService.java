package uz.kodoyini.auth;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import uz.kodoyini.auth.AuthDtos.AuthResponse;
import uz.kodoyini.auth.AuthDtos.LoginRequest;
import uz.kodoyini.auth.AuthDtos.RegisterRequest;
import uz.kodoyini.auth.AuthDtos.TeacherResponse;
import uz.kodoyini.auth.RefreshTokenService.Issued;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.common.RateLimiter;
import uz.kodoyini.common.Tokens;

/** BCrypt sekin, shuning uchun bu yerda umumiy tranzaksiya yo'q: xesh hisoblanganda baza band bo'lmaydi. */
@Service
class AuthService {

    private final TeacherRepository teachers;
    private final RefreshTokenService refreshTokens;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final RateLimiter limiter;
    private final Clock clock;
    private final String dummyHash;

    AuthService(TeacherRepository teachers, RefreshTokenService refreshTokens, PasswordEncoder encoder, JwtService jwt,
            RateLimiter limiter, Clock clock) {
        this.teachers = teachers;
        this.refreshTokens = refreshTokens;
        this.encoder = encoder;
        this.jwt = jwt;
        this.limiter = limiter;
        this.clock = clock;
        this.dummyHash = encoder.encode(Tokens.random());
    }

    record Session(AuthResponse body, String refreshToken) {
    }

    Session register(RegisterRequest request, String ip) {
        limiter.onAuthRequest(ip);
        String email = normalizeEmail(request.email());
        if (teachers.findByEmail(email).isPresent()) {
            throw emailTaken();
        }
        String hash = encoder.encode(request.password());
        Teacher teacher;
        try {
            teacher = teachers.saveAndFlush(new Teacher(email, hash, request.name().strip(), clock.instant()));
        } catch (DataIntegrityViolationException e) {
            throw emailTaken();
        }
        return refreshTokens.issue(teacher.getId(), hash).map(this::session)
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
    }

    Session login(LoginRequest request, String ip) {
        limiter.onAuthRequest(ip);
        String email = normalizeEmail(request.email());
        limiter.onLoginAttempt(email, ip);
        Optional<Teacher> teacher = teachers.findByEmail(email);
        // Email topilmasa ham xesh tekshiriladi: javob vaqtidan email borligini bilib bo'lmasin.
        String hash = teacher.map(Teacher::getPasswordHash).orElse(dummyHash);
        boolean matches = encoder.matches(request.password(), hash);
        boolean tooLong = request.password().getBytes(StandardCharsets.UTF_8).length > ValidPassword.MAX_BYTES;
        if (teacher.isEmpty() || !matches || tooLong) {
            throw new ApiException(ErrorCode.BAD_CREDENTIALS);
        }
        Session session = refreshTokens.issue(teacher.get().getId(), hash).map(this::session)
                .orElseThrow(() -> new ApiException(ErrorCode.BAD_CREDENTIALS));
        limiter.onLoginSuccess(email, ip);
        return session;
    }

    Session refresh(String refreshToken) {
        return Optional.ofNullable(refreshToken).flatMap(refreshTokens::rotate).map(this::session)
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
    }

    void logout(String refreshToken) {
        if (refreshToken != null) {
            refreshTokens.revoke(refreshToken);
        }
    }

    TeacherResponse me(UUID teacherId) {
        return teachers.findById(teacherId).map(TeacherResponse::of)
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
    }

    static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private Session session(Issued issued) {
        JwtService.AccessToken access = jwt.issue(issued.teacher());
        return new Session(new AuthResponse(access.value(), access.expiresAt(), TeacherResponse.of(issued.teacher())),
                issued.token());
    }

    private static ApiException emailTaken() {
        return ApiException.field(ErrorCode.EMAIL_TAKEN, "email");
    }
}
