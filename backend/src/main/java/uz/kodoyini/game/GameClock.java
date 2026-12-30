package uz.kodoyini.game;

import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.SmartLifecycle;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import uz.kodoyini.game.GameSignals.DeadlineChanged;
import uz.kodoyini.judge.JudgeDispatcher;

/**
 * O'yin soati. Muddatlar bazada turadi, Redis dagi tartiblangan to'plam faqat tez so'rash uchun nusxa.
 * Redis tozalanib yoki o'chib qolsa, {@link #reconcile} bazadan davom ettiradi.
 */
@Component
@ConditionalOnProperty(name = "app.game-clock.enabled", matchIfMissing = true)
class GameClock implements SmartLifecycle {

    static final String DEADLINES = "game:deadlines";
    private static final Logger log = LoggerFactory.getLogger(GameClock.class);

    private final GameService service;
    private final GameRepository games;
    private final Presence presence;
    private final JudgeDispatcher judges;
    private final StringRedisTemplate redis;
    private final Clock clock;
    private volatile boolean running;

    GameClock(GameService service, GameRepository games, Presence presence, JudgeDispatcher judges,
            StringRedisTemplate redis, Clock clock) {
        this.service = service;
        this.games = games;
        this.presence = presence;
        this.judges = judges;
        this.redis = redis;
        this.clock = clock;
    }

    /** Veb-server (oxirgi fazalarda) va rejali vazifalardan oldin: birinchi so'rov tiklangan o'yinga keladi. */
    @Override
    public int getPhase() {
        return 1;
    }

    @Override
    public void start() {
        recover();
        running = true;
    }

    @Override
    public void stop() {
        running = false;
    }

    @Override
    public boolean isRunning() {
        return running;
    }

    /** Server ishga tushganda: davom etayotgan o'yinlar va tekshirilmay qolgan javoblar. */
    void recover() {
        games.findOpen().forEach(g -> {
            service.resume(g.getId());
            presence.clearConnected(g.getId());
        });
        judges.redispatchUnfinished();
        reconcile();
    }

    @Scheduled(fixedDelay = 200)
    void poll() {
        Set<String> due;
        try {
            due = redis.opsForZSet().rangeByScore(DEADLINES, 0, clock.millis());
        } catch (DataAccessException e) {
            // Redis yo'q: reconcile har 5 soniyada bazadan ishlaydi.
            log.debug("Redis ishlamayapti", e);
            return;
        }
        due.forEach(id -> tick(UUID.fromString(id)));
    }

    @Scheduled(fixedDelay = 5_000, initialDelay = 5_000)
    void reconcile() {
        Instant now = clock.instant();
        for (Game game : games.findOpen()) {
            if (game.isDue(now)) {
                tick(game.getId());
            } else {
                store(new DeadlineChanged(game.getId(), game.nextDeadline(now)));
            }
        }
    }

    @Scheduled(fixedDelay = 5_000, initialDelay = 5_000)
    void redispatchLost() {
        judges.redispatchLost();
    }

    @TransactionalEventListener
    void store(DeadlineChanged change) {
        String member = change.gameId().toString();
        try {
            if (change.at() == null) {
                redis.opsForZSet().remove(DEADLINES, member);
                presence.forget(change.gameId());
            } else {
                redis.opsForZSet().add(DEADLINES, member, change.at().toEpochMilli());
            }
        } catch (DataAccessException e) {
            log.warn("Muddat Redis'ga yozilmadi, bazadan olinadi: {}", e.getMessage());
        }
    }

    private void tick(UUID gameId) {
        try {
            service.tick(gameId);
        } catch (RuntimeException e) {
            log.error("O'yin {} keyingi bosqichga o'tmadi", gameId, e);
        }
    }
}
