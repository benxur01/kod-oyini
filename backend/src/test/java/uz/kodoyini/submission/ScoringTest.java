package uz.kodoyini.submission;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.submission.Scoring.Score;

class ScoringTest {

    private static final Duration LIMIT = Duration.ofSeconds(120);

    private static Score correct(Duration remaining, int streakBefore) {
        return Scoring.score(SubmissionStatus.CORRECT, 3, 3, remaining, LIMIT, streakBefore, PointsMode.STANDARD);
    }

    @ParameterizedTest(name = "{0} ms qolganda {1}")
    @CsvSource({
            "0, 500",
            "120000, 1000",
            "60000, 750",
            "119, 500",      // 500.4958 pastga
            "120, 501",      // 500.5 yuqoriga
            "119880, 1000",  // 999.5 yuqoriga
            "119879, 999",
            "-2000, 500",    // endsAt dan keyingi 2 soniya ichida
            "130000, 1000"   // jamidan ko'p bo'lmaydi
    })
    void basePointsDependOnRemainingTime(long remainingMs, int expected) {
        Score score = correct(Duration.ofMillis(remainingMs), 0);

        assertThat(score).isEqualTo(new Score(expected, 0, 1));
    }

    @ParameterizedTest(name = "seriya {0}: bonus {1}")
    @CsvSource({"1, 0", "2, 100", "3, 200", "4, 300", "5, 400", "6, 500", "7, 500", "50, 500"})
    void streakBonusCountsThisAnswerAndIsCapped(int streak, int bonus) {
        Score score = correct(Duration.ZERO, streak - 1);

        assertThat(score).isEqualTo(new Score(500, bonus, streak));
        assertThat(score.points()).isEqualTo(500 + bonus);
    }

    @ParameterizedTest(name = "{0} / {1} = {2}")
    @CsvSource({"1, 3, 100", "2, 3, 200", "1, 2, 150", "1, 7, 43", "6, 7, 257", "1, 8, 38", "20, 21, 286"})
    void partialIsRoundedAndBreaksStreak(int passed, int total, int expected) {
        Score score = Scoring.score(SubmissionStatus.PARTIAL, passed, total, LIMIT, LIMIT, 4, PointsMode.STANDARD);

        assertThat(score).isEqualTo(new Score(expected, 0, 0));
    }

    @Test
    void wrongSkippedAndMissingGiveNothingAndBreakStreak() {
        Score nothing = new Score(0, 0, 0);

        assertThat(Scoring.score(SubmissionStatus.WRONG, 0, 3, LIMIT, LIMIT, 4, PointsMode.STANDARD)).isEqualTo(nothing);
        assertThat(Scoring.score(SubmissionStatus.SKIPPED, 0, 3, LIMIT, LIMIT, 4, PointsMode.STANDARD)).isEqualTo(nothing);
        assertThat(Scoring.score(null, 0, 0, Duration.ZERO, LIMIT, 4, PointsMode.STANDARD)).isEqualTo(nothing);
    }

    @Test
    void ungradedGivesNothingButKeepsStreak() {
        assertThat(Scoring.score(SubmissionStatus.UNGRADED, 0, 3, LIMIT, LIMIT, 4, PointsMode.STANDARD)).isEqualTo(new Score(0, 0, 4));
    }

    @Test
    void streakContinuesAfterUngraded() {
        int kept = Scoring.score(SubmissionStatus.UNGRADED, 0, 3, LIMIT, LIMIT, 1, PointsMode.STANDARD).streak();

        assertThat(correct(Duration.ZERO, kept)).isEqualTo(new Score(500, 100, 2));
    }

    @Test
    void doubleDoublesOnlyTheBase() {
        assertThat(Scoring.score(SubmissionStatus.CORRECT, 1, 1, Duration.ofMillis(120), LIMIT, 2, PointsMode.DOUBLE))
                .isEqualTo(new Score(1002, 200, 3));
        assertThat(Scoring.score(SubmissionStatus.PARTIAL, 1, 7, LIMIT, LIMIT, 2, PointsMode.DOUBLE))
                .isEqualTo(new Score(86, 0, 0));
        assertThat(Scoring.score(SubmissionStatus.WRONG, 0, 1, LIMIT, LIMIT, 2, PointsMode.DOUBLE))
                .isEqualTo(new Score(0, 0, 0));
    }

    @ParameterizedTest
    @EnumSource(value = SubmissionStatus.class, names = "PENDING", mode = EnumSource.Mode.EXCLUDE)
    void noPointsLeavesScoreAndStreakUntouched(SubmissionStatus status) {
        assertThat(Scoring.score(status, 1, 2, LIMIT, LIMIT, 3, PointsMode.NONE)).isEqualTo(new Score(0, 0, 3));
        assertThat(Scoring.score(null, 0, 0, LIMIT, LIMIT, 3, PointsMode.NONE)).isEqualTo(new Score(0, 0, 3));
    }

    @Test
    void pendingCannotBeScored() {
        assertThatThrownBy(() -> Scoring.score(SubmissionStatus.PENDING, 0, 1, LIMIT, LIMIT, 0, PointsMode.STANDARD))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
