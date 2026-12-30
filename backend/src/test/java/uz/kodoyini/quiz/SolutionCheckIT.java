package uz.kodoyini.quiz;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

import com.zaxxer.hikari.HikariDataSource;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;
import uz.kodoyini.judge.Judge;
import uz.kodoyini.judge.TestOutcome;

class SolutionCheckIT extends IntegrationTest {

    @MockitoSpyBean
    private Judge judge;
    @Autowired
    private DataSource dataSource;

    private String path(String quizId, String taskId) {
        return "/api/quizzes/" + quizId + "/tasks/" + taskId + "/check";
    }

    private String task(Teacher teacher, String quizId, String solution) {
        Map<String, Object> input = taskInput("Tekshiriladi");
        input.put("solution", solution);
        return api.post("/api/quizzes/" + quizId + "/tasks", teacher, input).expect(201).get("id").asString();
    }

    @Test
    void savedSolutionIsCheckedWithAllTests() {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 0);

        JsonNode good = api.post(path(quizId, task(teacher, quizId, SOLUTION)), teacher, null).expect(200);
        assertThat(good.get("status").asString()).isEqualTo("GRADED");
        assertThat(good.get("passed").asInt()).isEqualTo(4);
        assertThat(good.get("taskVersion").asInt()).isZero();
        assertThat(good.get("tests").get(0).get("kind").asString()).isEqualTo("SAMPLE");
        assertThat(good.get("tests").get(3).get("kind").asString()).isEqualTo("HIDDEN");

        JsonNode partial = api.post(path(quizId, task(teacher, quizId, PARTIAL)), teacher, null).expect(200);
        assertThat(partial.get("passed").asInt()).isEqualTo(2);
        assertThat(partial.get("total").asInt()).isEqualTo(4);
        JsonNode failed = partial.get("tests").get(2);
        assertThat(failed.propertyNames())
                .containsExactlyInAnyOrder("kind", "index", "passed", "reason", "expected", "actual");
        assertThat(failed.get("reason").asString()).isEqualTo("DIFFERENT");
        assertThat(failed.get("expected").asString()).isEqualTo("1");

        api.post(path(quizId, task(teacher, quizId, "")), teacher, null).expectError(400, "VALIDATION");
    }

    @Test
    void onlyTheOwnerCanCheck() {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 1);
        String taskId = task(teacher, quizId, SOLUTION);
        Student student = join(game(teacher, quizId).get("pin").asString(), "Ali");

        api.post(path(quizId, taskId), teacher(), null).expectError(404, "NOT_FOUND");
        api.post(path(quiz(teacher, 0), taskId), teacher, null).expectError(404, "NOT_FOUND");
        api.post(path(quizId, taskId), student, null).expectError(401, "UNAUTHENTICATED");
        api.post(path(quizId, taskId), null, null).expectError(401, "UNAUTHENTICATED");
    }

    @Test
    void twentyPerMinute() {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 0);
        String taskId = task(teacher, quizId, SOLUTION);
        for (int i = 0; i < 20; i++) {
            api.post(path(quizId, taskId), teacher, null).expect(200);
        }

        api.post(path(quizId, taskId), teacher, null).expectError(429, "RATE_LIMITED");
    }

    /** Tekshiruvchi sekin bo'lsa ham baza ulanishi band turmaydi, javob esa keyin baribir keladi. */
    @Test
    void waitingHoldsNoDatabaseConnection() throws Exception {
        CompletableFuture<List<TestOutcome>> slow = new CompletableFuture<>();
        CompletableFuture<Void> asked = new CompletableFuture<>();
        doAnswer(call -> {
            asked.complete(null);
            return slow;
        }).when(judge).check(any());
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 0);
        String taskId = task(teacher, quizId, SOLUTION);

        CompletableFuture<Reply> reply = CompletableFuture.supplyAsync(
                () -> api.post(path(quizId, taskId), teacher, null));
        asked.get(10, TimeUnit.SECONDS);
        HikariDataSource pool = dataSource.unwrap(HikariDataSource.class);
        await().untilAsserted(() -> assertThat(pool.getHikariPoolMXBean().getActiveConnections()).isZero());
        api.post(path(quizId, taskId), teacher, null).expectError(429, "RATE_LIMITED");
        assertThat(reply).isNotDone();

        slow.complete(List.of());
        assertThat(reply.get(10, TimeUnit.SECONDS).expect(200).get("status").asString()).isEqualTo("UNAVAILABLE");
    }
}
