package uz.kodoyini.quiz;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.UUID;

@Entity
public class Quiz {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    private UUID teacherId;
    private String title;
    private String description;
    private Instant createdAt;
    private Instant updatedAt;
    /** Yaratish so'rovining kaliti, mijoz bergan bo'lsa */
    private UUID clientKey;

    protected Quiz() {
    }

    /** @param clientKey shu kalit bilan ikkinchi o'yin yaratilmaydi, null bo'lishi mumkin */
    Quiz(UUID teacherId, String title, String description, UUID clientKey, Instant now) {
        this.teacherId = teacherId;
        this.title = title;
        this.description = description;
        this.clientKey = clientKey;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    String getDescription() {
        return description;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }

    void describe(String title, String description) {
        this.title = title;
        this.description = description;
    }

    void touch(Instant now) {
        updatedAt = now;
    }
}
