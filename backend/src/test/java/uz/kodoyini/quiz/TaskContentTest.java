package uz.kodoyini.quiz;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class TaskContentTest {

    @Test
    void titleIsTheFirstEightyCharactersOfTheQuestionOnOneLine() {
        assertThat(TaskContent.titleOf("  Bu kod\n nima   chiqaradi? ")).isEqualTo("Bu kod nima chiqaradi?");
        assertThat(TaskContent.titleOf("a".repeat(80))).isEqualTo("a".repeat(80));
        assertThat(TaskContent.titleOf("a".repeat(81))).isEqualTo("a".repeat(79) + "…").hasSize(80);
        // Kesilgan joydagi bo'shliq qolmaydi, juft belgi ikkiga bo'linmaydi
        assertThat(TaskContent.titleOf("a".repeat(78) + " bcd")).isEqualTo("a".repeat(78) + "…");
        assertThat(TaskContent.titleOf("a".repeat(78) + "\uD83D\uDC0D" + "bcd")).isEqualTo("a".repeat(78) + "…");
    }

    @Test
    void trueFalseHasTwoFixedAnswers() {
        TaskContent content = TaskContent.trueFalse("Shundaymi?", "", false, PointsMode.STANDARD, 20);

        assertThat(content.answers()).isEqualTo(List.of(new Answer("To'g'ri", false), new Answer("Noto'g'ri", true)));
        assertThat(content.isCorrect(0)).isFalse();
        assertThat(content.isCorrect(1)).isTrue();
    }
}
