package uz.kodoyini.submission;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import uz.kodoyini.judge.JudgeDispatcher;
import uz.kodoyini.report.ReportRow;

public interface SubmissionRepository extends Repository<Submission, UUID> {

    /** Birinchi javob qoladi. @return 1 yozildi, 0 javob oldin yuborilgan */
    @Modifying
    @Query(nativeQuery = true, value = """
            insert into submission (id, game_id, player_id, game_task_id, code, answer, status, passed, total, points,
                received_at)
            values (:id, :gameId, :playerId, :gameTaskId, :code, :answer, :status, :passed, :total, 0, :receivedAt)
            on conflict on constraint submission_once_uq do nothing
            """)
    int insertOnce(UUID id, UUID gameId, UUID playerId, UUID gameTaskId, String code, Integer answer, String status,
            int passed, int total, Instant receivedAt);

    Optional<Submission> findById(UUID id);

    boolean existsByGameIdAndPlayerIdAndGameTaskId(UUID gameId, UUID playerId, UUID gameTaskId);

    List<Submission> findByGameTaskId(UUID gameTaskId);

    @Query("select s.gameId from Submission s where s.id = :id")
    Optional<UUID> findGameId(UUID id);

    @Query("""
            select new uz.kodoyini.judge.JudgeDispatcher$Work(s.code, t.content)
            from Submission s join GameTask t on t.id = s.gameTaskId where s.id = :id
            """)
    Optional<JudgeDispatcher.Work> findForJudge(UUID id);

    /** Chiqarilgan o'quvchilar hisobga kirmaydi. */
    @Query("""
            select new uz.kodoyini.submission.Progress(
                (select count(p) from Player p where p.gameId = :gameId and p.kickedAt is null),
                (select count(s) from Submission s join Player p on p.id = s.playerId
                    where s.gameTaskId = :gameTaskId and p.kickedAt is null),
                (select count(s) from Submission s join Player p on p.id = s.playerId
                    where s.gameTaskId = :gameTaskId and p.kickedAt is null
                    and s.status <> uz.kodoyini.submission.SubmissionStatus.PENDING))
            from Game g where g.id = :gameId
            """)
    Progress progress(UUID gameId, UUID gameTaskId);

    /** Server qayta ishga tushganda tekshiruvga qaytariladigan javoblar. */
    @Query("""
            select s.id from Submission s join Game g on g.id = s.gameId
            where s.status = uz.kodoyini.submission.SubmissionStatus.PENDING
            and g.status in (uz.kodoyini.game.GameStatus.QUESTION, uz.kodoyini.game.GameStatus.GRADING)
            """)
    List<UUID> findUnfinished();

    @Query("""
            select new uz.kodoyini.report.ReportRow(s.playerId, s.gameTaskId, s.answer, s.status, s.points,
                s.receivedAt)
            from Submission s where s.gameId = :gameId
            """)
    List<ReportRow> findReportRows(UUID gameId);
}
