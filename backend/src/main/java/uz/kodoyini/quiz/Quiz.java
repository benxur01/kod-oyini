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
    private Instant createdAt;
    private Instant updatedAt;

    protected Quiz() {
    }

    public Quiz(UUID teacherId, String title, Instant now) {
        this.teacherId = teacherId;
        this.title = title;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    Instant getUpdatedAt() {
        return updatedAt;
    }

    void rename(String title) {
        this.title = title;
    }

    void touch(Instant now) {
        updatedAt = now;
    }
}
