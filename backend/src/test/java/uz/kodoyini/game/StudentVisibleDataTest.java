package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.ParameterizedType;
import java.lang.reflect.RecordComponent;
import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.quiz.TaskType;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionStatus;

/** Yechim va yashirin testlar o'quvchiga hech qaysi yo'l bilan bormasligi kerak. */
class StudentVisibleDataTest {

    private static final Set<String> FORBIDDEN = Set.of("solution", "hiddenTests", "tests", "actual", "expected", "code",
            "tokenHash");
    private final JsonMapper json = JsonMapper.builder().build();

    /** Yangi hodisa qo'shilsa, u ham o'zi ro'yxatga kiradi (sealed interface). */
    static Stream<Class<?>> studentTypes() {
        return Stream.of(Stream.of(GameEvent.ForGame.class.getPermittedSubclasses()),
                Stream.of(GameEvent.ForPlayer.class.getPermittedSubclasses()),
                Stream.<Class<?>>of(PublicTask.class, GameDtos.PlayerState.class, GameDtos.JoinResponse.class))
                .flatMap(s -> s);
    }

    @ParameterizedTest
    @MethodSource("studentTypes")
    void typesHaveNoSecretFields(Class<?> type) {
        assertNoSecrets(type, new HashSet<>());
    }

    private static void assertNoSecrets(Type type, Set<Type> seen) {
        if (type instanceof ParameterizedType p) {
            Stream.of(p.getActualTypeArguments()).forEach(t -> assertNoSecrets(t, seen));
        } else if (type instanceof Class<?> c && c.isRecord() && seen.add(c)) {
            for (RecordComponent component : c.getRecordComponents()) {
                assertThat(FORBIDDEN).as(c.getSimpleName()).doesNotContain(component.getName());
                assertNoSecrets(component.getGenericType(), seen);
            }
        }
    }

    @Test
    void nothingLeaksDuringAWholeGame() {
        EngineHarness h = new EngineHarness(2);
        Player ali = h.join("Ali");
        h.join("Vali");
        PlayerPrincipal student = new PlayerPrincipal(ali.getId(), h.game.getId());
        List<Object> visible = new ArrayList<>();
        Set<GameStatus> seen = new HashSet<>();
        Runnable look = () -> {
            seen.add(h.game.getStatus());
            visible.add(h.states.forPlayer(h.game.getId(), student));
        };

        look.run();
        h.engine.start(h.game);
        look.run();
        h.advance(3);
        look.run();
        Submission answer = h.answer(ali, SubmissionStatus.PENDING);
        h.engine.stop(h.game);
        look.run();
        h.graded(answer, SubmissionStatus.CORRECT, 2);
        h.advance(2);
        look.run();
        h.engine.next(h.game);
        look.run();
        h.engine.end(h.game);
        look.run();
        h.engine.end(h.game);
        look.run();

        assertThat(seen).containsExactlyInAnyOrder(GameStatus.values());
        h.sent.stream().filter(o -> !(o.envelope().data() instanceof GameEvent.ForHost))
                .forEach(o -> visible.add(o.envelope()));
        assertThat(visible).allSatisfy(o -> assertThat(json.writeValueAsString(o))
                .doesNotContain(Fixtures.SECRET_SOLUTION, Fixtures.SECRET_TEST, "solution", "hiddenTests", "joinCode"));
        // Tekshiruvning o'zi ishlayotganini isbotlaydi: o'qituvchi kanalida yechim bor.
        assertThat(h.sent.stream().filter(o -> o.envelope().data() instanceof GameEvent.HostReveal)
                .map(json::writeValueAsString)).isNotEmpty().allMatch(s -> s.contains(Fixtures.SECRET_SOLUTION));
    }

    /**
     * Bir xil o'yin har safar boshqa to'g'ri javob bilan. Natija chiqquncha o'quvchi oladigan hamma narsa (GET /state va
     * hodisalar, xom JSON) aynan bir xil bo'lishi kerak: farq bo'lsa, undan to'g'ri javobni bilib olish mumkin.
     */
    @Test
    void nothingBeforeRevealDependsOnTheCorrectAnswer() {
        List<String> reference = beforeReveal(0, TaskType.QUIZ, GameSettings.DEFAULT);
        assertThat(reference).hasSize(8)
                .allSatisfy(json -> assertThat(json).doesNotContain("correct", "passed", "WRONG", "CORRECT"))
                .anySatisfy(json -> assertThat(json).contains("\"answers\":[\"Javob 0\",\"Javob 1\",\"Javob 2\",\"Javob 3\"]"));
        for (int correct = 1; correct < 4; correct++) {
            assertThat(beforeReveal(correct, TaskType.QUIZ, GameSettings.DEFAULT)).isEqualTo(reference);
        }
        assertThat(beforeReveal(1, TaskType.TRUE_FALSE, GameSettings.DEFAULT))
                .isEqualTo(beforeReveal(0, TaskType.TRUE_FALSE, GameSettings.DEFAULT));
    }

