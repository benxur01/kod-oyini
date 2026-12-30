package uz.kodoyini.game;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.UUID;

@Entity
public class Player {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    private UUID gameId;
    private String nickname;
    private String tokenHash;
    private int score;
    private int streak;
    private Instant joinedAt;
    private Instant kickedAt;

    protected Player() {
    }

    public Player(UUID gameId, String nickname, String tokenHash, Instant joinedAt) {
        this.gameId = gameId;
        this.nickname = nickname;
        this.tokenHash = tokenHash;
        this.joinedAt = joinedAt;
    }

    void addResult(int points, int streak) {
        this.score += points;
        this.streak = streak;
    }

    void kick(Instant now) {
        kickedAt = now;
    }

    /** Savol yopilganda o'yinda bo'lganmi: keyin kirgan o'quvchiga u savol "javobsiz" deb yozilmaydi. */
    public boolean wasPresentAt(Instant revealedAt) {
        return !joinedAt.isAfter(revealedAt);
    }

    public UUID getId() {
        return id;
    }

    public UUID getGameId() {
        return gameId;
    }

    public String getNickname() {
        return nickname;
    }

    public int getScore() {
        return score;
    }

    public int getStreak() {
        return streak;
    }

    public boolean isKicked() {
        return kickedAt != null;
    }
}
