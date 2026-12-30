package uz.kodoyini.judge;

import java.util.List;
import java.util.stream.Stream;
import uz.kodoyini.quiz.TaskContent;

/** Bitta tekshiruv: o'quvchi kodidan keyin {@code check} ishlaydi, natija {@code output} ga teng bo'lishi kerak. */
public record JudgeTest(String check, String output) {

    /** Baholash tartibi: namuna test, keyin yashirin testlar. */
    public static List<JudgeTest> allOf(TaskContent task) {
        return Stream.concat(Stream.of(new JudgeTest(task.sampleCheck(), task.sampleOutput())),
                task.hiddenTests().stream().map(t -> new JudgeTest(t.check(), t.output()))).toList();
    }
}
