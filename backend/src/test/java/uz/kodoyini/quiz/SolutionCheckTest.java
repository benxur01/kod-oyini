package uz.kodoyini.quiz;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.common.RateLimiter;
import uz.kodoyini.judge.Judge;
import uz.kodoyini.judge.JudgeRequest;
import uz.kodoyini.judge.JudgeTest;
import uz.kodoyini.judge.TestOutcome;
import uz.kodoyini.judge.TestOutcome.Reason;
import uz.kodoyini.quiz.QuizDtos.CheckResult;
import uz.kodoyini.quiz.QuizDtos.CheckStatus;
import uz.kodoyini.quiz.QuizDtos.CheckedTest;
import uz.kodoyini.quiz.QuizDtos.TestKind;
import uz.kodoyini.quiz.QuizService.SavedTask;

class SolutionCheckTest {

    private final UUID teacher = UUID.randomUUID();
    private final UUID quiz = UUID.randomUUID();
    private final UUID task = UUID.randomUUID();
    private final QuizService quizzes = mock();
    private final Judge judge = mock();
    private final RateLimiter limiter = mock();
    private final SolutionCheck check = new SolutionCheck(quizzes, judge, limiter);

    @BeforeEach
    void setUp() {
        save("x = 1");
    }

    private void save(String solution) {
        when(quizzes.savedTask(any(), any(), any())).thenReturn(new SavedTask(4, TaskContent.code("t", "s", "",
                "print(x)", "1", List.of(new HiddenTest("print(x + 1)", "2")), solution,
                PointsMode.STANDARD, 60)));
    }

    private void assertRejected(UUID who, ErrorCode code) {
        assertThatThrownBy(() -> check.run(who, quiz, task)).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.code()).isEqualTo(code));
    }

    @Test
    void resultHasExpectedAndActualForEachTest() {
        when(judge.check(any())).thenReturn(CompletableFuture.completedFuture(
                List.of(new TestOutcome(Reason.OK, "1"), new TestOutcome(Reason.DIFFERENT, "3"))));

        assertThat(check.run(teacher, quiz, task).join()).isEqualTo(new CheckResult(CheckStatus.GRADED, 1, 2, 4,
                List.of(new CheckedTest(TestKind.SAMPLE, 0, true, Reason.OK, "1", "1"),
                        new CheckedTest(TestKind.HIDDEN, 1, false, Reason.DIFFERENT, "2", "3"))));
        ArgumentCaptor<JudgeRequest> request = ArgumentCaptor.captor();
        verify(judge).check(request.capture());
        assertThat(request.getValue().tests())
                .containsExactly(new JudgeTest("print(x)", "1"), new JudgeTest("print(x + 1)", "2"));
        verify(judge, never()).judge(any());
    }

    @Test
    void noOutcomesMeansUnavailable() {
        when(judge.check(any())).thenReturn(CompletableFuture.completedFuture(List.of()));

        assertThat(check.run(teacher, quiz, task).join())
                .isEqualTo(new CheckResult(CheckStatus.UNAVAILABLE, 0, 2, 4, List.of()));
    }

    @Test
    void emptySolutionIsRejectedBeforeAnythingElse() {
        save(" \n");

        assertRejected(teacher, ErrorCode.VALIDATION);
        verify(limiter, never()).onSolutionCheck(any());
    }

    @Test
    void oneCheckAtATimePerTeacher() {
        CompletableFuture<List<TestOutcome>> slow = new CompletableFuture<>();
        when(judge.check(any())).thenReturn(slow, new CompletableFuture<>(), new CompletableFuture<>());

        CompletableFuture<CheckResult> first = check.run(teacher, quiz, task);
        assertThat(first).isNotDone();
        assertRejected(teacher, ErrorCode.RATE_LIMITED);
        assertThat(check.run(UUID.randomUUID(), quiz, task)).isNotDone();

        slow.complete(List.of());
        assertThat(first).isDone();
        assertThat(check.run(teacher, quiz, task)).isNotDone();
    }

    @Test
    void failureDoesNotLeaveTheTeacherBusy() {
        doThrow(ApiException.rateLimited(Duration.ofSeconds(9))).doNothing().when(limiter).onSolutionCheck(teacher);
        when(judge.check(any())).thenThrow(new IllegalStateException()).thenReturn(new CompletableFuture<>());

        assertRejected(teacher, ErrorCode.RATE_LIMITED);
        assertThatThrownBy(() -> check.run(teacher, quiz, task)).isInstanceOf(IllegalStateException.class);
        assertThat(check.run(teacher, quiz, task)).isNotDone();
    }
}
