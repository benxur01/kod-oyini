package uz.kodoyini.game;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import uz.kodoyini.game.GameDtos.GameSummary;

/** Qulfli o'qish tranzaksiyadagi birinchi amal bo'lsin: avval o'qilgan nusxa eskirgan bo'lishi mumkin. */
public interface GameRepository extends JpaRepository<Game, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from Game g where g.id = :id")
    Optional<Game> lockById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from Game g where g.id = :id and g.teacherId = :teacherId")
    Optional<Game> lockByIdAndTeacherId(UUID id, UUID teacherId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from Game g where g.pin = :pin and g.status <> uz.kodoyini.game.GameStatus.FINISHED")
    Optional<Game> lockOpenByPin(String pin);

    @Query("select g from Game g where g.pin = :pin and g.status <> uz.kodoyini.game.GameStatus.FINISHED")
    Optional<Game> findOpenByPin(String pin);

    /** Bitta so'rovda, yangisi birinchi. Boshlanmasdan yopilgan o'yinda ko'rsatadigan narsa yo'q, u ro'yxatga kirmaydi. */
    @Query(value = """
            select new uz.kodoyini.game.GameDtos$GameSummary(g.id, g.quizId, g.quizTitle,
                case when g.status <> uz.kodoyini.game.GameStatus.FINISHED then g.pin end,
                g.status, g.currentIndex,
                case when g.status = uz.kodoyini.game.GameStatus.LOBBY
                    then cast((select count(t.id) from Task t where t.quizId = g.quizId) as Integer)
                    else g.taskCount end,
                cast((select count(p.id) from Player p where p.gameId = g.id and p.kickedAt is null) as Integer),
                g.createdAt, g.startedAt, g.finishedAt,
                (select count(s.id) from Submission s
                    join GameTask t on t.id = s.gameTaskId join Player p on p.id = s.playerId
                    where s.gameId = g.id and s.status = uz.kodoyini.submission.SubmissionStatus.CORRECT
                    and t.revealedAt is not null and t.content.points <> uz.kodoyini.quiz.PointsMode.NONE
                    and p.kickedAt is null),
                (select count(p.id) from GameTask t join Player p on p.gameId = t.gameId
                    left join Submission s on s.gameTaskId = t.id and s.playerId = p.id
                    where t.gameId = g.id
                    and t.revealedAt is not null and t.content.points <> uz.kodoyini.quiz.PointsMode.NONE
                    and p.kickedAt is null and (s.id is null and p.joinedAt <= coalesce(t.closedAt, t.revealedAt)
                        or s.status <> uz.kodoyini.submission.SubmissionStatus.UNGRADED)))
            from Game g
            where g.teacherId = :teacherId and (:anyQuiz = true or g.quizId = :quizId)
            and ((:open = true and g.status <> uz.kodoyini.game.GameStatus.FINISHED)
                or (:finished = true and g.status = uz.kodoyini.game.GameStatus.FINISHED and g.startedAt is not null))
            order by g.createdAt desc, g.id
            """, countQuery = """
            select count(g.id) from Game g
            where g.teacherId = :teacherId and (:anyQuiz = true or g.quizId = :quizId)
            and ((:open = true and g.status <> uz.kodoyini.game.GameStatus.FINISHED)
                or (:finished = true and g.status = uz.kodoyini.game.GameStatus.FINISHED and g.startedAt is not null))
            """)
    Page<GameSummary> search(UUID teacherId, boolean anyQuiz, UUID quizId, boolean open, boolean finished, Pageable page);

    @Query("select count(g.id) from Game g where g.teacherId = :teacherId and g.status <> uz.kodoyini.game.GameStatus.FINISHED")
    int countOpen(UUID teacherId);

    /**
     * Eng eskilaridan bir bo'lak. Savollar, o'quvchilar va javoblar bazada CASCADE bilan o'chadi. Shu payt boshqa
     * tranzaksiyada turgan o'yin keyingi safarga qoladi, ikki marta ishlasa ham zarari yo'q.
     */
    @Modifying
    @Query(nativeQuery = true, value = """
            with old as materialized (
                select id from game where status = 'FINISHED' and finished_at < :before
                order by finished_at limit :batch for update skip locked)
            delete from game g using old where g.id = old.id
            """)
    int deleteFinishedBefore(Instant before, int batch);

    Optional<Game> findByIdAndTeacherId(UUID id, UUID teacherId);

    boolean existsByIdAndTeacherId(UUID id, UUID teacherId);

    @Query("select g from Game g where g.status <> uz.kodoyini.game.GameStatus.FINISHED")
    List<Game> findOpen();
}
