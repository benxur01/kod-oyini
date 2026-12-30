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
import org.springframework.stereotype.Component;
import uz.kodoyini.auth.TeacherAuth;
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

    private final TeacherAuth teacherAuth;
    private final PlayerAuth playerAuth;
    private final GameRepository games;
    private final PlayerRepository players;
    private final Sockets sockets;

    StompAuthInterceptor(TeacherAuth teacherAuth, PlayerAuth playerAuth, GameRepository games,
            PlayerRepository players, Sockets sockets) {
        this.teacherAuth = teacherAuth;
        this.playerAuth = playerAuth;
        this.games = games;
        this.players = players;
        this.sockets = sockets;
    }

    record TeacherPrincipal(TeacherAuth.Login login) implements Principal {

        @Override
        public String getName() {
            return login.teacherId().toString();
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
        // Ulanish bitta odamniki: aks holda u boshqa token bilan qayta tanilib, uzilishdan qochib qolardi.
        if (!sockets.opened(accessor.getSessionId(), user)) {
            throw new ApiException(ErrorCode.UNSUPPORTED);
        }
        accessor.setUser(user);
    }

    private Optional<? extends Principal> authenticate(String authorization, String playerToken) {
        return authorization == null ? playerAuth.authenticate(playerToken)
                : teacherAuth.authenticate(authorization).map(TeacherPrincipal::new);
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
            // Ulanganidan keyin parol almashgan yoki o'quvchi chiqarilgan bo'lishi mumkin: baza yana so'raladi.
            case TeacherPrincipal(TeacherAuth.Login login) -> isTopic
                    && games.existsByIdAndTeacherId(UUID.fromString(topic.group(1)), login.teacherId())
                    && teacherAuth.isCurrent(login);
            case PlayerPrincipal player -> (destination.equals(RESULT_QUEUE)
                    || isTopic && topic.group(2) == null && topic.group(1).equals(player.gameId().toString()))
                    && players.findActive(player.gameId(), player.playerId()).isPresent();
            case null, default -> false;
        };
    }
}
