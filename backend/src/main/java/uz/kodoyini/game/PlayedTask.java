package uz.kodoyini.game;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.quiz.Answer;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskType;

/** Natijasi chiqqan savol, hisobot uchun. */
public record PlayedTask(UUID id, int position, TaskType type, PointsMode points, String title, String statement,
        List<Answer> answers, Instant openedAt, Instant closedAt) {
}
