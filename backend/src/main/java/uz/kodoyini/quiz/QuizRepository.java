package uz.kodoyini.quiz;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import uz.kodoyini.quiz.QuizDtos.QuizSummary;

public interface QuizRepository extends JpaRepository<Quiz, UUID> {

    Optional<Quiz> findByIdAndTeacherId(UUID id, UUID teacherId);

    /** Savollar tartibini o'zgartiradigan amallar shu qulf bilan ketma-ket bajariladi. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from Quiz q where q.id = :id and q.teacherId = :teacherId")
    Optional<Quiz> lockByIdAndTeacherId(UUID id, UUID teacherId);

    int countByTeacherId(UUID teacherId);

    /** @param pattern kichik harfli LIKE andozasi, maxsus belgilar oldida '!' */
    @Query(value = """
            select new uz.kodoyini.quiz.QuizDtos$QuizSummary(q.id, q.title,
                (select count(t.id) from Task t where t.quizId = q.id),
                (select max(g.startedAt) from Game g where g.quizId = q.id),
                q.updatedAt)
            from Quiz q
            where q.teacherId = :teacherId and lower(q.title) like :pattern escape '!'
            order by q.updatedAt desc, q.id
            """, countQuery = """
            select count(q) from Quiz q
            where q.teacherId = :teacherId and lower(q.title) like :pattern escape '!'
            """)
    Page<QuizSummary> search(UUID teacherId, String pattern, Pageable page);
}
