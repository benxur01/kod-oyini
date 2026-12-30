package uz.kodoyini.game;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.game.GameEvent.Countdown;
import uz.kodoyini.game.GameEvent.Finished;
import uz.kodoyini.game.GameEvent.Grading;
import uz.kodoyini.game.GameEvent.HostGrading;
import uz.kodoyini.game.GameEvent.HostReveal;
import uz.kodoyini.game.GameEvent.PlayerResult;
import uz.kodoyini.game.GameEvent.Question;
import uz.kodoyini.game.GameEvent.Reveal;
import uz.kodoyini.game.GameSignals.DeadlineChanged;
import uz.kodoyini.quiz.Task;
import uz.kodoyini.quiz.TaskRepository;
import uz.kodoyini.submission.Progress;
import uz.kodoyini.submission.Scoring;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionRepository;

/**
 * O'yin holatini o'zgartiradigan yagona joy. Hamma metodlar o'yin qatori qulflangan tranzaksiya ichida chaqiriladi
 * (MANDATORY), shuning uchun tugma, soat va oxirgi javob bir vaqtda kelsa ham bosqich bir marta almashadi.
 */
@Component
@Transactional(propagation = Propagation.MANDATORY)
public class GameEngine {

    private final GameTaskRepository gameTasks;
    private final TaskRepository quizTasks;
    private final PlayerRepository players;
    private final SubmissionRepository submissions;
    private final GameEventPublisher publisher;
    private final ApplicationEventPublisher signals;
    private final Clock clock;

    GameEngine(GameTaskRepository gameTasks, TaskRepository quizTasks, PlayerRepository players,
            SubmissionRepository submissions, GameEventPublisher publisher, ApplicationEventPublisher signals,
            Clock clock) {
        this.gameTasks = gameTasks;
        this.quizTasks = quizTasks;
        this.players = players;
        this.submissions = submissions;
        this.publisher = publisher;
        this.signals = signals;
        this.clock = clock;
    }

    void start(Game game) {
        if (game.getStatus() != GameStatus.LOBBY) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
        List<Task> source = game.getQuizId() == null ? List.of()
                : quizTasks.findByQuizIdOrderByPosition(game.getQuizId());
        if (source.isEmpty()) {
            throw new ApiException(ErrorCode.QUIZ_EMPTY);
        }
        List<GameTask> copies = new ArrayList<>();
        for (Task task : source) {
            copies.add(new GameTask(game.getId(), copies.size(), task.getContent()));
        }
        gameTasks.saveAllAndFlush(copies);
        Instant now = clock.instant();
        game.start(copies.size(), now);
        announceCountdown(game, now);
    }

    void next(Game game) {
        Instant now = clock.instant();
        game.next(now);
        switch (game.getStatus()) {
            case SCOREBOARD -> publisher.toGame(game, now, currentResults(game).scoreboard());
            case COUNTDOWN -> announceCountdown(game, now);
            case PODIUM -> announcePodium(game, now);
            default -> throw new IllegalStateException("next: " + game.getStatus());
        }
        reschedule(game, now);
    }

    void stop(Game game) {
        if (game.getStatus() != GameStatus.QUESTION) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
        Instant now = clock.instant();
        closeQuestion(game, now);
        reschedule(game, now);
    }

    void end(Game game) {
        Instant now = clock.instant();
        switch (game.getStatus()) {
            case LOBBY, PODIUM -> finish(game, Finished.Reason.ENDED, now);
            case FINISHED -> throw new ApiException(ErrorCode.GAME_OVER);
            default -> {
                settleIfAnswering(game, now);
                game.toPodium(now);
                announcePodium(game, now);
            }
        }
        reschedule(game, now);
    }

    /** Yangi javob: hamma yuborgan bo'lsa vaqtni kutmaydi. */
    public void onSubmission(Game game) {
        Instant now = clock.instant();
        game.touch(now);
        closeIfComplete(game, now);
    }

    public void onGraded(Game game) {
        if (game.getStatus() == GameStatus.GRADING) {
            Instant now = clock.instant();
            Progress progress = progress(game);
            announceGrading(game, progress, now);
            if (revealIfReady(game, progress, now)) {
                reschedule(game, now);
            }
        }
    }

    /** Chiqarilgan o'quvchi oxirgi kutilayotgan bo'lishi mumkin. */
    void onPlayerLeft(Game game) {
        closeIfComplete(game, clock.instant());
    }

    /** Vaqti kelgan o'tishni bajaradi. Erta yoki takror chaqirilsa hech narsa o'zgarmaydi. */
    void tick(Game game) {
        Instant now = clock.instant();
        if (game.isDue(now)) {
            if (game.isIdle(now)) {
                settleIfAnswering(game, now);
                finish(game, Finished.Reason.IDLE, now);
            } else {
                switch (game.getStatus()) {
                    case COUNTDOWN -> openQuestion(game, now);
                    case QUESTION -> closeQuestion(game, now);
                    case GRADING -> {
                        Progress progress = progress(game);
                        if (!revealIfReady(game, progress, now) && game.isGradingDelayed(now)) {
                            announceGrading(game, progress, now);
                        }
                    }
                    default -> {
                    }
                }
            }
        }
        reschedule(game, now);
    }

