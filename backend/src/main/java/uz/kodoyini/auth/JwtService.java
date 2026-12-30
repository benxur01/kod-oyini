package uz.kodoyini.auth;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;
import uz.kodoyini.common.Tokens;

/** O'qituvchining qisqa muddatli access tokeni (HS256). */
@Service
public class JwtService implements JwtDecoder {

    static final Duration LIFETIME = Duration.ofMinutes(15);
    static final String PASSWORD_MARK = "pwd";
    private static final String ISSUER = "kod-oyini";
    private static final int MIN_SECRET_BYTES = 32;

    private final byte[] secret;
    private final Clock clock;
    private final JwtEncoder encoder;
    private final NimbusJwtDecoder decoder;

    record AccessToken(String value, Instant expiresAt) {
    }

    public JwtService(@Value("${app.jwt-secret:}") String secret, Clock clock) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException(
                    "JWT_SECRET berilmagan yoki 32 baytdan qisqa. Yaratish: openssl rand -base64 48");
        }
        SecretKey key = new SecretKeySpec(bytes, "HmacSHA256");
        this.secret = bytes;
        this.clock = clock;
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        this.decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        JwtTimestampValidator timestamps = new JwtTimestampValidator(Duration.ZERO);
        timestamps.setClock(clock);
        this.decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(timestamps, new JwtIssuerValidator(ISSUER)));
    }

    /**
     * Parolning belgisi: parol almashsa eski token WebSocket ulanishiga yaramaydi (TeacherAuth). BCrypt xeshida tasodifiy
     * tuz bor, shuning uchun belgidan parolni taxmin qilib bo'lmaydi.
     */
    static String passwordMark(Teacher teacher) {
        return Tokens.hash("access:" + teacher.getPasswordHash()).substring(0, 16);
    }

    /** Boshqa maqsad uchun alohida kalit: undan yasalgan qiymat token o'rniga o'tmaydi, token ham uning o'rniga. */
    public byte[] deriveKey(String purpose) {
        return Tokens.hmac(secret, "kod-oyini:" + purpose);
    }

    AccessToken issue(Teacher teacher) {
        Instant now = clock.instant();
        Instant expiresAt = now.plus(LIFETIME);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .subject(teacher.getId().toString())
                .claim(PASSWORD_MARK, passwordMark(teacher))
                .issuedAt(now)
                .expiresAt(expiresAt)
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return new AccessToken(encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue(), expiresAt);
    }

    @Override
    public Jwt decode(String token) throws JwtException {
        return decoder.decode(token);
    }
}
