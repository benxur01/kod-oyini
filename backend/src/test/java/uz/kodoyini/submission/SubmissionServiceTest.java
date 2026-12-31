package uz.kodoyini.submission;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.EnumSource.Mode;
import org.springframework.test.util.ReflectionTestUtils;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.game.Fixtures;
import uz.kodoyini.game.Game;
import uz.kodoyini.game.GameEngine;
import uz.kodoyini.game.GameRepository;
import uz.kodoyini.game.GameStatus;
import uz.kodoyini.game.GameTask;
import uz.kodoyini.game.GameTaskRepository;
import uz.kodoyini.game.Player;
import uz.kodoyini.game.PlayerPrincipal;
import uz.kodoyini.game.PlayerRepository;
import uz.kodoyini.judge.JudgeResult;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.submission.SubmissionDtos.SubmissionInput;

/** Javob qachon qabul qilinishi. Parallel yuborish va unikal cheklov GameRoomIT da. */
class SubmissionServiceTest {

    private static final Instant ENDS = Fixtures.T0.plusSeconds(120);

    private final SubmissionRepository submissions = mock();
    private final GameRepository games = mock();
    private final GameTaskRepository gameTasks = mock();
    private final PlayerRepository players = mock();
    private final GameEngine engine = mock();
    private final List<Object> events = new ArrayList<>();
    private final SubmissionService service =
            new SubmissionService(submissions, games, gameTasks, players, engine, events::add);

    private final Game game = Fixtures.game();
    private final GameTask task = Fixtures.task(game.getId(), 0);
    private final Player player = Fixtures.player(game.getId(), "Ali", 0, 0);
    private final PlayerPrincipal principal = new PlayerPrincipal(player.getId(), game.getId());

    @BeforeEach
    void setUp() {
        phase(GameStatus.QUESTION);
        ReflectionTestUtils.setField(game, "currentIndex", 0);
        ReflectionTestUtils.setField(game, "endsAt", ENDS);
        ReflectionTestUtils.setField(task, "openedAt", Fixtures.T0);
        when(games.lockById(game.getId())).thenReturn(Optional.of(game));
        when(gameTasks.findByIdAndGameId(task.getId(), game.getId())).thenReturn(Optional.of(task));
        when(players.findActive(game.getId(), player.getId())).thenReturn(Optional.of(player));
        when(submissions.insertOnce(any(), any(), any(), any(), any(), any(), any(), anyInt(), anyInt(), any())).thenReturn(1);
    }

    private void phase(GameStatus status) {
        ReflectionTestUtils.setField(game, "status", status);
    }

    private void submit(Instant receivedAt) {
        service.submit(game.getId(), principal, new SubmissionInput(task.getId(), "kod", false, null), receivedAt);
    }