    private void closeIfComplete(Game game, Instant now) {
        if (!game.getStatus().isAnswering()) {
            return;
        }
        Progress progress = progress(game);
        if (game.getStatus() == GameStatus.QUESTION && progress.allSubmitted()) {
            closeQuestion(game, now);
            reschedule(game, now);
        } else if (game.getStatus() == GameStatus.GRADING && revealIfReady(game, progress, now)) {
            reschedule(game, now);
        }
    }

    private void openQuestion(Game game, Instant now) {
        GameTask task = currentTask(game);
        task.open(now);
        game.openQuestion(task.getContent().timeLimitSeconds(), now);
        publisher.toGame(game, now, new Question(game.getCurrentIndex(), game.getTaskCount(), now, game.getEndsAt(),
                PublicTask.of(task)));
    }

    private void closeQuestion(Game game, Instant now) {
        game.closeQuestion(now);
        currentTask(game).close(now);
        publisher.toGame(game, now, new Grading(game.getCurrentIndex()));
        Progress progress = progress(game);
        announceGrading(game, progress, now);
        revealIfReady(game, progress, now);
    }

    private boolean revealIfReady(Game game, Progress progress, Instant now) {
        boolean noMoreAnswers = progress.allSubmitted() || !now.isBefore(game.acceptUntil());
        if (!(noMoreAnswers && progress.allGraded()) && !game.isGradingTimedOut(now)) {
            return false;
        }
        RoundResults results = settle(game, now);
        game.reveal(now);
        Reveal reveal = results.reveal();
        publisher.toGame(game, now, reveal);
        publisher.toHost(game, now, HostReveal.of(reveal, currentTask(game).getContent().solution()));
        for (Player player : players.findActive(game.getId())) {
            PlayerResult result = results.resultOf(player);
            // Baholash paytida kirgan o'quvchida bu savol natijasi yo'q, u keyingisini kutadi.
            if (result != null) {
                publisher.toPlayer(game, now, player.getId(), result);
            }
        }
        return true;
    }

    private void settleIfAnswering(Game game, Instant now) {
        if (game.getStatus().isAnswering()) {
            settle(game, now);
        }
    }

    /** Ballarni qo'shadi. Har savolda bir marta: chaqiruvchi shu tranzaksiyada QUESTION/GRADING dan chiqaradi. */
    private RoundResults settle(Game game, Instant now) {
        GameTask task = currentTask(game);
        List<Player> active = players.findActive(game.getId());
        List<Submission> answers = submissions.findByGameTaskId(task.getId());
        Map<UUID, Submission> byPlayer = new HashMap<>();
        for (Submission answer : answers) {
            answer.giveUp();
            byPlayer.put(answer.getPlayerId(), answer);
        }
        Duration limit = Duration.ofSeconds(task.getContent().timeLimitSeconds());
        Instant endsAt = task.getOpenedAt().plus(limit);
        for (Player player : active) {
            Submission answer = byPlayer.get(player.getId());
            Scoring.Score score = answer == null
                    ? Scoring.score(null, 0, 0, Duration.ZERO, limit, player.getStreak())
                    : Scoring.score(answer.getStatus(), answer.getPassed(), answer.getTotal(),
                            Duration.between(answer.getReceivedAt(), endsAt), limit, player.getStreak());
            player.addResult(score.points(), score.streak());
            if (answer != null) {
                answer.award(score.points());
            }
        }
        task.reveal(now);
        return new RoundResults(task, active, answers);
    }

    private void finish(Game game, Finished.Reason reason, Instant now) {
        game.finish(now);
        publisher.toGame(game, now, new Finished(reason));
    }

    private void announceCountdown(Game game, Instant now) {
        publisher.toGame(game, now, new Countdown(game.getCurrentIndex(), game.getTaskCount(),
                currentTask(game).getContent().title(), game.getCountdownEndsAt()));
        reschedule(game, now);
    }

    private void announceGrading(Game game, Progress progress, Instant now) {
        publisher.toHost(game, now,
                new HostGrading(progress.graded(), progress.submitted(), game.isGradingDelayed(now)));
    }

    private void announcePodium(Game game, Instant now) {
        List<Player> ordered = Ranking.order(players.findActive(game.getId()));
        publisher.toGame(game, now, RoundResults.podium(ordered));
        ordered.forEach(p -> publisher.toPlayer(game, now, p.getId(), RoundResults.podiumOf(ordered, p)));
    }

    private RoundResults currentResults(Game game) {
        GameTask task = currentTask(game);
        return new RoundResults(task, players.findActive(game.getId()), submissions.findByGameTaskId(task.getId()));
    }

    private Progress progress(Game game) {
        return submissions.progress(game.getId(), currentTask(game).getId());
    }

    private GameTask currentTask(Game game) {
        return gameTasks.findByGameIdAndPosition(game.getId(), game.getCurrentIndex()).orElseThrow();
    }

    private void reschedule(Game game, Instant now) {
        signals.publishEvent(new DeadlineChanged(game.getId(), game.nextDeadline(now)));
    }
}
