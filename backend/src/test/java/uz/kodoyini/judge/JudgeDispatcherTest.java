package uz.kodoyini.judge;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.submission.SubmissionRepository;
import uz.kodoyini.submission.SubmissionService;

class JudgeDispatcherTest {

    private final UUID lost = UUID.randomUUID();
    private final UUID running = UUID.randomUUID();
    private final Judge judge = mock(Judge.class);
    private final SubmissionRepository submissions = mock(SubmissionRepository.class);
    private final SubmissionService service = mock(SubmissionService.class);
    private final JudgeDispatcher dispatcher = new JudgeDispatcher(judge, submissions, service, Runnable::run);

    @Test
    void onlyLostSubmissionsAreSentAgain() {
        TaskContent task = TaskContent.code("t", "s", "", "print(1)", "1", List.of(), "x", PointsMode.STANDARD, 60);
        when(submissions.findUnfinished()).thenReturn(List.of(lost, running));
        when(judge.lost(List.of(lost, running))).thenReturn(List.of(lost));
        when(submissions.findForJudge(lost)).thenReturn(Optional.of(new JudgeDispatcher.Work("kod", task)));
        when(judge.judge(any())).thenReturn(CompletableFuture.completedFuture(new JudgeResult.Graded(1, 1)));

        dispatcher.redispatchLost();

        verify(judge).judge(new JudgeRequest(lost, "kod", List.of(new JudgeTest("print(1)", "1")), "x"));
        verify(service).grade(lost, new JudgeResult.Graded(1, 1));
        verify(submissions, never()).findForJudge(running);
    }

    @Test
    void lateResultIsRecorded() {
        dispatcher.onLateResult(new RedisJudge.LateResult(running, new JudgeResult.Graded(0, 2)));

        verify(service).grade(running, new JudgeResult.Graded(0, 2));
    }
}
