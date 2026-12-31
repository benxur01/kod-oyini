package uz.kodoyini.quiz;

import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.JpaSort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import uz.kodoyini.auth.TeacherRepository;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.quiz.QuizDtos.NewQuiz;
import uz.kodoyini.quiz.QuizDtos.QuizInput;
import uz.kodoyini.quiz.QuizDtos.QuizPage;
import uz.kodoyini.quiz.QuizDtos.QuizResponse;
import uz.kodoyini.quiz.QuizDtos.QuizStats;
import uz.kodoyini.quiz.QuizDtos.QuizSummary;
import uz.kodoyini.quiz.QuizDtos.TaskInput;
import uz.kodoyini.quiz.QuizDtos.TaskResponse;

@Service
class QuizService {

    static final int MAX_TASKS = 50;
    /** Bitta o'qituvchida. Matni: ErrorCode.TOO_MANY_QUIZZES. */
    static final int MAX_QUIZZES = 200;
    static final int MAX_TITLE = 80;
    private static final String COPY = " (nusxa)";

    private final QuizRepository quizzes;
    private final TaskRepository tasks;
    private final TeacherRepository teachers;
    private final Library library;
    private final Clock clock;

    QuizService(QuizRepository quizzes, TaskRepository tasks, TeacherRepository teachers, Library library,
            Clock clock) {
        this.quizzes = quizzes;
        this.tasks = tasks;
        this.teachers = teachers;
        this.library = library;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public QuizPage list(UUID teacherId, String query, String sort, int page, int size) {
        Sort order = "title".equals(sort) ? JpaSort.unsafe("lower(q.title)") : Sort.by("updatedAt").descending();
        Page<QuizSummary> result = quizzes.search(teacherId, likePattern(query),
                PageRequest.of(page, size, order.and(Sort.by("id"))));
        return new QuizPage(result.getContent(), page, size, result.getTotalElements());
    }

    @Transactional
    public QuizResponse create(UUID teacherId, NewQuiz input) {
        String title = input.title().strip();
        String description = input.description() == null ? "" : input.description().strip();
        Quiz existing = lockForNew(teacherId, input.key());
        if (existing != null) {
            // Birinchi so'rovning javobi yo'qolgan. Shu orada nom o'zgargan bo'lishi mumkin: oxirgi yuborilgani qoladi.
            existing.describe(title, description);
            return QuizResponse.of(existing, tasks.findByQuizIdOrderByPosition(existing.getId()));
        }
        return QuizResponse.of(quizzes.save(new Quiz(teacherId, title, description, input.key(), clock.instant())),
                List.of());
    }

    /** To'liq nusxa, hamma savoli bilan. Bitta tranzaksiya: yarim ko'chirilgan o'yin qolmaydi. */
    @Transactional
    public QuizResponse copy(UUID teacherId, UUID quizId, UUID key) {
        Quiz existing = lockForNew(teacherId, key);
        if (existing != null) {
            return QuizResponse.of(existing, tasks.findByQuizIdOrderByPosition(existing.getId()));
        }
        // Qulf: ko'chirilayotganda savollar tartibi almashmasin.
        Quiz source = quizzes.lockByIdAndTeacherId(quizId, teacherId).orElseThrow(ApiException::notFound);
        Quiz copy = quizzes.save(new Quiz(teacherId, copyTitle(source.getTitle()), source.getDescription(), key,
                clock.instant()));
        List<Task> copies = tasks.findByQuizIdOrderByPosition(quizId).stream()
                .map(t -> new Task(copy.getId(), t.getPosition(), t.getContent())).toList();
        return QuizResponse.of(copy, tasks.saveAllAndFlush(copies));
    }

    /**
     * Yangi o'yindan oldin: o'qituvchi qatori qulflanadi (parallel so'rovlar chegaradan birga o'tib ketmasin) va soni
     * tekshiriladi.
     *
     * @return shu kalit bilan allaqachon yaratilgan o'yin, bo'lmasa null
     */
    private Quiz lockForNew(UUID teacherId, UUID key) {
        teachers.lockById(teacherId).orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
        Quiz existing = key == null ? null : quizzes.findByTeacherIdAndClientKey(teacherId, key).orElse(null);
        if (existing == null && quizzes.countByTeacherId(teacherId) >= MAX_QUIZZES) {
            throw new ApiException(ErrorCode.TOO_MANY_QUIZZES);
        }
        return existing;
    }

    /** "Meros (nusxa)". Uzun nom belgi (surrogat juftlik) o'rtasidan emas, oxiridan qisqartiriladi. */
    static String copyTitle(String title) {
        int room = MAX_TITLE - COPY.length();
        int end = Math.min(title.length(), room);
        if (end < title.length() && Character.isHighSurrogate(title.charAt(end - 1))) {
            end--;
        }
        return title.substring(0, end).stripTrailing() + COPY;
    }

    @Transactional(readOnly = true)
    public QuizStats stats(UUID teacherId, UUID quizId) {
        return quizzes.stats(quizId, teacherId).orElseThrow(ApiException::notFound);
    }

    @Transactional(readOnly = true)
    public QuizResponse get(UUID teacherId, UUID quizId) {
        Quiz quiz = quizzes.findByIdAndTeacherId(quizId, teacherId).orElseThrow(ApiException::notFound);
        return QuizResponse.of(quiz, tasks.findByQuizIdOrderByPosition(quizId));
    }

    @Transactional
    public QuizResponse describe(UUID teacherId, UUID quizId, QuizInput input) {
        Quiz quiz = lockForChange(teacherId, quizId);
        quiz.describe(input.title().strip(), input.descriptionOr(quiz.getDescription()));
        return QuizResponse.of(quiz, tasks.findByQuizIdOrderByPosition(quizId));
    }

    @Transactional
    public void delete(UUID teacherId, UUID quizId) {
        // Savollar bazada CASCADE bilan o'chadi, o'tgan o'yinlarda quiz_id NULL bo'ladi.
        quizzes.delete(lockForChange(teacherId, quizId));
    }

    @Transactional
    public TaskResponse addTask(UUID teacherId, UUID quizId, TaskInput input) {
        lockForChange(teacherId, quizId);
        return append(quizId, List.of(input.toContent()), "title").getFirst();
    }

    @Transactional
    public List<TaskResponse> importTasks(UUID teacherId, UUID quizId, List<String> libraryIds) {
        lockForChange(teacherId, quizId);
        List<TaskContent> contents = libraryIds.stream().distinct()
                .map(id -> library.find(id).orElseThrow(
                        () -> ApiException.validation("libraryIds", "Bunday tayyor topshiriq yo'q.")))
                .toList();
        return append(quizId, contents, "libraryIds");
    }

    @Transactional
    public TaskResponse updateTask(UUID teacherId, UUID quizId, UUID taskId, TaskInput input) {
        if (input.version() == null) {
            throw ApiException.validation("version", "To'ldirilishi shart.");
        }
        lockForChange(teacherId, quizId);
        Task task = findTask(tasks.findByQuizIdOrderByPosition(quizId), taskId);
        if (task.getVersion() != input.version()) {
            throw new ApiException(ErrorCode.VERSION_CONFLICT);
        }
        task.update(input.toContent());
        // Javobda oshgan versiya bo'lishi uchun yozuv shu yerda bazaga yuboriladi.
        return TaskResponse.of(tasks.saveAndFlush(task));
    }

    record SavedTask(int version, TaskContent content) {
    }

    /** Yechimni tekshirish uchun. */
    @Transactional(readOnly = true)
    public SavedTask savedTask(UUID teacherId, UUID quizId, UUID taskId) {
        quizzes.findByIdAndTeacherId(quizId, teacherId).orElseThrow(ApiException::notFound);
        return tasks.findByIdAndQuizId(taskId, quizId).map(t -> new SavedTask(t.getVersion(), t.getContent()))
                .orElseThrow(ApiException::notFound);
    }

    @Transactional
    public void deleteTask(UUID teacherId, UUID quizId, UUID taskId) {
        lockForChange(teacherId, quizId);
        List<Task> remaining = new ArrayList<>(tasks.findByQuizIdOrderByPosition(quizId));
        Task task = findTask(remaining, taskId);
        remaining.remove(task);
        tasks.delete(task);
        renumber(remaining);
    }

    @Transactional
    public void reorder(UUID teacherId, UUID quizId, List<UUID> taskIds) {
        lockForChange(teacherId, quizId);
        Map<UUID, Task> byId = tasks.findByQuizIdOrderByPosition(quizId).stream()
                .collect(Collectors.toMap(Task::getId, Function.identity()));
        if (taskIds.size() != byId.size() || !new HashSet<>(taskIds).equals(byId.keySet())) {
            throw ApiException.validation("taskIds", "Ro'yxatda o'yinning hamma savoli bir martadan bo'lishi kerak.");
        }
        renumber(taskIds.stream().map(byId::get).toList());
    }

    private List<TaskResponse> append(UUID quizId, List<TaskContent> contents, String field) {
        int count = tasks.countByQuizId(quizId);
        if (count + contents.size() > MAX_TASKS) {
            throw ApiException.validation(field, "O'yinda ko'pi bilan 50 ta savol bo'lishi mumkin.");
        }
        List<Task> added = new ArrayList<>();
        for (TaskContent content : contents) {
            added.add(new Task(quizId, count++, content));
        }
        return tasks.saveAllAndFlush(added).stream().map(TaskResponse::of).toList();
    }

    private Quiz lockForChange(UUID teacherId, UUID quizId) {
        Quiz quiz = quizzes.lockByIdAndTeacherId(quizId, teacherId).orElseThrow(ApiException::notFound);
        quiz.touch(clock.instant());
        return quiz;
    }

    private static Task findTask(List<Task> tasks, UUID taskId) {
        return tasks.stream().filter(t -> t.getId().equals(taskId)).findFirst().orElseThrow(ApiException::notFound);
    }

    private static void renumber(List<Task> ordered) {
        for (int i = 0; i < ordered.size(); i++) {
            ordered.get(i).moveTo(i);
        }
    }

    static String likePattern(String query) {
        String text = query == null ? "" : query.strip().replace("\0", "").toLowerCase(Locale.ROOT);
        return "%" + text.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}
