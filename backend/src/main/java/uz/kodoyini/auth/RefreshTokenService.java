package uz.kodoyini.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import uz.kodoyini.common.Tokens;

/**
 * Bir martalik refresh tokenlar. Har amal o'qituvchi qatorini qulflaydi, aks holda parallel yangilash paytida
 * bekor qilishdan keyin yaratilgan token tirik qolib ketishi mumkin.
 */
@Service
class RefreshTokenService {

    static final Duration LIFETIME = Duration.ofDays(30);
    /** Almashgan token shu vaqt ichida qayta kelsa, bu o'g'irlik emas (docs/api.md, "Istisno"). */
    static final Duration GRACE = Duration.ofSeconds(10);

    private final RefreshTokenRepository tokens;
    private final TeacherRepository teachers;
    private final Clock clock;

    RefreshTokenService(RefreshTokenRepository tokens, TeacherRepository teachers, Clock clock) {
        this.tokens = tokens;
        this.teachers = teachers;
        this.clock = clock;
    }

    record Issued(Teacher teacher, String token) {
    }

    /** @param verifiedHash tekshirilgan parol xeshi: shu orada parol almashgan bo'lsa token berilmaydi */
    @Transactional
    public Optional<Issued> issue(UUID teacherId, String verifiedHash) {
        return teachers.lockById(teacherId)
                .filter(t -> t.getPasswordHash().equals(verifiedHash))
                .map(t -> new Issued(t, create(t.getId(), UUID.randomUUID())));
    }

    /** Bo'sh qaytsa kirish kerak. Xato tashlanmaydi: aks holda zanjirni bekor qilish ham qaytib ketadi. */
    @Transactional
    public Optional<Issued> rotate(String raw) {
        String hash = Tokens.hash(raw);
        Optional<Teacher> teacher = tokens.findTeacherId(hash).flatMap(teachers::lockById);
        if (teacher.isEmpty()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        RefreshToken token = tokens.findByTokenHash(hash).orElse(null);
        if (token == null) {
            return Optional.empty();
        }
        if (token.isUsed() && !token.isUsedWithin(GRACE, now)) {
            tokens.revokeFamily(token.getFamilyId(), now);
            return Optional.empty();
        }
        if (!token.isValid(now)) {
            return Optional.empty();
        }
        // Birinchi almashish vaqti qoladi: qayta kelgan token imkon muddatini cho'zmaydi.
        if (!token.isUsed()) {
            token.markUsed(now);
        }
        return Optional.of(new Issued(teacher.get(), create(teacher.get().getId(), token.getFamilyId())));
    }

    @Transactional
    public void revoke(String raw) {
        String hash = Tokens.hash(raw);
        tokens.findTeacherId(hash).flatMap(teachers::lockById)
                .flatMap(t -> tokens.findByTokenHash(hash))
                .ifPresent(t -> tokens.revokeFamily(t.getFamilyId(), clock.instant()));
    }

    private String create(UUID teacherId, UUID familyId) {
        String raw = Tokens.random();
        Instant now = clock.instant();
        tokens.save(new RefreshToken(teacherId, familyId, Tokens.hash(raw), now, now.plus(LIFETIME)));
        return raw;
    }
}
