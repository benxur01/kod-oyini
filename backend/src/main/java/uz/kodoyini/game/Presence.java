package uz.kodoyini.game;

import java.time.Duration;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import uz.kodoyini.game.GameSignals.PlayerConnected;
import uz.kodoyini.game.GameSignals.PlayerDisconnected;
import uz.kodoyini.game.GameSignals.RosterChanged;

/** "Python tayyor" va "ulangan" belgilari. Yo'qolsa o'yinga zarar qilmaydi, shuning uchun faqat Redis'da. */
@Component
class Presence {

    private static final Logger log = LoggerFactory.getLogger(Presence.class);
    private static final Duration TTL = Duration.ofDays(1);

    private final StringRedisTemplate redis;
    private final ApplicationEventPublisher signals;

    Presence(StringRedisTemplate redis, ApplicationEventPublisher signals) {
        this.redis = redis;
        this.signals = signals;
    }

    record Flags(Set<String> ready, Set<String> connected) {

        static final Flags NONE = new Flags(Set.of(), Set.of());

        boolean isReady(UUID playerId) {
            return ready.contains(playerId.toString());
        }

        boolean isConnected(UUID playerId) {
            return connected.contains(playerId.toString());
        }
    }

    void ready(UUID gameId, UUID playerId) {
        update(gameId, () -> add(readyKey(gameId), playerId));
    }

    @EventListener
    void onConnected(PlayerConnected event) {
        update(event.gameId(), () -> add(connectedKey(event.gameId()), event.playerId()));
    }

    @EventListener
    void onDisconnected(PlayerDisconnected event) {
        update(event.gameId(),
                () -> redis.opsForSet().remove(connectedKey(event.gameId()), event.playerId().toString()));
    }

    Flags flags(UUID gameId) {
        try {
            return new Flags(redis.opsForSet().members(readyKey(gameId)),
                    redis.opsForSet().members(connectedKey(gameId)));
        } catch (DataAccessException e) {
            log.warn("O'quvchilar belgisi o'qilmadi: {}", e.getMessage());
            return Flags.NONE;
        }
    }

    /** Server qayta ishga tushganda eski ulanishlarning hammasi uzilgan. */
    void clearConnected(UUID gameId) {
        update(gameId, () -> redis.delete(connectedKey(gameId)));
    }

    void forget(UUID gameId) {
        redis.delete(Set.of(readyKey(gameId), connectedKey(gameId)));
    }

    private void add(String key, UUID playerId) {
        redis.opsForSet().add(key, playerId.toString());
        redis.expire(key, TTL);
    }

    private void update(UUID gameId, Runnable change) {
        try {
            change.run();
        } catch (DataAccessException e) {
            log.warn("O'quvchi belgisi yozilmadi: {}", e.getMessage());
        }
        signals.publishEvent(new RosterChanged(gameId));
    }

    private static String readyKey(UUID gameId) {
        return "game:" + gameId + ":ready";
    }

    private static String connectedKey(UUID gameId) {
        return "game:" + gameId + ":connected";
    }
}
