package uz.kodoyini.judge;

public sealed interface JudgeResult {

    record Graded(int passed, int total) implements JudgeResult {
    }

    /** Tekshirib bo'lmadi: hech kim jazolanmaydi, javob UNGRADED bo'ladi. */
    record Unavailable() implements JudgeResult {
    }
}
