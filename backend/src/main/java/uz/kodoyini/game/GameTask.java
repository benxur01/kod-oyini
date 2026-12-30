package uz.kodoyini.game;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.UUID;
import uz.kodoyini.quiz.TaskContent;

/** Savolning shu o'yindagi nusxasi. */
@Entity
public class GameTask {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    private UUID gameId;
    private int position;
    @Embedded
    private TaskContent content;
    private Instant openedAt;
    private Instant closedAt;
    private Instant revealedAt;

    protected GameTask() {
    }

    public GameTask(UUID gameId, int position, TaskContent content) {
        this.gameId = gameId;
        this.position = position;
        this.content = content;
    }

    void open(Instant now) {
        openedAt = now;
    }

    void close(Instant now) {
        closedAt = now;
    }

    /** O'yin savol paytida yakunlansa, savol shu zahoti yopilgan hisoblanadi. */
    void reveal(Instant now) {
        if (closedAt == null) {
            closedAt = now;
        }
        revealedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getGameId() {
        return gameId;
    }

    public int getPosition() {
        return position;
    }

    public TaskContent getContent() {
        return content;
    }

    public Instant getOpenedAt() {
        return openedAt;
    }

    public Instant getRevealedAt() {
        return revealedAt;
    }

    /** Savol yopilgan vaqt. V3 dan oldingi o'yinlarda natija chiqqan vaqt. */
    Instant closedAt() {
        return closedAt == null ? revealedAt : closedAt;
    }

    /** Namuna test va yashirin testlar. */
    public int testCount() {
        return 1 + content.hiddenTests().size();
    }
}
