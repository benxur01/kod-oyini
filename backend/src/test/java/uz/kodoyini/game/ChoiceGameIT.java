package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;
import uz.kodoyini.TestStomp;
import uz.kodoyini.judge.Judge;
import uz.kodoyini.judge.JudgeRequest;
import uz.kodoyini.judge.JudgeResult;
import uz.kodoyini.judge.TestOutcome;

/** Test savollari haqiqiy baza va WebSocket bilan. Tekshiruvchi o'chiq: unga murojaat bo'lsa sanaladi. */
@Import(ChoiceGameIT.DeadJudge.class)
class ChoiceGameIT extends IntegrationTest {

    @TestConfiguration
    static class DeadJudge {

        static final AtomicInteger CALLS = new AtomicInteger();

        @Bean
        @Primary
        Judge deadJudge() {
            return new Judge() {
                @Override
                public CompletableFuture<JudgeResult> judge(JudgeRequest request) {
                    CALLS.incrementAndGet();
                    return CompletableFuture.completedFuture(new JudgeResult.Unavailable());
                }

                @Override
                public CompletableFuture<List<TestOutcome>> check(JudgeRequest request) {
                    CALLS.incrementAndGet();
                    return CompletableFuture.completedFuture(List.of());
                }

                @Override
                public boolean isWorking() {
                    return false;
                }
            };
        }
    }

    @Autowired
    private GameClock gameClock;

    private String answerCount(String gameId) {
        return "select count(*) from submission where game_id = '" + gameId + "'";
    }

