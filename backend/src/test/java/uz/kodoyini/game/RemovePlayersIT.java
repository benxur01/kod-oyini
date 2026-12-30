package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;
import uz.kodoyini.TestStomp;

/** O'yin ketayotganda soxta ismlarni chiqarish. */
class RemovePlayersIT extends IntegrationTest {

    private Reply remove(Teacher teacher, String gameId, Collection<String> playerIds) {
        return api.post("/api/games/" + gameId + "/players/remove", teacher, Map.of("playerIds", playerIds));
    }

    private List<String> nicknames(Teacher teacher, String gameId) {
        return state(gameId, teacher).get("host").get("players").valueStream()
                .map(p -> p.get("nickname").asString()).toList();
    }

    @Test
    void removingFreesPlacesButNotNames() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        String pin = game.get("pin").asString();
        List<String> fakes = new ArrayList<>();
        for (int i = 0; i < 60; i++) {
            fakes.add(join(pin, "Soxta " + i).playerId());
        }
        tryJoin(pin, "Madina").expectError(409, "GAME_FULL");
        TestStomp host = stomp(teacher).subscribe("/topic/game/" + id);

        remove(teacher, id, fakes.subList(0, 59)).expect(204);

        assertThat(nicknames(teacher, id)).containsExactly("Soxta 59");
        // 59 ta chiqarish bitta hodisa.
        assertThat(host.awaitEvent("LOBBY", 1).get("playerCount").asInt()).isEqualTo(1);
        assertThat(host.events("LOBBY")).hasSize(1);
        tryJoin(pin, "soxta 0").expectError(409, "NICKNAME_TAKEN");
        for (int i = 0; i < 59; i++) {
            join(pin, "Haqiqiy " + i);
        }
        tryJoin(pin, "Ortiqcha").expectError(409, "GAME_FULL");
    }

    @Test
    void questionDoesNotWaitForRemovedPlayers() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        String pin = game.get("pin").asString();
        Student ali = join(pin, "Ali");
        Student first = join(pin, "Soxta 1");
        Student second = join(pin, "Soxta 2");
        TestStomp fake = stomp(first).subscribe("/topic/game/" + id, "/user/queue/result");
        String task = startFirstQuestion(teacher, id);
        submit(ali, task, SOLUTION).expect(202);

        remove(teacher, id, List.of(first.playerId())).expect(204);
        assertThat(state(id, teacher).get("status").asString()).isEqualTo("QUESTION");
        fake.awaitEvent("KICKED", 1);
        fake.awaitClosed();
        remove(teacher, id, List.of(second.playerId(), first.playerId(), UUID.randomUUID().toString())).expect(204);

        awaitStatus(teacher, id, "REVEAL");
        JsonNode reveal = state(id, teacher).get("host").get("reveal");
        assertThat(reveal.get("correct").asInt()).isEqualTo(1);
        assertThat(reveal.get("missing").asInt()).isZero();
        // Ulanish yopilguncha ham umumiy hodisa bormaydi.
        assertThat(fake.events("GRADING")).isEmpty();
        assertThat(fake.events("REVEAL")).isEmpty();
    }

    /** Baholash o'rtasida: chiqarilganning javobi hali tekshirilmagan bo'lsa ham natija ochiladi. */
    @Test
    void gradingDoesNotWaitForRemovedPlayers() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        Student ali = join(game.get("pin").asString(), "Ali");
        Student fake = join(game.get("pin").asString(), "Soxta");
        String task = startFirstQuestion(teacher, id);
        submit(ali, task, SOLUTION).expect(202);
        jdbc.update("""
                insert into submission (id, game_id, player_id, game_task_id, code, status, passed, total, points, received_at)
                select gen_random_uuid(), game_id, ?, game_task_id, code, 'PENDING', 0, total, 0, received_at
                from submission where game_id = ?""", UUID.fromString(fake.playerId()), UUID.fromString(id));
        command(teacher, id, "stop", "QUESTION", 0).expect(204);
        assertThat(state(id, teacher).get("status").asString()).isEqualTo("GRADING");

        remove(teacher, id, List.of(fake.playerId())).expect(204);

        assertThat(state(id, teacher).get("status").asString()).isEqualTo("REVEAL");
        assertThat(state(id, ali).get("me").get("result").get("status").asString()).isEqualTo("CORRECT");
    }

    @Test
    void onlyTheOwnerOfAnOpenGameCanRemove() {
        Teacher teacher = teacher();
        JsonNode game = game(teacher, quiz(teacher, 1));
        String id = game.get("id").asString();
        Student ali = join(game.get("pin").asString(), "Ali");
        List<String> one = List.of(ali.playerId());

        remove(teacher(), id, one).expectError(404, "NOT_FOUND");
        api.post("/api/games/" + id + "/players/remove", ali, Map.of("playerIds", one))
                .expectError(401, "UNAUTHENTICATED");
        remove(teacher, id, List.of()).expectError(400, "VALIDATION");
        assertThat(nicknames(teacher, id)).containsExactly("Ali");
        command(teacher, id, "end", "LOBBY", -1).expect(204);
        remove(teacher, id, one).expectError(409, "GAME_OVER");
    }
}
