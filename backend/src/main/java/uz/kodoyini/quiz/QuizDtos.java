package uz.kodoyini.quiz;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.judge.TestOutcome;

/** /api/quizzes va /api/library so'rov va javoblari. Hammasi faqat o'qituvchi uchun. */
public final class QuizDtos {

    private QuizDtos() {
    }

    record QuizTitle(@NotBlank @Size(max = 80) String title) {
    }

    /** @param version faqat PUT da kerak */
    record TaskInput(
            Integer version,
            @NotBlank @Size(max = 80) String title,
            @NotBlank @Size(max = 2_000) String statement,
            @Size(max = 10_000) String starterCode,
            @NotBlank @Size(max = 10_000) String sampleCheck,
            @NotBlank @Size(max = 4_000) String sampleOutput,
            @Size(max = 20, message = "Ko'pi bilan {max} ta yashirin test bo'lishi mumkin.")
            List<@NotNull @Valid HiddenTest> hiddenTests,
            @Size(max = 10_000) String solution,
            @NotNull @Min(20) @Max(600) Integer timeLimitSeconds) {

        TaskContent toContent() {
            return new TaskContent(title.strip(), statement.strip(), orEmpty(starterCode), sampleCheck, sampleOutput,
                    hiddenTests == null ? List.of() : List.copyOf(hiddenTests), orEmpty(solution), timeLimitSeconds);
        }

        private static String orEmpty(String text) {
            return text == null ? "" : text;
        }
    }

    record TaskOrder(@NotNull List<@NotNull UUID> taskIds) {
    }

    record ImportRequest(@NotEmpty @Size(max = QuizService.MAX_TASKS) List<@NotNull String> libraryIds) {
    }

    record TaskResponse(UUID id, int version, int position, String title, String statement, String starterCode,
            String sampleCheck, String sampleOutput, List<HiddenTest> hiddenTests, String solution,
            int timeLimitSeconds) {

        static TaskResponse of(Task task) {
            TaskContent c = task.getContent();
            return new TaskResponse(task.getId(), task.getVersion(), task.getPosition(), c.title(), c.statement(),
                    c.starterCode(), c.sampleCheck(), c.sampleOutput(), c.hiddenTests(), c.solution(),
                    c.timeLimitSeconds());
        }
    }

    record QuizResponse(UUID id, String title, Instant updatedAt, List<TaskResponse> tasks) {

        static QuizResponse of(Quiz quiz, List<Task> tasks) {
            return new QuizResponse(quiz.getId(), quiz.getTitle(), quiz.getUpdatedAt(),
                    tasks.stream().map(TaskResponse::of).toList());
        }
    }

    public record QuizSummary(UUID id, String title, long taskCount, Instant lastPlayedAt, Instant updatedAt) {
    }

    record QuizPage(List<QuizSummary> items, int page, int size, long total) {
    }

    enum CheckStatus {
        GRADED, UNAVAILABLE
    }

    enum TestKind {
        SAMPLE, HIDDEN
    }

    /** @param tests tekshirib bo'lmasa bo'sh */
    record CheckResult(CheckStatus status, int passed, int total, int taskVersion, List<CheckedTest> tests) {
    }

    /** @param index 0: namuna test, keyin yashirin testlar */
    record CheckedTest(TestKind kind, int index, boolean passed, TestOutcome.Reason reason, String expected,
            String actual) {
    }

    /** Tayyor topshiriq, yechimsiz. */
    record LibraryItem(String id, int lesson, String lessonTitle, String title, String statement, String starterCode,
            String sampleCheck, String sampleOutput, int timeLimitSeconds) {
    }
}
