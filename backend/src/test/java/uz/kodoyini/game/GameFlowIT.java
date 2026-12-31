package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;
import uz.kodoyini.TestStomp;

/** 1 o'qituvchi va 3 o'quvchi, PIN dan FINISHED gacha, haqiqiy STOMP orqali. */
class GameFlowIT extends IntegrationTest {

    @Test
    void wholeGame() {
        Teacher teacher = teacher();
        JsonNode created = game(teacher, quiz(teacher, 2));
        String id = created.get("id").asString();
        String pin = created.get("pin").asString();
        assertThat(created.get("status").asString()).isEqualTo("LOBBY");
        assertThat(pin).matches("[1-9][0-9]{5}");
        String topic = "/topic/game/" + id;
        TestStomp host = stomp(teacher).subscribe(topic, topic + "/host");

        // Kutish xonasi
        Student ali = join(pin, " Ali ");
        assertThat(ali.nickname()).isEqualTo("Ali");
        TestStomp aliStomp = stomp(ali).subscribe(topic, "/user/queue/result");
        Student vali = join(pin, "Vali");
        TestStomp valiStomp = stomp(vali).subscribe(topic, "/user/queue/result");
        Student soli = join(pin, "Soli");
        TestStomp soliStomp = stomp(soli).subscribe(topic, "/user/queue/result");
        api.post("/api/games/" + id + "/ready", ali, null).expect(204);
        await().untilAsserted(() -> {
            JsonNode players = state(id, teacher).get("host").get("players");
            assertThat(players).hasSize(3);
            assertThat(players.valueStream()).allMatch(p -> p.get("connected").asBoolean());
            assertThat(players.get(0).get("ready").asBoolean()).isTrue();
            assertThat(players.get(1).get("ready").asBoolean()).isFalse();
            JsonNode lobby = host.events("LOBBY").getLast().get("data");
            assertThat(lobby.has("players")).isTrue();
            assertThat(lobby.get("players").get(0).get("ready").asBoolean()).isTrue();
        });

        // 1-savol: hamma yuborgach vaqtni kutmasdan yopiladi
        command(teacher, id, "start", "LOBBY", -1).expect(204);
        JsonNode countdown = aliStomp.awaitEvent("COUNTDOWN", 1);
        assertThat(countdown.get("index").asInt()).isZero();
        assertThat(countdown.get("total").asInt()).isEqualTo(2);
        assertThat(state(id, ali).get("task").propertyNames())
                .containsExactlyInAnyOrder("type", "points", "title");
        String first = openQuestion(teacher, id);
        JsonNode question = aliStomp.awaitEvent("QUESTION", 1);
        assertThat(question.get("task").get("id").asString()).isEqualTo(first);

        submit(ali, first, SOLUTION).expect(202);
        assertThat(state(id, ali).get("me").get("submitted").asBoolean()).isTrue();
        submit(vali, first, PARTIAL).expect(202);
        assertThat(host.awaitEvent("ANSWER_COUNT", 1).get("players").asInt()).isEqualTo(3);
        submit(soli, first, WRONG).expect(202);
        awaitStatus(teacher, id, "REVEAL");

        aliStomp.awaitEvent("REVEAL", 2);
        JsonNode aliResult = resultOf(aliStomp);
        assertThat(aliResult.get("status").asString()).isEqualTo("CORRECT");
        assertThat(aliResult.get("passed").asInt()).isEqualTo(4);
        assertThat(aliResult.get("rank").asInt()).isEqualTo(1);
        int aliScore = aliResult.get("score").asInt();
        assertThat(aliScore).isBetween(950, 1000);
        valiStomp.awaitEvent("REVEAL", 2);
        assertThat(resultOf(valiStomp).get("status").asString()).isEqualTo("PARTIAL");
        assertThat(resultOf(valiStomp).get("points").asInt()).isEqualTo(150);
        assertThat(resultOf(valiStomp).get("nextNickname").asString()).isEqualTo("Ali");
        soliStomp.awaitEvent("REVEAL", 2);
        assertThat(resultOf(soliStomp).get("status").asString()).isEqualTo("WRONG");
        host.awaitEvent("REVEAL", 2);
        assertThat(host.events("REVEAL")).anyMatch(e -> e.get("data").has("solution"));

        JsonNode codes = api.get("/api/games/" + id + "/tasks/" + first + "/submissions", teacher).expect(200);
        assertThat(codes.get("solution").asString()).isEqualTo(SOLUTION);
        assertThat(codes.get("submissions").valueStream().map(s -> s.get("nickname").asString()))
                .containsExactly("Ali", "Soli", "Vali");

        // 2-savol: bittasi yuboradi, bittasi o'tkazadi, bittasi jim
        command(teacher, id, "next", "REVEAL", 0).expect(204);
        assertThat(aliStomp.awaitEvent("SCOREBOARD", 1).get("top")).hasSize(3);
        command(teacher, id, "next", "SCOREBOARD", 0).expect(204);
        String second = openQuestion(teacher, id);
        submit(ali, second, SOLUTION).expect(202);
        skip(vali, second).expect(202);
        clock.advance(Duration.ofSeconds(123));
        awaitStatus(teacher, id, "REVEAL");
        JsonNode reveal = state(id, teacher).get("host").get("reveal");
        assertThat(reveal.get("correct").asInt()).isEqualTo(1);
        assertThat(reveal.get("skipped").asInt()).isEqualTo(1);
        assertThat(reveal.get("missing").asInt()).isEqualTo(1);
        JsonNode me = state(id, ali).get("me");
        assertThat(me.get("streak").asInt()).isEqualTo(2);
        assertThat(me.get("result").get("streakBonus").asInt()).isEqualTo(100);
        assertThat(state(id, soli).get("me").get("result").get("status").asString()).isEqualTo("MISSING");

        // Yakun
        command(teacher, id, "next", "REVEAL", 1).expect(204);
        command(teacher, id, "next", "SCOREBOARD", 1).expect(204);
        assertThat(aliStomp.awaitEvent("PODIUM", 2)).isNotNull();
        assertThat(state(id, vali).get("me").get("result").get("rank").asInt()).isEqualTo(2);
        command(teacher, id, "end", "PODIUM", 1).expect(204);
        assertThat(aliStomp.awaitEvent("FINISHED", 1).get("reason").asString()).isEqualTo("ENDED");
        assertThat(state(id, ali).get("status").asString()).isEqualTo("FINISHED");
        tryJoin(pin, "Kech").expectError(404, "PIN_NOT_FOUND");

        report(teacher, id);
        studentSawNoSecrets(aliStomp, state(id, ali));
        publicSeqIsContinuous(aliStomp);
    }

