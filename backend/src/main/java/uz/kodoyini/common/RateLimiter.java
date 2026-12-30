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
    static final int WRONG_PINS_PER_IP = 20;
    static final int LOGIN_FAILURES_PER_EMAIL = 10;
    static final int AUTH_PER_IP = 60;
    static final int RESETS_PER_EMAIL = 3;
    static final int CHECKS_PER_TEACHER = 20;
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
     * PIN to'g'ri chiqdi: tekshiruv kirish so'rovlari hisobidan qaytariladi, aks holda 60 o'quvchilik sinf chegaraga
     * urilardi. Noto'g'ri PIN esa ikkala hisobda qoladi, ya'ni taxmin qilish osonlashmaydi.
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

    /** Parol tekshirilishidan oldin sanaladi: parallel urinishlar chegaradan o'tib keta olmaydi. */
    public void onLoginAttempt(String email) {
        hit(loginKey(email), LOGIN_FAILURES_PER_EMAIL, QUARTER);
    }

    public void onLoginSuccess(String email) {
        safely(() -> {
            store.reset(loginKey(email));
            return EMPTY;
        });
    }

    /** BCrypt sekin: bitta manzil serverni parol tekshirish bilan band qilib qo'ymasin. */
    public void onAuthRequest(String ip) {
        hit("rl:auth:" + ip, AUTH_PER_IP, MINUTE);
    }

    /** @return false bo'lsa xat yuborilmaydi (javob baribir 202) */
    public boolean allowPasswordReset(String email, String ip) {
        return safely(() -> store.increment("rl:auth:" + ip, MINUTE)).count() <= AUTH_PER_IP
                && safely(() -> store.increment("rl:reset:" + Tokens.hash(email), QUARTER)).count() <= RESETS_PER_EMAIL;
    }

    /** Yechim tekshirish konteyner band qiladi. */
    public void onSolutionCheck(UUID teacherId) {
        hit("rl:check:" + teacherId, CHECKS_PER_TEACHER, MINUTE);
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
