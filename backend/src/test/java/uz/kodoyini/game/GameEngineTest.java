package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static uz.kodoyini.game.Fixtures.T0;

import java.util.List;
import org.junit.jupiter.api.Test;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.game.GameEvent.Finished;
import uz.kodoyini.game.GameEvent.HostGrading;
import uz.kodoyini.game.GameEvent.Reveal;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionStatus;

class GameEngineTest {

    private final EngineHarness h = new EngineHarness(2);

    private void openFirstQuestion() {
        h.engine.start(h.game);
        h.advance(3);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.QUESTION);
        h.sent.clear();
    }

    @Test
    void fullGame() {
        Player ali = h.join("Ali");
        Player vali = h.join("Vali");
        h.engine.start(h.game);
        assertThat(h.drainGameEvents()).containsExactly("COUNTDOWN");
        assertThat(h.deadline.at()).isEqualTo(T0.plusSeconds(3));

        h.advance(2.9);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.COUNTDOWN);
        h.advance(0.1);
        assertThat(h.drainGameEvents()).containsExactly("QUESTION");

        h.advance(60);
        Submission a = h.answer(ali, SubmissionStatus.PENDING);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.QUESTION);
        h.answer(vali, SubmissionStatus.SKIPPED);
        assertThat(h.drainGameEvents()).containsExactly("GRADING");
        h.graded(a, SubmissionStatus.CORRECT, 2);
        assertThat(h.last(Reveal.class)).isEqualTo(new Reveal(0, 1, 0, 0, 1, 0, 0));
        assertThat(h.drainGameEvents()).containsExactly("REVEAL");
        assertThat(ali.getScore()).isEqualTo(750);
        assertThat(ali.getStreak()).isEqualTo(1);

        h.engine.next(h.game);
        h.engine.next(h.game);
        assertThat(h.drainGameEvents()).containsExactly("SCOREBOARD", "COUNTDOWN");
        h.advance(3);
        Submission a2 = h.answer(ali, SubmissionStatus.PENDING);
        h.graded(a2, SubmissionStatus.CORRECT, 2);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.QUESTION);
        // Vali yubormadi: vaqt va 2 soniya tugagach savol yopiladi.
        h.advance(121.9);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.QUESTION);
        h.advance(0.1);
        assertThat(h.drainGameEvents()).containsExactly("QUESTION", "GRADING", "REVEAL");
        assertThat(ali.getScore()).isEqualTo(750 + 1000 + 100);

        h.engine.next(h.game);
        h.engine.next(h.game);
        h.engine.end(h.game);
        assertThat(h.drainGameEvents()).containsExactly("SCOREBOARD", "PODIUM", "FINISHED");
        assertThat(h.deadline.at()).isNull();
    }

    @Test
    void stopStillAcceptsAnswersForTwoSeconds() {
        Player ali = h.join("Ali");
        Player vali = h.join("Vali");
        openFirstQuestion();
        h.answer(ali, SubmissionStatus.SKIPPED);

        h.engine.stop(h.game);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.GRADING);
        h.advance(1);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.GRADING);
        h.answer(vali, SubmissionStatus.SKIPPED);

        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(h.last(Reveal.class).skipped()).isEqualTo(2);
    }

    @Test
    void slowJudgeIsReportedAndThenGivenUp() {
        Player ali = h.join("Ali");
        ali.addResult(500, 1);
        openFirstQuestion();
        h.answer(ali, SubmissionStatus.PENDING);
        assertThat(h.last(HostGrading.class)).isEqualTo(new HostGrading(0, 1, false));

        h.advance(10);
        assertThat(h.last(HostGrading.class)).isEqualTo(new HostGrading(0, 1, true));
        h.advance(49.9);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.GRADING);
        h.advance(0.1);

        assertThat(h.last(Reveal.class).ungraded()).isEqualTo(1);
        assertThat(ali.getScore()).isEqualTo(500);
        assertThat(ali.getStreak()).isEqualTo(1);
    }

    @Test
    void kickingTheLastWaitingPlayerClosesTheQuestion() {
        Player ali = h.join("Ali");
        Player vali = h.join("Vali");
        openFirstQuestion();
        h.answer(ali, SubmissionStatus.SKIPPED);

        vali.kick(h.clock.instant());
        h.engine.onPlayerLeft(h.game);

        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(h.last(Reveal.class).missing()).isZero();
    }

    @Test
    void kickingDuringGradingDoesNotWaitForTheirResult() {
        Player ali = h.join("Ali");
        Player vali = h.join("Vali");
        openFirstQuestion();
        Submission a = h.answer(ali, SubmissionStatus.PENDING);
        h.answer(vali, SubmissionStatus.PENDING);
        h.graded(a, SubmissionStatus.CORRECT, 2);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.GRADING);

        vali.kick(h.clock.instant());
        h.engine.onPlayerLeft(h.game);

        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(h.last(Reveal.class)).isEqualTo(new Reveal(0, 1, 0, 0, 0, 0, 0));
    }

    /** Savol yopilgandan keyin kirgan: javob berishga imkoni bo'lmagan, natijasi ham yo'q. */
    @Test
    void joiningDuringGradingIsNotAMissedQuestion() {
        Player ali = h.join("Ali");
        openFirstQuestion();
        Submission a = h.answer(ali, SubmissionStatus.PENDING);
        h.advance(1);
        Player late = h.join("Kech");

        h.advance(1);
        h.graded(a, SubmissionStatus.CORRECT, 2);

        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(h.last(Reveal.class)).isEqualTo(new Reveal(0, 1, 0, 0, 0, 0, 0));
        assertThat(h.sent).noneMatch(o -> late.getId().equals(o.playerId()));
        assertThat(h.states.forPlayer(h.game.getId(), new PlayerPrincipal(late.getId(), h.game.getId())).me().result())
                .isNull();
        // Keyingi savolda u ham hamma qatori: javobsiz qolsa, sanaladi.
        h.engine.next(h.game);
        h.engine.next(h.game);
        h.advance(3);
        h.advance(122);
        assertThat(h.last(Reveal.class).missing()).isEqualTo(2);
    }

    @Test
    void emptyRoomDoesNotCloseTheQuestion() {
        openFirstQuestion();

        h.engine.onPlayerLeft(h.game);

        assertThat(h.game.getStatus()).isEqualTo(GameStatus.QUESTION);
    }

    @Test
    void endInTheMiddleOfQuestionCountsGradedAnswers() {
        Player ali = h.join("Ali");
        Player vali = h.join("Vali");
        openFirstQuestion();
        Submission a = h.answer(ali, SubmissionStatus.PENDING);
        h.graded(a, SubmissionStatus.CORRECT, 2);
        Player zoir = h.join("Zoir");
        h.answer(zoir, SubmissionStatus.PENDING);

        h.engine.end(h.game);

        assertThat(h.game.getStatus()).isEqualTo(GameStatus.PODIUM);
        assertThat(ali.getScore()).isEqualTo(1000);
        assertThat(zoir.getScore()).isZero();
        assertThat(h.answers).extracting(Submission::getStatus)
                .containsExactly(SubmissionStatus.CORRECT, SubmissionStatus.UNGRADED);
        assertThat(vali.getScore()).isZero();
    }

    @Test
    void lobbyIsClosedWithoutPodium() {
        h.engine.end(h.game);

        assertThat(h.drainGameEvents()).containsExactly("FINISHED");
        assertThatThrownBy(() -> h.engine.end(h.game)).isInstanceOf(ApiException.class);
    }

    @Test
    void idleGameIsFinishedAfterSixHours() {
        h.join("Ali");
        openFirstQuestion();
        h.advance(122);
        h.advance(6 * 3600 - 1);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        h.advance(1);

        assertThat(h.last(Finished.class).reason()).isEqualTo(Finished.Reason.IDLE);
    }

    @Test
    void secondStartIsRejectedBeforeTasksAreCopiedAgain() {
        h.engine.start(h.game);

        assertThatThrownBy(() -> h.engine.start(h.game)).isInstanceOf(ApiException.class);
        assertThat(h.tasks).hasSize(2);
    }

    @Test
    void seqGrowsByOneOnlyOnThePublicChannel() {
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(3);
        h.answer(ali, SubmissionStatus.SKIPPED);
        h.engine.next(h.game);

        List<Long> publicSeq = h.sent.stream().filter(o -> o.envelope().data() instanceof GameEvent.ForGame)
                .map(o -> o.envelope().seq()).toList();
        assertThat(publicSeq).containsExactly(1L, 2L, 3L, 4L, 5L);
        assertThat(h.game.getSeq()).isEqualTo(5);
    }
}