    /** Faqat testli o'yin boshidan oxirigacha: tekshiruvchisiz, ogohlantirishsiz, to'g'ri javob oldindan chiqmasdan. */
    @Test
    void wholeGameWithTheJudgeSwitchedOff() {
        int before = DeadJudge.CALLS.get();
        Teacher teacher = teacher();
        Map<String, Object> twice = trueFalseInput("Ro'yxat o'zgaradimi?", true);
        twice.put("points", "DOUBLE");
        JsonNode created = game(teacher, quizOf(teacher, choiceInput("print nima chiqaradi?", 2), twice));
        String id = created.get("id").asString();
        String topic = "/topic/game/" + id;
        TestStomp host = stomp(teacher).subscribe(topic, topic + "/host");
        Student ali = join(created.get("pin").asString(), "Ali");
        Student vali = join(created.get("pin").asString(), "Vali");
        Student jim = join(created.get("pin").asString(), "Jim");
        TestStomp phone = stomp(ali).subscribe(topic, "/user/queue/result");
        assertThat(state(id, ali).get("hasCode").asBoolean()).isFalse();
        assertThat(state(id, teacher).get("host").get("judgeWorking").asBoolean()).isTrue();

        List<String> seen = new ArrayList<>();
        command(teacher, id, "start", "LOBBY", -1).expect(204);
        JsonNode intro = phone.awaitEvent("COUNTDOWN", 1);
        assertThat(intro.get("task").get("statement").asString()).isEqualTo("print nima chiqaradi?");
        assertThat(intro.get("task").has("answers")).isFalse();
        seen.add(raw(id, ali));
        String first = openQuestion(teacher, id);
        JsonNode question = phone.awaitEvent("QUESTION", 1).get("task");
        assertThat(question.get("answers").toString()).isEqualTo("[\"list\",\"tuple\",\"dict\",\"set\"]");
        assertThat(question.get("codeBlock").asString()).isEqualTo("x = [1]\nprint(type(x))");
        seen.add(raw(id, ali));

        // To'g'ri va xato javobga bir xil: faqat "qabul qilindi"
        Reply right = choose(ali, first, 2);
        Reply wrong = choose(vali, first, 0);
        assertThat(List.of(right.status(), wrong.status())).containsExactly(202, 202);
        assertThat(right.body()).isEqualTo(wrong.body()).isEmpty();
        assertThat(right.headers().map().keySet()).isEqualTo(wrong.headers().map().keySet());
        // Ikkinchi javob qabul qilingandek ko'rinadi, lekin birinchisi qoladi
        choose(vali, first, 2).expect(202);
        seen.add(raw(id, ali));
        assertThat(state(id, vali).get("me").toString()).contains("\"submitted\":true", "\"score\":0", "\"result\":null");
        seen.addAll(phone.received().stream().map(JsonNode::toString).toList());
        assertThat(seen).allSatisfy(json -> assertThat(json)
                .doesNotContain("correct", "CORRECT", "WRONG", "passed", "solution", "hiddenTests"));

        choose(jim, first, 9).expectError(400, "VALIDATION");
        submit(jim, first, "print(1)").expectError(400, "VALIDATION");
        skip(jim, first).expectError(400, "VALIDATION");
        clock.advance(Duration.ofSeconds(23));
        awaitStatus(teacher, id, "REVEAL");
        choose(jim, first, 2).expectError(409, "TOO_LATE");
        JsonNode reveal = state(id, teacher).get("host").get("reveal");
        assertThat(reveal.get("answers").valueStream().map(a -> a.get("count").asInt())).containsExactly(1, 0, 1, 0);
        assertThat(List.of(reveal.get("correct").asInt(), reveal.get("wrong").asInt(), reveal.get("missing").asInt(),
                reveal.get("ungraded").asInt())).containsExactly(1, 1, 1, 0);
        host.awaitEvent("REVEAL", 2);
        JsonNode result = state(id, vali).get("me").get("result");
        assertThat(result.get("status").asString()).isEqualTo("WRONG");
        assertThat(result.get("answer").asInt()).isZero();
        assertThat(result.get("correctAnswers").toString()).isEqualTo("[{\"index\":2,\"text\":\"dict\"}]");
        assertThat(state(id, jim).get("me").get("result").get("status").asString()).isEqualTo("MISSING");

        command(teacher, id, "next", "REVEAL", 0).expect(204);
        command(teacher, id, "next", "SCOREBOARD", 0).expect(204);
        String second = openQuestion(teacher, id);
        for (Student student : List.of(ali, vali, jim)) {
            choose(student, second, 0).expect(202);
        }
        // Hamma yubordi: baholash kutilmaydi, natija shu so'rov bilan ochilgan
        assertThat(state(id, teacher).get("status").asString()).isEqualTo("REVEAL");
        JsonNode doubled = state(id, ali).get("me").get("result");
        assertThat(doubled.get("basePoints").asInt()).isBetween(1900, 2000);
        assertThat(doubled.get("streakBonus").asInt()).isEqualTo(100);
        command(teacher, id, "next", "REVEAL", 1).expect(204);
        command(teacher, id, "next", "SCOREBOARD", 1).expect(204);
        command(teacher, id, "end", "PODIUM", 1).expect(204);

        JsonNode report = api.get("/api/games/" + id + "/report", teacher).expect(200);
        assertThat(report.get("tasks").get(0).get("type").asString()).isEqualTo("QUIZ");
        assertThat(report.get("tasks").get(0).get("answers").get(2).toString())
                .isEqualTo("{\"text\":\"dict\",\"correct\":true,\"count\":1}");
        Reply csv = api.send("GET", "/api/games/" + id + "/report?view=tasks", null,
                Map.of("Authorization", "Bearer " + teacher.token(), "Accept", "text/csv"));
        assertThat(csv.body()).contains(";Test;1;0;1;0;C: dict\r\n", ";To'g'ri yoki noto'g'ri;3;0;;;A: To'g'ri\r\n");
        JsonNode list = api.get("/api/games/" + id + "/tasks/" + first + "/submissions", teacher).expect(200);
        assertThat(list.get("submissions").get(0).get("answer").asInt()).isEqualTo(2);
        assertThat(list.get("submissions").get(0).get("code").isNull()).isTrue();
        assertThat(DeadJudge.CALLS.get()).isEqualTo(before);
    }

    private String raw(String gameId, Student student) {
        return api.get("/api/games/" + gameId + "/state", student).body();
    }

    @Test
    void parallelDifferentAnswersKeepExactlyOne() {
        Teacher teacher = teacher();
        JsonNode created = game(teacher, quizOf(teacher, choiceInput("Qaysi biri?", 1)));
        String id = created.get("id").asString();
        Student ali = join(created.get("pin").asString(), "Ali");
        join(created.get("pin").asString(), "Vali");
        String task = startFirstQuestion(teacher, id);

        List<CompletableFuture<Reply>> taps = IntStream.range(0, 8)
                .mapToObj(i -> CompletableFuture.supplyAsync(() -> choose(ali, task, i % 4))).toList();

        assertThat(taps).allSatisfy(tap -> assertThat(tap.join().status()).isEqualTo(202));
        assertThat(jdbc.queryForObject(answerCount(id), Integer.class)).isEqualTo(1);
        assertThat(state(id, teacher).get("host").get("submitted").asInt()).isEqualTo(1);
    }

