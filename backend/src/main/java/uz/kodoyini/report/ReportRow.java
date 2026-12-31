package uz.kodoyini.report;

import java.time.Instant;
import java.util.UUID;
import uz.kodoyini.submission.SubmissionStatus;

/** @param answer test savolida tanlangan javob raqami, kod savolida null */
public record ReportRow(UUID playerId, UUID gameTaskId, Integer answer, SubmissionStatus status, int points,
        Instant receivedAt) {
}
