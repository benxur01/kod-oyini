package uz.kodoyini.quiz;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TaskRepository extends JpaRepository<Task, UUID> {

    List<Task> findByQuizIdOrderByPosition(UUID quizId);

    Optional<Task> findByIdAndQuizId(UUID id, UUID quizId);

    int countByQuizId(UUID quizId);

    @Query("select count(t) > 0 from Task t where t.quizId = :quizId and t.content.type = :type")
    boolean hasType(UUID quizId, TaskType type);
}