    /** Xona sozlamalarining hamma birikmasida ham. Aralashtirish tasodifi bir xil: tartib to'g'ri javobga bog'liq emas. */
    static Stream<GameSettings> everySettings() {
        return IntStream.range(0, 32).mapToObj(bits -> new GameSettings((bits & 1) == 0, (bits & 2) != 0,
                (bits & 4) != 0, (bits & 8) != 0, (bits & 16) != 0));
    }

    @ParameterizedTest
    @MethodSource("everySettings")
    void nothingBeforeRevealDependsOnTheCorrectAnswerWithAnySettings(GameSettings settings) {
        List<String> reference = beforeReveal(0, TaskType.QUIZ, settings);
        assertThat(reference).hasSize(8)
                .allSatisfy(json -> assertThat(json).doesNotContain("correct", "passed", "WRONG", "CORRECT"));
        for (int correct = 1; correct < 4; correct++) {
            assertThat(beforeReveal(correct, TaskType.QUIZ, settings)).isEqualTo(reference);
        }
        assertThat(beforeReveal(1, TaskType.TRUE_FALSE, settings))
                .isEqualTo(beforeReveal(0, TaskType.TRUE_FALSE, settings));
        if (!settings.showText()) {
            for (TaskType type : List.of(TaskType.QUIZ, TaskType.TRUE_FALSE)) {
                assertThat(beforeReveal(0, type, settings)).allSatisfy(json -> assertThat(json)
                        .doesNotContain("Qaysi", "Javob", "print", "Shundaymi", "To'g'ri", "Noto'g'ri"));
            }
        }
    }

    /** Matn yashirilgan xonada: telefonga nechta javob borligi, proyektorga esa hammasi boradi. Natijadan keyin matn ochiq. */
    @Test
    void hiddenTextReachesOnlyTheProjector() {
        EngineHarness h = new EngineHarness(List.of(Fixtures.quiz("Qaysi biri?", PointsMode.STANDARD, 20, 1),
                Fixtures.content("Kod savoli")), new GameSettings(false, false, false, false, false), 1);
        Player ali = h.join("Ali");
        PlayerPrincipal student = new PlayerPrincipal(ali.getId(), h.game.getId());
        h.engine.start(h.game);

        assertThat(json.writeValueAsString(h.last(GameEvent.Countdown.class))).contains("\"title\":\"\"",
                "\"task\":{\"type\":\"QUIZ\",\"points\":\"STANDARD\",\"title\":\"\",\"introSeconds\":5,\"textHidden\":true}");
        assertThat(h.last(GameEvent.HostTask.class).task().statement()).isEqualTo("Qaysi biri?");
        h.advance(8);
        PublicTask phone = h.last(GameEvent.Question.class).task();
        assertThat(phone).isEqualTo(new PublicTask(h.tasks.getFirst().getId(), TaskType.QUIZ, PointsMode.STANDARD, "",
                null, null, List.of("", "", "", ""), null, null, null, 20, null, true));
        assertThat(h.states.forPlayer(h.game.getId(), student).task()).isEqualTo(phone);
        assertThat(h.last(GameEvent.HostTask.class).task().answers()).hasSize(4).contains("Javob 1");
        assertThat(h.states.forTeacher(h.game.getId(), h.game.getTeacherId(), Presence.Flags.NONE, true).task().statement())
                .isEqualTo("Qaysi biri?");

        h.choose(ali, 1);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(h.states.forPlayer(h.game.getId(), student).task().statement()).isEqualTo("Qaysi biri?");

        // Kod savolida shart telefonda kerak: u doim boradi, proyektorga alohida hodisa ham yo'q
        h.engine.next(h.game);
        h.engine.next(h.game);
        h.sent.clear();
        h.advance(3);
        assertThat(h.last(GameEvent.Question.class).task().statement()).isEqualTo("shart");
        assertThat(h.sent).noneMatch(o -> o.envelope().data() instanceof GameEvent.HostTask);
    }

