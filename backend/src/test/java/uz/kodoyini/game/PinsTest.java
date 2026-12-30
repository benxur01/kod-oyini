package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.random.RandomGenerator;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class PinsTest {

    @Test
    void alwaysSixDigitsWithoutLeadingZero() {
        assertThat(IntStream.range(0, 10_000).mapToObj(i -> Pins.random())).allMatch(p -> p.matches("[1-9][0-9]{5}"));
    }

    @Test
    void coversWholeRange() {
        assertThat(Pins.random(fixed(0))).isEqualTo("100000");
        assertThat(Pins.random(fixed(Integer.MAX_VALUE))).isEqualTo("999999");
    }

    @Test
    void ignoresSpacesTypedByStudent() {
        assertThat(Pins.normalize(" 482 913 ")).isEqualTo("482913");
        assertThat(Pins.normalize(null)).isEmpty();
    }

    /** So'ralgan oraliqning chetini qaytaradi. */
    private static RandomGenerator fixed(int value) {
        return new RandomGenerator() {
            @Override
            public long nextLong() {
                return value;
            }

            @Override
            public int nextInt(int origin, int bound) {
                return Math.clamp((long) value, origin, bound - 1);
            }
        };
    }
}
