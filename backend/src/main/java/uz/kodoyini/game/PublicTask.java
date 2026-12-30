package uz.kodoyini.game;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;
import uz.kodoyini.quiz.TaskContent;

/** Savolning o'quvchiga ko'rinadigan qismi. Yashirin testlar va yechim bu yerda bo'lmasligi shart. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PublicTask(UUID id, String title, String statement, String starterCode, String sampleCheck,
        String sampleOutput, Integer timeLimitSeconds) {

    static PublicTask of(GameTask task) {
        TaskContent c = task.getContent();
        return new PublicTask(task.getId(), c.title(), c.statement(), c.starterCode(), c.sampleCheck(),
                c.sampleOutput(), c.timeLimitSeconds());
    }

    /** COUNTDOWN da faqat nom ko'rinadi. */
    static PublicTask titleOnly(GameTask task) {
        return new PublicTask(null, task.getContent().title(), null, null, null, null, null);
    }
}
