package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.persistence.EntityManagerFactory;
import java.time.Duration;
import java.util.List;
import java.util.stream.IntStream;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;

/** GET /api/games: ochiq o'yinga qaytish va hisobotlar ro'yxati. */
class GameListIT extends IntegrationTest {

    @Autowired
    private EntityManagerFactory factory;

    private JsonNode list(Teacher teacher, String query) {
        return api.get("/api/games" + query, teacher).expect(200);
    }

    private static List<String> ids(JsonNode page) {
        return page.get("items").valueStream().map(n -> n.get("id").asString()).toList();
    }

    private String newGame(Teacher teacher, String quizId) {
        clock.advance(Duration.ofSeconds(1));
        return game(teacher, quizId).get("id").asString();
    }

    private void finish(Teacher teacher, String gameId) {
        startFirstQuestion(teacher, gameId);
        command(teacher, gameId, "end", "QUESTION", 0).expect(204);
        command(teacher, gameId, "end", "PODIUM", 0).expect(204);
    }

    @Test
    void openAndFinishedGames() {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 2);
        String other = quiz(teacher, 1);
        String finished = newGame(teacher, quizId);
        String pin = state(finished, teacher).get("pin").asString();
        join(pin, "Ali");
        String kicked = join(pin, "Vali").playerId();
        api.delete("/api/games/" + finished + "/players/" + kicked, teacher).expect(204);
        finish(teacher, finished);
        String cancelled = newGame(teacher, quizId);
        command(teacher, cancelled, "end", "LOBBY", -1).expect(204);
        String lobby = newGame(teacher, quizId);
        String playing = newGame(teacher, other);
        startFirstQuestion(teacher, playing);
        Teacher stranger = teacher();
        newGame(stranger, quiz(stranger, 1));

        JsonNode open = list(teacher, "?state=open");
        assertThat(ids(open)).containsExactly(playing, lobby);
        assertThat(open.get("total").asInt()).isEqualTo(2);
        JsonNode waiting = open.get("items").get(1);
        assertThat(waiting.propertyNames()).containsExactlyInAnyOrder("id", "quizId", "quizTitle", "pin", "status",
                "index", "total", "playerCount", "createdAt", "startedAt", "finishedAt");
        assertThat(waiting.get("pin").asString()).matches("[1-9][0-9]{5}");
        assertThat(waiting.get("index").asInt()).isEqualTo(-1);
        assertThat(waiting.get("total").asInt()).isEqualTo(2);
        assertThat(waiting.get("startedAt").isNull()).isTrue();

        // Boshlanmasdan yopilgan o'yin hisobotlar orasida yo'q.
        JsonNode done = list(teacher, "?state=finished");
        assertThat(ids(done)).containsExactly(finished);
        JsonNode row = done.get("items").get(0);
        assertThat(row.get("pin").isNull()).isTrue();
        assertThat(row.get("playerCount").asInt()).isEqualTo(1);
        assertThat(row.get("quizId").asString()).isEqualTo(quizId);
        assertThat(row.get("finishedAt").isNull()).isFalse();

        assertThat(ids(list(teacher, ""))).containsExactly(playing, lobby, finished);
        assertThat(ids(list(teacher, "?quizId=" + quizId))).containsExactly(lobby, finished);
        assertThat(ids(list(teacher, "?state=open&quizId=" + other))).containsExactly(playing);
        assertThat(ids(list(teacher, "?page=1&size=2"))).containsExactly(finished);
        assertThat(list(teacher, "?page=1&size=2").get("total").asInt()).isEqualTo(3);
        api.get("/api/games?size=101", teacher).expectError(400, "VALIDATION");

        // Quiz o'chsa ham hisobot ro'yxatda qoladi.
        api.delete("/api/quizzes/" + quizId, teacher).expect(204);
        JsonNode orphan = list(teacher, "?state=finished").get("items").get(0);
        assertThat(orphan.get("quizId").isNull()).isTrue();
        assertThat(orphan.get("quizTitle").asString()).isEqualTo("Klass metodlari");
        assertThat(list(teacher, "?state=open").get("items").get(1).get("total").asInt()).isZero();
    }

    @Test
    void listTakesTheSameNumberOfQueriesForAnyLength() {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 1);
        for (int i = 0; i < 12; i++) {
            finish(teacher, newGame(teacher, quizId));
        }
        Statistics statistics = factory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        try {
            long small = queries(statistics, () -> list(teacher, "?size=2"));
            assertThat(queries(statistics, () -> list(teacher, "?size=10"))).isEqualTo(small).isLessThanOrEqualTo(2);
        } finally {
            statistics.setStatisticsEnabled(false);
        }
    }

    /** Orqa fondagi vazifalarning so'rovi ham sanalib qolishi mumkin, shuning uchun bir necha o'lchovning eng kichigi. */
    private static long queries(Statistics statistics, Runnable work) {
        return IntStream.range(0, 5).mapToLong(i -> {
            statistics.clear();
            work.run();
            return statistics.getPrepareStatementCount();
        }).min().orElseThrow();
    }
}
