package uz.kodoyini.game;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import uz.kodoyini.game.GameEvent.AnswerStat;
import uz.kodoyini.game.GameEvent.CorrectAnswer;
import uz.kodoyini.game.GameEvent.HostReveal;
import uz.kodoyini.game.GameEvent.PlayerPodium;
import uz.kodoyini.game.GameEvent.PlayerResult;
import uz.kodoyini.game.GameEvent.Podium;
import uz.kodoyini.game.GameEvent.PodiumRow;
import uz.kodoyini.game.GameEvent.Reveal;
import uz.kodoyini.game.GameEvent.ScoreRow;
import uz.kodoyini.game.GameEvent.Scoreboard;
import uz.kodoyini.game.GameEvent.StreakRow;
import uz.kodoyini.quiz.Answer;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.submission.Scoring;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionStatus;

/**
 * Yopilgan savol natijalari: ballar allaqachon qo'shilgan. Hodisalar ham, GET /state ham shundan oladi, shuning
 * uchun qayta ulangan mijoz aynan bir xil natijani ko'radi.
 */
final class RoundResults {

    private static final int TOP = 5;
    private static final int MIN_STREAK = 3;

    private final GameTask task;
    private final List<Player> players;
    private final Map<UUID, Submission> submissions = new HashMap<>();
    private final List<Player> ordered;
    private final List<Player> previousOrder;

    /** @param players chiqarilmagan o'quvchilar */
    RoundResults(GameTask task, List<Player> players, Collection<Submission> submissions) {
        this.task = task;
        this.players = players;
        submissions.forEach(s -> this.submissions.put(s.getPlayerId(), s));
        this.ordered = Ranking.order(players);
        // Birinchi savolgacha tartib yo'q edi, siljish ham yo'q.
        this.previousOrder = task.getPosition() == 0 ? ordered
                : Ranking.order(players, p -> p.getScore() - pointsOf(p));
    }

    Reveal reveal() {
        int[] byStatus = new int[SubmissionStatus.values().length];
        int missing = 0;
        for (Player player : players) {
            Submission s = submissions.get(player.getId());
            if (s != null) {
                byStatus[s.getStatus().ordinal()]++;
            } else if (player.wasPresentAt(task.closedAt())) {
                missing++;
            }
        }
        return new Reveal(task.getPosition(), byStatus[SubmissionStatus.CORRECT.ordinal()],
                byStatus[SubmissionStatus.PARTIAL.ordinal()], byStatus[SubmissionStatus.WRONG.ordinal()],
                byStatus[SubmissionStatus.SKIPPED.ordinal()], missing,
                byStatus[SubmissionStatus.UNGRADED.ordinal()]);
    }

    /** O'qituvchi uchun: sonlar, yechim va test savolida har javobni nechta o'quvchi tanlagani. */
    HostReveal hostReveal() {
        Reveal r = reveal();
        TaskContent content = task.getContent();
        return new HostReveal(r.index(), r.correct(), r.partial(), r.wrong(), r.skipped(), r.missing(), r.ungraded(),
                content.solution(), content.type().isChoice() ? answerStats(content.answers()) : null);
    }

    private List<AnswerStat> answerStats(List<Answer> answers) {
        int[] counts = new int[answers.size()];
        for (Player player : players) {
            Submission s = submissions.get(player.getId());
            if (s != null && s.getAnswer() != null) {
                counts[s.getAnswer()]++;
            }
        }
        return IntStream.range(0, counts.length)
                .mapToObj(i -> new AnswerStat(answers.get(i).text(), answers.get(i).correct(), counts[i])).toList();
    }

    private List<CorrectAnswer> correctAnswers() {
        TaskContent content = task.getContent();
        return !content.type().isChoice() ? null : IntStream.range(0, content.answers().size())
                .filter(content::isCorrect)
                .mapToObj(i -> new CorrectAnswer(i, content.answers().get(i).text())).toList();
    }

    /** Savol yopilgandan keyin kirgan va javob yuborishga ulgurmagan o'quvchida null. */
    PlayerResult resultOf(Player player) {
        Submission s = submissions.get(player.getId());
        if (s == null && !player.wasPresentAt(task.closedAt())) {
            return null;
        }
        SubmissionStatus status = s == null ? null : s.getStatus();
        int points = pointsOf(player);
        PointsMode pointsMode = task.getContent().points();
        int bonus = status == SubmissionStatus.CORRECT && pointsMode != PointsMode.NONE
                ? Scoring.streakBonus(player.getStreak()) : 0;
        int position = ordered.indexOf(player);
        return new PlayerResult(PlayerResult.statusOf(status), s == null ? 0 : s.getPassed(), task.testCount(),
                points - bonus, bonus, points, player.getStreak(), player.getScore(), position + 1,
                rankChange(player, position), position == 0 ? null : ordered.get(position - 1).getNickname(),
                Ranking.pointsToNext(ordered, position), pointsMode, s == null ? null : s.getAnswer(),
                correctAnswers());
    }

    Scoreboard scoreboard() {
        List<ScoreRow> top = ordered.stream().limit(TOP)
                .map(p -> new ScoreRow(ordered.indexOf(p) + 1, p.getNickname(), p.getScore(),
                        rankChange(p, ordered.indexOf(p))))
                .toList();
        List<StreakRow> streaks = Ranking.order(players, Player::getStreak).stream()
                .filter(p -> p.getStreak() >= MIN_STREAK).limit(TOP)
                .map(p -> new StreakRow(p.getNickname(), p.getStreak()))
                .toList();
        return new Scoreboard(top, streaks);
    }

    static Podium podium(List<Player> players) {
        List<Player> ordered = Ranking.order(players);
        return new Podium(ordered.stream().limit(3)
                .map(p -> new PodiumRow(ordered.indexOf(p) + 1, p.getNickname(), p.getScore()))
                .toList());
    }

    static PlayerPodium podiumOf(List<Player> ordered, Player player) {
        int position = ordered.indexOf(player);
        return new PlayerPodium(position + 1, player.getScore(), ordered.size(),
                Ranking.pointsToNext(ordered, position));
    }

    private int pointsOf(Player player) {
        Submission s = submissions.get(player.getId());
        return s == null ? 0 : s.getPoints();
    }

    /** Musbat: shuncha pog'ona ko'tarildi. */
    private int rankChange(Player player, int position) {
        return previousOrder.indexOf(player) - position;
    }
}
