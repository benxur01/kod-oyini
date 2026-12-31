package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.core.RedisCallback;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;
import uz.kodoyini.TestStomp;

/** Xona sozlamalari haqiqiy baza, soat va WebSocket bilan. */
class RoomSettingsIT extends IntegrationTest {

    @Autowired
    private GameClock gameClock;
    @Autowired
    private GameService games;

    private static Map<String, Object> settings(String... enabled) {
        Map<String, Object> settings = new HashMap<>(Map.of("showText", true, "shuffleTasks", false, "shuffleAnswers",
                false, "autoplay", false, "giveNicknames", false));
        for (String name : enabled) {
            settings.put(name, !(boolean) settings.get(name));
        }
        return settings;
    }

    private JsonNode room(Teacher teacher, String quizId, Map<String, Object> settings) {
        return api.post("/api/games", teacher, Map.of("quizId", quizId, "settings", settings)).expect(201);
    }

    private Reply change(Object who, String gameId, Object settings) {
        return api.put("/api/games/" + gameId + "/settings", who, settings);
    }

    private JsonNode host(String gameId, Teacher teacher) {
        return state(gameId, teacher).get("host");
    }

    @Test
    void settingsBelongToTheOwnerAndTheLobby() {
        Teacher teacher = teacher();
        String quizId = quizOf(teacher, choiceInput("Qaysi biri?", 1));
        String id = game(teacher, quizId).get("id").asString();
        assertThat(host(id, teacher).get("settings").toString()).isEqualTo(
                "{\"showText\":true,\"shuffleTasks\":false,\"shuffleAnswers\":false,\"autoplay\":false,\"giveNicknames\":false}");
        assertThat(host(id, teacher).get("quizId").asString()).isEqualTo(quizId);

        change(teacher(), id, settings("shuffleTasks")).expectError(404, "NOT_FOUND");
        change(null, id, settings("shuffleTasks")).expectError(401, "UNAUTHENTICATED");
        Student ali = join(state(id, teacher).get("pin").asString(), "Ali");
        change(ali, id, settings("shuffleTasks")).expectError(401, "UNAUTHENTICATED");
        Map<String, Object> partial = settings();
        partial.remove("autoplay");
        change(teacher, id, partial).expectError(400, "VALIDATION");
        api.post("/api/games", teacher, Map.of("quizId", quizId, "settings", partial)).expectError(400, "VALIDATION");

        change(teacher, id, settings("shuffleTasks", "showText")).expect(204);
        assertThat(host(id, teacher).get("settings").get("showText").asBoolean()).isFalse();
        // O'quvchiga sozlamalar kerak emas va berilmaydi
        assertThat(api.get("/api/games/" + id + "/state", ali).body()).doesNotContain("settings", "shuffle", "nextAt");

        startFirstQuestion(teacher, id);
        change(teacher, id, settings()).expectError(409, "WRONG_PHASE");
        change(teacher, id, settings("shuffleTasks", "showText", "autoplay")).expect(204);
        assertThat(host(id, teacher).get("settings").get("autoplay").asBoolean()).isTrue();
        command(teacher, id, "end", "QUESTION", 0).expect(204);
        command(teacher, id, "end", "PODIUM", 0).expect(204);
        change(teacher, id, settings("shuffleTasks", "showText")).expectError(409, "GAME_OVER");
    }

