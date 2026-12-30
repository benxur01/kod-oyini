package uz.kodoyini.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.JwtException;
import uz.kodoyini.game.Fixtures;

class JwtServiceTest {

    private static final String SECRET = "0123456789abcdef0123456789abcdef";
    private static final Instant NOW = Instant.parse("2026-12-29T18:00:00Z");
    private final Teacher teacher = Fixtures.withId(new Teacher("a@b.uz", "xesh", "Ali", NOW));

    private static JwtService at(Instant now) {
        return new JwtService(SECRET, Clock.fixed(now, ZoneOffset.UTC));
    }

    @Test
    void livesFifteenMinutes() {
        JwtService.AccessToken token = at(NOW).issue(teacher);

        assertThat(token.expiresAt()).isEqualTo(NOW.plus(Duration.ofMinutes(15)));
        assertThat(at(NOW.plus(Duration.ofSeconds(899))).decode(token.value()).getSubject())
                .isEqualTo(teacher.getId().toString());
        assertThatThrownBy(() -> at(NOW.plus(Duration.ofSeconds(901))).decode(token.value()))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsOtherSecretAndTamperedToken() {
        String token = at(NOW).issue(teacher).value();
        JwtService other = new JwtService("f".repeat(32), Clock.fixed(NOW, ZoneOffset.UTC));
        String[] parts = token.split("\\.");
        String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(
                ("{\"iss\":\"kod-oyini\",\"sub\":\"" + UUID.randomUUID() + "\",\"exp\":9999999999}").getBytes());

        assertThatThrownBy(() -> other.decode(token)).isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> at(NOW).decode(parts[0] + "." + payload + "." + parts[2]))
                .isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> at(NOW).decode("salom")).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsUnsignedAndOtherAlgorithmAndIssuer() throws Exception {
        String none = Base64.getUrlEncoder().withoutPadding().encodeToString("{\"alg\":\"none\"}".getBytes())
                + "." + at(NOW).issue(teacher).value().split("\\.")[1] + ".";

        assertThatThrownBy(() -> at(NOW).decode(none)).isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> new JwtService("f".repeat(64), Clock.fixed(NOW, ZoneOffset.UTC))
                .decode(signed(JWSAlgorithm.HS512, "f".repeat(64), "kod-oyini"))).isInstanceOf(JwtException.class);
        assertThatThrownBy(() -> at(NOW).decode(signed(JWSAlgorithm.HS256, SECRET, "boshqa")))
                .isInstanceOf(JwtException.class);
        assertThat(at(NOW).decode(signed(JWSAlgorithm.HS256, SECRET, "kod-oyini"))).isNotNull();
    }

    private String signed(JWSAlgorithm algorithm, String secret, String issuer) throws Exception {
        SignedJWT jwt = new SignedJWT(new JWSHeader(algorithm), new JWTClaimsSet.Builder()
                .issuer(issuer).subject(teacher.getId().toString())
                .expirationTime(Date.from(NOW.plusSeconds(60))).build());
        jwt.sign(new MACSigner(secret.getBytes()));
        return jwt.serialize();
    }

    /** Parol almashsa belgi ham almashadi, xeshning o'zi esa tokenda ko'rinmaydi. */
    @Test
    void tokenCarriesAMarkOfThePassword() {
        String before = at(NOW).decode(at(NOW).issue(teacher).value()).getClaimAsString(JwtService.PASSWORD_MARK);
        teacher.changePassword("yangi-xesh");

        assertThat(before).hasSize(16).doesNotContain("xesh");
        assertThat(JwtService.passwordMark(teacher)).isNotEqualTo(before);
    }

    @Test
    void derivedKeysDifferByPurposeAndFromTheSecret() {
        assertThat(at(NOW).deriveKey("a")).hasSize(32).isEqualTo(at(NOW).deriveKey("a"))
                .isNotEqualTo(at(NOW).deriveKey("b")).isNotEqualTo(SECRET.getBytes());
    }

    @Test
    void refusesMissingOrShortSecretWithoutPrintingIt() {
        assertThatThrownBy(() -> new JwtService("", Clock.systemUTC())).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new JwtService("qisqa-maxfiy-kalit", Clock.systemUTC()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET")
                .hasMessageNotContaining("qisqa-maxfiy-kalit");
    }
}
