package uz.kodoyini.report;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import uz.kodoyini.game.GameSettings;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskType;

/**
 * @param durationSeconds boshlanganidan oxirgi savol yopilgunicha, savol yopilmagan bo'lsa null
 * @param quizId          qaysi o'yindan, u o'chirilgan bo'lsa null
 * @param settings        xona sozlamalari: "Yana o'ynash" shular bilan ochadi
 */
record Report(UUID gameId, String quizTitle, Instant startedAt, Instant finishedAt, List<PlayerRow> players,
        List<TaskRow> tasks, Integer durationSeconds, UUID quizId, GameSettings settings) {

    /** @param answers shu o'quvchining har savolga javobi, savollar tartibida. U kirguncha yopilgan savol yo'q */
    record PlayerRow(int rank, String nickname, int score, int correct, int partial, int wrong, int skipped,
            int missing, int ungraded, List<PlayerAnswer> answers) {
    }

    /**
     * @param index  savol tartibi, 0 dan
     * @param status javob holati, yubormagan bo'lsa MISSING
     * @param answer test savolida tanlangan javob raqami, aks holda null
     */
    record PlayerAnswer(int index, String status, Integer answer, int points) {

        static final String MISSING = "MISSING";
    }

    /**
     * @param averageSeconds javob yuborganlarning o'rtacha vaqti (o'tkazganlarsiz), hech kim yubormasa null
     * @param answers        test savolida javoblar va ularni tanlaganlar soni, kod savolida null
     * @param points         NONE bo'lsa savol foizlarga kirmaydi
     * @param gameTaskId     yuborilgan kodlar shu id bilan so'raladi
     * @param text           test savolida savolning to'liq matni, kod savolida nomi
     */
    record TaskRow(int index, String title, int correct, int partial, int wrong, int skipped, int missing,
            int ungraded, Integer averageSeconds, TaskType type, List<AnswerRow> answers, PointsMode points,
            UUID gameTaskId, String text) {
    }

    record AnswerRow(String text, boolean correct, int count) {
    }
}
