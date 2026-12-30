package uz.kodoyini.report;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

record Report(UUID gameId, String quizTitle, Instant startedAt, Instant finishedAt, List<PlayerRow> players,
        List<TaskRow> tasks) {

    record PlayerRow(int rank, String nickname, int score, int correct, int partial, int wrong, int skipped,
            int missing, int ungraded) {
    }

    /** @param averageSeconds javob yuborganlarning o'rtacha vaqti (o'tkazganlarsiz), hech kim yubormasa null */
    record TaskRow(int index, String title, int correct, int partial, int wrong, int skipped, int missing,
            int ungraded, Integer averageSeconds) {
    }
}
