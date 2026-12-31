package uz.kodoyini.quiz;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import uz.kodoyini.quiz.QuizDtos.QuizStats;
import uz.kodoyini.quiz.QuizDtos.QuizSummary;

public interface QuizRepository extends JpaRepository<Quiz, UUID> {

    Optional<Quiz> findByIdAndTeacherId(UUID id, UUID teacherId);

    /** Savollar tartibini o'zgartiradigan amallar shu qulf bilan ketma-ket bajariladi. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from Quiz q where q.id = :id and q.teacherId = :teacherId")
    Optional<Quiz> lockByIdAndTeacherId(UUID id, UUID teacherId);

    int countByTeacherId(UUID teacherId);

    /** Mijoz kaliti bilan oldin yaratilgan o'yin. */
    Optional<Quiz> findByTeacherIdAndClientKey(UUID teacherId, UUID clientKey);

    @Query("""
            select new uz.kodoyini.quiz.QuizDtos$QuizStats(
                (select count(g.id) from Game g where g.quizId = q.id and g.startedAt is not null),
                (select count(p.id) from Player p join Game g on g.id = p.gameId
                    where g.quizId = q.id and g.startedAt is not null and p.kickedAt is null))
            from Quiz q where q.id = :id and q.teacherId = :teacherId
            """)
    Optional<QuizStats> stats(UUID id, UUID teacherId);

    /**
     * @param pattern kichik harfli LIKE andozasi, maxsus belgilar oldida '!'
     * @param page    tartib ham shunda
     */
    @Query(value = """
            select new uz.kodoyini.quiz.QuizDtos$QuizSummary(q.id, q.title,
                (select count(t.id) from Task t where t.quizId = q.id),
                (select max(g.startedAt) from Game g where g.quizId = q.id),
                q.updatedAt, f.content.type, f.content.title, f.content.timeLimitSeconds, f.content.answers)
            from Quiz q left join Task f on f.quizId = q.id and f.position = 0
            where q.teacherId = :teacherId and lower(q.title) like :pattern escape '!'
            """, countQuery = """
            select count(q) from Quiz q
            where q.teacherId = :teacherId and lower(q.title) like :pattern escape '!'
            """)
    Page<QuizSummary> search(UUID teacherId, String pattern, Pageable page);
}
