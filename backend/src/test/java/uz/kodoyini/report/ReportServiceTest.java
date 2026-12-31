package uz.kodoyini.report;

import static org.assertj.core.api.Assertions.assertThat;
import static uz.kodoyini.game.Fixtures.T0;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import uz.kodoyini.game.Fixtures;
import uz.kodoyini.game.Game;
import uz.kodoyini.game.PlayedTask;
import uz.kodoyini.game.Player;
import uz.kodoyini.quiz.Answer;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskType;
import uz.kodoyini.report.Report.AnswerRow;
import uz.kodoyini.report.Report.PlayerAnswer;
import uz.kodoyini.report.Report.PlayerRow;
import uz.kodoyini.report.Report.TaskRow;
import uz.kodoyini.submission.SubmissionStatus;

class ReportServiceTest {

    @Test
    void countsPerPlayerAndPerTask() {
        Game game = Fixtures.game();
        PlayedTask first = new PlayedTask(UUID.randomUUID(), 0, TaskType.CODE, PointsMode.STANDARD, "Birinchi", "To\'liq matn", List.of(), T0, T0.plusSeconds(60));
        PlayedTask second = new PlayedTask(UUID.randomUUID(), 1, TaskType.CODE, PointsMode.STANDARD, "Ikkinchi", "To\'liq matn", List.of(), T0.plusSeconds(100), T0.plusSeconds(160));
        Player ali = Fixtures.player(game.getId(), "Ali", 1500, 2);
        Player vali = Fixtures.player(game.getId(), "Vali", 0, 0);
        Player late = Fixtures.withId(new Player(game.getId(), "Zoir", "h", T0.plusSeconds(90)));
        UUID kicked = UUID.randomUUID();

        Report report = ReportService.build(game, List.of(first, second), List.of(ali, vali, late), List.of(
                new ReportRow(ali.getId(), first.id(), null, SubmissionStatus.CORRECT, 100, T0.plusSeconds(20)),
                new ReportRow(ali.getId(), second.id(), null, SubmissionStatus.PARTIAL, 100, T0.plusSeconds(130)),
                new ReportRow(vali.getId(), first.id(), null, SubmissionStatus.WRONG, 100, T0.plusSeconds(41)),
                new ReportRow(vali.getId(), second.id(), null, SubmissionStatus.SKIPPED, 100, T0.plusSeconds(101)),
                new ReportRow(kicked, first.id(), null, SubmissionStatus.CORRECT, 100, T0.plusSeconds(1))));

        assertThat(report.players()).containsExactly(
                new PlayerRow(1, "Ali", 1500, 1, 1, 0, 0, 0, 0, List.of(
                        new PlayerAnswer(0, "CORRECT", null, 100), new PlayerAnswer(1, "PARTIAL", null, 100))),
                new PlayerRow(2, "Vali", 0, 0, 0, 1, 1, 0, 0, List.of(
                        new PlayerAnswer(0, "WRONG", null, 100), new PlayerAnswer(1, "SKIPPED", null, 100))),
                // 1-savoldan keyin kirgan: faqat 2-savolda javobsiz.
                new PlayerRow(3, "Zoir", 0, 0, 0, 0, 0, 1, 0, List.of(new PlayerAnswer(1, "MISSING", null, 0))));
        assertThat(report.tasks()).containsExactly(
                new TaskRow(0, "Birinchi", 1, 0, 1, 0, 0, 0, 31, TaskType.CODE, null, PointsMode.STANDARD,
                        first.id(), "Birinchi"),
                new TaskRow(1, "Ikkinchi", 0, 1, 0, 1, 1, 0, 30, TaskType.CODE, null, PointsMode.STANDARD,
                        second.id(), "Ikkinchi"));
    }

    /** Baholash paytida kirgan: birinchisi 2 soniyalik imkonda javob yuborib ulgurdi, ikkinchisi yo'q. */
    @Test
    void joinedDuringGradingIsNotMissing() {
        PlayedTask task = new PlayedTask(UUID.randomUUID(), 0, TaskType.CODE, PointsMode.STANDARD, "Birinchi", "To\'liq matn", List.of(), T0, T0.plusSeconds(60));
        Player silent = Fixtures.player(UUID.randomUUID(), "Ali", 0, 0);
        Player quick = Fixtures.withId(new Player(silent.getGameId(), "Vali", "h", T0.plusSeconds(61)));
        Player late = Fixtures.withId(new Player(silent.getGameId(), "Zoir", "h2", T0.plusSeconds(61)));

        Report report = ReportService.build(Fixtures.game(), List.of(task), List.of(silent, quick, late),
                List.of(new ReportRow(quick.getId(), task.id(), null, SubmissionStatus.CORRECT, 100, T0.plusSeconds(62))));

        assertThat(report.tasks()).containsExactly(new TaskRow(0, "Birinchi", 1, 0, 0, 0, 1, 0, 62, TaskType.CODE, null,
                PointsMode.STANDARD, task.id(), "Birinchi"));
        assertThat(report.players()).extracting(PlayerRow::missing).containsExactly(1, 0, 0);
    }

    @Test
    void choiceQuestionCountsEveryAnswer() {
        PlayedTask task = new PlayedTask(UUID.randomUUID(), 0, TaskType.QUIZ, PointsMode.STANDARD, "Qaysi biri?", "To\'liq matn",
                List.of(new Answer("a", false), new Answer("b", true), new Answer("d", false)), T0, T0.plusSeconds(20));
        Player ali = Fixtures.player(UUID.randomUUID(), "Ali", 900, 1);
        Player vali = Fixtures.player(ali.getGameId(), "Vali", 800, 1);
        Player soli = Fixtures.player(ali.getGameId(), "Soli", 0, 0);
        Player jim = Fixtures.player(ali.getGameId(), "Jim", 0, 0);

        Report report = ReportService.build(Fixtures.game(), List.of(task), List.of(ali, vali, soli, jim), List.of(
                new ReportRow(ali.getId(), task.id(), 1, SubmissionStatus.CORRECT, 100, T0.plusSeconds(2)),
                new ReportRow(vali.getId(), task.id(), 1, SubmissionStatus.CORRECT, 100, T0.plusSeconds(4)),
                new ReportRow(soli.getId(), task.id(), 0, SubmissionStatus.WRONG, 100, T0.plusSeconds(6)),
                new ReportRow(UUID.randomUUID(), task.id(), 2, SubmissionStatus.WRONG, 100, T0.plusSeconds(6))));

        assertThat(report.tasks()).containsExactly(new TaskRow(0, "Qaysi biri?", 2, 0, 1, 0, 1, 0, 4, TaskType.QUIZ,
                List.of(new AnswerRow("a", false, 1), new AnswerRow("b", true, 2), new AnswerRow("d", false, 0)),
                PointsMode.STANDARD, task.id(), "To'liq matn"));
        assertThat(report.players().getFirst().answers()).containsExactly(new PlayerAnswer(0, "CORRECT", 1, 100));
        assertThat(report.durationSeconds()).isNull();
    }

    @Test
    void averageIsNullWithoutAnswers() {
        PlayedTask task = new PlayedTask(UUID.randomUUID(), 0, TaskType.CODE, PointsMode.STANDARD, "Birinchi", "To\'liq matn", List.of(), T0, T0.plusSeconds(60));

        Report report = ReportService.build(Fixtures.game(), List.of(task), List.of(), List.of());

        assertThat(report.tasks().getFirst().averageSeconds()).isNull();
    }
}
