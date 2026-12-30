package uz.kodoyini.auth;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    @Query("select r.teacherId from RefreshToken r where r.tokenHash = :hash")
    Optional<UUID> findTeacherId(String hash);

    @Modifying
    @Query("update RefreshToken r set r.revokedAt = :now where r.familyId = :familyId and r.revokedAt is null")
    void revokeFamily(UUID familyId, Instant now);

    @Modifying
    @Query("update RefreshToken r set r.revokedAt = :now where r.teacherId = :teacherId and r.revokedAt is null")
    void revokeAll(UUID teacherId, Instant now);

    @Modifying
    @Query("delete from RefreshToken r where r.expiresAt < :before")
    int deleteExpired(Instant before);
}
