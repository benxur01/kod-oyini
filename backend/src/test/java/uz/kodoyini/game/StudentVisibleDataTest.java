package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.ParameterizedType;
import java.lang.reflect.RecordComponent;
import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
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

        assertThat(state.get("task").toString()).isEqualTo("{\"title\":\"Savol 0\"}");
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
                "streakBonus", "points", "streak", "score", "rank", "rankChange", "nextNickname", "pointsToNext");
        assertThat(json.writeValueAsString(new GameEvent.Kicked())).isEqualTo("{}");
    }
}
