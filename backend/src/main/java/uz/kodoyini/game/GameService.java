package uz.kodoyini.game;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Supplier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.common.RateLimiter;
import uz.kodoyini.common.Tokens;
import uz.kodoyini.game.GameDtos.Command;
import uz.kodoyini.game.GameDtos.CreatedGame;
import uz.kodoyini.game.GameDtos.GamePage;
import uz.kodoyini.game.GameDtos.GameSummary;
import uz.kodoyini.game.GameDtos.JoinRequest;
import uz.kodoyini.game.GameDtos.JoinResponse;
import uz.kodoyini.game.GameEvent.Kicked;
import uz.kodoyini.game.GameEvent.Lobby;
import uz.kodoyini.game.GameSignals.DeadlineChanged;
import uz.kodoyini.game.GameSignals.PlayerKicked;
import uz.kodoyini.game.GameSignals.RosterChanged;
import uz.kodoyini.quiz.Quiz;
import uz.kodoyini.quiz.QuizRepository;
import uz.kodoyini.quiz.TaskRepository;

@Service
public class GameService {

    static final int MAX_PLAYERS = 60;
    private static final int PIN_ATTEMPTS = 20;

    private final GameRepository games;
    private final PlayerRepository players;
    private final QuizRepository quizzes;
    private final TaskRepository quizTasks;
    private final GameEngine engine;
    private final GameEventPublisher publisher;
    private final ApplicationEventPublisher signals;
    private final RateLimiter limiter;
    private final TransactionTemplate tx;
    private final Clock clock;

    GameService(GameRepository games, PlayerRepository players, QuizRepository quizzes, TaskRepository quizTasks,
            GameEngine engine, GameEventPublisher publisher, ApplicationEventPublisher signals, RateLimiter limiter,
            TransactionTemplate tx, Clock clock) {
        this.games = games;
        this.players = players;
        this.quizzes = quizzes;
        this.quizTasks = quizTasks;
        this.engine = engine;
        this.publisher = publisher;
        this.signals = signals;
        this.limiter = limiter;
        this.tx = tx;
        this.clock = clock;
    }

    /** PIN band bo'lsa bazadagi unikal indeks rad etadi, har urinish alohida tranzaksiya. */
    CreatedGame create(UUID teacherId, UUID quizId) {
        for (int attempt = 1; ; attempt++) {
            try {
                return tx.execute(status -> create(teacherId, quizId, Pins.random()));
            } catch (DataIntegrityViolationException e) {
                if (attempt == PIN_ATTEMPTS) {
                    throw e;
                }
            }
        }
    }

    private CreatedGame create(UUID teacherId, UUID quizId, String pin) {
        Quiz quiz = quizzes.findByIdAndTeacherId(quizId, teacherId).orElseThrow(ApiException::notFound);
        if (quizTasks.countByQuizId(quizId) == 0) {
            throw new ApiException(ErrorCode.QUIZ_EMPTY);
        }
        Instant now = clock.instant();
        Game game = games.saveAndFlush(new Game(teacherId, quizId, quiz.getTitle(), pin, now));
        signals.publishEvent(new DeadlineChanged(game.getId(), game.nextDeadline(now)));
        return new CreatedGame(game.getId(), game.getPin(), game.getStatus());
    }

    @Transactional(readOnly = true)
    public GamePage list(UUID teacherId, String state, UUID quizId, int page, int size) {
        Page<GameSummary> found = games.search(teacherId, quizId == null, quizId, !"finished".equals(state),
                !"open".equals(state), PageRequest.of(page, size));
        return new GamePage(found.getContent(), page, size, found.getTotalElements());
    }

    /** Kirish mumkin bo'lmasa join bilan bir xil xato. Hech narsani o'zgartirmaydi, o'yin qatorini ham qulflamaydi. */
    void checkPin(String pin, String ip) {
        withPin(ip, () -> {
            requireJoinable(games.findOpenByPin(Pins.normalize(pin)));
            return null;
        });
        limiter.onRightPin(ip);
    }

    JoinResponse join(JoinRequest request, String ip) {
        String token = Tokens.random();
        return withPin(ip, () -> join(Pins.normalize(request.pin()), Nicknames.normalize(request.nickname()), token));
    }

