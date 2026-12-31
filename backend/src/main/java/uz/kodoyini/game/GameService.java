package uz.kodoyini.game;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Supplier;
import java.util.random.RandomGenerator;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import uz.kodoyini.auth.TeacherRepository;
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
import uz.kodoyini.game.GameSignals.GameDeleted;
import uz.kodoyini.game.GameSignals.PlayerKicked;
import uz.kodoyini.game.GameSignals.RosterChanged;
import uz.kodoyini.quiz.Quiz;
import uz.kodoyini.quiz.QuizRepository;
import uz.kodoyini.quiz.TaskRepository;

@Service
public class GameService {

    static final int MAX_PLAYERS = 60;
    /** Bitta o'qituvchida bir vaqtda ochiq turadigan o'yinlar. Matni: ErrorCode.TOO_MANY_GAMES. */
    static final int MAX_OPEN_GAMES = 5;
    private static final int PIN_ATTEMPTS = 20;

    private final GameRepository games;
    private final PlayerRepository players;
    private final TeacherRepository teachers;
    private final QuizRepository quizzes;
    private final TaskRepository quizTasks;
    private final GameEngine engine;
    private final GameEventPublisher publisher;
    private final ApplicationEventPublisher signals;
    private final RateLimiter limiter;
    private final JoinCodes joinCodes;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final RandomGenerator random;

    GameService(GameRepository games, PlayerRepository players, TeacherRepository teachers, QuizRepository quizzes,
            TaskRepository quizTasks, GameEngine engine, GameEventPublisher publisher,
            ApplicationEventPublisher signals, RateLimiter limiter, JoinCodes joinCodes, TransactionTemplate tx,
            Clock clock, RandomGenerator random) {
        this.games = games;
        this.players = players;
        this.teachers = teachers;
        this.quizzes = quizzes;
        this.quizTasks = quizTasks;
        this.engine = engine;
        this.publisher = publisher;
        this.signals = signals;
        this.limiter = limiter;
        this.joinCodes = joinCodes;
        this.tx = tx;
        this.clock = clock;
        this.random = random;
    }

    /** PIN band bo'lsa bazadagi unikal indeks rad etadi, har urinish alohida tranzaksiya. */
    CreatedGame create(UUID teacherId, UUID quizId, GameSettings settings) {
        limiter.onGameCreation(teacherId);
        for (int attempt = 1; ; attempt++) {
            try {
                return tx.execute(status -> create(teacherId, quizId, settings, Pins.random()));
            } catch (DataIntegrityViolationException e) {
                if (attempt == PIN_ATTEMPTS) {
                    throw e;
                }
            }
        }
    }

    private CreatedGame create(UUID teacherId, UUID quizId, GameSettings settings, String pin) {
        Quiz quiz = quizzes.findByIdAndTeacherId(quizId, teacherId).orElseThrow(ApiException::notFound);
        if (quizTasks.countByQuizId(quizId) == 0) {
            throw new ApiException(ErrorCode.QUIZ_EMPTY);
        }
        // Qulf: parallel so'rovlar chegaradan birga o'tib ketmasin.
        teachers.lockById(teacherId).orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
        if (games.countOpen(teacherId) >= MAX_OPEN_GAMES) {
            throw new ApiException(ErrorCode.TOO_MANY_GAMES);
        }
        Instant now = clock.instant();
        Game game = games.saveAndFlush(new Game(teacherId, quizId, quiz.getTitle(), pin, settings, now));
        signals.publishEvent(new DeadlineChanged(game.getId(), game.nextDeadline(now)));
        return new CreatedGame(game.getId(), game.getPin(), game.getStatus());
    }

    @Transactional(readOnly = true)
    public GamePage list(UUID teacherId, String state, UUID quizId, int page, int size) {
        Page<GameSummary> found = games.search(teacherId, quizId == null, quizId, !"finished".equals(state),
                !"open".equals(state), PageRequest.of(page, size));
        return new GamePage(found.getContent(), page, size, found.getTotalElements());
    }

    /**
     * Kirish mumkin bo'lmasa join bilan bir xil xato. Hech narsani o'zgartirmaydi, o'yin qatorini ham qulflamaydi.
     *
     * @return shu xonada taxallusni sayt beradimi
     */
    boolean checkPin(String rawPin, String code, String ip) {
        String pin = Pins.normalize(rawPin);
        Supplier<Joinable> check = () -> requireJoinable(games.findOpenByPin(pin));
        if (isInvited(pin, code)) {
            return check.get().game().getSettings().giveNicknames();
        }
        Joinable room = withPin(ip, check);
        limiter.onRightPin(ip);
        return room.game().getSettings().giveNicknames();
    }

