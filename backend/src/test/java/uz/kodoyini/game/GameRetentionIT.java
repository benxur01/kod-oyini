package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;

/** Eski o'yinlar o'zi o'chadi, hisobotni o'qituvchi ham o'chira oladi. */
class GameRetentionIT extends IntegrationTest {

    private static final List<String> TABLES = List.of("game_task", "player", "submission");

    @Autowired
    private GameRetention retention;
    @Autowired
    private GameRepository games;
    @Autowired
    private TransactionTemplate tx;

    private record Played(Teacher teacher, String id, Student student) {
    }

    private Played play(boolean finish) {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        Student ali = join(game.get("pin").asString(), "Ali");
        String task = startFirstQuestion(teacher, id);
        submit(ali, task, SOLUTION).expect(202);
        awaitStatus(teacher, id, "REVEAL");
        if (finish) {
            command(teacher, id, "end", "REVEAL", 0).expect(204);
            command(teacher, id, "end", "PODIUM", 0).expect(204);
        }
        return new Played(teacher, id, ali);
    }

    private void age(String gameId, String interval) {
        // Serverning soati testlarda oldinga surilgan bo'lishi mumkin.
        jdbc.update("update game set finished_at = ?::timestamptz - ?::interval where id = ?",
                clock.instant().toString(), interval, UUID.fromString(gameId));
    }

    private boolean exists(String gameId) {
        return games.existsById(UUID.fromString(gameId));
    }

    private int leftovers(String gameId) {
        return TABLES.stream().mapToInt(table -> jdbc.queryForObject(
                "select count(*) from " + table + " where game_id = ?", Integer.class, UUID.fromString(gameId))).sum();
    }

    @Test
    void onlyFinishedGamesOlderThanAYearAreDeletedWithEverythingInThem() {
        Played old = play(true);
        Played recent = play(true);
        Played open = play(false);
        age(old.id(), "12 months 1 day");
        age(recent.id(), "11 months 25 days");
        jdbc.update("update game set created_at = created_at - interval '3 years' where id = ?",
                UUID.fromString(open.id()));
        assertThat(leftovers(old.id())).isEqualTo(3);

        retention.deleteOld();
        retention.deleteOld();

        assertThat(exists(old.id())).isFalse();
        assertThat(leftovers(old.id())).isZero();
        assertThat(exists(recent.id())).isTrue();
        assertThat(leftovers(recent.id())).isEqualTo(3);
        assertThat(exists(open.id())).isTrue();
        // Savollar to'plami va hisob joyida.
        assertThat(api.get("/api/quizzes", old.teacher()).expect(200).get("total").asInt()).isEqualTo(1);
        api.get("/api/games/" + old.id() + "/report", old.teacher()).expectError(404, "NOT_FOUND");
    }

    @Test
    void worksInBatchesAndTwoRunsAtOnceAreSafe() {
        Played sample = play(true);
        age(sample.id(), "2 years");
        jdbc.update("""
                insert into game (id, teacher_id, quiz_title, pin, status, current_index, task_count, locked, created_at,
                    finished_at, last_activity_at, seq)
                select gen_random_uuid(), teacher_id, 'Eski', pin, status, current_index, task_count, locked, created_at,
                    finished_at, last_activity_at, seq from game, generate_series(1, 44) where id = ?""",
                UUID.fromString(sample.id()));
        UUID teacherId = jdbc.queryForObject("select teacher_id from game where id = ?", UUID.class,
                UUID.fromString(sample.id()));
        Integer first = tx.execute(s -> games.deleteFinishedBefore(clock.instant(), 3));
        assertThat(first).isEqualTo(3);

        CompletableFuture.allOf(CompletableFuture.runAsync(retention::deleteOld),
                CompletableFuture.runAsync(retention::deleteOld)).join();
        retention.deleteOld();

        assertThat(jdbc.queryForObject("select count(*) from game where teacher_id = ?", Integer.class, teacherId))
                .isZero();
    }

    @Test
    void zeroMonthsMeansKeepForever() {
        Played old = play(true);
        age(old.id(), "50 years");

        new GameRetention(games, tx, clock, 0).deleteOld();

        assertThat(exists(old.id())).isTrue();
        assertThatThrownBy(() -> new GameRetention(games, tx, clock, -1)).hasMessageContaining("RETENTION_MONTHS");
        retention.deleteOld();
        assertThat(exists(old.id())).isFalse();
    }

    @Test
    void teacherDeletesOnlyOwnFinishedGame() {
        Played played = play(true);
        Played open = play(false);
        String path = "/api/games/" + played.id();

        api.delete(path, teacher()).expectError(404, "NOT_FOUND");
        api.delete(path, played.student()).expectError(401, "UNAUTHENTICATED");
        api.delete("/api/games/" + open.id(), open.teacher()).expectError(409, "WRONG_PHASE");
        assertThat(exists(played.id())).isTrue();

        api.delete(path, played.teacher()).expect(204);

        assertThat(leftovers(played.id())).isZero();
        api.get(path + "/report", played.teacher()).expectError(404, "NOT_FOUND");
        api.get(path + "/state", played.student()).expectError(401, "UNAUTHENTICATED");
        api.delete(path, played.teacher()).expectError(404, "NOT_FOUND");
        assertThat(api.get("/api/games?state=finished", played.teacher()).expect(200).get("total").asInt()).isZero();
        assertThat(exists(open.id())).isTrue();
        api.post("/api/games", played.teacher(), Map.of("quizId", api.get("/api/quizzes", played.teacher())
                .expect(200).get("items").get(0).get("id").asString())).expect(201);
    }
}
