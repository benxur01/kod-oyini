package uz.kodoyini.quiz;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Savol matni, javoblari va testlari. Quiz savolida ham, uning o'yindagi nusxasida ham bir xil.
 *
 * @param title     CODE da savol nomi, qolganlarida savol matnidan yasaladi: ro'yxat va hisobot uchun
 * @param statement CODE da shart, qolganlarida savolning o'zi
 * @param codeBlock test savolida ko'rsatiladigan kod, bo'lmasa bo'sh
 */
@Embeddable
public record TaskContent(
        @Enumerated(EnumType.STRING) TaskType type,
        @Enumerated(EnumType.STRING) PointsMode points,
        String title,
        String statement,
        String codeBlock,
        @JdbcTypeCode(SqlTypes.JSON) List<Answer> answers,
        String starterCode,
        String sampleCheck,
        String sampleOutput,
        @JdbcTypeCode(SqlTypes.JSON) List<HiddenTest> hiddenTests,
        String solution,
        @Column(name = "time_limit") int timeLimitSeconds) {

    static final int MAX_TITLE = 80;
    private static final String TRUE = "To'g'ri";
    private static final String FALSE = "Noto'g'ri";

    public static TaskContent code(String title, String statement, String starterCode, String sampleCheck,
            String sampleOutput, List<HiddenTest> hiddenTests, String solution, PointsMode points,
            int timeLimitSeconds) {
        return new TaskContent(TaskType.CODE, points, title, statement, "", List.of(), starterCode, sampleCheck,
                sampleOutput, hiddenTests, solution, timeLimitSeconds);
    }

    public static TaskContent quiz(String question, String codeBlock, List<Answer> answers, PointsMode points,
            int timeLimitSeconds) {
        return choice(TaskType.QUIZ, question, codeBlock, answers, points, timeLimitSeconds);
    }

    public static TaskContent trueFalse(String question, String codeBlock, boolean answer, PointsMode points,
            int timeLimitSeconds) {
        return choice(TaskType.TRUE_FALSE, question, codeBlock,
                List.of(new Answer(TRUE, answer), new Answer(FALSE, !answer)), points, timeLimitSeconds);
    }

    private static TaskContent choice(TaskType type, String question, String codeBlock, List<Answer> answers,
            PointsMode points, int timeLimitSeconds) {
        return new TaskContent(type, points, titleOf(question), question, codeBlock, answers, "", "", "", List.of(),
                "", timeLimitSeconds);
    }

    /** Shu savol, javoblari boshqa tartibda. */
    public TaskContent withAnswers(List<Answer> ordered) {
        return new TaskContent(type, points, title, statement, codeBlock, ordered, starterCode, sampleCheck,
                sampleOutput, hiddenTests, solution, timeLimitSeconds);
    }

    /** Bir qatorda, ko'pi bilan 80 belgi. Belgi (surrogat juftlik) o'rtasidan kesilmaydi. */
    static String titleOf(String question) {
        String line = question.strip().replaceAll("\\s+", " ");
        if (line.length() <= MAX_TITLE) {
            return line;
        }
        int end = MAX_TITLE - 1;
        if (Character.isHighSurrogate(line.charAt(end - 1))) {
            end--;
        }
        return line.substring(0, end).stripTrailing() + "…";
    }

    public boolean isCorrect(int answer) {
        return answers.get(answer).correct();
    }
}
