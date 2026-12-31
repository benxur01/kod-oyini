package uz.kodoyini.game;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import uz.kodoyini.quiz.TaskType;

public interface GameTaskRepository extends JpaRepository<GameTask, UUID> {

    Optional<GameTask> findByGameIdAndPosition(UUID gameId, int position);

    Optional<GameTask> findByIdAndGameId(UUID id, UUID gameId);

    @Query("select count(t) > 0 from GameTask t where t.gameId = :gameId and t.content.type = :type")
    boolean hasType(UUID gameId, TaskType type);

    /** Hisobot uchun: og'ir maydonlarsiz (kod, testlar). */
    @Query("""
            select new uz.kodoyini.game.PlayedTask(t.id, t.position, t.content.type, t.content.points,
                t.content.title, t.content.statement, t.content.answers, t.openedAt,
                coalesce(t.closedAt, t.revealedAt))
            from GameTask t where t.gameId = :gameId and t.revealedAt is not null order by t.position
            """)
    List<PlayedTask> findPlayed(UUID gameId);
}
