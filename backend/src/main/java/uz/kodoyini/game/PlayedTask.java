package uz.kodoyini.game;

import java.time.Instant;
import java.util.UUID;

public record PlayedTask(UUID id, int position, String title, Instant openedAt, Instant revealedAt) {
}
