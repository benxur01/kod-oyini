package uz.kodoyini.game;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.quiz.Answer;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.quiz.TaskType;

/**
 * Savolning o'quvchiga ko'rinadigan qismi. Yashirin testlar, yechim va qaysi javob to'g'riligi bu yerda bo'lmasligi
 * shart: javoblar shuning uchun faqat matn.
 *
 * @param statement    COUNTDOWN da faqat test savollarida: matn javoblardan oldin o'qiladi
 * @param introSeconds faqat COUNTDOWN da, test savollarida: matn savol ochilishidan shuncha oldin ko'rsatiladi
 * @param textHidden   true: savol va javoblar matni faqat proyektorda ({@link GameSettings#showText()}), aks holda yo'q
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PublicTask(UUID id, TaskType type, PointsMode points, String title, String statement, String codeBlock,
        List<String> answers, String starterCode, String sampleCheck, String sampleOutput, Integer timeLimitSeconds,
        Integer introSeconds, Boolean textHidden) {

    static PublicTask of(GameTask task) {
        TaskContent c = task.getContent();
        if (c.type().isChoice()) {
            return new PublicTask(task.getId(), c.type(), c.points(), c.title(), c.statement(), c.codeBlock(),
                    c.answers().stream().map(Answer::text).toList(), null, null, null, c.timeLimitSeconds(), null, null);
        }
        return new PublicTask(task.getId(), c.type(), c.points(), c.title(), c.statement(), null, null,
                c.starterCode(), c.sampleCheck(), c.sampleOutput(), c.timeLimitSeconds(), null, null);
    }

    /** COUNTDOWN da: kod savolining faqat nomi, test savolining matni ham. Javoblar va kod hali yo'q. */
    static PublicTask intro(GameTask task) {
        TaskContent c = task.getContent();
        boolean choice = c.type().isChoice();
        return new PublicTask(null, c.type(), c.points(), c.title(), choice ? c.statement() : null, null, null, null,
                null, null, null, choice ? (int) TaskType.READING.toSeconds() : null, null);
    }

    /**
     * Natijagacha o'quvchilarga ketadigan ko'rinishi. Matn yashirilgan bo'lsa test savolining nomi (u matndan yasalgan),
     * matni, kodi va javoblari umuman yuborilmaydi: faqat nechta javob borligi qoladi. Kod savoli o'zgarmaydi.
     */
    PublicTask forPlayers(GameSettings settings) {
        if (settings.showText() || !type.isChoice()) {
            return this;
        }
        return new PublicTask(id, type, points, "", null, null,
                answers == null ? null : Collections.nCopies(answers.size(), ""), null, null, null, timeLimitSeconds,
                introSeconds, true);
    }
}
