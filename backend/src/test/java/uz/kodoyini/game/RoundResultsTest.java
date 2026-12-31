package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static uz.kodoyini.game.Fixtures.T0;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import uz.kodoyini.game.GameEvent.PlayerPodium;
import uz.kodoyini.game.GameEvent.PlayerResult;
import uz.kodoyini.game.GameEvent.PodiumRow;
import uz.kodoyini.game.GameEvent.Reveal;
import uz.kodoyini.game.GameEvent.ScoreRow;
import uz.kodoyini.game.GameEvent.StreakRow;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionStatus;

class RoundResultsTest {

    private final UUID gameId = UUID.randomUUID();

    private Submission answer(GameTask task, Player player, SubmissionStatus status, int points) {
        Submission s = Fixtures.submission(task, player, status, T0);
        s.award(points);
        return s;
    }

    private GameTask revealed(int position) {
        GameTask task = Fixtures.task(gameId, position);
        task.open(T0);
        task.reveal(T0.plusSeconds(60));
        return task;
    }

    @Test
    void countsRanksAndDistanceToNext() {
        GameTask task = revealed(1);
        Player ali = Fixtures.player(gameId, "Ali", 1600, 2);     // edi: 500, endi: +1100
        Player vali = Fixtures.player(gameId, "Vali", 1000, 0);   // edi: 1000, javobsiz
        Player soli = Fixtures.player(gameId, "Soli", 700, 0);    // edi: 600, qisman +100
        Player zoir = Fixtures.player(gameId, "Zoir", 0, 0);
        RoundResults results = new RoundResults(task, List.of(ali, vali, soli, zoir), List.of(
                answer(task, ali, SubmissionStatus.CORRECT, 1100),
                answer(task, soli, SubmissionStatus.PARTIAL, 100),
                answer(task, zoir, SubmissionStatus.SKIPPED, 0)));

        assertThat(results.reveal()).isEqualTo(new Reveal(1, 1, 1, 0, 1, 1, 0));
        assertThat(results.resultOf(ali)).isEqualTo(
                new PlayerResult("CORRECT", 0, 2, 1000, 100, 1100, 2, 1600, 1, 2, null, null, PointsMode.STANDARD, null, null));
        assertThat(results.resultOf(vali)).isEqualTo(
                new PlayerResult("MISSING", 0, 2, 0, 0, 0, 0, 1000, 2, -1, "Ali", 600, PointsMode.STANDARD, null, null));
        assertThat(results.resultOf(soli)).isEqualTo(
                new PlayerResult("PARTIAL", 0, 2, 100, 0, 100, 0, 700, 3, -1, "Vali", 300, PointsMode.STANDARD, null, null));
        assertThat(results.resultOf(zoir).status()).isEqualTo("SKIPPED");
    }

    @Test
    void firstQuestionHasNoRankChange() {
        GameTask task = revealed(0);
        Player ali = Fixtures.player(gameId, "Ali", 0, 0);
        Player vali = Fixtures.player(gameId, "Vali", 900, 1);
        RoundResults results = new RoundResults(task, List.of(ali, vali),
                List.of(answer(task, vali, SubmissionStatus.CORRECT, 900)));

        assertThat(results.resultOf(vali).rankChange()).isZero();
        assertThat(results.resultOf(ali).rankChange()).isZero();
    }

    @Test
    void playerWhoJoinedAfterRevealIsNotMissing() {
        GameTask task = revealed(1);
        Player late = Fixtures.withId(new Player(gameId, "Kech", "hash", T0.plusSeconds(61)));
        RoundResults results = new RoundResults(task, List.of(late), List.of());

        assertThat(results.reveal().missing()).isZero();
        assertThat(results.resultOf(late)).isNull();
    }

    @Test
    void scoreboardShowsTopFiveAndStreaksFromThree() {
        GameTask task = revealed(3);
        List<Player> players = List.of(
                Fixtures.player(gameId, "bobur", 500, 3), Fixtures.player(gameId, "Aziz", 500, 2),
                Fixtures.player(gameId, "Dilnoza", 900, 4), Fixtures.player(gameId, "Eldor", 300, 0),
                Fixtures.player(gameId, "Farida", 200, 0), Fixtures.player(gameId, "G'ani", 100, 0));

        GameEvent.Scoreboard board = new RoundResults(task, players, List.of()).scoreboard();

        // Teng ballda katta-kichik harf farqsiz alifbo tartibi.
        assertThat(board.top()).containsExactly(new ScoreRow(1, "Dilnoza", 900, 0), new ScoreRow(2, "Aziz", 500, 0),
                new ScoreRow(3, "bobur", 500, 0), new ScoreRow(4, "Eldor", 300, 0), new ScoreRow(5, "Farida", 200, 0));
        assertThat(board.streaks()).containsExactly(new StreakRow("Dilnoza", 4), new StreakRow("bobur", 3));
    }

    @Test
    void podium() {
        List<Player> ordered = Ranking.order(List.of(Fixtures.player(gameId, "A", 10, 0),
                Fixtures.player(gameId, "B", 40, 0), Fixtures.player(gameId, "C", 30, 0),
                Fixtures.player(gameId, "D", 20, 0)));

        assertThat(RoundResults.podium(ordered).top()).containsExactly(new PodiumRow(1, "B", 40),
                new PodiumRow(2, "C", 30), new PodiumRow(3, "D", 20));
        assertThat(RoundResults.podiumOf(ordered, ordered.get(0))).isEqualTo(new PlayerPodium(1, 40, 4, null));
        assertThat(RoundResults.podiumOf(ordered, ordered.get(3))).isEqualTo(new PlayerPodium(4, 10, 4, 10));
    }
}
