package uz.kodoyini.auth;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface TeacherRepository extends JpaRepository<Teacher, UUID> {

    @Query("select t from Teacher t where lower(t.email) = lower(:email)")
    Optional<Teacher> findByEmail(String email);

    /** Bitta o'qituvchining token amallarini ketma-ket qiladi. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Teacher t where t.id = :id")
    Optional<Teacher> lockById(UUID id);
}
