package uz.kodoyini.auth;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface PasswordResetRepository extends JpaRepository<PasswordReset, UUID> {

    Optional<PasswordReset> findByTokenHash(String tokenHash);

    @Query("select p.teacherId from PasswordReset p where p.tokenHash = :hash")
    Optional<UUID> findTeacherId(String hash);

    @Modifying
    @Query("update PasswordReset p set p.usedAt = :now where p.teacherId = :teacherId and p.usedAt is null")
    void useAll(UUID teacherId, Instant now);

    @Modifying
    @Query("delete from PasswordReset p where p.expiresAt < :before")
    int deleteExpired(Instant before);
}
