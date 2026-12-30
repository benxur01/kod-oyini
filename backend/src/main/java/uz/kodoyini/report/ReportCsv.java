package uz.kodoyini.report;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** Hisobot jadvallari Excel uchun: UTF-8 BOM, ajratgich ';'. */
final class ReportCsv {

    private static final char BOM = '\uFEFF';
    private static final String FORMULA_START = "=+-@\t\r";
    private static final List<Object> PLAYERS_HEADER = List.of("O'rin", "Taxallus", "Ball", "To'g'ri", "Qisman",
            "Xato", "O'tkazdi", "Javobsiz", "Tekshirilmagan");
    private static final List<Object> TASKS_HEADER = List.of("Savol", "Nomi", "To'g'ri", "Qisman", "Xato",
            "O'tkazdi", "Javobsiz", "Tekshirilmagan", "O'rtacha vaqt, soniya");

    private ReportCsv() {
    }

    static String players(Report report) {
        return table(PLAYERS_HEADER, report.players().stream().map(p -> List.of(p.rank(), p.nickname(), p.score(),
                p.correct(), p.partial(), p.wrong(), p.skipped(), p.missing(), p.ungraded())));
    }

    static String tasks(Report report) {
        return table(TASKS_HEADER, report.tasks().stream().map(t -> List.of(t.index() + 1, t.title(), t.correct(),
                t.partial(), t.wrong(), t.skipped(), t.missing(), t.ungraded(),
                t.averageSeconds() == null ? "" : t.averageSeconds())));
    }

    /** "hisobot-Klass-metodlari-2026-12-29.csv": lotin harf, raqam va chiziqcha. Sana: o'yin boshlangan kun (UTC). */
    static String fileName(Report report) {
        String title = Normalizer.normalize(report.quizTitle(), Normalizer.Form.NFD)
                .replaceAll("[\\p{M}'`\u2018\u2019\u02BB\u02BC]", "").replaceAll("[^A-Za-z0-9]+", "-")
                .replaceAll("^-|-$", "");
        String date = report.startedAt() == null ? "" : "-" + LocalDate.ofInstant(report.startedAt(), ZoneOffset.UTC);
        return "hisobot-" + (title.isEmpty() ? "oyin" : title) + date + ".csv";
    }

    private static String table(List<Object> header, Stream<List<Object>> rows) {
        return Stream.concat(Stream.of(header), rows).map(ReportCsv::line).collect(Collectors.joining("", BOM + "", ""));
    }

    private static String line(List<Object> cells) {
        return cells.stream().map(ReportCsv::cell).collect(Collectors.joining(";", "", "\r\n"));
    }

    /** Formula belgisi bilan boshlangan matn oldiga ' qo'yiladi, aks holda Excel uni bajaradi. */
    static String cell(Object value) {
        String text = value.toString();
        if (value instanceof String && !text.isEmpty() && FORMULA_START.indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        return text.matches("(?s).*[;\"\r\n].*") ? '"' + text.replace("\"", "\"\"") + '"' : text;
    }
}
