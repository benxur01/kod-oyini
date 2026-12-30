package uz.kodoyini.game;

import java.security.Principal;
import java.util.UUID;

/** Token bilan tanilgan o'quvchi. */
public record PlayerPrincipal(UUID playerId, UUID gameId) implements Principal {

    /** STOMP /user/ kanali shu nom bo'yicha topiladi. */
    @Override
    public String getName() {
        return playerId.toString();
    }
}
