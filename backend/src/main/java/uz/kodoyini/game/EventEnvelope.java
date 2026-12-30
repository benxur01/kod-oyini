package uz.kodoyini.game;

import java.time.Instant;
import java.util.UUID;

public record EventEnvelope(String type, UUID gameId, long seq, Instant serverTime, GameEvent data) {
}
