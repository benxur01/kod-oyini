package uz.kodoyini.game;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;
import uz.kodoyini.game.GameSignals.PlayerConnected;
import uz.kodoyini.game.GameSignals.PlayerDisconnected;
import uz.kodoyini.game.GameSignals.PlayerKicked;

/** Ochiq WebSocket ulanishlari: kim ulangani va chiqarilgan o'quvchini uzish uchun. */
@Component
class PlayerSessions {

    private static final Logger log = LoggerFactory.getLogger(PlayerSessions.class);
    /** KICKED xabari yetib borishi uchun ulanish darhol emas, biroz keyin yopiladi. */
    private static final Duration CLOSE_DELAY = Duration.ofMillis(500);

    private final Map<String, WebSocketSession> sockets = new ConcurrentHashMap<>();
    private final Map<String, PlayerPrincipal> players = new ConcurrentHashMap<>();
    private final ApplicationEventPublisher signals;
    private final TaskScheduler scheduler;

    PlayerSessions(ApplicationEventPublisher signals, @Qualifier("taskScheduler") TaskScheduler scheduler) {
        this.signals = signals;
        this.scheduler = scheduler;
    }

    WebSocketHandler track(WebSocketHandler handler) {
        return new WebSocketHandlerDecorator(handler) {
            @Override
            public void afterConnectionEstablished(WebSocketSession session) throws Exception {
                sockets.put(session.getId(), session);
                super.afterConnectionEstablished(session);
            }

            @Override
            public void afterConnectionClosed(WebSocketSession session, CloseStatus status) throws Exception {
                sockets.remove(session.getId());
                try {
                    super.afterConnectionClosed(session, status);
                } finally {
                    closed(session.getId());
                }
            }
        };
    }

    /** STOMP CONNECT o'tdi, endi bu ulanish kimniki ekani ma'lum. */
    void opened(String sessionId, PlayerPrincipal player) {
        players.put(sessionId, player);
        signals.publishEvent(new PlayerConnected(player.gameId(), player.playerId()));
    }

    private void closed(String sessionId) {
        PlayerPrincipal player = players.remove(sessionId);
        // Qayta ulanishda yangi ulanish eskisi yopilishidan oldin ochiladi: o'quvchi hali ulangan.
        if (player != null && !players.containsValue(player)) {
            signals.publishEvent(new PlayerDisconnected(player.gameId(), player.playerId()));
        }
    }

    @TransactionalEventListener
    void onKicked(PlayerKicked event) {
        scheduler.schedule(() -> close(event.playerId()), Clock.systemUTC().instant().plus(CLOSE_DELAY));
    }

    private void close(UUID playerId) {
        List<String> ids = players.entrySet().stream()
                .filter(e -> e.getValue().playerId().equals(playerId)).map(Map.Entry::getKey).toList();
        for (String id : ids) {
            WebSocketSession socket = sockets.get(id);
            if (socket != null) {
                try {
                    socket.close(CloseStatus.POLICY_VIOLATION);
                } catch (IOException e) {
                    log.debug("Ulanish yopilmadi", e);
                }
            }
        }
    }
}
