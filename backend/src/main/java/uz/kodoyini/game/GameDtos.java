package uz.kodoyini.game;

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

    record CreateGame(@NotNull UUID quizId) {
    }

    record CreatedGame(UUID id, String pin, GameStatus status) {
    }

    /**
     * O'yinlar ro'yxatidagi qator.
     *
     * @param pin   faqat ochiq o'yinda
     * @param total LOBBY da quizdagi savollar soni
     */
    public record GameSummary(UUID id, UUID quizId, String quizTitle, String pin, GameStatus status, int index,
            int total, int playerCount, Instant createdAt, Instant startedAt, Instant finishedAt) {
    }

    record GamePage(List<GameSummary> items, int page, int size, long total) {
    }

    /** @param code QR havolasidagi kirish kodi, PIN qo'lda yozilganda yo'q */
    record JoinRequest(@NotNull String pin, @NotNull String nickname, String code) {
    }

    record JoinResponse(UUID gameId, UUID playerId, String nickname, String token) {
    }

    record Command(@NotNull GameStatus expectedStatus, @NotNull Integer expectedIndex) {
    }

    record LockRequest(@NotNull Boolean locked) {
    }

    record RemovePlayers(@NotEmpty @Size(max = GameService.MAX_PLAYERS) Set<@NotNull UUID> playerIds) {
    }

    /** @param me o'quvchida, @param host o'qituvchida to'ladi */
    record StateResponse(UUID gameId, String quizTitle, String pin, GameStatus status, int index, int total,
            boolean locked, Instant serverTime, Instant startsAt, Instant endsAt, PublicTask task, long seq,
            PlayerState me, HostState host) {
    }

    /** @param result REVEAL va SCOREBOARD da savol natijasi, PODIUM va FINISHED da yakuniy o'rin */
    record PlayerState(UUID playerId, String nickname, int score, int streak, boolean submitted,
            GameEvent.ForPlayer result) {
    }

    /**
     * @param scoreboard   SCOREBOARD da reyting, PODIUM va FINISHED da shohsupa
     * @param joinCode     QR havolasiga qo'yiladigan kod, tugagan o'yinda null
     * @param joinAddress  o'quvchilar ochadigan sayt manzili, sozlanmagan bo'lsa null
     * @param judgeWorking kod tekshiruvchi javob beryaptimi
     */
    record HostState(List<HostPlayer> players, long submitted, long gradedCount, GameEvent.HostReveal reveal,
            GameEvent.ForGame scoreboard, String joinCode, String joinAddress, boolean judgeWorking) {
    }

    record HostPlayer(UUID id, String nickname, boolean ready, boolean connected, int score) {
    }
}
