package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static uz.kodoyini.game.Fixtures.T0;

import java.util.List;
import org.junit.jupiter.api.Test;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.game.GameDtos.StateResponse;
import uz.kodoyini.game.GameEvent.Finished;
import uz.kodoyini.game.GameEvent.HostGrading;
import uz.kodoyini.game.GameEvent.PlayerResult;
import uz.kodoyini.game.GameEvent.Reveal;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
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

    /** Kod savoli yo'q o'yin: tekshiruvchi kutilmaydi, matn javoblardan 5 soniya oldin ko'rinadi. */
    @Test
    void choiceOnlyGameNeverWaitsForTheJudge() {
        EngineHarness q = new EngineHarness(List.of(Fixtures.quiz("Birinchi?", PointsMode.STANDARD, 20, 2),
                TaskContent.trueFalse("Ikkinchi?", "", true, PointsMode.STANDARD, 5)));
        Player ali = q.join("Ali");
        Player vali = q.join("Vali");
        q.engine.start(q.game);
        // 3-2-1, keyin 5 soniya savol matni
        assertThat(q.deadline.at()).isEqualTo(T0.plusSeconds(8));
        q.advance(8);
        assertThat(q.last(GameEvent.Question.class).endsAt()).isEqualTo(T0.plusSeconds(28));

        q.advance(10);
        q.choose(ali, 2);
        q.drainGameEvents();
        q.choose(vali, 0);
        assertThat(q.drainGameEvents()).containsExactly("GRADING", "REVEAL");
        assertThat(ali.getScore()).isEqualTo(750);
        assertThat(vali.getScore()).isZero();

        q.engine.next(q.game);
        q.engine.next(q.game);
        // Keyingi savolda 3-2-1 yo'q
        assertThat(q.last(GameEvent.Countdown.class).startsAt()).isEqualTo(q.clock.instant().plusSeconds(5));
        q.advance(5);
        q.choose(ali, 0);
        // Vali jim: 5 soniya va 2 soniya imkon tugagach natija darhol ochiladi
        q.advance(6.9);
        assertThat(q.game.getStatus()).isEqualTo(GameStatus.QUESTION);
        q.advance(0.1);
        assertThat(q.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(q.last(Reveal.class)).isEqualTo(new Reveal(1, 1, 0, 0, 0, 1, 0));
        assertThat(ali.getScore()).isEqualTo(750 + 1000 + 100);
    }

    @Test
    void stoppedChoiceQuestionIsRevealedAfterTheGrace() {
        EngineHarness q = new EngineHarness(List.of(Fixtures.quiz("Birinchi?", PointsMode.STANDARD, 20, 2)));
        Player ali = q.join("Ali");
        q.join("Vali");
        q.engine.start(q.game);
        q.advance(8);
        q.choose(ali, 1);
        q.engine.stop(q.game);
        assertThat(q.last(HostGrading.class)).isEqualTo(new HostGrading(1, 1, false));
        q.advance(2);

        assertThat(q.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(q.last(GameEvent.HostReveal.class).answers()).containsExactly(
                new GameEvent.AnswerStat("Javob 0", false, 0), new GameEvent.AnswerStat("Javob 1", false, 1),
                new GameEvent.AnswerStat("Javob 2", true, 0), new GameEvent.AnswerStat("Javob 3", false, 0));
        assertThat(q.states.forTeacher(q.game.getId(), q.game.getTeacherId(), Presence.Flags.NONE, false)
                .host().reveal()).isEqualTo(q.last(GameEvent.HostReveal.class));
    }

    @Test
    void doubleAndNoPoints() {
        EngineHarness q = new EngineHarness(List.of(Fixtures.quiz("1?", PointsMode.STANDARD, 20, 0),
                Fixtures.quiz("2?", PointsMode.NONE, 20, 0), Fixtures.quiz("3?", PointsMode.DOUBLE, 20, 0)));
        Player ali = q.join("Ali");
        q.engine.start(q.game);
        q.advance(8);
        q.choose(ali, 0);
        nextQuestion(q);
        q.choose(ali, 0);
        PlayerResult none = q.last(PlayerResult.class);
        assertThat(List.of(none.status(), none.points(), none.streakBonus(), none.streak(), none.score()))
                .containsExactly("CORRECT", 0, 0, 1, 1000);
        nextQuestion(q);
        q.choose(ali, 0);
        PlayerResult twice = q.last(PlayerResult.class);
        assertThat(List.of(twice.basePoints(), twice.streakBonus(), twice.points(), twice.streak(), twice.score()))
                .containsExactly(2000, 100, 2100, 2, 3100);
    }

    private static void nextQuestion(EngineHarness q) {
        q.engine.next(q.game);
        q.engine.next(q.game);
        q.advance(5);
    }

    /** Aralash o'yin: holatda kod savoli borligi aytiladi, faqat testli o'yinda tekshiruvchi haqida ogohlantirilmaydi. */
    @Test
    void stateTellsWhetherTheGameHasCode() {
        TaskContent quiz = Fixtures.quiz("Birinchi?", PointsMode.STANDARD, 20, 2);
        for (boolean mixed : new boolean[] {true, false}) {
            EngineHarness q = new EngineHarness(mixed ? List.of(quiz, Fixtures.content("Kod")) : List.of(quiz));
            for (int i = 0; i < 2; i++) {
                StateResponse state = q.states.forTeacher(q.game.getId(), q.game.getTeacherId(), Presence.Flags.NONE, false);
                assertThat(state.hasCode()).isEqualTo(mixed);
                assertThat(state.host().judgeWorking()).isEqualTo(!mixed);
                if (i == 0) {
                    q.engine.start(q.game);
                }
            }
        }
    }

    @Test
    void codeQuestionKeepsTheShortCountdownInAMixedGame() {
        EngineHarness q = new EngineHarness(List.of(Fixtures.quiz("1?", PointsMode.STANDARD, 20, 0), Fixtures.content("Kod")));
        Player ali = q.join("Ali");
        q.engine.start(q.game);
        q.advance(8);
        q.choose(ali, 0);
        q.engine.next(q.game);
        q.engine.next(q.game);
        assertThat(q.last(GameEvent.Countdown.class).startsAt()).isEqualTo(q.clock.instant().plusSeconds(3));
        q.advance(3);
        Submission s = q.answer(ali, SubmissionStatus.PENDING);
        assertThat(q.game.getStatus()).isEqualTo(GameStatus.GRADING);
        q.graded(s, SubmissionStatus.CORRECT, 2);
        assertThat(q.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(q.last(GameEvent.HostReveal.class).answers()).isNull();
        assertThat(q.last(PlayerResult.class).correctAnswers()).isNull();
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
