package uz.kodoyini.game;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import java.util.UUID;
import org.springframework.stereotype.Component;
import uz.kodoyini.auth.JwtService;
import uz.kodoyini.common.Tokens;

/**
 * QR havolasidagi kirish kodi. Uni bilgan o'quvchi proyektorni ko'rgan bo'ladi, shuning uchun u PIN urinishlari hisobiga
 * bog'liq emas: bitta IP dan kimdir PIN larni taxmin qilib, butun sinfni to'sib qo'ya olmaydi.
 *
 * <p>Bazada saqlanmaydi, o'yin id sidan yasaladi. Kalit JWT_SECRET dan alohida hosil qilinadi: kod token o'rniga,
 * token kod o'rniga o'tmaydi. O'yin tugasa u ochiq o'yinlar orasidan topilmaydi, ya'ni kod ham ishlamaydi.
 */
@Component
public class JoinCodes {

    private static final int BYTES = 16;
    private final byte[] key;

    JoinCodes(JwtService jwt) {
        this.key = jwt.deriveKey("kirish-kodi:v1");
    }

    /** 128 bit, 22 belgi: QR kod maydalashib ketmaydi. */
    String of(UUID gameId) {
        byte[] code = Arrays.copyOf(Tokens.hmac(key, gameId.toString()), BYTES);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(code);
    }

    /** Vaqti kodning nechta belgisi to'g'riligiga bog'liq emas. */
    boolean matches(UUID gameId, String code) {
        return code != null && MessageDigest.isEqual(of(gameId).getBytes(StandardCharsets.UTF_8),
                code.getBytes(StandardCharsets.UTF_8));
    }
}
