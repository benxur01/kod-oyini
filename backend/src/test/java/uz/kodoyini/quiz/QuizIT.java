package uz.kodoyini.quiz;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;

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
    void descriptionIsOptionalAndKept() {
        Teacher teacher = teacher();
        JsonNode created = api.post("/api/quizzes", teacher, Map.of("title", "Vorislik")).expect(201);
        assertThat(created.get("description").asString()).isEmpty();
        String path = "/api/quizzes/" + created.get("id").asString();

        assertThat(api.patch(path, teacher, Map.of("title", "Meros", "description", " 7-sinf uchun ")).expect(200)
                .get("description").asString()).isEqualTo("7-sinf uchun");
        assertThat(api.patch(path, teacher, Map.of("title", "Yana")).expect(200).get("description").asString())
                .isEqualTo("7-sinf uchun");
        api.patch(path, teacher, Map.of("title", "Meros", "description", "a".repeat(501))).expectError(400, "VALIDATION");
        api.patch(path, teacher, Map.of("title", "Meros", "description", "a".repeat(500))).expect(200);
    }

    @Test
    void choiceQuestionsAreStoredAndChanged() {
        Teacher teacher = teacher();
        String id = quizOf(teacher, choiceInput("  Bu kod\nnima chiqaradi? ", 1), trueFalseInput("Shundaymi?", false));
        JsonNode tasks = api.get("/api/quizzes/" + id, teacher).expect(200).get("tasks");

        assertThat(values(tasks, "title")).containsExactly("Bu kod nima chiqaradi?", "Shundaymi?");
        assertThat(tasks.get(0).get("statement").asString()).isEqualTo("Bu kod\nnima chiqaradi?");
        assertThat(tasks.get(0).get("answers").get(1).toString()).isEqualTo("{\"text\":\"tuple\",\"correct\":true}");
        assertThat(tasks.get(1).get("points").asString()).isEqualTo("STANDARD");
        assertThat(tasks.get(1).get("answers").toString()).isEqualTo(
                "[{\"text\":\"To'g'ri\",\"correct\":false},{\"text\":\"Noto'g'ri\",\"correct\":true}]");

        // Turi almashsa eski turning maydonlari qolmaydi
        Map<String, Object> code = taskInput("Kod savoli");
        code.put("version", 0);
        code.put("points", "NONE");
        JsonNode changed = api.put("/api/quizzes/" + id + "/tasks/" + tasks.get(0).get("id").asString(), teacher, code).expect(200);
        assertThat(changed.get("type").asString()).isEqualTo("CODE");
        assertThat(changed.get("points").asString()).isEqualTo("NONE");
        assertThat(changed.get("answers")).isEmpty();
        assertThat(changed.get("codeBlock").asString()).isEmpty();
    }

    /** Faqat o'ynasa bo'ladigan savol saqlanadi, aks holda nima yetishmasligi maydoni bilan aytiladi. */
    @Test
    void incompleteChoiceQuestionIsRefusedWithTheReason() {
        Teacher teacher = teacher();
        String path = "/api/quizzes/" + quizOf(teacher) + "/tasks";
        Map<String, Object> yes = Map.of("text", "a", "correct", true);
        Map<String, Object> no = Map.of("text", "b", "correct", false);
        Map<String, Map<String, Object>> cases = Map.of(
                "statement", Map.of("statement", " "),
                "statement 301", Map.of("statement", "a".repeat(301)),
                "codeBlock", Map.of("codeBlock", "a".repeat(2_001)),
                "answers", Map.of("answers", List.of(yes)),
                "answers yo'q to'g'ri", Map.of("answers", List.of(no, no)),
                "answers 5", Map.of("answers", List.of(yes, no, no, no, no)),
                "answers[1].text", Map.of("answers", List.of(yes, Map.of("text", " ", "correct", false))),
                "answers[0].text", Map.of("answers", List.of(Map.of("text", "a".repeat(121), "correct", true), no)),
                "timeLimitSeconds", Map.of("timeLimitSeconds", 4),
                "timeLimitSeconds 241", Map.of("timeLimitSeconds", 241));
        cases.forEach((name, change) -> {
            Map<String, Object> input = choiceInput("Savol?", 1);
            input.putAll(change);
            Reply reply = api.post(path, teacher, input);
            reply.expectError(400, "VALIDATION");
            assertThat(values(reply.expect(400).get("errors"), "field")).as(name).containsExactly(name.split(" ")[0]);
        });
        Map<String, Object> both = trueFalseInput("Shundaymi?", true);
        both.put("answers", List.of(yes, yes));
        api.post(path, teacher, both).expectError(400, "VALIDATION");
        both.put("answers", List.of(yes, no, no));
        api.post(path, teacher, both).expectError(400, "VALIDATION");
        // Kod savolida chegara eskicha
        Map<String, Object> code = taskInput("Kod");
        code.put("timeLimitSeconds", 5);
        api.post(path, teacher, code).expectError(400, "VALIDATION");

        for (Map<String, Object> limit : List.<Map<String, Object>>of(Map.of("timeLimitSeconds", 5), Map.of("timeLimitSeconds", 240),
                Map.of("answers", List.of(yes, no)), Map.of("statement", "a".repeat(300)))) {
            Map<String, Object> input = choiceInput("Savol?", 1);
            input.putAll(limit);
            api.post(path, teacher, input).expect(201);
        }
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

    // ---- nusxa, takroriy so'rov, ro'yxat

    /** To'liq nusxa: hamma maydon, yashirin testlar va tartib. Nusxaning o'zi mustaqil. */
    @Test
    void copyHasEveryQuestionAndIsIndependent() {
        Teacher teacher = teacher();
        Map<String, Object> twice = trueFalseInput("Shundaymi?", false);
        twice.put("points", "DOUBLE");
        String id = quizOf(teacher, taskInput("Bank hisobi"), choiceInput("Qaysi biri?", 2), twice);
        api.patch("/api/quizzes/" + id, teacher, Map.of("title", "Meros", "description", "7-sinf")).expect(200);
        JsonNode source = api.get("/api/quizzes/" + id, teacher).expect(200);

        JsonNode copy = api.post("/api/quizzes/" + id + "/copy", teacher, null).expect(201);

        assertThat(copy.get("title").asString()).isEqualTo("Meros (nusxa)");
        assertThat(copy.get("description").asString()).isEqualTo("7-sinf");
        assertThat(withoutIds(copy)).isEqualTo(withoutIds(source));
        String copyId = copy.get("id").asString();
        assertThat(copyId).isNotEqualTo(id);
        assertThat(api.get("/api/quizzes/" + copyId, teacher).expect(200)).isEqualTo(copy);

        api.delete("/api/quizzes/" + id, teacher).expect(204);
        assertThat(api.get("/api/quizzes/" + copyId, teacher).expect(200).get("tasks")).hasSize(3);
        // Savolsiz o'yin ham nusxalanadi
        api.post("/api/quizzes/" + quizOf(teacher) + "/copy", teacher, null).expect(201);
    }

    private static String withoutIds(JsonNode quiz) {
        return quiz.get("tasks").toString().replaceAll("\"(id|version)\":(\"[^\"]*\"|\\d+),", "");
    }

    @Test
    void copyFollowsOwnershipAndLimits() {
        Teacher teacher = teacher();
        String id = quizOf(teacher, choiceInput("Qaysi biri?", 2));
        String path = "/api/quizzes/" + id + "/copy";
        api.post(path, teacher(), null).expectError(404, "NOT_FOUND");
        api.post(path, null, null).expectError(401, "UNAUTHENTICATED");
        assertThat(api.get("/api/quizzes", teacher).expect(200).get("total").asInt()).isEqualTo(1);

        // Umumiy chegara: 200 ta o'yin
        jdbc.update("""
                insert into quiz (id, teacher_id, title, created_at, updated_at)
                select gen_random_uuid(), teacher_id, 'Ortiqcha', now(), now() from quiz, generate_series(1, 199)
                where id = ?::uuid""", id);
        api.post(path, teacher, null).expectError(409, "TOO_MANY_QUIZZES");
        jdbc.update("delete from quiz where title = 'Ortiqcha'");
        // Yaratish bilan bitta hisob: 15 daqiqada 60 ta (ikkitasi yuqorida ketdi)
        for (int i = 0; i < 58; i++) {
            api.post(path, teacher, null).expect(201);
        }
        api.post(path, teacher, null).expectError(429, "RATE_LIMITED");
        api.post("/api/quizzes", teacher, Map.of("title", "Yana")).expectError(429, "RATE_LIMITED");
    }

    /** Birinchi so'rovning javobi yo'qolgan: shu kalit bilan qaytarilsa ikkinchi o'yin paydo bo'lmaydi. */
    @Test
    void repeatedCreationWithTheSameKeyMakesOneQuiz() {
        Teacher teacher = teacher();
        String key = UUID.randomUUID().toString();
        List<CompletableFuture<String>> parallel = IntStream.range(0, 6).mapToObj(i -> CompletableFuture.supplyAsync(() ->
                api.post("/api/quizzes", teacher, Map.of("title", "Meros", "key", key)).expect(201).get("id").asString())).toList();
        assertThat(parallel.stream().map(CompletableFuture::join).distinct()).hasSize(1);
        String id = parallel.getFirst().join();
        api.post("/api/quizzes/" + id + "/tasks", teacher, choiceInput("Qaysi biri?", 2)).expect(201);

        JsonNode again = api.post("/api/quizzes", teacher, Map.of("title", "Meros 2", "description", "Yangi", "key", key)).expect(201);
        assertThat(again.get("id").asString()).isEqualTo(id);
        assertThat(again.get("title").asString()).isEqualTo("Meros 2");
        assertThat(again.get("tasks")).hasSize(1);

        String copyKey = UUID.randomUUID().toString();
        String copy = api.post("/api/quizzes/" + id + "/copy", teacher, Map.of("key", copyKey)).expect(201).get("id").asString();
        assertThat(api.post("/api/quizzes/" + id + "/copy", teacher, Map.of("key", copyKey)).expect(201).get("id").asString())
                .isEqualTo(copy);
        assertThat(api.get("/api/quizzes", teacher).expect(200).get("total").asInt()).isEqualTo(2);

        // Kalit har o'qituvchiniki alohida: begonaning o'yini qaytmaydi
        JsonNode other = api.post("/api/quizzes", teacher(), Map.of("title", "Begona", "key", key)).expect(201);
        assertThat(other.get("id").asString()).isNotEqualTo(id);
        api.post("/api/quizzes", teacher, Map.of("title", "Meros")).expect(201);
        api.post("/api/quizzes", teacher, Map.of("title", "Meros")).expect(201);
        assertThat(api.get("/api/quizzes", teacher).expect(200).get("total").asInt()).isEqualTo(4);
    }

    @Test
    void listIsSortedAndShowsTheFirstQuestion() {
        Teacher teacher = teacher();
        for (String title : List.of("banan", "Olma", "Anor")) {
            clock.advance(Duration.ofSeconds(1));
            api.post("/api/quizzes", teacher, Map.of("title", title)).expect(201);
        }
        assertThat(values(items(teacher, ""), "title")).containsExactly("Anor", "Olma", "banan");
        assertThat(values(items(teacher, "?sort=title"), "title")).containsExactly("Anor", "banan", "Olma");
        assertThat(values(items(teacher, "?sort=title&page=1&size=2"), "title")).containsExactly("Olma");
        api.get("/api/quizzes?sort=boshqa", teacher).expectError(400, "VALIDATION");

        String id = items(teacher, "?q=olma").get(0).get("id").asString();
        assertThat(items(teacher, "?q=olma").get(0).get("first").isNull()).isTrue();
        api.post("/api/quizzes/" + id + "/tasks", teacher, choiceInput("Qaysi biri?", 2)).expect(201);
        api.post("/api/quizzes/" + id + "/tasks", teacher, taskInput("Kod")).expect(201);
        JsonNode row = items(teacher, "?q=olma").get(0);
        // To'g'ri javob ham, javoblar matni ham ro'yxatda yo'q
        assertThat(row.get("first").toString())
                .isEqualTo("{\"type\":\"QUIZ\",\"title\":\"Qaysi biri?\",\"timeLimitSeconds\":20,\"answerCount\":4}");
        assertThat(row.get("taskCount").asInt()).isEqualTo(2);
    }

    private JsonNode items(Teacher teacher, String query) {
        return api.get("/api/quizzes" + query, teacher).expect(200).get("items");
    }

    @Test
    void statsCountRealGamesAndPlayers() {
        Teacher teacher = teacher();
        String id = quizOf(teacher, choiceInput("Qaysi biri?", 2));
        String path = "/api/quizzes/" + id + "/stats";
        assertThat(api.get(path, teacher).expect(200).toString()).isEqualTo("{\"games\":0,\"players\":0}");
        for (int players = 1; players <= 2; players++) {
            JsonNode game = game(teacher, id);
            for (int i = 0; i < players; i++) {
                join(game.get("pin").asString(), "Ism " + i);
            }
            Student kicked = join(game.get("pin").asString(), "Ortiqcha");
            startFirstQuestion(teacher, game.get("id").asString());
            api.delete("/api/games/" + game.get("id").asString() + "/players/" + kicked.playerId(), teacher).expect(204);
        }
        // Boshlanmagan xona hisobga kirmaydi
        join(game(teacher, id).get("pin").asString(), "Ali");

        assertThat(api.get(path, teacher).expect(200).toString()).isEqualTo("{\"games\":2,\"players\":3}");
        api.get(path, teacher()).expectError(404, "NOT_FOUND");
    }
}
