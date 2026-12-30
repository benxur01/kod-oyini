package uz.kodoyini.quiz;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TaskRepository extends JpaRepository<Task, UUID> {

    List<Task> findByQuizIdOrderByPosition(UUID quizId);

    Optional<Task> findByIdAndQuizId(UUID id, UUID quizId);

    int countByQuizId(UUID quizId);
}
