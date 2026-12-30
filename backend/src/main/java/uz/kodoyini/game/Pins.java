package uz.kodoyini.game;

import java.security.SecureRandom;
import java.util.random.RandomGenerator;

/** 6 ta raqam, birinchisi 0 emas. */
final class Pins {

    private static final RandomGenerator RANDOM = new SecureRandom();

    private Pins() {
    }

    static String random() {
        return random(RANDOM);
    }

    static String random(RandomGenerator random) {
        return String.valueOf(random.nextInt(100_000, 1_000_000));
    }

    /** O'quvchi "482 913" deb yozishi mumkin. */
    static String normalize(String raw) {
        return raw == null ? "" : raw.replace(" ", "").strip();
    }
}
