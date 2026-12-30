package uz.kodoyini.game;

import java.security.Principal;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Component;
import uz.kodoyini.auth.JwtService;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;

/**
 * Mijozdan kelgan STOMP xabarlarini tekshiradi. Faqat uchta kanalga obuna bo'lish mumkin, qolgan hammasi rad
 * etiladi. Istisno tashlansa Spring ERROR yuborib, ulanishni yopadi.
 */
@Component
class StompAuthInterceptor implements ChannelInterceptor {

    private static final Pattern GAME_TOPIC =
            Pattern.compile("/topic/game/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(/host)?");
    private static final String RESULT_QUEUE = "/user/queue/result";
    private static final String BEARER = "Bearer ";

    private final JwtService jwt;
    private final PlayerAuth playerAuth;
    private final GameRepository games;
    private final PlayerRepository players;
    private final PlayerSessions sessions;

    StompAuthInterceptor(JwtService jwt, PlayerAuth playerAuth, GameRepository games, PlayerRepository players,
            PlayerSessions sessions) {
        this.jwt = jwt;
        this.playerAuth = playerAuth;
        this.games = games;
        this.players = players;
        this.sessions = sessions;
    }

    record TeacherPrincipal(UUID teacherId) implements Principal {

        @Override
        public String getName() {
            return teacherId.toString();
        }
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            // Yurak urishi (heartbeat) va ichki xabarlar.
            return message;
        }
        switch (accessor.getCommand()) {
            case CONNECT, STOMP -> connect(accessor);
            case SUBSCRIBE -> requireAllowed(accessor.getUser(), accessor.getDestination());
            case UNSUBSCRIBE, DISCONNECT -> {
            }
            default -> throw new ApiException(ErrorCode.UNSUPPORTED);
        }
        return message;
    }

    private void connect(StompHeaderAccessor accessor) {
        Principal user = authenticate(accessor.getFirstNativeHeader("Authorization"),
                accessor.getFirstNativeHeader(PlayerAuth.HEADER))
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
        accessor.setUser(user);
        if (user instanceof PlayerPrincipal player) {
            sessions.opened(accessor.getSessionId(), player);
        }
    }

    private Optional<? extends Principal> authenticate(String authorization, String playerToken) {
        if (authorization == null) {
            return playerAuth.authenticate(playerToken);
        }
        if (!authorization.startsWith(BEARER)) {
            return Optional.empty();
        }
        try {
            String subject = jwt.decode(authorization.substring(BEARER.length())).getSubject();
            return Optional.of(new TeacherPrincipal(UUID.fromString(subject)));
        } catch (JwtException e) {
            return Optional.empty();
        }
    }

    private void requireAllowed(Principal user, String destination) {
        if (!isAllowed(user, destination == null ? "" : destination)) {
            throw ApiException.notFound();
        }
    }

    private boolean isAllowed(Principal user, String destination) {
        Matcher topic = GAME_TOPIC.matcher(destination);
        boolean isTopic = topic.matches();
        return switch (user) {
            case TeacherPrincipal(UUID teacherId) ->
                    isTopic && games.existsByIdAndTeacherId(UUID.fromString(topic.group(1)), teacherId);
            // Ulanganidan keyin chiqarilgan bo'lishi mumkin, shuning uchun baza yana so'raladi.
            case PlayerPrincipal player -> (destination.equals(RESULT_QUEUE)
                    || isTopic && topic.group(2) == null && topic.group(1).equals(player.gameId().toString()))
                    && players.findActive(player.gameId(), player.playerId()).isPresent();
            case null, default -> false;
        };
    }
}
