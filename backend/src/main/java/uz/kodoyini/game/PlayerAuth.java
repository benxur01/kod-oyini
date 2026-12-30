package uz.kodoyini.game;

import java.util.Optional;
import org.springframework.stereotype.Component;
import uz.kodoyini.common.Tokens;

@Component
public class PlayerAuth {

    public static final String HEADER = "X-Player-Token";
    public static final String ROLE = "PLAYER";

    private final PlayerRepository players;

    PlayerAuth(PlayerRepository players) {
        this.players = players;
    }

    /** Chiqarilgan o'quvchining tokeni topilmaydi, ya'ni darhol bekor bo'ladi. */
    Optional<PlayerPrincipal> authenticate(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        return players.findActiveByTokenHash(Tokens.hash(token)).map(p -> new PlayerPrincipal(p.getId(), p.getGameId()));
    }
}