    private void assertRejected(ErrorCode code, Runnable call) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(code));
        verify(submissions, never()).insertOnce(any(), any(), any(), any(), any(), any(), any(), anyInt(), anyInt(), any());
        assertThat(events).isEmpty();
    }

    @Test
    void acceptedAnswerIsQueuedForTheJudge() {
        submit(ENDS.plusSeconds(2));

        verify(submissions).insertOnce(any(), eq(game.getId()), eq(player.getId()), eq(task.getId()), eq("kod"),
                isNull(), eq("PENDING"), eq(0), eq(2), eq(ENDS.plusSeconds(2)));
        assertThat(events).hasAtLeastOneElementOfType(SubmissionService.Queued.class);
        verify(engine).onSubmission(game);
    }

    @Test
    void skippedAnswerIsNotJudged() {
        service.submit(game.getId(), principal, new SubmissionInput(task.getId(), "chala kod", true, null), Fixtures.T0);

        verify(submissions).insertOnce(any(), any(), any(), any(), eq(""), isNull(), eq("SKIPPED"), anyInt(), anyInt(), any());
        assertThat(events).doesNotHaveAnyElementsOfTypes(SubmissionService.Queued.class);
    }

    @Test
    void tooLateAfterGrace() {
        assertRejected(ErrorCode.TOO_LATE, () -> submit(ENDS.plusSeconds(2).plusMillis(1)));
    }

    @Test
    void afterStopTwoSecondsAreGiven() {
        phase(GameStatus.GRADING);
        ReflectionTestUtils.setField(game, "gradingStartedAt", Fixtures.T0.plusSeconds(50));

        assertRejected(ErrorCode.TOO_LATE, () -> submit(Fixtures.T0.plusSeconds(52).plusMillis(1)));
        submit(Fixtures.T0.plusSeconds(52));
        verify(engine).onSubmission(game);
    }

    @ParameterizedTest
    @EnumSource(value = GameStatus.class, names = {"QUESTION", "GRADING"}, mode = Mode.EXCLUDE)
    void closedQuestionIsRejectedInEveryOtherPhase(GameStatus status) {
        phase(status);

        assertRejected(status == GameStatus.FINISHED ? ErrorCode.GAME_OVER : ErrorCode.TOO_LATE,
                () -> submit(Fixtures.T0.plusSeconds(1)));
    }

    @Test
    void questionThatHasNotOpenedYet() {
        ReflectionTestUtils.setField(task, "position", 1);
        ReflectionTestUtils.setField(task, "openedAt", null);

        assertRejected(ErrorCode.WRONG_PHASE, () -> submit(Fixtures.T0));
    }

    @Test
    void repeatIsSilentlyAcceptedEvenAfterTheDeadline() {
        when(submissions.existsByGameIdAndPlayerIdAndGameTaskId(game.getId(), player.getId(), task.getId()))
                .thenReturn(true);

        submit(ENDS.plusSeconds(60));

        verify(submissions, never()).insertOnce(any(), any(), any(), any(), any(), any(), any(), anyInt(), anyInt(), any());
        verify(engine, never()).onSubmission(any());
        // Takrorlar oqimi boshqalarning javobini qulfda kuttirmaydi.
        verify(games, never()).lockById(any());
    }

    /** Qulf kutilayotganda birinchi nusxasi yozilib, savol shu bilan yopilgan. */
    @Test
    void repeatThatWaitedForTheLockIsAcceptedToo() {
        when(submissions.existsByGameIdAndPlayerIdAndGameTaskId(game.getId(), player.getId(), task.getId()))
                .thenReturn(false, true);
        phase(GameStatus.REVEAL);

        submit(Fixtures.T0.plusSeconds(1));

        verify(games).lockById(game.getId());
        verify(submissions, never()).insertOnce(any(), any(), any(), any(), any(), any(), any(), anyInt(), anyInt(), any());
    }

    @Test
    void codeIsRequiredUnlessSkipped() {
        assertRejected(ErrorCode.VALIDATION, () -> service.submit(game.getId(), principal,
                new SubmissionInput(task.getId(), null, false, null), Fixtures.T0));
    }

    /** Test savoliga javob shu yerda baholanadi, tekshiruvchiga hech narsa bormaydi. */
    @ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"0, WRONG, 0", "1, CORRECT, 1", "2, WRONG, 0", "3, CORRECT, 1"})
    void choiceIsGradedWithoutTheJudge(int answer, String status, int passed) {
        ReflectionTestUtils.setField(task, "content", Fixtures.quiz("Savol?", PointsMode.STANDARD, 20, 1, 3));

        service.submit(game.getId(), principal, new SubmissionInput(task.getId(), null, null, answer), Fixtures.T0);

        verify(submissions).insertOnce(any(), eq(game.getId()), eq(player.getId()), eq(task.getId()), eq(""),
                eq(answer), eq(status), eq(passed), eq(1), eq(Fixtures.T0));
        assertThat(events).doesNotHaveAnyElementsOfTypes(SubmissionService.Queued.class);
        verify(engine).onSubmission(game);
    }

    @Test
    void answerMustFitTheQuestionType() {
        assertRejected(ErrorCode.VALIDATION, () -> service.submit(game.getId(), principal,
                new SubmissionInput(task.getId(), null, false, 1), Fixtures.T0));
        ReflectionTestUtils.setField(task, "content", TaskContent.trueFalse("Shundaymi?", "", true, PointsMode.STANDARD, 20));
        for (SubmissionInput input : List.of(new SubmissionInput(task.getId(), "kod", false, null),
                new SubmissionInput(task.getId(), null, true, null), new SubmissionInput(task.getId(), null, false, 2))) {
            assertRejected(ErrorCode.VALIDATION, () -> service.submit(game.getId(), principal, input, Fixtures.T0));
        }
    }

    @Test
    void tokenOfAnotherGameOrKickedPlayer() {
        assertRejected(ErrorCode.NOT_FOUND, () -> service.submit(UUID.randomUUID(), principal,
                new SubmissionInput(task.getId(), "kod", false, null), Fixtures.T0));
        when(players.findActive(game.getId(), player.getId())).thenReturn(Optional.empty());
        assertRejected(ErrorCode.UNAUTHENTICATED, () -> submit(Fixtures.T0));
    }

    @Test
    void lateJudgeResultChangesNothing() {
        Submission done = Fixtures.submission(task, player, SubmissionStatus.UNGRADED, Fixtures.T0);
        when(submissions.findGameId(done.getGameTaskId())).thenReturn(Optional.of(game.getId()));
        when(submissions.findById(done.getGameTaskId())).thenReturn(Optional.of(done));

        service.grade(done.getGameTaskId(), new JudgeResult.Graded(2, 2));

        assertThat(done.getStatus()).isEqualTo(SubmissionStatus.UNGRADED);
        verify(engine, never()).onGraded(any());
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"3, 3, CORRECT", "1, 3, PARTIAL", "0, 3, WRONG"})
    void gradeSetsStatus(int passed, int total, SubmissionStatus expected) {
        Submission s = Fixtures.submission(task, player, SubmissionStatus.PENDING, Fixtures.T0);

        s.grade(new JudgeResult.Graded(passed, total));

        assertThat(s.getStatus()).isEqualTo(expected);
        assertThat(s.getPassed()).isEqualTo(passed);
    }
}
