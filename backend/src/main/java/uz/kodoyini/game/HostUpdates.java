package uz.kodoyini.game;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import uz.kodoyini.game.GameEvent.AnswerCount;
import uz.kodoyini.game.GameEvent.HostLobby;
import uz.kodoyini.game.GameEvent.LobbyPlayer;
import uz.kodoyini.game.GameSignals.AnswersChanged;
import uz.kodoyini.game.GameSignals.RosterChanged;
import uz.kodoyini.submission.Progress;
import uz.kodoyini.submission.SubmissionRepository;

/**
 * O'qituvchi ekraniga ro'yxat va javoblar soni. O'zgargan o'yinlar Redis to'plamida yig'iladi va har 250 ms da
 * bir marta yuboriladi: butun sinf birdan kirsa yoki yuborsa ham sekundiga 4 tadan oshmaydi.
 */
@Component
class HostUpdates {

    private static final Logger log = LoggerFactory.getLogger(HostUpdates.class);
    private static final String ROSTER = "host:roster";
    private static final String ANSWERS = "host:answers";
    private static final int BATCH = 1_000;

    private final GameRepository games;
    private final PlayerRepository players;
    private final GameTaskRepository gameTasks;
    private final SubmissionRepository submissions;
    private final Presence presence;
    private final GameEventPublisher publisher;
    private final StringRedisTemplate redis;
    private final Clock clock;

    HostUpdates(GameRepository games, PlayerRepository players, GameTaskRepository gameTasks,
            SubmissionRepository submissions, Presence presence, GameEventPublisher publisher,
            StringRedisTemplate redis, Clock clock) {
        this.games = games;
        this.players = players;
        this.gameTasks = gameTasks;
        this.submissions = submissions;
        this.presence = presence;
        this.publisher = publisher;
        this.redis = redis;
        this.clock = clock;
    }

    @TransactionalEventListener(fallbackExecution = true)
    void onRosterChanged(RosterChanged event) {
        mark(ROSTER, event.gameId());
    }

    @TransactionalEventListener
    void onAnswersChanged(AnswersChanged event) {
        mark(ANSWERS, event.gameId());
    }

    @Scheduled(fixedDelay = 250)
    void flush() {
        flush(ROSTER, this::sendRoster);
        flush(ANSWERS, this::sendAnswerCount);
    }

    private void mark(String key, UUID gameId) {
        try {
            redis.opsForSet().add(key, gameId.toString());
        } catch (DataAccessException e) {
            log.warn("O'qituvchi ekrani yangilanmadi: {}", e.getMessage());
        }
    }

    private void flush(String key, Consumer<Game> send) {
        try {
            List<String> changed = redis.opsForSet().pop(key, BATCH);
            changed.forEach(id -> games.findById(UUID.fromString(id)).ifPresent(send));
        } catch (DataAccessException e) {
            log.debug("O'qituvchi ekrani yangilanmadi", e);
        }
    }

    private void sendRoster(Game game) {
        Presence.Flags flags = presence.flags(game.getId());
        List<LobbyPlayer> roster = players.findActive(game.getId()).stream()
                .map(p -> new LobbyPlayer(p.getId(), p.getNickname(), flags.isReady(p.getId()),
                        flags.isConnected(p.getId())))
                .toList();
        publisher.toHost(game, clock.instant(), new HostLobby(roster, game.isLocked()));
    }

    private void sendAnswerCount(Game game) {
        if (game.getStatus() != GameStatus.QUESTION) {
            return;
        }
        Instant now = clock.instant();
        gameTasks.findByGameIdAndPosition(game.getId(), game.getCurrentIndex()).ifPresent(task -> {
            Progress progress = submissions.progress(game.getId(), task.getId());
            publisher.toHost(game, now, new AnswerCount(progress.submitted(), progress.players()));
        });
    }
}
