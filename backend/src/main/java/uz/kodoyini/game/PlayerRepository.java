package uz.kodoyini.game;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** "Active": chiqarilmagan o'quvchilar. */
public interface PlayerRepository extends JpaRepository<Player, UUID> {

    @Query("select p from Player p where p.gameId = :gameId and p.kickedAt is null order by p.joinedAt, p.id")
    List<Player> findActive(UUID gameId);

    @Query("select p from Player p where p.id = :id and p.gameId = :gameId and p.kickedAt is null")
    Optional<Player> findActive(UUID gameId, UUID id);

    @Query("select p from Player p where p.tokenHash = :hash and p.kickedAt is null")
    Optional<Player> findActiveByTokenHash(String hash);

    @Query("select count(p) from Player p where p.gameId = :gameId and p.kickedAt is null")
    int countActive(UUID gameId);

    /** Band ismlar, kichik harfda. Chiqarilganlarniki ham. */
    @Query("select lower(p.nickname) from Player p where p.gameId = :gameId")
    Set<String> findNicknames(UUID gameId);

    /** Chiqarilgan o'quvchining ismi ham band hisoblanadi. */
    @Query("select count(p) > 0 from Player p where p.gameId = :gameId and lower(p.nickname) = lower(:nickname)")
    boolean isNicknameTaken(UUID gameId, String nickname);
}
