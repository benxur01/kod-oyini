package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import uz.kodoyini.common.ApiException;

class NicknamesTest {

    @Test
    void collapsesWhitespace() {
        assertThat(Nicknames.normalize("  Chaqqon \t\n tulki\u00a0 ")).isEqualTo("Chaqqon tulki");
    }

    @Test
    void removesInvisibleCharacters() {
        assertThat(Nicknames.normalize("Se\u200bva\u200dra\ufeff")).isEqualTo("Sevara");
    }

    @Test
    void keepsUzbekLettersAndCase() {
        assertThat(Nicknames.normalize("Ulug'bek O'G'")).isEqualTo("Ulug'bek O'G'");
    }

    @Test
    void lengthIsCountedInCharactersNotUtf16Units() {
        assertThat(Nicknames.normalize("😀".repeat(20))).hasSize(40);
        assertThatThrownBy(() -> Nicknames.normalize("😀".repeat(21))).isInstanceOf(ApiException.class);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"", "   ", "\u200b\u200b", "aaaaaaaaaaaaaaaaaaaaa"})
    void rejectsEmptyAndTooLong(String raw) {
        assertThatThrownBy(() -> Nicknames.normalize(raw)).isInstanceOf(ApiException.class);
    }
}
