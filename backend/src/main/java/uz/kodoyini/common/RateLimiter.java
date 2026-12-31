package uz.kodoyini.common;

import java.time.Duration;
import java.util.UUID;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;
import uz.kodoyini.common.RateLimitStore.Counter;

/** Urinish cheklovlari (docs/api.md). */
@Component
public class RateLimiter {

    private static final Logger log = LoggerFactory.getLogger(RateLimiter.class);
    private static final Counter EMPTY = new Counter(0, Duration.ZERO);

    static final int JOINS_PER_IP = 100;
    static final int WRONG_PINS_PER_IP = 60;
    static final int LOGIN_FAILURES_PER_EMAIL_AND_IP = 10;
    static final int LOGIN_FAILURES_PER_EMAIL = 100;
    static final int AUTH_PER_IP = 120;
    static final int RESETS_PER_IP = 60;
    static final int RESETS_PER_EMAIL = 3;
    static final int CATALOGS_PER_IP = 300;
    static final int CHECKS_PER_TEACHER = 20;
    static final int GAMES_PER_TEACHER = 30;
    static final int QUIZZES_PER_TEACHER = 60;
    static final int SUBMISSIONS_PER_PLAYER = 10;
    static final int STATES_PER_PLAYER = 120;
    static final int READY_PER_PLAYER = 20;
    static final Duration MOMENT = Duration.ofSeconds(10);
    static final Duration MINUTE = Duration.ofMinutes(1);
    static final Duration QUARTER = Duration.ofMinutes(15);

    private final RateLimitStore store;

    public RateLimiter(RateLimitStore store) {
        this.store = store;
    }

    public void onJoin(String ip) {
        hit("rl:join:" + ip, JOINS_PER_IP, MINUTE);
        Counter wrong = safely(() -> store.current("rl:pin:" + ip));
        if (wrong.count() >= WRONG_PINS_PER_IP) {
            throw ApiException.rateLimited(wrong.remaining());
        }
    }

    /**
     * PIN to'g'ri chiqdi yoki o'quvchi kirdi: so'rov hisobdan qaytariladi, aks holda bitta IP'dan chiqadigan maktabda
     * bir vaqtda ikkita sinf ham kira olmasdi. Noto'g'ri PIN esa ikkala hisobda qoladi, ya'ni taxmin qilish
     * osonlashmaydi. Kirganlar soni baribir cheklangan: bitta xonaga 60 ta.
     */
    public void onRightPin(String ip) {
        safely(() -> {
            store.decrement("rl:join:" + ip);
            return EMPTY;
        });
    }

    public void onWrongPin(String ip) {
        safely(() -> store.increment("rl:pin:" + ip, MINUTE));
    }

    /**
     * Parol tekshirilishidan oldin sanaladi: parallel urinishlar chegaradan o'tib keta olmaydi. Avval email va IP
     * birga: rad etilgan urinish emailning umumiy hisobiga tushmaydi, ya'ni bitta odam o'qituvchini boshqa joydan ham
     * kira olmaydigan qilib qo'ya olmaydi.
     */
    public void onLoginAttempt(String email, String ip) {
        hit(loginKey(email, ip), LOGIN_FAILURES_PER_EMAIL_AND_IP, QUARTER);
        hit(loginKey(email), LOGIN_FAILURES_PER_EMAIL, QUARTER);
    }

    /** Umumiy hisobdan faqat shu urinish qaytariladi: begona IP lardagi xatolar kirish bilan o'chib ketmaydi. */
    public void onLoginSuccess(String email, String ip) {
        safely(() -> {
            store.reset(loginKey(email, ip));
            store.decrement(loginKey(email));
            return EMPTY;
        });
    }

    /** BCrypt sekin: bitta manzil serverni parol tekshirish bilan band qilib qo'ymasin. */
    public void onAuthRequest(String ip) {
        hit("rl:auth:" + ip, AUTH_PER_IP, MINUTE);
    }

    /** Kirish hisobidan alohida: tiklashni ko'p so'ragan odam shu IP dagi o'qituvchilar kirishini to'sib qo'ymasin. */
    public boolean allowPasswordResetFrom(String ip) {
        return safely(() -> store.increment("rl:forgot:" + ip, MINUTE)).count() <= RESETS_PER_IP;
    }

    /** @return false bo'lsa xat yuborilmaydi (javob baribir 202) */
    public boolean allowPasswordReset(String email) {
        return safely(() -> store.increment("rl:reset:" + Tokens.hash(email), QUARTER)).count() <= RESETS_PER_EMAIL;
    }

    /** Ochiq ro'yxat bazaga murojaat qilmaydi. Butun maktab bitta IP dan chiqadi, kirish hisobiga ta'sir qilmaydi. */
    public void onCatalog(String ip) {
        hit("rl:catalog:" + ip, CATALOGS_PER_IP, MINUTE);
    }

    /** Yechim tekshirish konteyner band qiladi. */
    public void onSolutionCheck(UUID teacherId) {
        hit("rl:check:" + teacherId, CHECKS_PER_TEACHER, MINUTE);
    }

    public void onGameCreation(UUID teacherId) {
        hit("rl:game:" + teacherId, GAMES_PER_TEACHER, QUARTER);
    }

    public void onQuizCreation(UUID teacherId) {
        hit("rl:quiz:" + teacherId, QUIZZES_PER_TEACHER, QUARTER);
    }

    /** Mijoz yetmagan javobni ko'pi bilan sekundiga bir marta qaytaradi va 429 da ham javobni saqlab turadi. */
    public void onSubmission(UUID playerId) {
        hit("rl:submit:" + playerId, SUBMISSIONS_PER_PLAYER, MOMENT);
    }

    /** Aloqa uzilib-ulanib turganda ham mijoz sekundiga 2-3 martadan ko'p so'ramaydi. */
    public void onPlayerState(UUID playerId) {
        hit("rl:state:" + playerId, STATES_PER_PLAYER, MOMENT);
    }

    public void onPlayerReady(UUID playerId) {
        hit("rl:ready:" + playerId, READY_PER_PLAYER, MOMENT);
    }

    private void hit(String key, int limit, Duration window) {
        Counter counter = safely(() -> store.increment(key, window));
        if (counter.count() > limit) {
            throw ApiException.rateLimited(counter.remaining());
        }
    }

    private static String loginKey(String email) {
        return "rl:login:" + Tokens.hash(email);
    }

    private static String loginKey(String email, String ip) {
        return loginKey(email) + ":" + ip;
    }

    /** Redis ishlamay qolsa dars to'xtamaydi: cheklov vaqtincha o'chadi. */
    private static Counter safely(Supplier<Counter> call) {
        try {
            return call.get();
        } catch (DataAccessException e) {
            log.warn("Redis ishlamayapti, urinishlar cheklanmayapti: {}", e.getMessage());
            return EMPTY;
        }
    }
}
