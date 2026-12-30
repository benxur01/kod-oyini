package uz.kodoyini.auth;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Entity
class RefreshToken {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    private UUID teacherId;
    /** Bitta kirishdan boshlangan tokenlar zanjiri. */
    private UUID familyId;
    private String tokenHash;
    private Instant createdAt;
    private Instant expiresAt;
    private Instant usedAt;
    private Instant revokedAt;

    protected RefreshToken() {
    }

    RefreshToken(UUID teacherId, UUID familyId, String tokenHash, Instant createdAt, Instant expiresAt) {
        this.teacherId = teacherId;
        this.familyId = familyId;
        this.tokenHash = tokenHash;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    UUID getFamilyId() {
        return familyId;
    }

    boolean isUsed() {
        return usedAt != null;
    }

    /** Zanjir bekor qilinsa, undagi hamma token (ishlatilgani ham) bekor bo'ladi. */
    boolean isValid(Instant now) {
        return revokedAt == null && now.isBefore(expiresAt);
    }

    /** Hozirgina almashgan: yangi cookie mijozga yetib bormagan yoki ikki oyna bir vaqtda so'ragan. */
    boolean isUsedWithin(Duration grace, Instant now) {
        return isUsed() && !now.isAfter(usedAt.plus(grace));
    }

    void markUsed(Instant now) {
        usedAt = now;
    }
}
