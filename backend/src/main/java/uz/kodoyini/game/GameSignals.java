package uz.kodoyini.game;

import java.time.Instant;
import java.util.UUID;

/** Dastur ichidagi xabarlar, tinglovchilar commit dan keyin ishlaydi. */
public final class GameSignals {

    private GameSignals() {
    }

    /** O'quvchilar ro'yxati, tayyorligi, ulanishi yoki qulf o'zgardi. */
    public record RosterChanged(UUID gameId) {
    }

    public record AnswersChanged(UUID gameId) {
    }

    /** @param at keyingi tekshirish vaqti, o'yin tugagan bo'lsa null */
    record DeadlineChanged(UUID gameId, Instant at) {
    }

    record PlayerKicked(UUID playerId) {
    }

    record GameDeleted(UUID gameId) {
    }

    record PlayerConnected(UUID gameId, UUID playerId) {
    }

    record PlayerDisconnected(UUID gameId, UUID playerId) {
    }
}
