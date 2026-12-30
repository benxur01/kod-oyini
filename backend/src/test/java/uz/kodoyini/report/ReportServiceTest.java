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
import uz.kodoyini.report.Report.PlayerRow;
import uz.kodoyini.report.Report.TaskRow;
import uz.kodoyini.submission.SubmissionStatus;

class ReportServiceTest {

    @Test
    void countsPerPlayerAndPerTask() {
        Game game = Fixtures.game();
        PlayedTask first = new PlayedTask(UUID.randomUUID(), 0, "Birinchi", T0, T0.plusSeconds(60));
        PlayedTask second = new PlayedTask(UUID.randomUUID(), 1, "Ikkinchi", T0.plusSeconds(100), T0.plusSeconds(160));
        Player ali = Fixtures.player(game.getId(), "Ali", 1500, 2);
        Player vali = Fixtures.player(game.getId(), "Vali", 0, 0);
        Player late = Fixtures.withId(new Player(game.getId(), "Zoir", "h", T0.plusSeconds(90)));
        UUID kicked = UUID.randomUUID();

        Report report = ReportService.build(game, List.of(first, second), List.of(ali, vali, late), List.of(
                new ReportRow(ali.getId(), first.id(), SubmissionStatus.CORRECT, T0.plusSeconds(20)),
                new ReportRow(ali.getId(), second.id(), SubmissionStatus.PARTIAL, T0.plusSeconds(130)),
                new ReportRow(vali.getId(), first.id(), SubmissionStatus.WRONG, T0.plusSeconds(41)),
                new ReportRow(vali.getId(), second.id(), SubmissionStatus.SKIPPED, T0.plusSeconds(101)),
                new ReportRow(kicked, first.id(), SubmissionStatus.CORRECT, T0.plusSeconds(1))));

        assertThat(report.players()).containsExactly(
                new PlayerRow(1, "Ali", 1500, 1, 1, 0, 0, 0, 0),
                new PlayerRow(2, "Vali", 0, 0, 0, 1, 1, 0, 0),
                // 1-savoldan keyin kirgan: faqat 2-savolda javobsiz.
                new PlayerRow(3, "Zoir", 0, 0, 0, 0, 0, 1, 0));
        assertThat(report.tasks()).containsExactly(
                new TaskRow(0, "Birinchi", 1, 0, 1, 0, 0, 0, 31),
                new TaskRow(1, "Ikkinchi", 0, 1, 0, 1, 1, 0, 30));
    }

    /** Baholash paytida kirgan: birinchisi 2 soniyalik imkonda javob yuborib ulgurdi, ikkinchisi yo'q. */
    @Test
    void joinedDuringGradingIsNotMissing() {
        PlayedTask task = new PlayedTask(UUID.randomUUID(), 0, "Birinchi", T0, T0.plusSeconds(60));
        Player silent = Fixtures.player(UUID.randomUUID(), "Ali", 0, 0);
        Player quick = Fixtures.withId(new Player(silent.getGameId(), "Vali", "h", T0.plusSeconds(61)));
        Player late = Fixtures.withId(new Player(silent.getGameId(), "Zoir", "h2", T0.plusSeconds(61)));

        Report report = ReportService.build(Fixtures.game(), List.of(task), List.of(silent, quick, late),
                List.of(new ReportRow(quick.getId(), task.id(), SubmissionStatus.CORRECT, T0.plusSeconds(62))));

        assertThat(report.tasks()).containsExactly(new TaskRow(0, "Birinchi", 1, 0, 0, 0, 1, 0, 62));
        assertThat(report.players()).extracting(PlayerRow::missing).containsExactly(1, 0, 0);
    }

    @Test
    void averageIsNullWithoutAnswers() {
        PlayedTask task = new PlayedTask(UUID.randomUUID(), 0, "Birinchi", T0, T0.plusSeconds(60));

        Report report = ReportService.build(Fixtures.game(), List.of(task), List.of(), List.of());

        assertThat(report.tasks().getFirst().averageSeconds()).isNull();
    }
}
