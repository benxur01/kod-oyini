package uz.kodoyini.game;

import java.io.IOException;
import java.security.Principal;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Predicate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;
import uz.kodoyini.auth.PasswordResetService.PasswordChanged;
import uz.kodoyini.game.GameSignals.GameDeleted;
import uz.kodoyini.game.GameSignals.PlayerConnected;
import uz.kodoyini.game.GameSignals.PlayerDisconnected;
import uz.kodoyini.game.GameSignals.PlayerKicked;

/**
 * Ochiq WebSocket ulanishlari: kimniki ekani, nechta ekani va huquqi tugaganini uzish. Token faqat ulanish boshida
 * tekshiriladi, shuning uchun u keyin bekor bo'lsa ulanishni shu yer yopadi.
 */
@Component
class Sockets {

    /** Shu vaqtda STOMP CONNECT bilan tanilmagan ulanish yopiladi. */
    static final Duration LOGIN_TIMEOUT = Duration.ofSeconds(10);
    /** Sahifa yangilanganda eski ulanish yurak urishi to'xtaguncha (30 soniyagacha) ro'yxatda turadi. */
    static final int PER_PLAYER = 4;
    /** O'qituvchida bir nechta oyna va o'yin ochiq bo'lishi mumkin. */
    static final int PER_TEACHER = 10;
    /** KICKED xabari yetib borishi uchun ulanish darhol emas, biroz keyin yopiladi. */
    private static final Duration CLOSE_DELAY = Duration.ofMillis(500);
    private static final Logger log = LoggerFactory.getLogger(Sockets.class);

    private final Map<String, WebSocketSession> sockets = new ConcurrentHashMap<>();
    private final Map<String, Login> logins = new ConcurrentHashMap<>();
    /** Huquqi tugagan, yopilayotgan ulanishlar: ularga o'yin hodisalari ketmaydi. */
    private final Set<String> muted = ConcurrentHashMap.newKeySet();
    private final AtomicLong counter = new AtomicLong();
    private final ApplicationEventPublisher signals;
    private final TaskScheduler scheduler;

    Sockets(ApplicationEventPublisher signals, @Qualifier("taskScheduler") TaskScheduler scheduler) {
        this.signals = signals;
        this.scheduler = scheduler;
    }

    /** @param order ulanish tartibi, kattasi yangiroq */
    private record Login(Principal user, long order) {
    }

    WebSocketHandler track(WebSocketHandler handler) {
        return new WebSocketHandlerDecorator(handler) {
            @Override
            public void afterConnectionEstablished(WebSocketSession session) throws Exception {
                sockets.put(session.getId(), session);
                scheduler.schedule(() -> closeStranger(session.getId()), Instant.now().plus(LOGIN_TIMEOUT));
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

    /**
     * STOMP CONNECT o'tdi, endi bu ulanish kimniki ekani ma'lum. Ortiqcha bo'lsa eng eskisi yopiladi: yangisi hozirgi
     * sahifa, eskisi esa tashlab ketilgan bo'lishi mumkin.
     *
     * @return false: bu ulanish allaqachon tanilgan, egasini almashtirib bo'lmaydi
     */
    boolean opened(String sessionId, Principal user) {
        if (logins.putIfAbsent(sessionId, new Login(user, counter.incrementAndGet())) != null) {
            return false;
        }
        if (!sockets.containsKey(sessionId)) {
            // CONNECT navbatda turganda ulanish uzilib bo'lgan.
            logins.remove(sessionId);
            return true;
        }
        if (user instanceof PlayerPrincipal player) {
            signals.publishEvent(new PlayerConnected(player.gameId(), player.playerId()));
        }
        List<String> own = find(u -> u.getName().equals(user.getName()));
        int limit = user instanceof PlayerPrincipal ? PER_PLAYER : PER_TEACHER;
        own.subList(0, Math.max(0, own.size() - limit)).forEach(this::cutOff);
        return true;
    }

    private void closed(String sessionId) {
        Login login = logins.remove(sessionId);
        muted.remove(sessionId);
        // Qayta ulanishda yangi ulanish eskisi yopilishidan oldin ochiladi: o'quvchi hali ulangan.
        if (login != null && login.user() instanceof PlayerPrincipal player
                && logins.values().stream().noneMatch(l -> l.user().equals(player))) {
            signals.publishEvent(new PlayerDisconnected(player.gameId(), player.playerId()));
        }
    }

    /** Umumiy kanaldagi xabar huquqi tugagan ulanishga bormaydi. Shaxsiy KICKED esa o'tadi. */
    ChannelInterceptor outboundFilter() {
        return new ChannelInterceptor() {
            @Override
            public Message<?> preSend(Message<?> message, MessageChannel channel) {
                if (SimpMessageHeaderAccessor.getMessageType(message.getHeaders()) != SimpMessageType.MESSAGE) {
                    return message;
                }
                String session = SimpMessageHeaderAccessor.getSessionId(message.getHeaders());
                String destination = SimpMessageHeaderAccessor.getDestination(message.getHeaders());
                boolean common = destination != null && destination.startsWith("/topic/");
                return common && session != null && muted.contains(session) ? null : message;
            }
        };
    }

    /** GameEventPublisher dan oldin: chiqarilgan o'quvchiga shu tranzaksiyaning hodisalari ham bormaydi. */
    @Order(Ordered.HIGHEST_PRECEDENCE)
    @TransactionalEventListener
    void onKicked(PlayerKicked event) {
        List<String> own = find(u -> u instanceof PlayerPrincipal p && p.playerId().equals(event.playerId()));
        muted.addAll(own);
        scheduler.schedule(() -> own.forEach(this::cutOff), Instant.now().plus(CLOSE_DELAY));
    }

    @TransactionalEventListener
    void onGameDeleted(GameDeleted event) {
        find(u -> u instanceof PlayerPrincipal p && p.gameId().equals(event.gameId())).forEach(this::cutOff);
    }

    @TransactionalEventListener
    void onPasswordChanged(PasswordChanged event) {
        find(u -> u.getName().equals(event.teacherId().toString())).forEach(this::cutOff);
    }

    private void closeStranger(String sessionId) {
        if (sockets.containsKey(sessionId) && !logins.containsKey(sessionId)) {
            cutOff(sessionId);
        }
    }

    /** Eskisidan yangisiga qarab. Yopilayotganlari hisobga kirmaydi. */
    private List<String> find(Predicate<Principal> user) {
        return logins.entrySet().stream()
                .filter(e -> !muted.contains(e.getKey()) && user.test(e.getValue().user()))
                .sorted(Comparator.comparingLong(e -> e.getValue().order()))
                .map(Map.Entry::getKey).toList();
    }

    /** Alohida oqimda: jim qolgan qurilma yopilishni soniyalab kuttirishi mumkin. */
    private void cutOff(String sessionId) {
        WebSocketSession socket = sockets.get(sessionId);
        if (socket == null) {
            return;
        }
        muted.add(sessionId);
        Thread.ofVirtual().name("ws-yopish").start(() -> {
            try {
                socket.close(CloseStatus.POLICY_VIOLATION);
            } catch (IOException e) {
                log.debug("Ulanish yopilmadi", e);
            } finally {
                if (!sockets.containsKey(sessionId)) {
                    muted.remove(sessionId);
                }
            }
        });
    }
}
