package uz.kodoyini.quiz;

import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.IntStream;
import org.springframework.stereotype.Service;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.RateLimiter;
import uz.kodoyini.judge.Judge;
import uz.kodoyini.judge.JudgeRequest;
import uz.kodoyini.judge.JudgeTest;
import uz.kodoyini.judge.TestOutcome;
import uz.kodoyini.quiz.QuizDtos.CheckResult;
import uz.kodoyini.quiz.QuizDtos.CheckStatus;
import uz.kodoyini.quiz.QuizDtos.CheckedTest;
import uz.kodoyini.quiz.QuizDtos.TestKind;
import uz.kodoyini.quiz.QuizService.SavedTask;

/**
 * O'qituvchi yechimini haqiqiy tekshiruvchida ishga tushiradi. Bu yerda tranzaksiya yo'q: savol qisqa tranzaksiyada
 * o'qiladi, natija kutilayotganda baza ulanishi ham, server oqimi ham band bo'lmaydi.
 */
@Service
class SolutionCheck {

    private static final Duration BUSY_RETRY = Duration.ofSeconds(5);

    private final QuizService quizzes;
    private final Judge judge;
    private final RateLimiter limiter;
    /** Tekshiruvi tugamagan o'qituvchilar. Xotirada: server bitta nusxada ishlaydi. */
    private final Set<UUID> running = ConcurrentHashMap.newKeySet();

    SolutionCheck(QuizService quizzes, Judge judge, RateLimiter limiter) {
        this.quizzes = quizzes;
        this.judge = judge;
        this.limiter = limiter;
    }

    CompletableFuture<CheckResult> run(UUID teacherId, UUID quizId, UUID taskId) {
        SavedTask task = quizzes.savedTask(teacherId, quizId, taskId);
        String solution = task.content().solution();
        if (solution.isBlank()) {
            throw ApiException.validation("solution", "Avval yechimni yozing.");
        }
        if (!running.add(teacherId)) {
            throw ApiException.rateLimited("Oldingi tekshiruv hali tugamadi. Natijasini kuting.", BUSY_RETRY);
        }
        try {
            limiter.onSolutionCheck(teacherId);
            List<JudgeTest> tests = JudgeTest.allOf(task.content());
            return judge.check(new JudgeRequest(UUID.randomUUID(), solution, tests, solution))
                    .whenComplete((outcomes, error) -> running.remove(teacherId))
                    .thenApply(outcomes -> result(task.version(), tests, outcomes));
        } catch (RuntimeException e) {
            running.remove(teacherId);
            throw e;
        }
    }

    private static CheckResult result(int version, List<JudgeTest> tests, List<TestOutcome> outcomes) {
        List<CheckedTest> checked = IntStream.range(0, outcomes.size()).mapToObj(i -> {
            TestOutcome outcome = outcomes.get(i);
            return new CheckedTest(i == 0 ? TestKind.SAMPLE : TestKind.HIDDEN, i,
                    outcome.reason() == TestOutcome.Reason.OK, outcome.reason(), tests.get(i).output(),
                    outcome.actual());
        }).toList();
        return new CheckResult(checked.isEmpty() ? CheckStatus.UNAVAILABLE : CheckStatus.GRADED,
                (int) checked.stream().filter(CheckedTest::passed).count(), tests.size(), version, checked);
    }
}
