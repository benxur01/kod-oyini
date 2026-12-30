package uz.kodoyini.game;

import java.time.Instant;
import java.util.UUID;

/** Natijasi chiqqan savol, hisobot uchun. */
public record PlayedTask(UUID id, int position, String title, Instant openedAt, Instant closedAt) {
}
