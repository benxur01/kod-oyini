package uz.kodoyini.submission;

import java.time.Duration;
import uz.kodoyini.quiz.PointsMode;

/** Ball hisoblash (docs/api.md, "Ball"). */
public final class Scoring {

    private Scoring() {
    }

    /** @param streak shu javobdan keyingi seriya */
    public record Score(int basePoints, int streakBonus, int streak) {

        public int points() {
            return basePoints + streakBonus;
        }
    }

    /**
     * @param status       javob holati, javob yo'q bo'lsa null
     * @param remaining    javob kelganda qolgan vaqt
     * @param streakBefore shu javobgacha bo'lgan seriya
     * @param mode         savolning ball turi
     */
    public static Score score(SubmissionStatus status, int passed, int total, Duration remaining, Duration limit,
            int streakBefore, PointsMode mode) {
        if (status == SubmissionStatus.PENDING) {
            throw new IllegalArgumentException("Baholanmagan javobga ball berib bo'lmaydi");
        }
        if (mode == PointsMode.NONE) {
            return new Score(0, 0, streakBefore);
        }
        Score score = standard(status, passed, total, remaining, limit, streakBefore);
        return mode == PointsMode.DOUBLE ? new Score(2 * score.basePoints(), score.streakBonus(), score.streak())
                : score;
    }

    private static Score standard(SubmissionStatus status, int passed, int total, Duration remaining, Duration limit,
            int streakBefore) {
        if (status == null) {
            return new Score(0, 0, 0);
        }
        return switch (status) {
            case CORRECT -> {
                int streak = streakBefore + 1;
                yield new Score(speedPoints(remaining, limit), streakBonus(streak), streak);
            }
            case PARTIAL -> new Score((int) roundedRatio(300, passed, total), 0, 0);
            case WRONG, SKIPPED -> new Score(0, 0, 0);
            // Tekshiruvchining aybi: ball yo'q, lekin seriya ham uzilmaydi.
            case UNGRADED -> new Score(0, 0, streakBefore);
            case PENDING -> throw new IllegalArgumentException(status.name());
        };
    }

    /** @param streak shu to'g'ri javobni ham hisoblagan seriya */
    public static int streakBonus(int streak) {
        return 100 * Math.clamp(streak - 1, 0, 5);
    }

    private static int speedPoints(Duration remaining, Duration limit) {
        long total = limit.toMillis();
        long left = Math.clamp(remaining.toMillis(), 0, total);
        return 500 + (int) roundedRatio(500, left, total);
    }

    /** round(max * part / whole), yarmi yuqoriga. Butun sonlarda: kasr xatosi bo'lmaydi. */
    private static long roundedRatio(int max, long part, long whole) {
        return (2 * max * part + whole) / (2 * whole);
    }
}
