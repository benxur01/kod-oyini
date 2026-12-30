package uz.kodoyini.quiz;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.util.UUID;
import org.hibernate.annotations.OptimisticLock;

@Entity
public class Task {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    private UUID quizId;
    /** Tartib almashsa versiya oshmaydi: boshqa oynada ochiq turgan tahrir bekorga rad etilmasin. */
    @OptimisticLock(excluded = true)
    private int position;
    @Embedded
    private TaskContent content;
    @Version
    private int version;

    protected Task() {
    }

    Task(UUID quizId, int position, TaskContent content) {
        this.quizId = quizId;
        this.position = position;
        this.content = content;
    }

    public UUID getId() {
        return id;
    }

    int getPosition() {
        return position;
    }

    public TaskContent getContent() {
        return content;
    }

    int getVersion() {
        return version;
    }

    void moveTo(int position) {
        this.position = position;
    }

    void update(TaskContent content) {
        this.content = content;
    }
}