    /** Server savol ochiq paytda (va matn ko'rinib turganda) o'chib yondi: javoblar joyida, savol davom etadi. */
    @Test
    void restartInTheMiddleOfAChoiceQuestion() {
        Teacher teacher = teacher();
        JsonNode created = game(teacher, quizOf(teacher, choiceInput("Qaysi biri?", 1)));
        String id = created.get("id").asString();
        Student ali = join(created.get("pin").asString(), "Ali");
        Student vali = join(created.get("pin").asString(), "Vali");
        command(teacher, id, "start", "LOBBY", -1).expect(204);
        redis.delete(GameClock.DEADLINES);
        gameClock.recover();
        assertThat(state(id, ali).get("status").asString()).isEqualTo("COUNTDOWN");
        String task = openQuestion(teacher, id);
        choose(ali, task, 1).expect(202);
        clock.advance(Duration.ofSeconds(19));

        redis.delete(GameClock.DEADLINES);
        gameClock.recover();
        assertThat(state(id, ali).get("me").get("submitted").asBoolean()).isTrue();
        clock.advance(Duration.ofSeconds(10));
        // Shu orada yo'lda kutib turgan javob: rad etilmaydi, tezlik balisiz
        choose(vali, task, 1).expect(202);

        await().untilAsserted(() -> assertThat(state(id, teacher).get("status").asString()).isEqualTo("REVEAL"));
        assertThat(state(id, ali).get("me").get("score").asInt()).isBetween(970, 1000);
        assertThat(state(id, vali).get("me").get("score").asInt()).isEqualTo(500);
        assertThat(jdbc.queryForList("select answer from submission where game_id = ?", Integer.class, UUID.fromString(id)))
                .containsExactly(1, 1);
    }

    /** Aralash o'yin, tekshiruvchi o'chiq: kod savoli UNGRADED, test savoli odatdagidek. */
    @Test
    void mixedGameStillWarnsAndPlaysOn() {
        Teacher teacher = teacher();
        JsonNode created = game(teacher, quizOf(teacher, taskInput("Kod savoli"), choiceInput("Qaysi biri?", 3)));
        String id = created.get("id").asString();
        Student ali = join(created.get("pin").asString(), "Ali");
        assertThat(state(id, ali).get("hasCode").asBoolean()).isTrue();
        assertThat(state(id, teacher).get("host").get("judgeWorking").asBoolean()).isFalse();

        String code = startFirstQuestion(teacher, id);
        choose(ali, code, 1).expectError(400, "VALIDATION");
        submit(ali, code, SOLUTION).expect(202);
        awaitStatus(teacher, id, "REVEAL");
        assertThat(state(id, ali).get("me").get("result").get("status").asString()).isEqualTo("UNGRADED");
        assertThat(state(id, ali).get("me").get("result").get("correctAnswers").isNull()).isTrue();
        command(teacher, id, "next", "REVEAL", 0).expect(204);
        command(teacher, id, "next", "SCOREBOARD", 0).expect(204);
        choose(ali, openQuestion(teacher, id), 3).expect(202);
        awaitStatus(teacher, id, "REVEAL");
        assertThat(state(id, ali).get("me").get("result").get("status").asString()).isEqualTo("CORRECT");
        assertThat(state(id, ali).get("me").get("score").asInt()).isBetween(950, 1000);
    }

    /** O'yin boshlangach savol o'zgartirilsa ham o'yindagi nusxasi o'zgarmaydi. */
    @Test
    void answersAreSnapshottedAtTheStart() {
        Teacher teacher = teacher();
        String quizId = quizOf(teacher, choiceInput("Qaysi biri?", 1));
        JsonNode created = game(teacher, quizId);
        String id = created.get("id").asString();
        Student ali = join(created.get("pin").asString(), "Ali");
        String task = startFirstQuestion(teacher, id);
        JsonNode saved = api.get("/api/quizzes/" + quizId, teacher).expect(200).get("tasks").get(0);
        Map<String, Object> changed = choiceInput("Boshqa savol", 0);
        changed.put("version", saved.get("version").asInt());
        api.put("/api/quizzes/" + quizId + "/tasks/" + saved.get("id").asString(), teacher, changed).expect(200);

        choose(ali, task, 1).expect(202);
        awaitStatus(teacher, id, "REVEAL");
        assertThat(state(id, ali).get("me").get("result").get("status").asString()).isEqualTo("CORRECT");
        assertThat(state(id, teacher).get("task").get("statement").asString()).isEqualTo("Qaysi biri?");
    }
}
