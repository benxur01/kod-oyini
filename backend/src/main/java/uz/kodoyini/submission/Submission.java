package uz.kodoyini.submission;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.UUID;
import uz.kodoyini.judge.JudgeResult;

/** Yangi qator faqat SubmissionRepository.insertOnce orqali yoziladi. */
@Entity
public class Submission {

    @Id
    private UUID id;
    private UUID gameId;
    private UUID playerId;
    private UUID gameTaskId;
    private String code;
    /** Tanlangan javob raqami, faqat test savolida */
    private Integer answer;
    @Enumerated(EnumType.STRING)
    private SubmissionStatus status;
    private int passed;
    private int total;
    private int points;
    private Instant receivedAt;

    protected Submission() {
    }

    void grade(JudgeResult result) {
        switch (result) {
            case JudgeResult.Unavailable() -> status = SubmissionStatus.UNGRADED;
            case JudgeResult.Graded(int ok, int all) -> {
                passed = ok;
                total = all;
                status = ok == all ? SubmissionStatus.CORRECT
                        : ok > 0 ? SubmissionStatus.PARTIAL : SubmissionStatus.WRONG;
            }
        }
    }

    /** Baholash vaqti tugadi yoki o'yin yopildi. */
    public void giveUp() {
        if (isPending()) {
            status = SubmissionStatus.UNGRADED;
        }
    }

    public void award(int points) {
        this.points = points;
    }

    public boolean isPending() {
        return status == SubmissionStatus.PENDING;
    }

    public UUID getPlayerId() {
        return playerId;
    }

    UUID getGameTaskId() {
        return gameTaskId;
    }

    String getCode() {
        return code;
    }

    public Integer getAnswer() {
        return answer;
    }

    public SubmissionStatus getStatus() {
        return status;
    }

    public int getPassed() {
        return passed;
    }

    public int getTotal() {
        return total;
    }

    public int getPoints() {
        return points;
    }

    public Instant getReceivedAt() {
        return receivedAt;
    }
}
