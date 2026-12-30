package uz.kodoyini.report;

import static org.assertj.core.api.Assertions.assertThat;
import static uz.kodoyini.game.Fixtures.T0;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import uz.kodoyini.report.Report.PlayerRow;
import uz.kodoyini.report.Report.TaskRow;

class ReportCsvTest {

    private static String csv(String nickname) {
        PlayerRow row = new PlayerRow(1, nickname, 9310, 9, 1, 0, 0, 0, 0);
        return ReportCsv.players(new Report(UUID.randomUUID(), "Klass", null, null, List.of(row), List.of()));
    }

    @Test
    void startsWithBomAndUsesSemicolon() {
        assertThat(csv("Madina")).isEqualTo(
                "\uFEFFO'rin;Taxallus;Ball;To'g'ri;Qisman;Xato;O'tkazdi;Javobsiz;Tekshirilmagan\r\n"
                        + "1;Madina;9310;9;1;0;0;0;0\r\n");
    }

    @Test
    void tasksTable() {
        TaskRow answered = new TaskRow(0, "Bank; hisobi", 3, 1, 0, 0, 1, 0, 48);
        TaskRow silent = new TaskRow(1, "=1+1", 0, 0, 0, 0, 5, 0, null);

        assertThat(ReportCsv.tasks(new Report(UUID.randomUUID(), "Klass", null, null, List.of(), List.of(answered, silent))))
                .isEqualTo("\uFEFFSavol;Nomi;To'g'ri;Qisman;Xato;O'tkazdi;Javobsiz;Tekshirilmagan;O'rtacha vaqt, soniya\r\n"
                        + "1;\"Bank; hisobi\";3;1;0;0;1;0;48\r\n2;'=1+1;0;0;0;0;5;0;\r\n");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', quoteCharacter = '"', value = {
            "Klass metodlari|hisobot-Klass-metodlari-2026-12-29.csv", "O'yin №1: G‘alaba!|hisobot-Oyin-1-Galaba-2026-12-29.csv",
            "Café / ..\\x|hisobot-Cafe-x-2026-12-29.csv", "Синф|hisobot-oyin-2026-12-29.csv",
            "a\";b|hisobot-a-b-2026-12-29.csv"})
    void fileNameHasOnlySafeCharacters(String title, String expected) {
        Report report = new Report(UUID.randomUUID(), title, T0, null, List.of(), List.of());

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
