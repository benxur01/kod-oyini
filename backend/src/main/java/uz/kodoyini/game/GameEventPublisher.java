package uz.kodoyini.game;

import java.time.Instant;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Hodisalarni STOMP kanallariga yuboradi, faqat commit dan keyin: qaytarilgan tranzaksiya hodisasi hech kimga
 * yetib bormaydi.
 */
@Component
class GameEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(GameEventPublisher.class);

    private final ApplicationEventPublisher events;
    private final SimpMessagingTemplate stomp;

    GameEventPublisher(ApplicationEventPublisher events, SimpMessagingTemplate stomp) {
        this.events = events;
        this.stomp = stomp;
    }

    /** @param playerId null bo'lsa {@code target} umumiy kanal */
    record Outgoing(String target, UUID playerId, EventEnvelope envelope) {
    }

    /** seq faqat umumiy kanalda oshadi: aks holda o'quvchi faqat o'qituvchiga ketgan xabarni "tushib qolgan" deb o'ylaydi. */
    void toGame(Game game, Instant now, GameEvent.ForGame data) {
        events.publishEvent(new Outgoing(topic(game.getId()), null, envelope(game, game.nextSeq(), now, data)));
    }

    void toHost(Game game, Instant now, GameEvent.ForHost data) {
        events.publishEvent(new Outgoing(topic(game.getId()) + "/host", null, envelope(game, game.getSeq(), now, data)));
    }

    void toPlayer(Game game, Instant now, UUID playerId, GameEvent.ForPlayer data) {
        events.publishEvent(new Outgoing("/queue/result", playerId, envelope(game, game.getSeq(), now, data)));
    }

    /**
     * Commit dan keyingi birinchi ishlardan (undan oldin faqat Sockets chiqarilganlarni belgilaydi): tekshiruvchi shu javobni baholab, REVEAL ni yuborguncha GRADING ketgan bo'lsin.
     */
    @Order(Ordered.HIGHEST_PRECEDENCE + 1)
    @TransactionalEventListener(fallbackExecution = true)
    void send(Outgoing message) {
        try {
            if (message.playerId() == null) {
                stomp.convertAndSend(message.target(), message.envelope());
            } else {
                stomp.convertAndSendToUser(message.playerId().toString(), message.target(), message.envelope());
            }
        } catch (MessagingException e) {
            // Holat saqlangan, mijoz uni GET /state dan oladi.
            log.warn("{} hodisasi yuborilmadi", message.envelope().type(), e);
        }
    }

    private static String topic(UUID gameId) {
        return "/topic/game/" + gameId;
    }

    private static EventEnvelope envelope(Game game, long seq, Instant now, GameEvent data) {
        return new EventEnvelope(data.type(), game.getId(), seq, now, data);
    }
}
