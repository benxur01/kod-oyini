package uz.kodoyini.quiz;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import uz.kodoyini.auth.TeacherId;
import uz.kodoyini.common.ClientIp;
import uz.kodoyini.common.RateLimiter;
import uz.kodoyini.quiz.QuizDtos.CatalogItem;
import uz.kodoyini.quiz.QuizDtos.CheckResult;
import uz.kodoyini.quiz.QuizDtos.CopyRequest;
import uz.kodoyini.quiz.QuizDtos.ImportRequest;
import uz.kodoyini.quiz.QuizDtos.LibraryItem;
import uz.kodoyini.quiz.QuizDtos.NewQuiz;
import uz.kodoyini.quiz.QuizDtos.QuizInput;
import uz.kodoyini.quiz.QuizDtos.QuizPage;
import uz.kodoyini.quiz.QuizDtos.QuizResponse;
import uz.kodoyini.quiz.QuizDtos.QuizStats;
import uz.kodoyini.quiz.QuizDtos.TaskInput;
import uz.kodoyini.quiz.QuizDtos.TaskOrder;
import uz.kodoyini.quiz.QuizDtos.TaskResponse;

@RestController
@RequestMapping("/api")
class QuizController {

    private final QuizService quizzes;
    private final SolutionCheck solutionCheck;
    private final Library library;
    private final RateLimiter limiter;
    private final ClientIp clientIp;

    QuizController(QuizService quizzes, SolutionCheck solutionCheck, Library library, RateLimiter limiter,
            ClientIp clientIp) {
        this.quizzes = quizzes;
        this.solutionCheck = solutionCheck;
        this.library = library;
        this.limiter = limiter;
        this.clientIp = clientIp;
    }

    /** @param sort "updated": oxirgi o'zgargani birinchi, "title": nomi bo'yicha */
    @GetMapping("/quizzes")
    QuizPage list(@TeacherId UUID teacherId, @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "updated") @Pattern(regexp = "updated|title", message = "updated yoki title bo'lishi kerak.")
            String sort,
            @RequestParam(defaultValue = "0") @Min(0) @Max(100_000) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return quizzes.list(teacherId, q, sort, page, size);
    }

    @PostMapping("/quizzes")
    @ResponseStatus(HttpStatus.CREATED)
    QuizResponse create(@TeacherId UUID teacherId, @Valid @RequestBody NewQuiz body) {
        limiter.onQuizCreation(teacherId);
        return quizzes.create(teacherId, body);
    }

    @GetMapping("/quizzes/{id}")
    QuizResponse get(@TeacherId UUID teacherId, @PathVariable UUID id) {
        return quizzes.get(teacherId, id);
    }

    /** To'liq nusxa: `... (nusxa)`. Tana ixtiyoriy. */
    @PostMapping("/quizzes/{id}/copy")
    @ResponseStatus(HttpStatus.CREATED)
    QuizResponse copy(@TeacherId UUID teacherId, @PathVariable UUID id,
            @RequestBody(required = false) CopyRequest body) {
        limiter.onQuizCreation(teacherId);
        return quizzes.copy(teacherId, id, body == null ? null : body.key());
    }

    /** Necha marta o'ynalgani va qatnashganlar soni. */
    @GetMapping("/quizzes/{id}/stats")
    QuizStats stats(@TeacherId UUID teacherId, @PathVariable UUID id) {
        return quizzes.stats(teacherId, id);
    }

    @PatchMapping("/quizzes/{id}")
    QuizResponse describe(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody QuizInput body) {
        return quizzes.describe(teacherId, id, body);
    }

    @DeleteMapping("/quizzes/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@TeacherId UUID teacherId, @PathVariable UUID id) {
        quizzes.delete(teacherId, id);
    }

    @PostMapping("/quizzes/{id}/tasks")
    @ResponseStatus(HttpStatus.CREATED)
    TaskResponse addTask(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody TaskInput body) {
        return quizzes.addTask(teacherId, id, body);
    }

    @PutMapping("/quizzes/{id}/tasks/{taskId}")
    TaskResponse updateTask(@TeacherId UUID teacherId, @PathVariable UUID id, @PathVariable UUID taskId,
            @Valid @RequestBody TaskInput body) {
        return quizzes.updateTask(teacherId, id, taskId, body);
    }

    @DeleteMapping("/quizzes/{id}/tasks/{taskId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteTask(@TeacherId UUID teacherId, @PathVariable UUID id, @PathVariable UUID taskId) {
        quizzes.deleteTask(teacherId, id, taskId);
    }

    @PutMapping("/quizzes/{id}/tasks/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reorder(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody TaskOrder body) {
        quizzes.reorder(teacherId, id, body.taskIds());
    }

    @PostMapping("/quizzes/{id}/tasks/import")
    @ResponseStatus(HttpStatus.CREATED)
    List<TaskResponse> importTasks(@TeacherId UUID teacherId, @PathVariable UUID id,
            @Valid @RequestBody ImportRequest body) {
        return quizzes.importTasks(teacherId, id, body.libraryIds());
    }

    @PostMapping("/quizzes/{id}/tasks/{taskId}/check")
    CompletableFuture<CheckResult> checkSolution(@TeacherId UUID teacherId, @PathVariable UUID id,
            @PathVariable UUID taskId) {
        return solutionCheck.run(teacherId, id, taskId);
    }

    @GetMapping("/library/tasks")
    List<LibraryItem> library(@RequestParam(required = false) Integer lesson) {
        return library.list(lesson);
    }

    /** Hammaga ochiq. Ro'yxat faqat yangi versiyada o'zgaradi, shuning uchun brauzer uni bir soat saqlaydi. */
    @GetMapping("/library/catalog")
    ResponseEntity<List<CatalogItem>> catalog(HttpServletRequest request) {
        limiter.onCatalog(clientIp.of(request));
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePublic())
                .body(library.catalog());
    }
}
