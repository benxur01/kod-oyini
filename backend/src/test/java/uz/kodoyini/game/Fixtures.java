package uz.kodoyini.game;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.beans.BeanUtils;
import org.springframework.test.util.ReflectionTestUtils;
import uz.kodoyini.quiz.Answer;
import uz.kodoyini.quiz.HiddenTest;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionStatus;

/** Bazasiz testlar uchun obyektlar: id larni odatda baza qatlami beradi. */
public final class Fixtures {

    public static final Instant T0 = Instant.parse("2026-12-29T18:00:00Z");
    public static final String SECRET_SOLUTION = "MAXFIY_YECHIM";
    public static final String SECRET_TEST = "MAXFIY_TEST";

    private Fixtures() {
    }

    public static Game game() {
        return withId(new Game(UUID.randomUUID(), UUID.randomUUID(), "Klass metodlari", "482913",
                GameSettings.DEFAULT, T0));
    }

    public static TaskContent content(String title) {
        return TaskContent.code(title, "shart", "class A:\n    pass", "print(1)", "1",
                List.of(new HiddenTest(SECRET_TEST, SECRET_TEST)), SECRET_SOLUTION, PointsMode.STANDARD, 120);
    }

    /** 4 ta javob: raqami {@code correct} da borlari to'g'ri. */
    public static TaskContent quiz(String question, PointsMode points, int seconds, Integer... correct) {
        List<Integer> right = List.of(correct);
        return TaskContent.quiz(question, "x = 1\nprint(x)", IntStream.range(0, 4)
                .mapToObj(i -> new Answer("Javob " + i, right.contains(i))).toList(), points, seconds);
    }

    public static GameTask task(UUID gameId, TaskContent content, int position) {
        return withId(new GameTask(gameId, position, content));
    }

    public static GameTask task(UUID gameId, int position) {
        return withId(new GameTask(gameId, position, content("Savol " + position)));
    }

    public static Player player(UUID gameId, String nickname, int score, int streak) {
        Player player = withId(new Player(gameId, nickname, "hash-" + nickname, T0));
        player.addResult(score, streak);
        return player;
    }

    public static Submission submission(GameTask task, Player player, SubmissionStatus status, Instant receivedAt) {
        Submission s = BeanUtils.instantiateClass(constructor());
        ReflectionTestUtils.setField(s, "id", UUID.randomUUID());
        ReflectionTestUtils.setField(s, "gameId", task.getGameId());
        ReflectionTestUtils.setField(s, "gameTaskId", task.getId());
        ReflectionTestUtils.setField(s, "playerId", player.getId());
        ReflectionTestUtils.setField(s, "code", "kod");
        ReflectionTestUtils.setField(s, "status", status);
        ReflectionTestUtils.setField(s, "total", task.testCount());
        ReflectionTestUtils.setField(s, "receivedAt", receivedAt);
        return s;
    }

    public static <T> T withId(T entity) {
        ReflectionTestUtils.setField(entity, "id", UUID.randomUUID());
        return entity;
    }

    private static java.lang.reflect.Constructor<Submission> constructor() {
        try {
            return Submission.class.getDeclaredConstructor();
        } catch (NoSuchMethodException e) {
            throw new IllegalStateException(e);
        }
    }
}
