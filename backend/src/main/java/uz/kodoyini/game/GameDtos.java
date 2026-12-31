package uz.kodoyini.game;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** /api/games so'rov va javoblari. */
public final class GameDtos {

    private GameDtos() {
    }

    /** @param settings berilmasa hammasi odatdagidek */
    record CreateGame(@NotNull UUID quizId, @Valid SettingsInput settings) {

        GameSettings settingsOrDefault() {
            return settings == null ? GameSettings.DEFAULT : settings.toSettings();
        }
    }

    /** Xona sozlamalari ({@link GameSettings}), hammasi birga yuboriladi. */
    record SettingsInput(@NotNull Boolean showText, @NotNull Boolean shuffleTasks, @NotNull Boolean shuffleAnswers,
            @NotNull Boolean autoplay, @NotNull Boolean giveNicknames) {

        GameSettings toSettings() {
            return new GameSettings(showText, shuffleTasks, shuffleAnswers, autoplay, giveNicknames);
        }
    }

    /** Faqat taxallusni sayt beradigan xonada qaytadi: telefon uni so'ramaydi. */
    record PinInfo(boolean giveNicknames) {
    }

    record CreatedGame(UUID id, String pin, GameStatus status) {
    }

    /**
     * O'yinlar ro'yxatidagi qator.
     *
     * @param pin            faqat ochiq o'yinda
     * @param total          LOBBY da quizdagi savollar soni
     * @param correctPercent to'g'ri javoblar foizi, ballsiz savollarsiz. Hisoblaydigan javob bo'lmasa null
     */
    public record GameSummary(UUID id, UUID quizId, String quizTitle, String pin, GameStatus status, int index,
            int total, int playerCount, Instant createdAt, Instant startedAt, Instant finishedAt,
            Integer correctPercent) {

        /** @param counted javob berilishi kerak bo'lgan hollar: javobsizlar kiradi, tekshirib bo'lmaganlari kirmaydi */
        public GameSummary(UUID id, UUID quizId, String quizTitle, String pin, GameStatus status, int index,
                int total, int playerCount, Instant createdAt, Instant startedAt, Instant finishedAt, long correct,
                long counted) {
            this(id, quizId, quizTitle, pin, status, index, total, playerCount, createdAt, startedAt, finishedAt,
                    counted == 0 ? null : (int) Math.round(100.0 * correct / counted));
        }
    }

    record GamePage(List<GameSummary> items, int page, int size, long total) {
    }

    /**
     * @param nickname taxallusni sayt beradigan xonada shart emas, yuborilsa ham e'tiborga olinmaydi
     * @param code     QR havolasidagi kirish kodi, PIN qo'lda yozilganda yo'q
     */
    record JoinRequest(@NotNull String pin, String nickname, String code) {
    }

    record JoinResponse(UUID gameId, UUID playerId, String nickname, String token) {
    }

    record Command(@NotNull GameStatus expectedStatus, @NotNull Integer expectedIndex) {
    }

    record LockRequest(@NotNull Boolean locked) {
    }

    record RemovePlayers(@NotEmpty @Size(max = GameService.MAX_PLAYERS) Set<@NotNull UUID> playerIds) {
    }

    /**
     * @param hasCode o'yinda kod savoli bormi: bo'lmasa telefon Pythonni yuklamaydi
     * @param me      o'quvchida, @param host o'qituvchida to'ladi
     */
    record StateResponse(UUID gameId, String quizTitle, String pin, GameStatus status, int index, int total,
            boolean locked, Instant serverTime, Instant startsAt, Instant endsAt, PublicTask task, long seq,
            boolean hasCode, PlayerState me, HostState host) {
    }

    /** @param result REVEAL va SCOREBOARD da savol natijasi, PODIUM va FINISHED da yakuniy o'rin */
    record PlayerState(UUID playerId, String nickname, int score, int streak, boolean submitted,
            GameEvent.ForPlayer result) {
    }

    /**
     * @param scoreboard   SCOREBOARD da reyting, PODIUM va FINISHED da shohsupa
     * @param joinCode     QR havolasiga qo'yiladigan kod, tugagan o'yinda null
     * @param joinAddress  o'quvchilar ochadigan sayt manzili, sozlanmagan bo'lsa null
     * @param judgeWorking kod tekshiruvchi javob beryaptimi, kod savoli bo'lmagan o'yinda doim true
     * @param nextAt       avtomatik davom etishda server keyingi bosqichga o'tadigan vaqt, aks holda null
     * @param quizId       qaysi o'yindan, u o'chirilgan bo'lsa null
     */
    record HostState(List<HostPlayer> players, long submitted, long gradedCount, GameEvent.HostReveal reveal,
            GameEvent.ForGame scoreboard, String joinCode, String joinAddress, boolean judgeWorking,
            GameSettings settings, Instant nextAt, UUID quizId) {
    }

    record HostPlayer(UUID id, String nickname, boolean ready, boolean connected, int score) {
    }
}
