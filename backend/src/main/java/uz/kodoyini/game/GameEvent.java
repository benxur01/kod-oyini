package uz.kodoyini.game;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.submission.SubmissionStatus;

/**
 * STOMP hodisalarining {@code data} qismi. Har kanalning o'z turi bor: faqat o'qituvchiga mo'ljallangan narsani
 * o'quvchilar kanaliga yuborib bo'lmaydi, kompilyator qo'ymaydi.
 */
public sealed interface GameEvent {

    String type();

    /** {@code /topic/game/{id}}: hamma ko'radi. */
    sealed interface ForGame extends GameEvent {
    }

    /** {@code /topic/game/{id}/host}: faqat o'qituvchi. */
    sealed interface ForHost extends GameEvent {
    }

    /** {@code /user/queue/result}: bitta o'quvchi. */
    sealed interface ForPlayer extends GameEvent {
    }

    record Lobby(int playerCount, boolean locked) implements ForGame {
        @Override
        public String type() {
            return "LOBBY";
        }
    }

    record HostLobby(List<LobbyPlayer> players, boolean locked) implements ForHost {
        @Override
        public String type() {
            return "LOBBY";
        }
    }

    record LobbyPlayer(UUID id, String nickname, boolean ready, boolean connected) {
    }

    record Countdown(int index, int total, String title, Instant startsAt) implements ForGame {
        @Override
        public String type() {
            return "COUNTDOWN";
        }
    }

    record Question(int index, int total, Instant startsAt, Instant endsAt, PublicTask task) implements ForGame {
        @Override
        public String type() {
            return "QUESTION";
        }
    }

    record AnswerCount(long submitted, long players) implements ForHost {
        @Override
        public String type() {
            return "ANSWER_COUNT";
        }
    }

    record Grading(int index) implements ForGame {
        @Override
        public String type() {
            return "GRADING";
        }
    }

    record HostGrading(long graded, long submitted, boolean delayed) implements ForHost {
        @Override
        public String type() {
            return "GRADING";
        }
    }

    record Reveal(int index, int correct, int partial, int wrong, int skipped, int missing, int ungraded)
            implements ForGame {
        @Override
        public String type() {
            return "REVEAL";
        }
    }

    record HostReveal(int index, int correct, int partial, int wrong, int skipped, int missing, int ungraded,
            String solution) implements ForHost {

        static HostReveal of(Reveal r, String solution) {
            return new HostReveal(r.index(), r.correct(), r.partial(), r.wrong(), r.skipped(), r.missing(),
                    r.ungraded(), solution);
        }

        @Override
        public String type() {
            return "REVEAL";
        }
    }

    /** @param status javob yubormagan o'quvchida MISSING, qolganlarida javob holati */
    record PlayerResult(String status, int passed, int total, int basePoints, int streakBonus, int points, int streak,
            int score, int rank, int rankChange, String nextNickname, Integer pointsToNext) implements ForPlayer {

        static final String MISSING = "MISSING";

        static String statusOf(SubmissionStatus status) {
            return status == null ? MISSING : status.name();
        }

        @Override
        public String type() {
            return "REVEAL";
        }
    }

    record Scoreboard(List<ScoreRow> top, List<StreakRow> streaks) implements ForGame {
        @Override
        public String type() {
            return "SCOREBOARD";
        }
    }

    record ScoreRow(int rank, String nickname, int score, int rankChange) {
    }

    record StreakRow(String nickname, int streak) {
    }

    record Podium(List<PodiumRow> top) implements ForGame {
        @Override
        public String type() {
            return "PODIUM";
        }
    }

    record PodiumRow(int rank, String nickname, int score) {
    }

    record PlayerPodium(int rank, int score, int players, Integer pointsToNext) implements ForPlayer {
        @Override
        public String type() {
            return "PODIUM";
        }
    }

    record Kicked() implements ForPlayer {
        @Override
        public String type() {
            return "KICKED";
        }
    }

    record Finished(Reason reason) implements ForGame {

        enum Reason {
            ENDED, IDLE
        }

        @Override
        public String type() {
            return "FINISHED";
        }
    }
}
