package uz.kodoyini.game;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.BeanUtils;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;
import uz.kodoyini.MutableClock;
import uz.kodoyini.auth.JwtService;
import uz.kodoyini.common.AppProperties;
import uz.kodoyini.game.GameEventPublisher.Outgoing;
import uz.kodoyini.game.GameSignals.DeadlineChanged;
import uz.kodoyini.quiz.Task;
import uz.kodoyini.quiz.TaskRepository;
import uz.kodoyini.submission.Progress;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionRepository;
import uz.kodoyini.submission.SubmissionStatus;

/** Haqiqiy GameEngine va StateService, repository'lar esa xotiradagi ro'yxatlar. SQL va qulflar *IT da tekshiriladi. */
class EngineHarness {

    final MutableClock clock = MutableClock.stoppedAt(Fixtures.T0);
    final Game game = Fixtures.game();
    final List<GameTask> tasks = new ArrayList<>();
    final List<Player> players = new ArrayList<>();
    final List<Submission> answers = new ArrayList<>();
    final List<Outgoing> sent = new ArrayList<>();
    final GameEngine engine;
    final StateService states;
    DeadlineChanged deadline;

    EngineHarness(int taskCount) {
        GameTaskRepository gameTasks = mock();
        when(gameTasks.saveAllAndFlush(any())).thenAnswer(call -> {
            Iterable<GameTask> copies = call.getArgument(0);
            copies.forEach(t -> tasks.add(Fixtures.withId(t)));
            return tasks;
        });
        when(gameTasks.findByGameIdAndPosition(any(), anyInt()))
                .thenAnswer(call -> Optional.of(tasks.get(call.getArgument(1))));

        TaskRepository quizTasks = mock();
        List<Task> source = new ArrayList<>();
        for (int i = 0; i < taskCount; i++) {
            source.add(quizTask(i));
        }
        when(quizTasks.findByQuizIdOrderByPosition(game.getQuizId())).thenReturn(source);
        when(quizTasks.countByQuizId(game.getQuizId())).thenReturn(taskCount);

        PlayerRepository playerRepository = mock();
        when(playerRepository.findActive(game.getId())).thenAnswer(call -> active());

        SubmissionRepository submissions = mock();
        when(submissions.findByGameTaskId(any())).thenAnswer(call -> answersTo(call.getArgument(0)));
        when(submissions.progress(any(), any())).thenAnswer(call -> {
            List<Submission> own = answersTo(call.getArgument(1)).stream()
                    .filter(s -> active().stream().anyMatch(p -> p.getId().equals(s.getPlayerId()))).toList();
            return new Progress(active().size(), own.size(), own.stream().filter(s -> !s.isPending()).count());
        });
        when(submissions.existsByGameIdAndPlayerIdAndGameTaskId(any(), any(), any())).thenAnswer(call ->
                answersTo(call.getArgument(2)).stream().anyMatch(s -> s.getPlayerId().equals(call.getArgument(1))));

        GameRepository games = mock();
        when(games.findById(game.getId())).thenReturn(Optional.of(game));
        when(games.findByIdAndTeacherId(game.getId(), game.getTeacherId())).thenReturn(Optional.of(game));

        ApplicationEventPublisher events = event -> {
            if (event instanceof Outgoing outgoing) {
                sent.add(outgoing);
            } else if (event instanceof DeadlineChanged changed) {
                deadline = changed;
            }
        };
        engine = new GameEngine(gameTasks, quizTasks, playerRepository, submissions,
                new GameEventPublisher(events, null), events, clock);
        states = new StateService(games, gameTasks, playerRepository, submissions, quizTasks,
                new JoinCodes(new JwtService("x".repeat(32), clock)),
                new AppProperties(List.of(), "https://oyin.example", false), clock);
    }

    private static Task quizTask(int position) {
        try {
            var constructor = Task.class.getDeclaredConstructor();
            Task task = BeanUtils.instantiateClass(constructor);
            ReflectionTestUtils.setField(task, "content", Fixtures.content("Savol " + position));
            return task;
        } catch (NoSuchMethodException e) {
            throw new IllegalStateException(e);
        }
    }

    Player join(String nickname) {
        Player player = Fixtures.withId(new Player(game.getId(), nickname, "hash-" + nickname, clock.instant()));
        players.add(player);
        return player;
    }

    /** Javob bazaga yozildi. */
    Submission answer(Player player, SubmissionStatus status) {
        Submission s = Fixtures.submission(tasks.get(game.getCurrentIndex()), player, status, clock.instant());
        answers.add(s);
        engine.onSubmission(game);
        return s;
    }

    void graded(Submission submission, SubmissionStatus status, int passed) {
        ReflectionTestUtils.setField(submission, "status", status);
        ReflectionTestUtils.setField(submission, "passed", passed);
        engine.onGraded(game);
    }

    void advance(double seconds) {
        clock.advance(Duration.ofMillis((long) (seconds * 1000)));
        engine.tick(game);
    }

    List<Player> active() {
        return players.stream().filter(p -> !p.isKicked()).toList();
    }

    private List<Submission> answersTo(UUID gameTaskId) {
        return answers.stream()
                .filter(s -> gameTaskId.equals(ReflectionTestUtils.getField(s, "gameTaskId"))).toList();
    }

    /** Oxirgi chaqirilgandan beri umumiy kanalga ketgan hodisalar. */
    List<String> drainGameEvents() {
        List<String> types = sent.stream().filter(o -> o.envelope().data() instanceof GameEvent.ForGame)
                .map(o -> o.envelope().type()).toList();
        sent.clear();
        return types;
    }

    <T extends GameEvent> T last(Class<T> type) {
        return sent.reversed().stream().map(o -> o.envelope().data()).filter(type::isInstance).map(type::cast)
                .findFirst().orElseThrow();
    }
}
