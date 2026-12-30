package uz.kodoyini.auth;

import java.util.Optional;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Component;

/**
 * WebSocket uchun o'qituvchini taniydi. Ulanish soatlab ochiq turadi, shuning uchun token imzosidan tashqari undan keyin
 * parol almashmagani ham bazadan tekshiriladi.
 */
@Component
public class TeacherAuth {

    private static final String BEARER = "Bearer ";

    private final JwtService jwt;
    private final TeacherRepository teachers;

    TeacherAuth(JwtService jwt, TeacherRepository teachers) {
        this.jwt = jwt;
        this.teachers = teachers;
    }

    /** @param passwordMark token berilgan paytdagi parol belgisi */
    public record Login(UUID teacherId, String passwordMark) {
    }

    public Optional<Login> authenticate(String authorization) {
        if (authorization == null || !authorization.startsWith(BEARER)) {
            return Optional.empty();
        }
        try {
            Jwt token = jwt.decode(authorization.substring(BEARER.length()));
            Login login = new Login(UUID.fromString(token.getSubject()),
                    token.getClaimAsString(JwtService.PASSWORD_MARK));
            return Optional.of(login).filter(this::isCurrent);
        } catch (JwtException e) {
            return Optional.empty();
        }
    }

    /** Shu kirishdan keyin parol almashmagan. */
    public boolean isCurrent(Login login) {
        return teachers.findById(login.teacherId())
                .filter(t -> JwtService.passwordMark(t).equals(login.passwordMark())).isPresent();
    }
}