    private <T> T withPin(String ip, Supplier<T> work) {
        limiter.onJoin(ip);
        try {
            return tx.execute(status -> work.get());
        } catch (ApiException e) {
            if (e.code() == ErrorCode.PIN_NOT_FOUND) {
                limiter.onWrongPin(ip);
            }
            throw e;
        }
    }

    private JoinResponse join(String pin, String nickname, String token) {
        Joinable room = requireJoinable(games.lockOpenByPin(pin));
        Game game = room.game();
        if (players.isNicknameTaken(game.getId(), nickname)) {
            throw ApiException.field(ErrorCode.NICKNAME_TAKEN, "nickname");
        }
        Instant now = clock.instant();
        Player player = players.save(new Player(game.getId(), nickname, Tokens.hash(token), now));
        game.touch(now);
        announceRoster(game, now, room.playerCount() + 1);
        return new JoinResponse(game.getId(), player.getId(), nickname, token);
    }

    private record Joinable(Game game, int playerCount) {
    }

    private Joinable requireJoinable(Optional<Game> found) {
        Game game = found.orElseThrow(() -> ApiException.field(ErrorCode.PIN_NOT_FOUND, "pin"));
        if (game.getStatus() == GameStatus.PODIUM) {
            throw new ApiException(ErrorCode.GAME_OVER);
        }
        if (game.isLocked()) {
            throw new ApiException(ErrorCode.GAME_LOCKED);
        }
        int count = players.countActive(game.getId());
        if (count >= MAX_PLAYERS) {
            throw new ApiException(ErrorCode.GAME_FULL);
        }
        return new Joinable(game, count);
    }

    @Transactional
    public void start(UUID teacherId, UUID gameId, Command command) {
        control(teacherId, gameId, command, engine::start);
    }

    @Transactional
    public void stop(UUID teacherId, UUID gameId, Command command) {
        control(teacherId, gameId, command, engine::stop);
    }

    @Transactional
    public void next(UUID teacherId, UUID gameId, Command command) {
        control(teacherId, gameId, command, engine::next);
    }

    @Transactional
    public void end(UUID teacherId, UUID gameId, Command command) {
        control(teacherId, gameId, command, engine::end);
    }

    @Transactional
    public void setLocked(UUID teacherId, UUID gameId, boolean locked) {
        Game game = lockOwn(teacherId, gameId);
        game.requireNotFinished();
        if (game.isLocked() != locked) {
            Instant now = clock.instant();
            game.setLocked(locked);
            game.touch(now);
            announceRoster(game, now, players.countActive(gameId));
        }
    }

    @Transactional
    public void kick(UUID teacherId, UUID gameId, UUID playerId) {
        Game game = lockOwn(teacherId, gameId);
        game.requireNotFinished();
        Player player = players.findActive(gameId, playerId).orElseThrow(ApiException::notFound);
        Instant now = clock.instant();
        player.kick(now);
        game.touch(now);
        publisher.toPlayer(game, now, playerId, new Kicked());
        signals.publishEvent(new PlayerKicked(playerId));
        announceRoster(game, now, players.countActive(gameId));
        engine.onPlayerLeft(game);
    }

    /** Soat chaqiradi: vaqti kelgan o'tishni bajaradi. */
    @Transactional
    public void tick(UUID gameId) {
        games.lockById(gameId).ifPresentOrElse(engine::tick,
                () -> signals.publishEvent(new DeadlineChanged(gameId, null)));
    }

    private void control(UUID teacherId, UUID gameId, Command command, Consumer<Game> action) {
        Game game = lockOwn(teacherId, gameId);
        game.expect(command.expectedStatus(), command.expectedIndex());
        action.accept(game);
    }

    private Game lockOwn(UUID teacherId, UUID gameId) {
        return games.lockByIdAndTeacherId(gameId, teacherId).orElseThrow(ApiException::notFound);
    }

    private void announceRoster(Game game, Instant now, int playerCount) {
        publisher.toGame(game, now, new Lobby(playerCount, game.isLocked()));
        signals.publishEvent(new RosterChanged(game.getId()));
    }
}
