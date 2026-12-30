package uz.kodoyini.quiz;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;

class QuizIT extends IntegrationTest {

    private static List<String> values(JsonNode array, String field) {
        return array.valueStream().map(n -> n.get(field).asString()).toList();
    }

    @Test
    void crud() {
        Teacher teacher = teacher();
        String id = api.post("/api/quizzes", teacher, Map.of("title", "  Vorislik ")).expect(201).get("id").asString();
        JsonNode task = api.post("/api/quizzes/" + id + "/tasks", teacher, taskInput("Bank hisobi")).expect(201);
        assertThat(task.get("position").asInt()).isZero();
        assertThat(task.get("hiddenTests")).hasSize(3);

        api.patch("/api/quizzes/" + id, teacher, Map.of("title", "Meros")).expect(200);
        JsonNode quiz = api.get("/api/quizzes/" + id, teacher).expect(200);
        assertThat(quiz.get("title").asString()).isEqualTo("Meros");
        assertThat(quiz.get("tasks").get(0).get("hiddenTests").get(0).get("check").asString())
                .isEqualTo("print(MAXFIY)");
        assertThat(quiz.get("tasks").get(0).get("solution").asString()).isEqualTo(SOLUTION);

        api.delete("/api/quizzes/" + id, teacher).expect(204);
        api.get("/api/quizzes/" + id, teacher).expectError(404, "NOT_FOUND");
    }

    @Test
    void listIsPagedAndSearchable() {
        Teacher teacher = teacher();
        for (String title : List.of("Fayllar", "Klass 100%", "Klass metodlari")) {
            api.post("/api/quizzes", teacher, Map.of("title", title)).expect(201);
        }
        api.post("/api/quizzes", teacher(), Map.of("title", "Klass begona")).expect(201);

        JsonNode page = api.get("/api/quizzes?q=KLASS&page=0&size=1", teacher).expect(200);
        assertThat(page.get("total").asInt()).isEqualTo(2);
        assertThat(page.get("items")).hasSize(1);
        assertThat(page.get("items").get(0).get("lastPlayedAt").isNull()).isTrue();
        assertThat(values(api.get("/api/quizzes?q=0%25", teacher).expect(200).get("items"), "title"))
                .containsExactly("Klass 100%");
    }

    @Test
    void otherTeachersQuizIsNotFound() {
        Teacher owner = teacher();
        Teacher stranger = teacher();
        String id = quiz(owner, 1);
        String taskId = api.get("/api/quizzes/" + id, owner).expect(200).get("tasks").get(0).get("id").asString();

        api.get("/api/quizzes/" + id, stranger).expectError(404, "NOT_FOUND");
        api.patch("/api/quizzes/" + id, stranger, Map.of("title", "x")).expectError(404, "NOT_FOUND");
        api.delete("/api/quizzes/" + id, stranger).expectError(404, "NOT_FOUND");
        api.post("/api/quizzes/" + id + "/tasks", stranger, taskInput("x")).expectError(404, "NOT_FOUND");
        api.delete("/api/quizzes/" + id + "/tasks/" + taskId, stranger).expectError(404, "NOT_FOUND");
        api.post("/api/games", stranger, Map.of("quizId", id)).expectError(404, "NOT_FOUND");
    }

    @Test
    void staleVersionIsRejectedButReorderDoesNotBumpIt() {
        Teacher teacher = teacher();
        String id = quiz(teacher, 2);
        List<String> ids = values(api.get("/api/quizzes/" + id, teacher).expect(200).get("tasks"), "id");
        api.put("/api/quizzes/" + id + "/tasks/order", teacher, Map.of("taskIds", ids.reversed())).expect(204);

        Map<String, Object> input = taskInput("Yangi nom");
        input.put("version", 0);
        JsonNode updated = api.put("/api/quizzes/" + id + "/tasks/" + ids.get(0), teacher, input).expect(200);

        assertThat(updated.get("version").asInt()).isEqualTo(1);
        assertThat(updated.get("position").asInt()).isEqualTo(1);
        api.put("/api/quizzes/" + id + "/tasks/" + ids.get(0), teacher, input).expectError(409, "VERSION_CONFLICT");
    }

    @Test
    void reorderAndDeleteKeepPositionsDense() {
        Teacher teacher = teacher();
        String id = quiz(teacher, 4);
        List<String> ids = new ArrayList<>(
                values(api.get("/api/quizzes/" + id, teacher).expect(200).get("tasks"), "id"));

        api.put("/api/quizzes/" + id + "/tasks/order", teacher, Map.of("taskIds", ids.subList(0, 3)))
                .expectError(400, "VALIDATION");
        api.put("/api/quizzes/" + id + "/tasks/order", teacher, Map.of("taskIds", ids.reversed())).expect(204);
        api.delete("/api/quizzes/" + id + "/tasks/" + ids.get(2), teacher).expect(204);

        JsonNode tasks = api.get("/api/quizzes/" + id, teacher).expect(200).get("tasks");
        assertThat(values(tasks, "id")).containsExactly(ids.get(3), ids.get(1), ids.get(0));
        assertThat(values(tasks, "position")).containsExactly("0", "1", "2");
    }

    @Test
    void importFromLibrary() {
        Teacher teacher = teacher();
        String id = quiz(teacher, 1);

        JsonNode added = api.post("/api/quizzes/" + id + "/tasks/import", teacher,
                Map.of("libraryIds", List.of("51-3", "49-1"))).expect(201);

        assertThat(values(added, "title")).containsExactly("Bank hisobi", "Birinchi klass");
        assertThat(values(added, "position")).containsExactly("1", "2");
        assertThat(added.get(0).get("solution").asString()).contains("def withdraw");
        api.post("/api/quizzes/" + id + "/tasks/import", teacher, Map.of("libraryIds", List.of("49-1", "1-1")))
                .expectError(400, "VALIDATION");
        assertThat(api.get("/api/quizzes/" + id, teacher).expect(200).get("tasks")).hasSize(3);
    }

    @Test
    void atMostFiftyTasks() {
        Teacher teacher = teacher();
        String id = quiz(teacher, 1);
        List<String> all = api.get("/api/library/tasks", teacher).expect(200).valueStream()
                .map(n -> n.get("id").asString()).toList();

        api.post("/api/quizzes/" + id + "/tasks/import", teacher, Map.of("libraryIds", all))
                .expectError(400, "VALIDATION");
        api.post("/api/quizzes/" + id + "/tasks/import", teacher, Map.of("libraryIds", all.subList(0, 49)))
                .expect(201);
        api.post("/api/quizzes/" + id + "/tasks", teacher, taskInput("51")).expectError(400, "VALIDATION");
        assertThat(values(api.get("/api/quizzes/" + id, teacher).expect(200).get("tasks"), "position"))
                .containsExactlyElementsOf(IntStream.range(0, 50).mapToObj(String::valueOf).toList());
    }

    @Test
    void deletingAQuizKeepsPastGames() {
        Teacher teacher = teacher();
        String quizId = quiz(teacher, 1);
        String gameId = game(teacher, quizId).get("id").asString();
        startFirstQuestion(teacher, gameId);
        assertThat(api.get("/api/quizzes", teacher).expect(200).get("items").get(0).get("lastPlayedAt").isNull())
                .isFalse();

        api.delete("/api/quizzes/" + quizId, teacher).expect(204);

        assertThat(state(gameId, teacher).get("task").get("title").asString()).isEqualTo("Savol 0");
        assertThat(api.get("/api/games/" + gameId + "/report", teacher).expect(200).get("quizTitle").asString())
                .isEqualTo("Klass metodlari");
    }
}
