package uz.kodoyini.quiz;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class CopyTitleTest {

    @Test
    void suffixAlwaysFitsInTheLimit() {
        assertThat(QuizService.copyTitle("Meros")).isEqualTo("Meros (nusxa)");
        assertThat(QuizService.copyTitle("a".repeat(72))).isEqualTo("a".repeat(72) + " (nusxa)").hasSize(80);
        assertThat(QuizService.copyTitle("a".repeat(80))).isEqualTo("a".repeat(72) + " (nusxa)");
        assertThat(QuizService.copyTitle("a".repeat(71) + " b".repeat(4))).isEqualTo("a".repeat(71) + " (nusxa)");
    }

    @Test
    void emojiIsNotCutInHalf() {
        assertThat(QuizService.copyTitle("a".repeat(71) + "😀".repeat(3))).isEqualTo("a".repeat(71) + " (nusxa)");
    }
}
