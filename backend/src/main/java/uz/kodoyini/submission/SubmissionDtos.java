package uz.kodoyini.submission;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.game.Player;

final class SubmissionDtos {

    private SubmissionDtos() {
    }

    record SubmissionInput(@NotNull UUID gameTaskId,
            @Size(max = 10_000, message = "Kod ko'pi bilan 10 000 belgi bo'lishi mumkin.") String code,
            Boolean skip) {

        /** Oddiy javobda skip yuborilmaydi. Jackson bo'sh qiymatni boolean ga aylantirmaydi, shuning uchun Boolean. */
        SubmissionInput {
            skip = Boolean.TRUE.equals(skip);
        }
    }

    /** Faqat o'qituvchi uchun. */
    record TaskSubmissions(UUID gameTaskId, String title, String solution, List<SubmissionItem> submissions) {
    }

    record SubmissionItem(UUID playerId, String nickname, SubmissionStatus status, int passed, int total, int points,
            String code, Instant receivedAt) {

        static SubmissionItem of(Submission s, Player player) {
            String code = s.getStatus() == SubmissionStatus.SKIPPED ? null : s.getCode();
            return new SubmissionItem(player.getId(), player.getNickname(), s.getStatus(), s.getPassed(), s.getTotal(),
                    s.getPoints(), code, s.getReceivedAt());
        }
    }
}
