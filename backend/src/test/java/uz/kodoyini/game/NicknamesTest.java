package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashSet;
import java.util.Locale;
import java.util.Random;
import java.util.Set;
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

    /** Har juftlik qoidaga mos: 20 belgigacha, normallashtirilsa o'zgarmaydi, takrorlanmaydi. */
    @Test
    void givenNicknamesAreValidAndUniqueInTheRoom() {
        Set<String> taken = new HashSet<>();
        Random random = new Random(1);
        for (int i = 0; i < 1_000; i++) {
            String name = Nicknames.pick(taken, random);
            assertThat(Nicknames.normalize(name)).isEqualTo(name);
            assertThat(taken.add(name.toLowerCase(Locale.ROOT))).as(name).isTrue();
        }
        assertThat(taken).anyMatch(name -> name.startsWith("tezkor "));
    }

    @Test
    void ownNamesOfOtherStudentsAreNotGivenAgain() {
        String first = Nicknames.pick(Set.of(), new Random(5));

        assertThat(Nicknames.pick(Set.of(first.toLowerCase(Locale.ROOT)), new Random(5))).isNotEqualTo(first);
    }
}
