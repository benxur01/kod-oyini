package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;

/** Bitta odam boshqalarning o'yiniga xalaqit bera olmaydi: so'rovlar oqimi, PIN larni taxmin qilish, cheksiz o'yinlar. */
class AbuseIT extends IntegrationTest {

    @Autowired
    private DataSource dataSource;

    private record Room(Teacher teacher, String id, String pin, String code) {
    }

    private Room room() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        return new Room(teacher, id, game.get("pin").asString(), joinCode(teacher, id));
    }

    private String joinCode(Teacher teacher, String gameId) {
        return state(gameId, teacher).get("host").get("joinCode").asString();
    }

    private Reply joinByCode(String pin, String code, String nickname) {
        return api.post("/api/games/join", null, Map.of("pin", pin, "code", code, "nickname", nickname));
    }

    private Reply check(String pin, String code) {
        return api.get("/api/games/pin/" + pin + (code == null ? "" : "?code=" + code), null);
    }

    private void useUpWrongPins(int count) {
        for (int i = 0; i < count; i++) {
            tryJoin("000000", "Ali").expectError(404, "PIN_NOT_FOUND");
        }
    }

    // --- Javob yuborish

    @Test
    void eleventhSubmissionInTenSecondsIsRefusedOnlyForThatPlayer() {
        Room room = room();
        Student ali = join(room.pin(), "Ali");
        Student vali = join(room.pin(), "Vali");
        join(room.pin(), "Kutayotgan");
        String task = startFirstQuestion(room.teacher(), room.id());
        for (int i = 0; i < 10; i++) {
            submit(ali, task, SOLUTION).expect(202);
        }

        Reply refused = submit(ali, task, SOLUTION);

        refused.expectError(429, "RATE_LIMITED");
        assertThat(Integer.parseInt(refused.headers().firstValue("Retry-After").orElseThrow())).isBetween(1, 10);
        submit(vali, task, SOLUTION).expect(202);
        assertThat(state(room.id(), ali).get("me").get("submitted").asBoolean()).isTrue();
    }

    /** Boshqa tranzaksiya o'yin qatorini ushlab turganda ham takror javob darhol qabul qilinadi. */
    @Test
    void repeatDoesNotWaitForTheGameLock() throws Exception {
        Room room = room();
        Student ali = join(room.pin(), "Ali");
        join(room.pin(), "Vali");
        String task = startFirstQuestion(room.teacher(), room.id());
        submit(ali, task, SOLUTION).expect(202);

        try (Connection connection = dataSource.getConnection()) {
            connection.setAutoCommit(false);
            try (PreparedStatement lock = connection.prepareStatement("select 1 from game where id = ? for update")) {
                lock.setObject(1, UUID.fromString(room.id()));
                lock.executeQuery();
                CompletableFuture<Reply> repeat = CompletableFuture.supplyAsync(() -> submit(ali, task, WRONG));
                assertThat(repeat).succeedsWithin(Duration.ofSeconds(3)).satisfies(r -> r.expect(202));
            } finally {
                connection.rollback();
            }
        }
    }

    @Test
    void repeatIsAcceptedAfterTheDeadlineAndAfterTheGame() {
        Room room = room();
        Student ali = join(room.pin(), "Ali");
        Student vali = join(room.pin(), "Vali");
        String task = startFirstQuestion(room.teacher(), room.id());
        submit(ali, task, SOLUTION).expect(202);
        clock.advance(Duration.ofSeconds(123));
        awaitStatus(room.teacher(), room.id(), "REVEAL");

        submit(ali, task, SOLUTION).expect(202);
        submit(vali, task, SOLUTION).expectError(409, "TOO_LATE");
        command(room.teacher(), room.id(), "end", "REVEAL", 0).expect(204);
        command(room.teacher(), room.id(), "end", "PODIUM", 0).expect(204);
        submit(ali, task, SOLUTION).expect(202);
    }

    @Test
    void stateAndReadyAreLimitedPerPlayer() {
        Room room = room();
        Student ali = join(room.pin(), "Ali");
        Student vali = join(room.pin(), "Vali");
        for (int i = 0; i < 120; i++) {
            state(room.id(), ali);
        }
        for (int i = 0; i < 20; i++) {
            api.post("/api/games/" + room.id() + "/ready", ali, null).expect(204);
        }

        api.get("/api/games/" + room.id() + "/state", ali).expectError(429, "RATE_LIMITED");
        api.post("/api/games/" + room.id() + "/ready", ali, null).expectError(429, "RATE_LIMITED");
        state(room.id(), vali);
        for (int i = 0; i < 130; i++) {
            state(room.id(), room.teacher());
        }
    }

    // --- QR havolasidagi kod

    @Test
    void qrCodeWorksWhileTheAddressIsBlockedForWrongPins() {
        Room room = room();
        useUpWrongPins(60);
        tryJoin(room.pin(), "Ali").expectError(429, "RATE_LIMITED");
        check(room.pin(), null).expectError(429, "RATE_LIMITED");

        check(room.pin(), room.code()).expect(204);
        for (int i = 0; i < 60; i++) {
            joinByCode(room.pin(), room.code(), "O'quvchi " + i).expect(201);
        }

        joinByCode(room.pin(), room.code(), "Yana biri").expectError(409, "GAME_FULL");
    }

    /** Aks holda kod maydoni PIN larni cheklovsiz taxmin qilish yo'li bo'lib qolardi. */
    @Test
    void wrongCodeIsCountedLikeATypedPin() {
        Room room = room();
        Room other = room();
        joinByCode(room.pin(), other.code(), "Ali").expect(201);
        for (int i = 0; i < 60; i++) {
            joinByCode("000000", other.code(), "Ali").expectError(404, "PIN_NOT_FOUND");
        }

        joinByCode(room.pin(), other.code(), "Vali").expectError(429, "RATE_LIMITED");
        check(room.pin(), "x".repeat(22)).expectError(429, "RATE_LIMITED");
    }

    @Test
    void codeGivesNoOtherPrivileges() {
        Room room = room();
        joinByCode(room.pin(), room.code(), "Ali").expect(201);
        joinByCode(room.pin(), room.code(), "ALI").expectError(409, "NICKNAME_TAKEN");
        joinByCode(room.pin(), room.code(), " ").expectError(400, "VALIDATION");
        api.put("/api/games/" + room.id() + "/lock", room.teacher(), Map.of("locked", true)).expect(204);
        joinByCode(room.pin(), room.code(), "Vali").expectError(409, "GAME_LOCKED");
        check(room.pin(), room.code()).expectError(409, "GAME_LOCKED");
    }

    @Test
    void codeStopsWorkingWhenTheGameIsOver() {
        Room room = room();
        Student ali = join(room.pin(), "Ali");
        assertThat(state(room.id(), ali).toString()).doesNotContain(room.code()).doesNotContain("joinCode");
        api.get("/api/games/" + room.id() + "/state", teacher()).expectError(404, "NOT_FOUND");
        startFirstQuestion(room.teacher(), room.id());
        assertThat(joinCode(room.teacher(), room.id())).isEqualTo(room.code());
        command(room.teacher(), room.id(), "end", "QUESTION", 0).expect(204);
        joinByCode(room.pin(), room.code(), "Vali").expectError(409, "GAME_OVER");
        command(room.teacher(), room.id(), "end", "PODIUM", 0).expect(204);

        joinByCode(room.pin(), room.code(), "Vali").expectError(404, "PIN_NOT_FOUND");
        assertThat(state(room.id(), room.teacher()).get("host").get("joinCode").isNull()).isTrue();
        // PIN endi boshqa o'yinniki bo'lsa ham eski kod unga kiritmaydi.
        Room next = room();
        jdbc.update("update game set pin = ? where id = ?", room.pin(), UUID.fromString(next.id()));
        // Tugagan o'yinning kodi ham bitta noto'g'ri PIN bo'lib sanalgan.
        useUpWrongPins(59);
        joinByCode(room.pin(), room.code(), "Vali").expectError(429, "RATE_LIMITED");
        joinByCode(room.pin(), next.code(), "Vali").expect(201);
    }

    @Test
    void teacherGetsTheConfiguredAddressAndJudgeStatus() {
        Room room = room();

        JsonNode host = state(room.id(), room.teacher()).get("host");

        assertThat(host.get("joinAddress").asString()).isEqualTo("http://localhost:5173");
        assertThat(host.get("judgeWorking").asBoolean()).isTrue();
    }

    // --- Chegaralar

    private static List<Reply> inParallel(int count, Callable<Reply> call) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(count)) {
            List<Reply> replies = new ArrayList<>();
            for (Future<Reply> future : pool.invokeAll(Collections.nCopies(count, call))) {
                replies.add(future.get());
            }
            return replies;
        }
    }

    @Test
    void fiveOpenGamesPerTeacherEvenInParallel() throws Exception {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 1);

        List<Reply> replies = inParallel(10, () -> api.post("/api/games", teacher, Map.of("quizId", quizId)));

        assertThat(replies).filteredOn(r -> r.status() == 201).hasSize(5);
        assertThat(replies).filteredOn(r -> r.body().contains("TOO_MANY_GAMES")).hasSize(5);
        String open = api.get("/api/games?state=open", teacher).expect(200).get("items").get(0).get("id").asString();
        command(teacher, open, "end", "LOBBY", -1).expect(204);
        game(teacher, quizId);
        Teacher other = teacher();
        game(other, quiz(other, 1));
    }

    @Test
    void twoHundredQuizzesPerTeacher() {
        Teacher teacher = teacher();
        String first = quiz(teacher, 0);
        jdbc.update("""
                insert into quiz (id, teacher_id, title, created_at, updated_at)
                select gen_random_uuid(), teacher_id, title, created_at, updated_at from quiz, generate_series(1, 199)
                where id = ?""", UUID.fromString(first));

        api.post("/api/quizzes", teacher, Map.of("title", "Ortiqcha")).expectError(409, "TOO_MANY_QUIZZES");
        api.delete("/api/quizzes/" + first, teacher).expect(204);
        quiz(teacher, 0);
    }

    @Test
    void creatingIsRateLimited() {
        Teacher teacher = teacher();
        for (int i = 0; i < 60; i++) {
            api.post("/api/quizzes", teacher, Map.of("title", "O'yin " + i)).expect(201);
        }
        api.post("/api/quizzes", teacher, Map.of("title", "Yana")).expectError(429, "RATE_LIMITED");
    }
}