    /** Shaxsiy natija: REVEAL turidagi, lekin status maydoni bor hodisa. */
    private static JsonNode resultOf(TestStomp stomp) {
        return stomp.events("REVEAL").stream().map(e -> e.get("data")).filter(d -> d.has("status"))
                .reduce((a, b) -> b).orElseThrow();
    }

    private void report(Teacher teacher, String id) {
        JsonNode report = api.get("/api/games/" + id + "/report", teacher).expect(200);
        assertThat(report.get("finishedAt").isNull()).isFalse();
        JsonNode winner = report.get("players").get(0);
        assertThat(winner.get("nickname").asString()).isEqualTo("Ali");
        assertThat(winner.get("correct").asInt()).isEqualTo(2);
        JsonNode task = report.get("tasks").get(1);
        assertThat(List.of(task.get("correct").asInt(), task.get("skipped").asInt(), task.get("missing").asInt()))
                .containsExactly(1, 1, 1);

        Reply csv = api.send("GET", "/api/games/" + id + "/report", null,
                Map.of("Authorization", "Bearer " + teacher.token(), "Accept", "text/csv"));
        assertThat(csv.status()).isEqualTo(200);
        assertThat(csv.headers().firstValue("Content-Type").orElseThrow()).startsWith("text/csv");
        assertThat(csv.body()).startsWith("\uFEFFO'rin;Taxallus;Ball").contains("\r\n1;Ali;");
        assertThat(csv.headers().firstValue("Content-Disposition").orElseThrow())
                .matches("attachment; filename=\"hisobot-Klass-metodlari-\\d{4}-\\d\\d-\\d\\d\\.csv\"");
        Reply tasks = api.send("GET", "/api/games/" + id + "/report?view=tasks", null,
                Map.of("Authorization", "Bearer " + teacher.token(), "Accept", "text/csv"));
        assertThat(tasks.body()).startsWith("\uFEFFSavol;Nomi;To'g'ri").contains("\r\n2;Savol 1;");
        api.get("/api/games/" + id + "/report?view=boshqa", teacher).expectError(400, "VALIDATION");
        api.get("/api/games/" + id + "/report", teacher()).expectError(404, "NOT_FOUND");
    }

    private static void studentSawNoSecrets(TestStomp stomp, JsonNode state) {
        assertThat(stomp.received()).isNotEmpty().allSatisfy(
                m -> assertThat(m.toString()).doesNotContain("MAXFIY", "solution", "hiddenTests", SOLUTION));
        assertThat(state.toString()).doesNotContain("MAXFIY", "solution", "hiddenTests");
    }

    private static void publicSeqIsContinuous(TestStomp stomp) {
        List<Long> seq = stomp.received().stream().map(m -> m.get("seq").asLong()).distinct().toList();
        for (int i = 1; i < seq.size(); i++) {
            assertThat(seq.get(i)).isEqualTo(seq.get(i - 1) + 1);
        }
    }
}
