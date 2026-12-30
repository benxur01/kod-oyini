package uz.kodoyini.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import uz.kodoyini.auth.AuthDtos.AuthResponse;
import uz.kodoyini.auth.AuthDtos.ForgotRequest;
import uz.kodoyini.auth.AuthDtos.LoginRequest;
import uz.kodoyini.auth.AuthDtos.RegisterRequest;
import uz.kodoyini.auth.AuthDtos.ResetRequest;
import uz.kodoyini.auth.AuthDtos.TeacherResponse;
import uz.kodoyini.common.ClientIp;

@RestController
@RequestMapping("/api/auth")
class AuthController {

    private static final String COOKIE = "refresh_token";

    private final AuthService auth;
    private final PasswordResetService resets;
    private final OriginGuard originGuard;
    private final ClientIp clientIp;

    AuthController(AuthService auth, PasswordResetService resets, OriginGuard originGuard, ClientIp clientIp) {
        this.auth = auth;
        this.resets = resets;
        this.originGuard = originGuard;
        this.clientIp = clientIp;
    }

    @PostMapping("/register")
    ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request) {
        return withCookie(HttpStatus.CREATED, auth.register(body, clientIp.of(request)));
    }

    @PostMapping("/login")
    ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request) {
        return withCookie(HttpStatus.OK, auth.login(body, clientIp.of(request)));
    }

    @PostMapping("/refresh")
    ResponseEntity<AuthResponse> refresh(@CookieValue(name = COOKIE, required = false) String token,
            @RequestHeader(name = HttpHeaders.ORIGIN, required = false) String origin) {
        originGuard.check(origin);
        return withCookie(HttpStatus.OK, auth.refresh(token));
    }

    @PostMapping("/logout")
    ResponseEntity<Void> logout(@CookieValue(name = COOKIE, required = false) String token,
            @RequestHeader(name = HttpHeaders.ORIGIN, required = false) String origin) {
        originGuard.check(origin);
        auth.logout(token);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO)).build();
    }

    @GetMapping("/me")
    TeacherResponse me(@TeacherId UUID teacherId) {
        return auth.me(teacherId);
    }

    @PostMapping("/password/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void forgot(@Valid @RequestBody ForgotRequest body, HttpServletRequest request) {
        resets.requestReset(body.email(), clientIp.of(request));
    }

    @PostMapping("/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reset(@Valid @RequestBody ResetRequest body, HttpServletRequest request) {
        resets.reset(body.token(), body.password(), clientIp.of(request));
    }

    private static ResponseEntity<AuthResponse> withCookie(HttpStatus status, AuthService.Session session) {
        return ResponseEntity.status(status)
                .header(HttpHeaders.SET_COOKIE, cookie(session.refreshToken(), RefreshTokenService.LIFETIME))
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(session.body());
    }

    private static String cookie(String value, Duration maxAge) {
        return ResponseCookie.from(COOKIE, value)
                .httpOnly(true).secure(true).sameSite("Strict").path("/api/auth").maxAge(maxAge)
                .build().toString();
    }
}
