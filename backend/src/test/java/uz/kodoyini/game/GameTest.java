package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static uz.kodoyini.game.Fixtures.T0;
import static uz.kodoyini.game.GameStatus.COUNTDOWN;
import static uz.kodoyini.game.GameStatus.FINISHED;
import static uz.kodoyini.game.GameStatus.GRADING;
import static uz.kodoyini.game.GameStatus.LOBBY;
import static uz.kodoyini.game.GameStatus.PODIUM;
import static uz.kodoyini.game.GameStatus.QUESTION;
import static uz.kodoyini.game.GameStatus.REVEAL;
import static uz.kodoyini.game.GameStatus.SCOREBOARD;

import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.Set;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;

class GameTest {

    private static Instant at(double seconds) {
        return T0.plusMillis((long) (seconds * 1000));
    }

    /** 2 savollik o'yinni kerakli holatga olib boradi (birinchi savolda). */
    private static Game in(GameStatus status) {
        Game game = Fixtures.game();
        if (status == LOBBY) {
            return game;
        }
        if (status == FINISHED) {
            game.finish(T0);
            return game;
        }
        game.start(2, T0);
        if (status == PODIUM) {
            game.toPodium(T0);
            return game;
        }
        if (status == COUNTDOWN) {
            return game;
        }
        game.openQuestion(120, at(3));
        if (status == QUESTION) {
            return game;
        }
        game.closeQuestion(at(50));
        if (status == GRADING) {
            return game;
        }
        game.reveal(at(51));
        if (status == SCOREBOARD) {
            game.next(at(52));
        }
        return game;
    }

    private static void assertCode(ErrorCode code, ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(code));
    }

    @Test
    void fullPathOfTwoQuestions() {
        Game game = in(SCOREBOARD);
        assertThat(game.getCurrentIndex()).isZero();

        game.next(at(60));
        assertThat(game.getStatus()).isEqualTo(COUNTDOWN);
        assertThat(game.getCurrentIndex()).isEqualTo(1);
        assertThat(game.getCountdownEndsAt()).isEqualTo(at(63));

        game.openQuestion(30, at(63));
        assertThat(game.getEndsAt()).isEqualTo(at(93));
        game.closeQuestion(at(95));
        game.reveal(at(96));
        game.next(at(97));
        assertThat(game.getStatus()).isEqualTo(SCOREBOARD);
        game.next(at(98));
        assertThat(game.getStatus()).isEqualTo(PODIUM);
        game.finish(at(99));
        assertThat(game.getStatus()).isEqualTo(FINISHED);
        assertThat(game.getFinishedAt()).isEqualTo(at(99));
    }

    @ParameterizedTest
    @EnumSource(GameStatus.class)
    void everyTransitionWorksOnlyFromItsOwnStates(GameStatus from) {
        check(from, EnumSet.of(LOBBY), g -> g.start(2, T0));
        check(from, EnumSet.of(COUNTDOWN), g -> g.openQuestion(120, T0));
        check(from, EnumSet.of(QUESTION), g -> g.closeQuestion(T0));
        check(from, EnumSet.of(GRADING), g -> g.reveal(T0));
        check(from, EnumSet.of(REVEAL, SCOREBOARD), g -> g.next(T0));
        check(from, EnumSet.complementOf(EnumSet.of(LOBBY, PODIUM, FINISHED)), g -> g.toPodium(T0));
        check(from, EnumSet.complementOf(EnumSet.of(FINISHED)), g -> g.finish(T0));
    }

    private static void check(GameStatus from, Set<GameStatus> allowed, java.util.function.Consumer<Game> transition) {
        Game game = in(from);
        assertThat(game.getStatus()).isEqualTo(from);
        if (allowed.contains(from)) {
            transition.accept(game);
            assertThat(game.getStatus()).isNotEqualTo(from);
        } else {
            assertThatThrownBy(() -> transition.accept(game)).isInstanceOf(ApiException.class);
            assertThat(game.getStatus()).isEqualTo(from);
        }
    }

    @Test
    void doubleClickDoesNotMatchExpectedState() {
        Game game = in(REVEAL);
        game.expect(REVEAL, 0);
        game.next(at(60));

        assertCode(ErrorCode.WRONG_PHASE, () -> game.expect(REVEAL, 0));
        assertCode(ErrorCode.WRONG_PHASE, () -> game.expect(SCOREBOARD, 1));
        assertCode(ErrorCode.GAME_OVER, () -> in(FINISHED).expect(FINISHED, -1));
    }

    @Test
    void answersAreAcceptedTwoSecondsAfterEnd() {
        Game game = in(QUESTION);

        assertThat(game.acceptUntil()).isEqualTo(at(3 + 120 + 2));
        assertThat(game.isDue(at(124.999))).isFalse();
        assertThat(game.isDue(at(125))).isTrue();
        assertThat(game.nextDeadline(at(10))).isEqualTo(at(125));
    }

    @Test
    void stopGivesTwoSecondsFromStop() {
        assertThat(in(GRADING).acceptUntil()).isEqualTo(at(52));
    }

    @Test
    void stopNearTheEndDoesNotExtendTheQuestion() {
        Game game = in(QUESTION);
        game.closeQuestion(at(124));

        assertThat(game.acceptUntil()).isEqualTo(at(125));
    }

    /** Server savol paytida o'chib yondi: kutib qolgan javoblarga vaqt beriladi, ko'p vaqt qolgan bo'lsa muddat o'zgarmaydi. */
    @Test
    void resumeLeavesTimeForAnswersSentWhileTheServerWasDown() {
        Game early = in(QUESTION);
        early.resume(at(60));
        assertThat(early.getEndsAt()).isEqualTo(at(123));

        Game overdue = in(QUESTION);
        overdue.resume(at(140));
        assertThat(overdue.getEndsAt()).isEqualTo(at(160));
        assertThat(overdue.isDue(at(161.9))).isFalse();
        assertThat(overdue.isDue(at(162))).isTrue();

        Game grading = in(GRADING);
        grading.resume(at(140));
        assertThat(grading.getEndsAt()).isEqualTo(at(123));
    }

    @Test
    void gradingDeadlines() {
        Game game = in(GRADING);

        assertThat(game.nextDeadline(at(50))).isEqualTo(at(52));
        assertThat(game.nextDeadline(at(52))).isEqualTo(at(57));
        assertThat(game.nextDeadline(at(108))).isEqualTo(at(110));
        assertThat(game.isGradingDelayed(at(59))).isFalse();
        assertThat(game.isGradingDelayed(at(60))).isTrue();
        assertThat(game.isGradingTimedOut(at(109))).isFalse();
        assertThat(game.isGradingTimedOut(at(110))).isTrue();
    }

    @Test
    void idleGameIsDueAfterSixHours() {
        Game game = in(SCOREBOARD);
        Instant deadline = at(52).plus(Duration.ofHours(6));

        assertThat(game.nextDeadline(at(60))).isEqualTo(deadline);
        assertThat(game.isDue(deadline.minusMillis(1))).isFalse();
        assertThat(game.isDue(deadline)).isTrue();
        assertThat(in(FINISHED).isDue(deadline.plusSeconds(1))).isFalse();
        assertThat(in(FINISHED).nextDeadline(deadline)).isNull();
    }
}
