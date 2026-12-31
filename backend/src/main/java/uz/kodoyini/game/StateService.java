package uz.kodoyini.game;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.AppProperties;
import uz.kodoyini.game.GameDtos.HostPlayer;
import uz.kodoyini.game.GameDtos.HostState;
import uz.kodoyini.game.GameDtos.PlayerState;
import uz.kodoyini.game.GameDtos.StateResponse;
import uz.kodoyini.game.GameEvent.HostReveal;
import uz.kodoyini.quiz.TaskRepository;
import uz.kodoyini.quiz.TaskType;
import uz.kodoyini.submission.Progress;
import uz.kodoyini.submission.SubmissionRepository;

/**
 * GET /state: qayta ulangan mijoz ekranni shundan tiklaydi. REPEATABLE_READ: holat, ballar va seq bitta paytga
 * tegishli bo'ladi, o'qish orasida savol almashib qolsa ham.
 */
@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class StateService {

    private final GameRepository games;
    private final GameTaskRepository gameTasks;
    private final PlayerRepository players;
    private final SubmissionRepository submissions;
    private final TaskRepository quizTasks;
    private final JoinCodes joinCodes;
    private final String joinAddress;
    private final Clock clock;

    StateService(GameRepository games, GameTaskRepository gameTasks, PlayerRepository players,
            SubmissionRepository submissions, TaskRepository quizTasks, JoinCodes joinCodes, AppProperties properties,
            Clock clock) {
        this.games = games;
        this.gameTasks = gameTasks;
        this.players = players;
        this.submissions = submissions;
        this.quizTasks = quizTasks;
        this.joinCodes = joinCodes;
        this.joinAddress = properties.publicUrl().isEmpty() ? null : properties.publicUrl();
        this.clock = clock;
    }

    public StateResponse forPlayer(UUID gameId, PlayerPrincipal principal) {
        if (!principal.gameId().equals(gameId)) {
            throw ApiException.notFound();
        }
        Game game = games.findById(gameId).orElseThrow(ApiException::notFound);
        GameTask task = currentTask(game);
        List<Player> active = players.findActive(gameId);
        Player player = active.stream().filter(p -> p.getId().equals(principal.playerId())).findFirst()
                .orElseThrow(ApiException::notFound);
        boolean submitted = task != null
                && submissions.existsByGameIdAndPlayerIdAndGameTaskId(gameId, player.getId(), task.getId());
        PlayerState me = new PlayerState(player.getId(), player.getNickname(), player.getScore(), player.getStreak(),
                submitted, resultOf(game, task, active, player));
        return state(game, task, me, null, hasCode(game));
    }

    /**
     * @param flags        Redis dan oldindan o'qilgan: tranzaksiya ichida tarmoq kutilmaydi
     * @param judgeWorking bu ham
     */
    public StateResponse forTeacher(UUID gameId, UUID teacherId, Presence.Flags flags, boolean judgeWorking) {
        Game game = games.findByIdAndTeacherId(gameId, teacherId).orElseThrow(ApiException::notFound);
        GameTask task = currentTask(game);
        List<Player> active = players.findActive(gameId);
        Progress progress = task == null ? new Progress(active.size(), 0, 0)
                : submissions.progress(gameId, task.getId());
        HostReveal reveal = game.getStatus() != GameStatus.REVEAL ? null
                : results(task, active).hostReveal();
        GameEvent.ForGame scoreboard = switch (game.getStatus()) {
            case SCOREBOARD -> results(task, active).scoreboard();
            case PODIUM, FINISHED -> game.getStartedAt() == null ? null : RoundResults.podium(active);
            default -> null;
        };
        List<HostPlayer> hostPlayers = active.stream()
                .map(p -> new HostPlayer(p.getId(), p.getNickname(), flags.isReady(p.getId()),
                        flags.isConnected(p.getId()), p.getScore()))
                .toList();
        String joinCode = game.getStatus() == GameStatus.FINISHED ? null : joinCodes.of(gameId);
        boolean hasCode = hasCode(game);
        return state(game, task, null, new HostState(hostPlayers, progress.submitted(), progress.graded(), reveal,
                scoreboard, joinCode, joinAddress, judgeWorking || !hasCode, game.getSettings(), game.getAutoplayAt(),
                game.getQuizId()), hasCode);
    }

    private GameEvent.ForPlayer resultOf(Game game, GameTask task, List<Player> active, Player player) {
        return switch (game.getStatus()) {
            case REVEAL, SCOREBOARD -> results(task, active).resultOf(player);
            case PODIUM, FINISHED -> game.getStartedAt() == null ? null
                    : RoundResults.podiumOf(Ranking.order(active), player);
            default -> null;
        };
    }

    private StateResponse state(Game game, GameTask task, PlayerState me, HostState host, boolean hasCode) {
        GameStatus status = game.getStatus();
        int total = status == GameStatus.LOBBY && game.getQuizId() != null
                ? quizTasks.countByQuizId(game.getQuizId()) : game.getTaskCount();
        Instant startsAt = switch (status) {
            case COUNTDOWN -> game.getCountdownEndsAt();
            case QUESTION, GRADING -> task.getOpenedAt();
            default -> null;
        };
        PublicTask full = switch (status) {
            case COUNTDOWN -> PublicTask.intro(task);
            case QUESTION, GRADING, REVEAL -> PublicTask.of(task);
            default -> null;
        };
        // Matn yashirilgan xonada o'quvchi uni natija ochilgandagina oladi, proyektor esa doim.
        PublicTask publicTask = full == null || host != null || status == GameStatus.REVEAL ? full
                : full.forPlayers(game.getSettings());
        return new StateResponse(game.getId(), game.getQuizTitle(), game.getPin(), status, game.getCurrentIndex(),
                total, game.isLocked(), clock.instant(), startsAt, game.getEndsAt(), publicTask, game.getSeq(),
                hasCode, me, host);
    }

    /** O'yinda kod savoli bormi. LOBBY da savollar hali ko'chirilmagan, quizning o'zidan qaraladi. */
    private boolean hasCode(Game game) {
        if (game.getStatus() != GameStatus.LOBBY) {
            return gameTasks.hasType(game.getId(), TaskType.CODE);
        }
        return game.getQuizId() != null && quizTasks.hasType(game.getQuizId(), TaskType.CODE);
    }

    private RoundResults results(GameTask task, List<Player> active) {
        return new RoundResults(task, active, submissions.findByGameTaskId(task.getId()));
    }

    /** Boshlanmagan o'yinda null. */
    private GameTask currentTask(Game game) {
        return game.getCurrentIndex() < 0 ? null
                : gameTasks.findByGameIdAndPosition(game.getId(), game.getCurrentIndex()).orElseThrow();
    }
}