    /** Telefon WebSocket va GET /state dan oladigan hamma narsa, xom holda. Matn natijagacha hech qayerda yo'q. */
    @Test
    void hiddenTextIsNotSentToPhonesBeforeTheResult() {
        Teacher teacher = teacher();
        JsonNode created = room(teacher, quizOf(teacher, choiceInput("Proyektordagi savol", 2),
                trueFalseInput("Ikkinchi savol", true), taskInput("Kod savoli")), settings("showText"));
        String id = created.get("id").asString();
        String topic = "/topic/game/" + id;
        Student ali = join(created.get("pin").asString(), "Ali");
        join(created.get("pin").asString(), "Vali");
        TestStomp phone = stomp(ali).subscribe(topic, "/user/queue/result");
        TestStomp projector = stomp(teacher).subscribe(topic, topic + "/host");
        List<String> seen = new ArrayList<>();
        Runnable look = () -> seen.add(api.get("/api/games/" + id + "/state", ali).body());

        command(teacher, id, "start", "LOBBY", -1).expect(204);
        look.run();
        assertThat(projector.awaitEvent("TASK", 1).get("task").get("statement").asString()).isEqualTo("Proyektordagi savol");
        String task = openQuestion(teacher, id);
        look.run();
        JsonNode shown = phone.awaitEvent("QUESTION", 1).get("task");
        assertThat(shown.get("answers").toString()).isEqualTo("[\"\",\"\",\"\",\"\"]");
        assertThat(shown.get("textHidden").asBoolean()).isTrue();
        assertThat(shown.has("statement") || shown.has("codeBlock")).isFalse();
        assertThat(projector.awaitEvent("TASK", 2).get("task").get("answers").toString()).contains("dict");
        assertThat(state(id, teacher).get("task").get("codeBlock").asString()).contains("print");
        assertThat(choose(ali, task, 2).expect(202)).isNull();
        look.run();
        command(teacher, id, "stop", "QUESTION", 0).expect(204);
        look.run();
        seen.addAll(phone.received().stream().map(JsonNode::toString).toList());
        assertThat(seen).hasSizeGreaterThan(5).allSatisfy(json -> assertThat(json).doesNotContain("Proyektordagi",
                "print", "list", "tuple", "dict", "\"set\"", "correct", "CORRECT"));

        clock.advance(Duration.ofSeconds(3));
        awaitStatus(teacher, id, "REVEAL");
        assertThat(state(id, ali).get("me").get("result").get("correctAnswers").toString())
                .isEqualTo("[{\"index\":2,\"text\":\"dict\"}]");
        assertThat(state(id, ali).get("task").get("statement").asString()).isEqualTo("Proyektordagi savol");
        command(teacher, id, "next", "REVEAL", 0).expect(204);
        command(teacher, id, "next", "SCOREBOARD", 0).expect(204);
        openQuestion(teacher, id);
        assertThat(state(id, ali).get("task").get("answers")).hasSize(2);
        assertThat(state(id, ali).toString()).doesNotContain("Ikkinchi", "To'g'ri");
        command(teacher, id, "end", "QUESTION", 1).expect(204);
    }

