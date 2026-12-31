package uz.kodoyini.game;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.quiz.PointsMode;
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

    record Countdown(int index, int total, String title, Instant startsAt, PublicTask task) implements ForGame {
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

    /** Savol matni telefonlarga yuborilmaydigan xonada: proyektor uchun savolning to'liq ko'rinishi. */
    record HostTask(PublicTask task) implements ForHost {
        @Override
        public String type() {
            return "TASK";
        }
    }

    /**
     * Sozlama almashdi yoki avtomatik davom etish vaqti belgilandi.
     *
     * @param nextAt server o'zi davom ettiradigan vaqt, aks holda null
     */
    record HostSettings(GameSettings settings, Instant nextAt) implements ForHost {
        @Override
        public String type() {
            return "SETTINGS";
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

    /** @param answers test savolida har javobni nechta o'quvchi tanlagani, kod savolida null */
    record HostReveal(int index, int correct, int partial, int wrong, int skipped, int missing, int ungraded,
            String solution, List<AnswerStat> answers) implements ForHost {

        @Override
        public String type() {
            return "REVEAL";
        }
    }

    record AnswerStat(String text, boolean correct, int count) {
    }

    /**
     * @param status         javob yubormagan o'quvchida MISSING, qolganlarida javob holati
     * @param answer         test savolida o'quvchining o'zi tanlagan javob raqami, tanlamagan bo'lsa null
     * @param correctAnswers test savolidagi to'g'ri javoblar, kod savolida null
     */
    record PlayerResult(String status, int passed, int total, int basePoints, int streakBonus, int points, int streak,
            int score, int rank, int rankChange, String nextNickname, Integer pointsToNext, PointsMode pointsMode,
            Integer answer, List<CorrectAnswer> correctAnswers) implements ForPlayer {

        static final String MISSING = "MISSING";

        static String statusOf(SubmissionStatus status) {
            return status == null ? MISSING : status.name();
        }

        @Override
        public String type() {
            return "REVEAL";
        }
    }

    /** @param index javobning ekrandagi o'rni, 0 dan: A, B, C, D */
    record CorrectAnswer(int index, String text) {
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
