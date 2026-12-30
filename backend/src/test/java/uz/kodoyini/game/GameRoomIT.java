package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;
import uz.kodoyini.TestStomp;

/** Xonaning chekka holatlari: kirish, qulf, chiqarish, takror va parallel so'rovlar, obuna huquqi. */
class GameRoomIT extends IntegrationTest {

    private record Room(Teacher teacher, String id, String pin) {
    }

    private Room room(int tasks) {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, tasks));
        return new Room(teacher, game.get("id").asString(), game.get("pin").asString());
    }

    private static List<Reply> inParallel(List<Callable<Reply>> calls) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(calls.size())) {
            List<Reply> replies = new ArrayList<>();
            for (Future<Reply> future : pool.invokeAll(calls)) {
                replies.add(future.get());
            }
            return replies;
        }
    }

    private int count(String table, String gameId) {
        return jdbc.queryForObject("select count(*) from " + table + " where game_id = ?", Integer.class,
                UUID.fromString(gameId));
    }

    @Test
    void emptyQuizCannotBePlayed() {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 0);

        api.post("/api/games", teacher, Map.of("quizId", quizId)).expectError(409, "QUIZ_EMPTY");
    }

    @Test
    void nicknameIsUniqueIgnoringCaseEvenInParallel() throws Exception {
        Room room = room(1);

        List<Reply> replies = inParallel(Collections.nCopies(10, () -> tryJoin(room.pin(), "Sevara")));

        assertThat(replies).filteredOn(r -> r.status() == 201).hasSize(1);
        assertThat(replies).filteredOn(r -> r.status() == 409).hasSize(9);
        tryJoin(room.pin(), " SEVARA ").expectError(409, "NICKNAME_TAKEN");
    }

    @Test
    void sixtyPlayersAtMost() throws Exception {
        Room room = room(1);
        List<Callable<Reply>> calls = new ArrayList<>();
        for (int i = 0; i < 65; i++) {
            String nickname = "O'quvchi " + i;
            calls.add(() -> tryJoin(room.pin(), nickname));
        }

        List<Reply> replies = inParallel(calls);

        assertThat(replies).filteredOn(r -> r.status() == 201).hasSize(60);
        assertThat(replies).filteredOn(r -> r.body().contains("GAME_FULL")).hasSize(5);
    }

    @Test
    void lockClosesTheDoorAndLateJoinWorksWhenOpen() {
        Room room = room(1);
        Student ali = join(room.pin(), "Ali");
        api.put("/api/games/" + room.id() + "/lock", room.teacher(), Map.of("locked", true)).expect(204);
        tryJoin(room.pin(), "Vali").expectError(409, "GAME_LOCKED");
        api.put("/api/games/" + room.id() + "/lock", room.teacher(), Map.of("locked", false)).expect(204);
        String task = startFirstQuestion(room.teacher(), room.id());

        Student late = join(room.pin(), "Vali");

        JsonNode state = state(room.id(), late);
        assertThat(state.get("status").asString()).isEqualTo("QUESTION");
        assertThat(state.get("task").get("id").asString()).isEqualTo(task);
        submit(ali, task, SOLUTION).expect(202);
        submit(late, task, SOLUTION).expect(202);
        awaitStatus(room.teacher(), room.id(), "REVEAL");
        assertThat(state(room.id(), late).get("me").get("score").asInt()).isPositive();
    }

    @Test
    void kickedPlayerIsDisconnectedAndDoesNotCount() {
        Room room = room(1);
        Student ali = join(room.pin(), "Ali");
        Student vali = join(room.pin(), "Vali");
        TestStomp valiStomp = stomp(vali).subscribe("/topic/game/" + room.id(), "/user/queue/result");
        String task = startFirstQuestion(room.teacher(), room.id());
        submit(ali, task, SOLUTION).expect(202);

        String path = "/api/games/" + room.id() + "/players/" + vali.playerId();
        api.delete(path, teacher()).expectError(404, "NOT_FOUND");
        api.delete(path, room.teacher()).expect(204);

        valiStomp.awaitEvent("KICKED", 1);
        valiStomp.awaitClosed();
        awaitStatus(room.teacher(), room.id(), "REVEAL");
        api.get("/api/games/" + room.id() + "/state", vali).expectError(401, "UNAUTHENTICATED");
        submit(vali, task, SOLUTION).expectError(401, "UNAUTHENTICATED");
        stomp(vali).awaitError("UNAUTHENTICATED");
        tryJoin(room.pin(), "vali").expectError(409, "NICKNAME_TAKEN");
        api.delete(path, room.teacher()).expectError(404, "NOT_FOUND");
    }

    @Test
    void firstAnswerWinsWhenSentManyTimes() throws Exception {
        Room room = room(1);
        Student ali = join(room.pin(), "Ali");
        join(room.pin(), "Vali");
        String task = startFirstQuestion(room.teacher(), room.id());

        List<Reply> replies = inParallel(Collections.nCopies(8, () -> submit(ali, task, SOLUTION)));

        assertThat(replies).allMatch(r -> r.status() == 202);
        submit(ali, task, WRONG).expect(202);
        skip(ali, task).expect(202);
        assertThat(count("submission", room.id())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select code from submission where game_id = ?", String.class,
                UUID.fromString(room.id()))).isEqualTo(SOLUTION);
    }

    @Test
    void simultaneousLastAnswersCloseTheQuestionOnce() throws Exception {
        Room room = room(1);
        List<Callable<Reply>> joins = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            String nickname = "P" + i;
            joins.add(() -> tryJoin(room.pin(), nickname));
        }
        List<Student> students = inParallel(joins).stream().map(r -> r.expect(201))
                .map(b -> new Student(room.id(), b.get("playerId").asString(), "", b.get("token").asString())).toList();
        TestStomp host = stomp(room.teacher()).subscribe("/topic/game/" + room.id());
        String task = startFirstQuestion(room.teacher(), room.id());

        List<Callable<Reply>> submits = new ArrayList<>();
        students.forEach(s -> submits.add(() -> submit(s, task, SOLUTION)));
        assertThat(inParallel(submits)).allMatch(r -> r.status() == 202);

        assertThat(host.awaitEvent("REVEAL", 1).get("correct").asInt()).isEqualTo(20);
        assertThat(host.events("GRADING")).hasSize(1);
        assertThat(host.events("REVEAL")).hasSize(1);
        Integer unequal = jdbc.queryForObject("""
                select count(*) from player p join submission s on s.player_id = p.id
                where p.game_id = ? and p.score <> s.points""", Integer.class, UUID.fromString(room.id()));
        assertThat(unequal).isZero();
    }

    @Test
    void doubleClickOnNextMovesOnlyOneStep() throws Exception {
        Room room = room(2);
        Student ali = join(room.pin(), "Ali");
        String task = startFirstQuestion(room.teacher(), room.id());
        submit(ali, task, SOLUTION).expect(202);
        awaitStatus(room.teacher(), room.id(), "REVEAL");

        List<Reply> replies = inParallel(Collections.nCopies(8,
                () -> command(room.teacher(), room.id(), "next", "REVEAL", 0)));

        assertThat(replies).filteredOn(r -> r.status() == 204).hasSize(1);
        assertThat(replies).filteredOn(r -> r.body().contains("WRONG_PHASE")).hasSize(7);
        assertThat(state(room.id(), room.teacher()).get("status").asString()).isEqualTo("SCOREBOARD");
    }

    @Test
    void lateAndForeignAnswersAreRejected() {
        Room room = room(2);
        Student ali = join(room.pin(), "Ali");
        join(room.pin(), "Vali");
        String task = startFirstQuestion(room.teacher(), room.id());
        Room other = room(1);
        Student stranger = join(other.pin(), "Begona");

        submit(new Student(room.id(), "", "", stranger.token()), task, SOLUTION).expectError(404, "NOT_FOUND");
        submit(ali, UUID.randomUUID().toString(), SOLUTION).expectError(404, "NOT_FOUND");
        submit(ali, task, "x".repeat(10_001)).expectError(400, "VALIDATION");
        api.get("/api/games/" + room.id() + "/tasks/" + task + "/submissions", room.teacher())
                .expectError(409, "WRONG_PHASE");

        clock.advance(Duration.ofSeconds(123));
        awaitStatus(room.teacher(), room.id(), "REVEAL");
        submit(ali, task, SOLUTION).expectError(409, "TOO_LATE");
    }

    @Test
    void stopAcceptsAnswersForTwoMoreSeconds() {
        Room room = room(1);
        Student ali = join(room.pin(), "Ali");
        join(room.pin(), "Vali");
        String task = startFirstQuestion(room.teacher(), room.id());

        command(room.teacher(), room.id(), "stop", "QUESTION", 0).expect(204);
        submit(ali, task, SOLUTION).expect(202);

        awaitStatus(room.teacher(), room.id(), "REVEAL");
        assertThat(state(room.id(), ali).get("me").get("result").get("status").asString()).isEqualTo("CORRECT");
    }

    @Test
    void otherTeacherCannotSeeOrControlTheGame() {
        Room room = room(1);
        Teacher stranger = teacher();

        api.get("/api/games/" + room.id() + "/state", stranger).expectError(404, "NOT_FOUND");
        command(stranger, room.id(), "start", "LOBBY", -1).expectError(404, "NOT_FOUND");
        api.put("/api/games/" + room.id() + "/lock", stranger, Map.of("locked", true)).expectError(404, "NOT_FOUND");
    }

    @Test
    void subscriptionsAreAuthorised() {
        Room room = room(1);
        Student ali = join(room.pin(), "Ali");
        String topic = "/topic/game/" + room.id();

        stomp(null).awaitError("UNAUTHENTICATED");
        for (String destination : List.of(topic + "/host", "/topic/game/" + UUID.randomUUID(), "/topic/**")) {
            TestStomp student = stomp(ali);
            student.trySubscribe(destination);
            student.awaitError("NOT_FOUND");
            student.awaitClosed();
        }
        TestStomp stranger = stomp(teacher());
        stranger.trySubscribe(topic);
        stranger.awaitError("NOT_FOUND");

        TestStomp sender = stomp(ali);
        sender.sendTo(topic, "{\"type\":\"FINISHED\"}");
        sender.awaitError("UNSUPPORTED");
    }

    @Test
    void reconnectedPlayerRestoresTheScreen() {
        Room room = room(1);
        Student ali = join(room.pin(), "Ali");
        join(room.pin(), "Vali");
        TestStomp first = stomp(ali).subscribe("/topic/game/" + room.id());
        String task = startFirstQuestion(room.teacher(), room.id());
        submit(ali, task, SOLUTION).expect(202);
        first.close();
        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(connected(room, 0)).isFalse());

        stomp(ali).subscribe("/topic/game/" + room.id(), "/user/queue/result");
        JsonNode state = state(room.id(), ali);

        assertThat(state.get("status").asString()).isEqualTo("QUESTION");
        assertThat(state.get("me").get("submitted").asBoolean()).isTrue();
        assertThat(state.get("me").get("result").isNull()).isTrue();
        assertThat(state.get("endsAt").asString()).isNotBlank();
        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(connected(room, 0)).isTrue());
    }

    private boolean connected(Room room, int index) {
        return state(room.id(), room.teacher()).get("host").get("players").get(index).get("connected").asBoolean();
    }

    @Test
    void idleGameIsClosedAndPinIsFree() {
        Room room = room(1);
        TestStomp host = stomp(room.teacher()).subscribe("/topic/game/" + room.id());

        clock.advance(Duration.ofHours(6));

        assertThat(host.awaitEvent("FINISHED", 1).get("reason").asString()).isEqualTo("IDLE");
        tryJoin(room.pin(), "Ali").expectError(404, "PIN_NOT_FOUND");
    }

    private Reply checkPin(String pin) {
        // Eskirgan o'qituvchi tokeni ham xalaqit bermaydi.
        return api.send("GET", "/api/games/pin/" + pin, null, Map.of("Authorization", "Bearer eskirgan"));
    }

    @Test
    void pinIsCheckedBeforeTheNickname() {
        Room room = room(1);
        checkPin(room.pin()).expect(204);
        checkPin(room.pin().substring(0, 3) + "%20" + room.pin().substring(3)).expect(204);
        checkPin("000000").expectError(404, "PIN_NOT_FOUND");
        assertThat(count("player", room.id())).isZero();

        api.put("/api/games/" + room.id() + "/lock", room.teacher(), Map.of("locked", true)).expect(204);
        checkPin(room.pin()).expectError(409, "GAME_LOCKED");
        api.put("/api/games/" + room.id() + "/lock", room.teacher(), Map.of("locked", false)).expect(204);

        join(room.pin(), "Ali");
        startFirstQuestion(room.teacher(), room.id());
        checkPin(room.pin()).expect(204);
        command(room.teacher(), room.id(), "end", "QUESTION", 0).expect(204);
        checkPin(room.pin()).expectError(409, "GAME_OVER");
        command(room.teacher(), room.id(), "end", "PODIUM", 0).expect(204);
        checkPin(room.pin()).expectError(404, "PIN_NOT_FOUND");
    }

    @Test
    void wholeClassChecksThePinAndJoinsFromOneAddress() {
        Room room = room(1);
        for (int i = 0; i < 60; i++) {
            checkPin(room.pin()).expect(204);
        }
        for (int i = 0; i < 60; i++) {
            join(room.pin(), "O'quvchi " + i);
        }

        checkPin(room.pin()).expectError(409, "GAME_FULL");
    }

    /** Butun maktab bitta IP'dan: 1 daqiqada 100 tadan ko'p o'quvchi kiradi, lekin noto'g'ri PIN lar hisobda qoladi. */
    @Test
    void wholeSchoolJoinsFromOneAddress() {
        for (int i = 0; i < 15; i++) {
            tryJoin("000000", "Ali").expectError(404, "PIN_NOT_FOUND");
        }
        Room last = null;
        for (int game = 0; game < 3; game++) {
            last = room(1);
            for (int i = 0; i < 40; i++) {
                checkPin(last.pin()).expect(204);
                join(last.pin(), "O'quvchi " + i);
            }
        }
        for (int i = 0; i < 45; i++) {
            tryJoin("000000", "Ali").expectError(404, "PIN_NOT_FOUND");
        }

        tryJoin(last.pin(), "Yana biri").expectError(429, "RATE_LIMITED");
    }

    /** Tekshirish va kirish bitta hisobda: PIN ni taxmin qilish osonlashmaydi. */
    @Test
    void wrongPinsAreCountedTogetherWithJoin() {
        Room room = room(1);
        for (int i = 0; i < 30; i++) {
            checkPin("000000").expectError(404, "PIN_NOT_FOUND");
            tryJoin("000000", "Ali").expectError(404, "PIN_NOT_FOUND");
        }

        checkPin(room.pin()).expectError(429, "RATE_LIMITED");
        tryJoin(room.pin(), "Ali").expectError(429, "RATE_LIMITED");
    }

    @Test
    void sixtyWrongPinsAreEnough() {
        for (int i = 0; i < 60; i++) {
            tryJoin("000000", "Ali").expectError(404, "PIN_NOT_FOUND");
        }

        Reply limited = tryJoin("000000", "Ali");

        limited.expectError(429, "RATE_LIMITED");
        assertThat(Integer.parseInt(limited.headers().firstValue("Retry-After").orElseThrow())).isBetween(1, 60);
    }
}
