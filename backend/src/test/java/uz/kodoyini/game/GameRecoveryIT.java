package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.core.RedisCallback;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;

/** Redis bo'shab qolsa yoki server qayta ishga tushsa, ball va javoblar yo'qolmaydi. */
class GameRecoveryIT extends IntegrationTest {

    @Autowired
    private GameClock gameClock;

    private void flushRedis() {
        redis.execute((RedisCallback<Void>) (RedisConnection connection) -> {
            connection.serverCommands().flushAll();
            return null;
        });
    }

    @Test
    void startupRecoveryContinuesTheGameFromTheDatabase() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        Student ali = join(game.get("pin").asString(), "Ali");
        join(game.get("pin").asString(), "Vali");
        String task = startFirstQuestion(teacher, id);
        submit(ali, task, SOLUTION).expect(202);
        awaitAnswerStatus(id, "CORRECT");
        // Server javobni yozib, tekshirishga ulgurmay o'chgan holat.
        jdbc.update("update submission set status = 'PENDING', passed = 0 where game_id = ?", UUID.fromString(id));
        flushRedis();

        gameClock.recover();

        awaitAnswerStatus(id, "CORRECT");
        assertThat(redis.opsForZSet().score(GameClock.DEADLINES, id)).isNotNull();
        clock.advance(Duration.ofSeconds(123));
        awaitStatus(teacher, id, "REVEAL");
        assertThat(state(id, ali).get("me").get("score").asInt()).isBetween(950, 1000);
    }

    /** Server savol tugashiga 2 soniya qolganda yondi: o'sha orada kutib turgan javob rad etilmaydi, tezlik balisiz olinadi. */
    @Test
    void answerWaitingForTheRestartedServerIsNotLost() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        Student ali = join(game.get("pin").asString(), "Ali");
        join(game.get("pin").asString(), "Vali");
        String task = startFirstQuestion(teacher, id);
        clock.advance(Duration.ofSeconds(117));

        gameClock.recover();
        clock.advance(Duration.ofSeconds(12));

        submit(ali, task, SOLUTION).expect(202);
        awaitAnswerStatus(id, "CORRECT");
        clock.advance(Duration.ofSeconds(12));
        awaitStatus(teacher, id, "REVEAL");
        assertThat(state(id, ali).get("me").get("score").asInt()).isEqualTo(500);
    }

    /** Aks holda ilk so'rovlar tiklanmagan o'yinga tushib, TOO_LATE olardi. */
    @Test
    void recoveryRunsBeforeTheWebServerStarts() {
        assertThat(gameClock.getPhase()).isLessThan(WebServerApplicationContext.START_STOP_LIFECYCLE_PHASE);
    }

    @Test
    void runningServerSurvivesRedisFlush() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        join(game.get("pin").asString(), "Ali");
        startFirstQuestion(teacher, id);

        flushRedis();
        clock.advance(Duration.ofSeconds(123));

        // Redis'da muddat yo'q: 5 soniyalik solishtirish bazadan topadi.
        awaitStatus(teacher, id, "REVEAL");
    }

    private void awaitAnswerStatus(String gameId, String status) {
        await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(jdbc.queryForObject(
                "select status from submission where game_id = ?", String.class, UUID.fromString(gameId)))
                .isEqualTo(status));
    }
}
