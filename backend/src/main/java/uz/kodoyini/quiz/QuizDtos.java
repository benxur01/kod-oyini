package uz.kodoyini.quiz;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.judge.TestOutcome;

/** /api/quizzes va /api/library so'rov va javoblari. `CatalogItem` dan boshqa hammasi faqat o'qituvchi uchun. */
public final class QuizDtos {

    private QuizDtos() {
    }

    /** @param description berilmasa o'zgarmaydi, yangi o'yinda bo'sh bo'ladi */
    record QuizInput(@NotBlank @Size(max = 80) String title,
            @Size(max = 500, message = "Tavsif ko'pi bilan {max} belgi bo'lishi mumkin.") String description) {

        String descriptionOr(String current) {
            return description == null ? current : description.strip();
        }
    }

    /**
     * @param key mijoz o'zi yasagan kalit, ixtiyoriy. Javobi yo'qolgan so'rov shu kalit bilan qaytarilsa, ikkinchi o'yin
     *            yaratilmaydi
     */
    record NewQuiz(@NotBlank @Size(max = 80) String title,
            @Size(max = 500, message = "Tavsif ko'pi bilan {max} belgi bo'lishi mumkin.") String description, UUID key) {
    }

    /** @param key {@link NewQuiz#key()} kabi */
    record CopyRequest(UUID key) {
    }

    /**
     * Turiga kerak bo'lmagan maydonlar e'tiborga olinmaydi, yetishmaganlarini {@link CompleteTask} aytadi.
     *
     * @param version faqat PUT da kerak
     * @param type    berilmasa CODE
     * @param points  berilmasa STANDARD
     */
    @CompleteTask
    record TaskInput(
            Integer version,
            TaskType type,
            PointsMode points,
            @Size(max = 80) String title,
            @Size(max = 2_000) String statement,
            @Size(max = 2_000) String codeBlock,
            @Size(max = 4, message = "Ko'pi bilan {max} ta javob bo'lishi mumkin.") List<@NotNull @Valid Answer> answers,
            @Size(max = 10_000) String starterCode,
            @Size(max = 10_000) String sampleCheck,
            @Size(max = 4_000) String sampleOutput,
            @Size(max = 20, message = "Ko'pi bilan {max} ta yashirin test bo'lishi mumkin.")
            List<@NotNull @Valid HiddenTest> hiddenTests,
            @Size(max = 10_000) String solution,
            @NotNull Integer timeLimitSeconds) {

        TaskInput {
            type = type == null ? TaskType.CODE : type;
            points = points == null ? PointsMode.STANDARD : points;
        }

        TaskContent toContent() {
            return switch (type) {
                case CODE -> TaskContent.code(title.strip(), statement.strip(), orEmpty(starterCode), sampleCheck,
                        sampleOutput, hiddenTests == null ? List.of() : List.copyOf(hiddenTests), orEmpty(solution),
                        points, timeLimitSeconds);
                case QUIZ -> TaskContent.quiz(statement.strip(), shownCode(),
                        answers.stream().map(a -> new Answer(a.text().strip(), a.correct())).toList(), points,
                        timeLimitSeconds);
                case TRUE_FALSE -> TaskContent.trueFalse(statement.strip(), shownCode(),
                        answers.getFirst().correct(), points, timeLimitSeconds);
            };
        }

        private String shownCode() {
            return codeBlock == null || codeBlock.isBlank() ? "" : codeBlock;
        }

        private static String orEmpty(String text) {
            return text == null ? "" : text;
        }
    }

    record TaskOrder(@NotNull List<@NotNull UUID> taskIds) {
    }

    record ImportRequest(@NotEmpty @Size(max = QuizService.MAX_TASKS) List<@NotNull String> libraryIds) {
    }

    record TaskResponse(UUID id, int version, int position, TaskType type, PointsMode points, String title,
            String statement, String codeBlock, List<Answer> answers, String starterCode, String sampleCheck,
            String sampleOutput, List<HiddenTest> hiddenTests, String solution, int timeLimitSeconds) {

        static TaskResponse of(Task task) {
            TaskContent c = task.getContent();
            return new TaskResponse(task.getId(), task.getVersion(), task.getPosition(), c.type(), c.points(),
                    c.title(), c.statement(), c.codeBlock(), c.answers(), c.starterCode(), c.sampleCheck(),
                    c.sampleOutput(), c.hiddenTests(), c.solution(), c.timeLimitSeconds());
        }
    }

    record QuizResponse(UUID id, String title, String description, Instant updatedAt, List<TaskResponse> tasks) {

        static QuizResponse of(Quiz quiz, List<Task> tasks) {
            return new QuizResponse(quiz.getId(), quiz.getTitle(), quiz.getDescription(), quiz.getUpdatedAt(),
                    tasks.stream().map(TaskResponse::of).toList());
        }
    }

    /** @param first birinchi savol, savolsiz o'yinda null */
    public record QuizSummary(UUID id, String title, long taskCount, Instant lastPlayedAt, Instant updatedAt,
            FirstTask first) {

        public QuizSummary(UUID id, String title, long taskCount, Instant lastPlayedAt, Instant updatedAt,
                TaskType firstType, String firstTitle, Integer firstSeconds, List<Answer> firstAnswers) {
            this(id, title, taskCount, lastPlayedAt, updatedAt,
                    firstType == null ? null : new FirstTask(firstType, firstTitle, firstSeconds, firstAnswers.size()));
        }
    }

    /** Ro'yxatdagi kichik ko'rinish uchun. Javoblarning faqat soni: ro'yxat proyektorda ochiq turgan bo'lishi mumkin. */
    public record FirstTask(TaskType type, String title, int timeLimitSeconds, int answerCount) {
    }

    /**
     * @param games   necha marta o'ynalgan (boshlangan o'yinlar)
     * @param players ularda qatnashganlar, chiqarilganlarsiz
     */
    public record QuizStats(long games, long players) {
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

    /** Kirmaganlarga ham ko'rinadigan ro'yxat. Shart, kod va natija yo'q: o'quvchi savolni o'yindan oldin bilib olmasin. */
    record CatalogItem(String id, int lesson, String lessonTitle, String title) {
    }
}
