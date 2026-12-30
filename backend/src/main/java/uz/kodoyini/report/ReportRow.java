package uz.kodoyini.report;

import java.time.Instant;
import java.util.UUID;
import uz.kodoyini.submission.SubmissionStatus;

public record ReportRow(UUID playerId, UUID gameTaskId, SubmissionStatus status, Instant receivedAt) {
}
