package uz.kodoyini.report;

import java.time.Duration;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.OptionalDouble;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.game.Game;
import uz.kodoyini.game.GameRepository;
import uz.kodoyini.game.GameTaskRepository;
import uz.kodoyini.game.PlayedTask;
import uz.kodoyini.game.Player;
import uz.kodoyini.game.PlayerRepository;
import uz.kodoyini.game.Ranking;
import uz.kodoyini.quiz.Answer;
import uz.kodoyini.report.Report.AnswerRow;
import uz.kodoyini.report.Report.PlayerAnswer;
import uz.kodoyini.report.Report.PlayerRow;
import uz.kodoyini.report.Report.TaskRow;
import uz.kodoyini.submission.SubmissionRepository;
import uz.kodoyini.submission.SubmissionStatus;

/** Hisobotga faqat natijasi chiqqan savollar va chiqarilmagan o'quvchilar kiradi. */
@Service
public class ReportService {

    private final GameRepository games;
    private final GameTaskRepository gameTasks;
    private final PlayerRepository players;
    private final SubmissionRepository submissions;

    ReportService(GameRepository games, GameTaskRepository gameTasks, PlayerRepository players,
            SubmissionRepository submissions) {
        this.games = games;
        this.gameTasks = gameTasks;
        this.players = players;
        this.submissions = submissions;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Report report(UUID gameId, UUID teacherId) {
        Game game = games.findByIdAndTeacherId(gameId, teacherId).orElseThrow(ApiException::notFound);
        return build(game, gameTasks.findPlayed(gameId), Ranking.order(players.findActive(gameId)),
                submissions.findReportRows(gameId));
    }

    static Report build(Game game, List<PlayedTask> tasks, List<Player> ordered, List<ReportRow> allRows) {
        Map<UUID, PlayedTask> taskById = tasks.stream().collect(Collectors.toMap(PlayedTask::id, t -> t));
        Map<UUID, Player> playerById = ordered.stream().collect(Collectors.toMap(Player::getId, p -> p));
        List<ReportRow> rows = allRows.stream()
                .filter(r -> taskById.containsKey(r.gameTaskId()) && playerById.containsKey(r.playerId())).toList();
        Map<UUID, List<ReportRow>> byPlayer = rows.stream().collect(Collectors.groupingBy(ReportRow::playerId));
        Map<UUID, List<ReportRow>> byTask = rows.stream().collect(Collectors.groupingBy(ReportRow::gameTaskId));

        List<PlayerRow> playerRows = IntStream.range(0, ordered.size()).mapToObj(i -> {
            Player p = ordered.get(i);
            List<ReportRow> own = byPlayer.getOrDefault(p.getId(), List.of());
            List<PlayerAnswer> answers = answersOf(p, tasks, own);
            Counts c = Counts.of(own, answers.stream().filter(a -> a.status().equals(PlayerAnswer.MISSING)).count());
            return new PlayerRow(i + 1, p.getNickname(), p.getScore(), c.of(SubmissionStatus.CORRECT),
                    c.of(SubmissionStatus.PARTIAL), c.of(SubmissionStatus.WRONG), c.of(SubmissionStatus.SKIPPED),
                    c.missing(), c.of(SubmissionStatus.UNGRADED), answers);
        }).toList();

        List<TaskRow> taskRows = tasks.stream().map(t -> {
            List<ReportRow> own = byTask.getOrDefault(t.id(), List.of());
            Set<UUID> answered = own.stream().map(ReportRow::playerId).collect(Collectors.toSet());
            Counts c = Counts.of(own, ordered.stream()
                    .filter(p -> p.wasPresentAt(t.closedAt()) && !answered.contains(p.getId())).count());
            return new TaskRow(t.position(), t.title(), c.of(SubmissionStatus.CORRECT), c.of(SubmissionStatus.PARTIAL),
                    c.of(SubmissionStatus.WRONG), c.of(SubmissionStatus.SKIPPED), c.missing(),
                    c.of(SubmissionStatus.UNGRADED), averageSeconds(t, own), t.type(), answerRows(t, own), t.points(),
                    t.id(), t.type().isChoice() ? t.statement() : t.title());
        }).toList();

        return new Report(game.getId(), game.getQuizTitle(), game.getStartedAt(), game.getFinishedAt(), playerRows,
                taskRows, durationSeconds(game, tasks), game.getQuizId(), game.getSettings());
    }

    /** Yakunlash tugmasi soatlab keyin bosilishi mumkin, shuning uchun oxirgi savol yopilgan vaqt olinadi. */
    private static Integer durationSeconds(Game game, List<PlayedTask> tasks) {
        return game.getStartedAt() == null || tasks.isEmpty() ? null
                : (int) Duration.between(game.getStartedAt(), tasks.getLast().closedAt()).toSeconds();
    }

    /** Savol yopilganda o'yinda bo'lmagan va javob ham yubormagan savollar tushib qoladi. */
    private static List<PlayerAnswer> answersOf(Player player, List<PlayedTask> tasks, List<ReportRow> own) {
        Map<UUID, ReportRow> byTask = own.stream().collect(Collectors.toMap(ReportRow::gameTaskId, r -> r));
        return tasks.stream().filter(t -> byTask.containsKey(t.id()) || player.wasPresentAt(t.closedAt())).map(t -> {
            ReportRow row = byTask.get(t.id());
            return row == null ? new PlayerAnswer(t.position(), PlayerAnswer.MISSING, null, 0)
                    : new PlayerAnswer(t.position(), row.status().name(), row.answer(), row.points());
        }).toList();
    }

    private record Counts(Map<SubmissionStatus, Long> byStatus, int missing) {

        static Counts of(List<ReportRow> rows, long missing) {
            return new Counts(rows.stream().collect(Collectors.groupingBy(ReportRow::status,
                    () -> new EnumMap<>(SubmissionStatus.class), Collectors.counting())),
                    (int) missing);
        }

        int of(SubmissionStatus status) {
            return byStatus.getOrDefault(status, 0L).intValue();
        }
    }

    private static List<AnswerRow> answerRows(PlayedTask task, List<ReportRow> rows) {
        return !task.type().isChoice() ? null : IntStream.range(0, task.answers().size()).mapToObj(i -> {
            Answer answer = task.answers().get(i);
            int count = (int) rows.stream().filter(r -> r.answer() != null && r.answer() == i).count();
            return new AnswerRow(answer.text(), answer.correct(), count);
        }).toList();
    }

    private static Integer averageSeconds(PlayedTask task, List<ReportRow> rows) {
        OptionalDouble average = rows.stream()
                .filter(r -> r.status() != SubmissionStatus.SKIPPED)
                .mapToLong(r -> Math.max(0, Duration.between(task.openedAt(), r.receivedAt()).toMillis()))
                .average();
        return average.isEmpty() ? null : (int) Math.round(average.getAsDouble() / 1000);
    }
}
