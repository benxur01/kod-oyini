package uz.kodoyini.report;

import static org.assertj.core.api.Assertions.assertThat;
import static uz.kodoyini.game.Fixtures.T0;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import uz.kodoyini.game.GameSettings;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskType;
import uz.kodoyini.report.Report.AnswerRow;
import uz.kodoyini.report.Report.PlayerRow;
import uz.kodoyini.report.Report.TaskRow;

class ReportCsvTest {

    private static String csv(String nickname) {
        PlayerRow row = new PlayerRow(1, nickname, 9310, 9, 1, 0, 0, 0, 0, List.of());
        return ReportCsv.players(report("Klass", null, List.of(row), List.of()));
    }

    private static Report report(String title, Instant startedAt, List<PlayerRow> players, List<TaskRow> tasks) {
        return new Report(UUID.randomUUID(), title, startedAt, null, players, tasks, null, null, GameSettings.DEFAULT);
    }

    @Test
    void startsWithBomAndUsesSemicolon() {
        assertThat(csv("Madina")).isEqualTo(
                "\uFEFFO'rin;Taxallus;Ball;To'g'ri;Qisman;Xato;O'tkazdi;Javobsiz;Tekshirilmagan\r\n"
                        + "1;Madina;9310;9;1;0;0;0;0\r\n");
    }

    @Test
    void tasksTable() {
        TaskRow answered = new TaskRow(0, "Bank; hisobi", 3, 1, 0, 0, 1, 0, 48, TaskType.CODE, null,
                PointsMode.STANDARD, UUID.randomUUID(), "Bank; hisobi");
        TaskRow silent = new TaskRow(1, "=1+1", 0, 0, 0, 0, 5, 0, null, TaskType.CODE, null,
                PointsMode.STANDARD, UUID.randomUUID(), "=1+1");

        assertThat(ReportCsv.tasks(report("Klass", null, List.of(), List.of(answered, silent))))
                .isEqualTo("\uFEFFSavol;Nomi;To'g'ri;Qisman;Xato;O'tkazdi;Javobsiz;Tekshirilmagan;O'rtacha vaqt, soniya;Turi;A;B;C;D;To'g'ri javob\r\n"
                        + "1;\"Bank; hisobi\";3;1;0;0;1;0;48;Kod yozish;;;;;\r\n2;'=1+1;0;0;0;0;5;0;;Kod yozish;;;;;\r\n");
    }

    /** Test savolida har javobni tanlaganlar soni va to'g'ri javoblar. Yangi ustunlar oxirida. */
    @Test
    void choiceQuestionColumns() {
        TaskRow quiz = new TaskRow(0, "Qaysi biri?", 3, 0, 2, 0, 1, 0, 9, TaskType.QUIZ, List.of(
                new AnswerRow("=1", true, 1), new AnswerRow("b; c", false, 2), new AnswerRow("d", true, 2)),
                PointsMode.STANDARD, UUID.randomUUID(), "Qaysi biri?");
        TaskRow trueFalse = new TaskRow(1, "Shundaymi?", 1, 0, 0, 0, 0, 0, 2, TaskType.TRUE_FALSE,
                List.of(new AnswerRow("To'g'ri", true, 1), new AnswerRow("Noto'g'ri", false, 0)),
                PointsMode.STANDARD, UUID.randomUUID(), "Shundaymi?");

        String[] lines = ReportCsv.tasks(report("Klass", null, List.of(), List.of(quiz, trueFalse)))
                .split("\r\n");

        assertThat(lines[1]).isEqualTo("1;Qaysi biri?;3;0;2;0;1;0;9;Test;1;2;2;;A: =1 | C: d");
        assertThat(lines[2]).isEqualTo("2;Shundaymi?;1;0;0;0;0;0;2;To'g'ri yoki noto'g'ri;1;0;;;A: To'g'ri");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '"', value = {
            "Klass metodlari|hisobot-Klass-metodlari-2026-12-29.csv", "O'yin №1: G‘alaba!|hisobot-Oyin-1-Galaba-2026-12-29.csv",
            "Café / ..\\x|hisobot-Cafe-x-2026-12-29.csv", "Синф|hisobot-oyin-2026-12-29.csv",
            "a\";b|hisobot-a-b-2026-12-29.csv"})
    void fileNameHasOnlySafeCharacters(String title, String expected) {
        Report report = report(title, T0, List.of(), List.of());

        assertThat(ReportCsv.fileName(report)).isEqualTo(expected);
    }

    @ParameterizedTest
    @ValueSource(strings = {"=1+1", "+7", "-2", "@SUM(A1)", "\tx"})
    void formulaIsNeutralised(String nickname) {
        assertThat(ReportCsv.cell(nickname)).isEqualTo("'" + nickname);
    }

    @Test
    void specialCharactersAreQuoted() {
        assertThat(ReportCsv.cell("a;b")).isEqualTo("\"a;b\"");
        assertThat(ReportCsv.cell("a\"b")).isEqualTo("\"a\"\"b\"");
        assertThat(ReportCsv.cell("=HYPERLINK(\"x\";\"y\")")).isEqualTo("\"'=HYPERLINK(\"\"x\"\";\"\"y\"\")\"");
        assertThat(ReportCsv.cell("Ulug'bek")).isEqualTo("Ulug'bek");
    }
}