    /** Tartib o'yin boshida bir marta tanlanadi: hamma ekranda, qayta yonishdan keyin va hisobotda bir xil. */
    @Test
    void shuffledOrderIsTheSameEverywhereAndSurvivesARestart() {
        Teacher teacher = teacher();
        Map<String, Object>[] tasks = choices(12);
        JsonNode created = room(teacher, quizOf(teacher, tasks), settings("shuffleTasks", "shuffleAnswers"));
        String id = created.get("id").asString();
        Student ali = join(created.get("pin").asString(), "Ali");
        Student vali = join(created.get("pin").asString(), "Vali");
        String task = startFirstQuestion(teacher, id);

        List<String> order = jdbc.queryForList("select statement || answers::text from game_task where game_id = ? order by position",
                String.class, UUID.fromString(id));
        List<String> source = jdbc.queryForList("select t.statement || t.answers::text from task t join game g on g.quiz_id = t.quiz_id"
                + " where g.id = ? order by position", String.class, UUID.fromString(id));
        assertThat(order).hasSize(12).isNotEqualTo(source);
        assertThat(order.stream().map(row -> row.replaceAll("\\[.*", ""))).containsExactlyInAnyOrderElementsOf(
                source.stream().map(row -> row.replaceAll("\\[.*", "")).toList());

        JsonNode answers = state(id, teacher).get("task").get("answers");
        assertThat(state(id, ali).get("task")).isEqualTo(state(id, teacher).get("task"));
        int right = answers.valueStream().map(JsonNode::asString).toList().indexOf("list");
        redis.execute((RedisCallback<Void>) (RedisConnection connection) -> {
            connection.serverCommands().flushAll();
            return null;
        });
        gameClock.recover();
        assertThat(state(id, vali).get("task").get("answers")).isEqualTo(answers);
        choose(ali, task, right).expect(202);
        choose(vali, task, (right + 1) % 4).expect(202);
        assertThat(state(id, ali).get("me").get("result").get("status").asString()).isEqualTo("CORRECT");
        assertThat(state(id, vali).get("me").get("result").get("status").asString()).isEqualTo("WRONG");

        JsonNode row = api.get("/api/games/" + id + "/report", teacher).expect(200).get("tasks").get(0);
        assertThat(row.get("answers").valueStream().map(a -> a.get("text").asString()))
                .containsExactlyElementsOf(answers.valueStream().map(JsonNode::asString).toList());
        assertThat(row.get("answers").get(right).toString()).isEqualTo("{\"text\":\"list\",\"correct\":true,\"count\":1}");
        assertThat(row.get("answers").get((right + 1) % 4).get("count").asInt()).isEqualTo(1);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object>[] choices(int count) {
        return IntStream.range(0, count).mapToObj(i -> choiceInput("Savol " + i, 0)).toArray(Map[]::new);
    }

    // ---- taxallus

    @Test
    void nicknamesAreChosenByTheServerAndCannotBeOverridden() {
        Teacher teacher = teacher();
        JsonNode created = game(teacher, quiz(teacher, 1));
        String id = created.get("id").asString();
        String pin = created.get("pin").asString();
        join(pin, "Ali");
        assertThat(api.get("/api/games/pin/" + pin, null).expect(204)).isNull();
        api.post("/api/games/join", null, Map.of("pin", pin)).expectError(400, "VALIDATION");
        change(teacher, id, settings("giveNicknames")).expect(204);

        assertThat(api.get("/api/games/pin/" + pin, null).expect(200).toString()).isEqualTo("{\"giveNicknames\":true}");
        String code = host(id, teacher).get("joinCode").asString();
        List<Map<String, String>> attempts = List.of(Map.of("pin", pin, "nickname", "Zo'r bola"), Map.of("pin", pin),
                Map.of("pin", pin, "nickname", "Zo'r bola", "code", code), Map.of("pin", pin, "code", code),
                // Xonada bor ism yozilsa ham rad etilmaydi: u umuman ishlatilmaydi
                Map.of("pin", pin, "nickname", "Ali", "code", code));
        for (Map<String, String> attempt : attempts) {
            String given = api.post("/api/games/join", null, attempt).expect(201).get("nickname").asString();
            assertThat(Nicknames.FIRST).contains(given.split(" ")[0]);
            assertThat(Nicknames.SECOND).contains(given.split(" ")[1]);
        }
        List<String> names = host(id, teacher).get("players").valueStream().map(p -> p.get("nickname").asString()).toList();
        // Oldin kirgan o'quvchining ismi joyida
        assertThat(names).hasSize(6).doesNotHaveDuplicates().contains("Ali").doesNotContain("Zo'r bola");

        change(teacher, id, settings()).expect(204);
        assertThat(join(pin, "Zo'r bola").nickname()).isEqualTo("Zo'r bola");
    }

    @Test
    void parallelJoinsGetDifferentNicknames() {
        Teacher teacher = teacher();
        JsonNode created = room(teacher, quiz(teacher, 1), settings("giveNicknames"));
        String pin = created.get("pin").asString();

        List<CompletableFuture<String>> joins = IntStream.range(0, 40).mapToObj(i -> CompletableFuture.supplyAsync(
                () -> api.post("/api/games/join", null, Map.of("pin", pin)).expect(201).get("nickname").asString())).toList();

        assertThat(joins.stream().map(CompletableFuture::join)).doesNotHaveDuplicates().hasSize(40);
    }

    // ---- avtomatik davom etish

    /** Natija ochilgan, avtomatik davom etish yoqilgan o'yin. */
    private String revealed(Teacher teacher, int questions, boolean autoplay) {
        JsonNode created = room(teacher, quizOf(teacher, choices(questions)), autoplay ? settings("autoplay") : settings());
        String id = created.get("id").asString();
        Student ali = join(created.get("pin").asString(), "Ali");
        choose(ali, startFirstQuestion(teacher, id), 0).expect(202);
        assertThat(state(id, teacher).get("status").asString()).isEqualTo("REVEAL");
        return id;
    }

    private void advanceTo(String gameId, Teacher teacher) {
        clock.advance(Duration.between(clock.instant(), Instant.parse(host(gameId, teacher).get("nextAt").asString())));
    }

    @Test
    void clockMovesTheGameOnWithoutTheTeacher() {
        Teacher teacher = teacher();
        String id = revealed(teacher, 2, true);
        TestStomp projector = stomp(teacher).subscribe("/topic/game/" + id, "/topic/game/" + id + "/host");
        advanceTo(id, teacher);
        awaitStatus(teacher, id, "SCOREBOARD");
        JsonNode announced = projector.awaitEvent("SETTINGS", 1);
        assertThat(announced.get("nextAt").asString()).isEqualTo(host(id, teacher).get("nextAt").asString());
        assertThat(announced.get("settings").get("autoplay").asBoolean()).isTrue();
        advanceTo(id, teacher);
        awaitStatus(teacher, id, "COUNTDOWN");
        assertThat(state(id, teacher).get("index").asInt()).isEqualTo(1);
        assertThat(host(id, teacher).get("nextAt").isNull()).isTrue();
        openQuestion(teacher, id);
        clock.advance(Duration.ofSeconds(23));
        awaitStatus(teacher, id, "REVEAL");
        advanceTo(id, teacher);
        awaitStatus(teacher, id, "SCOREBOARD");
        advanceTo(id, teacher);
        awaitStatus(teacher, id, "PODIUM");
    }

    /** Tugma va soat aynan bir vaqtda, ko'p marta: bosqich doim bittaga suriladi, hodisa ham bitta. */
    @Test
    void timerAndButtonTogetherNeverSkipAQuestion() {
        Teacher teacher = teacher();
        for (int round = 0; round < 8; round++) {
            String id = revealed(teacher, 3, true);
            TestStomp projector = stomp(teacher).subscribe("/topic/game/" + id);
            advanceTo(id, teacher);
            race(teacher, id, "REVEAL");
            assertThat(state(id, teacher).get("status").asString()).isEqualTo("SCOREBOARD");
            assertThat(state(id, teacher).get("index").asInt()).isZero();
            projector.awaitEvent("SCOREBOARD", 1);

            advanceTo(id, teacher);
            race(teacher, id, "SCOREBOARD");
            assertThat(state(id, teacher).get("status").asString()).isEqualTo("COUNTDOWN");
            assertThat(state(id, teacher).get("index").asInt()).isEqualTo(1);
            projector.awaitEvent("COUNTDOWN", 1);
            assertThat(projector.events("SCOREBOARD")).hasSize(1);
            assertThat(projector.events("COUNTDOWN")).hasSize(1);
            command(teacher, id, "end", "COUNTDOWN", 1).expect(204);
            command(teacher, id, "end", "PODIUM", 1).expect(204);
        }
    }

    private void race(Teacher teacher, String gameId, String status) {
        Runnable press = () -> assertThat(command(teacher, gameId, "next", status, 0).status()).isIn(204, 409);
        Runnable tick = () -> games.tick(UUID.fromString(gameId));
        CompletableFuture.allOf(Stream.of(press, tick, press, tick, press, tick)
                .map(CompletableFuture::runAsync).toArray(CompletableFuture[]::new)).join();
    }

    /** Server natija ochiq turganda o'chib yondi, Redis ham bo'sh: muddat bazada. */
    @Test
    void restartInTheMiddleOfAutoplay() {
        Teacher teacher = teacher();
        String id = revealed(teacher, 2, true);
        clock.advance(Duration.ofSeconds(60));
        // Soat ishlab ulgurmasin: server o'chiq bo'lgan payt
        jdbc.update("update game set status = 'REVEAL', autoplay_at = ? where id = ?",
                java.sql.Timestamp.from(clock.instant().minusSeconds(52)), UUID.fromString(id));
        redis.delete(GameClock.DEADLINES);

        gameClock.recover();

        assertThat(state(id, teacher).get("status").asString()).isEqualTo("REVEAL");
        assertThat(Duration.between(clock.instant(), Instant.parse(host(id, teacher).get("nextAt").asString())))
                .isBetween(Duration.ofSeconds(3), Duration.ofSeconds(5));
        advanceTo(id, teacher);
        awaitStatus(teacher, id, "SCOREBOARD");
        assertThat(state(id, teacher).get("index").asInt()).isZero();
        redis.delete(GameClock.DEADLINES);
        gameClock.recover();
        advanceTo(id, teacher);
        await().untilAsserted(() -> assertThat(state(id, teacher).get("index").asInt()).isEqualTo(1));
        assertThat(state(id, teacher).get("status").asString()).isEqualTo("COUNTDOWN");
    }

    @Test
    void switchedOnAfterTheResultAndOffAgain() {
        Teacher teacher = teacher();
        String id = revealed(teacher, 2, false);
        assertThat(host(id, teacher).get("nextAt").isNull()).isTrue();
        change(teacher, id, settings("autoplay")).expect(204);
        assertThat(host(id, teacher).get("nextAt").isNull()).isFalse();
        change(teacher, id, settings()).expect(204);
        clock.advance(Duration.ofSeconds(120));
        games.tick(UUID.fromString(id));

        assertThat(state(id, teacher).get("status").asString()).isEqualTo("REVEAL");
    }
}