    private List<String> beforeReveal(int correct, TaskType type, GameSettings settings) {
        EngineHarness h = new EngineHarness(List.of(type == TaskType.QUIZ
                ? Fixtures.quiz("Qaysi biri?", PointsMode.DOUBLE, 20, correct)
                : TaskContent.trueFalse("Shundaymi?", "", correct == 0, PointsMode.STANDARD, 20)), settings, 7);
        Player ali = h.join("Ali");
        h.join("Vali");
        PlayerPrincipal student = new PlayerPrincipal(ali.getId(), h.game.getId());
        List<Object> visible = new ArrayList<>();
        Runnable look = () -> visible.add(h.states.forPlayer(h.game.getId(), student));
        look.run();
        h.engine.start(h.game);
        look.run();
        h.advance(8);
        look.run();
        h.choose(ali, 0);
        look.run();
        h.engine.stop(h.game);
        look.run();
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.GRADING);
        h.sent.stream().filter(o -> !(o.envelope().data() instanceof GameEvent.ForHost))
                .forEach(o -> visible.add(o.envelope()));
        // Har o'yinda id lar boshqa
        return visible.stream().map(o -> json.writeValueAsString(o).replaceAll("[0-9a-f-]{36}", "id")).toList();
    }

    @Test
    void afterRevealTheStudentSeesOwnAnswerAndTheCorrectOnes() {
        EngineHarness h = new EngineHarness(List.of(Fixtures.quiz("Qaysi biri?", PointsMode.STANDARD, 20, 1, 3)));
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(8);
        h.choose(ali, 0);

        JsonNode result = json.valueToTree(h.last(GameEvent.PlayerResult.class));
        assertThat(result.get("answer").asInt()).isZero();
        assertThat(result.get("correctAnswers").toString())
                .isEqualTo("[{\"index\":1,\"text\":\"Javob 1\"},{\"index\":3,\"text\":\"Javob 3\"}]");
        assertThat(json.valueToTree(h.states.forPlayer(h.game.getId(), new PlayerPrincipal(ali.getId(), h.game.getId())))
                .get("me").get("result")).isEqualTo(result);
        // Umumiy kanalda faqat sonlar
        assertThat(json.writeValueAsString(h.last(GameEvent.Reveal.class))).doesNotContain("answers", "Javob");
    }

    @Test
    void countdownOfAChoiceQuestionShowsTheTextButNotTheAnswers() {
        EngineHarness h = new EngineHarness(List.of(Fixtures.quiz("Qaysi biri?", PointsMode.DOUBLE, 20, 1)));
        h.engine.start(h.game);

        JsonNode countdown = json.valueToTree(h.last(GameEvent.Countdown.class));

        assertThat(countdown.get("task").toString()).isEqualTo("{\"type\":\"QUIZ\",\"points\":\"DOUBLE\","
                + "\"title\":\"Qaysi biri?\",\"statement\":\"Qaysi biri?\",\"introSeconds\":5}");
        assertThat(countdown.get("startsAt").asString()).isEqualTo("2026-12-29T18:00:08Z");
    }

    @Test
    void hostEventsGoOnlyToTheHostChannel() {
        EngineHarness h = new EngineHarness(1);
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(3);
        h.answer(ali, SubmissionStatus.SKIPPED);

        String topic = "/topic/game/" + h.game.getId();
        assertThat(h.sent).allSatisfy(o -> {
            String expected = switch (o.envelope().data()) {
                case GameEvent.ForGame g -> topic;
                case GameEvent.ForHost g -> topic + "/host";
                case GameEvent.ForPlayer g -> "/queue/result";
            };
            assertThat(o.target()).isEqualTo(expected);
            assertThat(o.playerId() != null).isEqualTo(o.envelope().data() instanceof GameEvent.ForPlayer);
        });
    }

    @Test
    void countdownShowsOnlyTheTitle() {
        EngineHarness h = new EngineHarness(1);
        Player ali = h.join("Ali");
        h.engine.start(h.game);

        JsonNode state = json.valueToTree(
                h.states.forPlayer(h.game.getId(), new PlayerPrincipal(ali.getId(), h.game.getId())));

        assertThat(state.get("task").toString()).isEqualTo(
                "{\"type\":\"CODE\",\"points\":\"STANDARD\",\"title\":\"Savol 0\"}");
        assertThat(state.get("host").isNull()).isTrue();
        assertThat(state.get("startsAt").asString()).isEqualTo("2026-12-29T18:00:03Z");
    }

    @Test
    void envelopeMatchesTheContract() {
        EngineHarness h = new EngineHarness(1);
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(3);

        JsonNode question = json.valueToTree(h.sent.getLast().envelope());
        assertThat(question.propertyNames()).containsExactlyInAnyOrder("type", "gameId", "seq", "serverTime", "data");
        assertThat(question.get("type").asString()).isEqualTo("QUESTION");
        assertThat(question.get("data").propertyNames())
                .containsExactlyInAnyOrder("index", "total", "startsAt", "endsAt", "task");
        assertThat(question.get("data").get("endsAt").asString()).isEqualTo("2026-12-29T18:02:03Z");

        h.answer(ali, SubmissionStatus.SKIPPED);
        JsonNode result = json.valueToTree(h.last(GameEvent.PlayerResult.class));
        assertThat(result.propertyNames()).containsExactlyInAnyOrder("status", "passed", "total", "basePoints",
                "streakBonus", "points", "streak", "score", "rank", "rankChange", "nextNickname", "pointsToNext",
                "pointsMode", "answer", "correctAnswers");
        assertThat(json.writeValueAsString(new GameEvent.Kicked())).isEqualTo("{}");
    }
}