    JoinResponse join(JoinRequest request, String ip) {
        String token = Tokens.random();
        String pin = Pins.normalize(request.pin());
        if (isInvited(pin, request.code())) {
            String typed = typedNickname(request);
            // Bu yo'lda urinishlar sanalmaydi, shuning uchun kira olmaydigan so'rov o'yin qatorini qulflamaydi ham.
            Game game = requireJoinable(games.findOpenByPin(pin)).game();
            if (!game.getSettings().giveNicknames()) {
                requireFree(game, typed);
            }
            return tx.execute(status -> join(pin, typed, token));
        }
        JoinResponse joined = withPin(ip, () -> join(pin, typedNickname(request), token));
        limiter.onRightPin(ip);
        return joined;
    }

    /** @return o'quvchi yozgan taxallus, yozmagan bo'lsa null: uni sayt beradigan xonada so'rov taxallussiz keladi */
    private static String typedNickname(JoinRequest request) {
        return request.nickname() == null ? null : Nicknames.normalize(request.nickname());
    }

    /** QR kod skaner qilingan. Kod noto'g'ri yoki eskirgan bo'lsa, PIN qo'lda yozilgandek davom etadi va sanaladi. */
    private boolean isInvited(String pin, String code) {
        return code != null && games.findOpenByPin(pin).filter(g -> joinCodes.matches(g.getId(), code)).isPresent();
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

    private JoinResponse join(String pin, String typed, String token) {
        Joinable room = requireJoinable(games.lockOpenByPin(pin));
        Game game = room.game();
        String nickname = nicknameFor(game, typed);
        Instant now = clock.instant();
        Player player = players.save(new Player(game.getId(), nickname, Tokens.hash(token), now));
        game.touch(now);
        announceRoster(game, now, room.playerCount() + 1);
        return new JoinResponse(game.getId(), player.getId(), nickname, token);
    }

    /** Sozlama qulf ostida o'qiladi. Taxallusni sayt berayotgan bo'lsa, yozilgani e'tiborga olinmaydi. */
    private String nicknameFor(Game game, String typed) {
        if (game.getSettings().giveNicknames()) {
            return Nicknames.pick(players.findNicknames(game.getId()), random);
        }
        requireFree(game, typed);
        return typed;
    }

    /** Yozilmagan taxallus ham shu yerda rad etiladi. */
    private void requireFree(Game game, String nickname) {
        if (nickname == null) {
            throw ApiException.validation("nickname", "Taxallus yozing.");
        }
        if (players.isNicknameTaken(game.getId(), nickname)) {
            throw ApiException.field(ErrorCode.NICKNAME_TAKEN, "nickname");
        }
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
    public void changeSettings(UUID teacherId, UUID gameId, GameSettings settings) {
        engine.changeSettings(lockOwn(teacherId, gameId), settings);
    }

    @Transactional
    public void kick(UUID teacherId, UUID gameId, UUID playerId) {
        Game game = lockOwn(teacherId, gameId);
        game.requireNotFinished();
        remove(game, List.of(players.findActive(gameId, playerId).orElseThrow(ApiException::notFound)));
    }

    /** Bir nechtasi birdan. Allaqachon chiqarilgan yoki begona id e'tiborga olinmaydi: ro'yxat eskirgan bo'lishi mumkin. */
    @Transactional
    public void kickAll(UUID teacherId, UUID gameId, Set<UUID> playerIds) {
        Game game = lockOwn(teacherId, gameId);
        game.requireNotFinished();
        List<Player> found = players.findActive(gameId).stream().filter(p -> playerIds.contains(p.getId())).toList();
        if (!found.isEmpty()) {
            remove(game, found);
        }
    }

    private void remove(Game game, List<Player> kicked) {
        Instant now = clock.instant();
        game.touch(now);
        for (Player player : kicked) {
            player.kick(now);
            publisher.toPlayer(game, now, player.getId(), new Kicked());
            signals.publishEvent(new PlayerKicked(player.getId()));
        }
        announceRoster(game, now, players.countActive(game.getId()));
        engine.onPlayerLeft(game);
    }

    /** Hisobotni o'chirish: o'yin, o'quvchilar va javoblar butunlay o'chadi (bazada CASCADE). */
    @Transactional
    public void delete(UUID teacherId, UUID gameId) {
        Game game = lockOwn(teacherId, gameId);
        if (game.getStatus() != GameStatus.FINISHED) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
        games.delete(game);
        signals.publishEvent(new GameDeleted(gameId));
    }

    /** Soat chaqiradi: vaqti kelgan o'tishni bajaradi. */
    @Transactional
    public void tick(UUID gameId) {
        games.lockById(gameId).ifPresentOrElse(engine::tick,
                () -> signals.publishEvent(new DeadlineChanged(gameId, null)));
    }

    /** Server qayta yonganda, birinchi so'rovdan oldin chaqiriladi. */
    @Transactional
    public void resume(UUID gameId) {
        games.lockById(gameId).ifPresent(game -> game.resume(clock.instant()));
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
