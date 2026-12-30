package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import uz.kodoyini.auth.JwtService;

class JoinCodesTest {

    private final UUID gameId = UUID.randomUUID();

    private static JoinCodes codes(String secret) {
        return new JoinCodes(new JwtService(secret, Clock.systemUTC()));
    }

    @Test
    void codeBelongsToOneGameAndOneServer() {
        JoinCodes codes = codes("a".repeat(32));
        String code = codes.of(gameId);

        assertThat(code).matches("[A-Za-z0-9_-]{22}");
        assertThat(codes.matches(gameId, code)).isTrue();
        assertThat(codes("a".repeat(32)).matches(gameId, code)).isTrue();
        assertThat(codes.matches(UUID.randomUUID(), code)).isFalse();
        assertThat(codes("b".repeat(32)).matches(gameId, code)).isFalse();
    }

    @Test
    void otherTextIsRejected() {
        JoinCodes codes = codes("a".repeat(32));
        String code = codes.of(gameId);

        for (String wrong : new String[] {null, "", code.substring(1), code + "A", code.toLowerCase() + "é", gameId.toString()}) {
            assertThat(codes.matches(gameId, wrong)).as(wrong).isFalse();
        }
    }

    @Test
    void codesDoNotRepeat() {
        JoinCodes codes = codes("a".repeat(32));
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 1_000; i++) {
            seen.add(codes.of(UUID.randomUUID()));
        }
        assertThat(seen).hasSize(1_000);
    }
}
