package uz.kodoyini.game;

import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;

/**
 * O'yin holati va undan qayerga o'tish mumkinligi. Bazaga ham, tarmoqqa ham murojaat qilmaydi.
 * O'zgartirish faqat qator qulflangan tranzaksiyada (GameRepository.lock*).
 */
@Entity
public class Game {

    static final Duration COUNTDOWN = Duration.ofSeconds(3);
    /** Tarmoqda kechikkan javoblarga beriladigan imkon. */
    static final Duration GRACE = Duration.ofSeconds(2);
    static final Duration GRADING_TIMEOUT = Duration.ofSeconds(60);
    /** Shundan keyin o'qituvchiga "kechikyapti" deb bildiriladi. */
    static final Duration GRADING_DELAY = Duration.ofSeconds(10);
    static final Duration GRADING_RECHECK = Duration.ofSeconds(5);
    static final Duration IDLE = Duration.ofHours(6);
    /** Server o'chib yongach ochiq savolga kamida shuncha vaqt qoladi: butun sinf birdan qayta ulanadi, server hali sekin. */
    static final Duration RESUME = Duration.ofSeconds(20);
    /** Avtomatik davom etishda ham: qayta ulanganlar natijani ko'rib ulgursin. */
    static final Duration RESUME_AUTOPLAY = Duration.ofSeconds(5);

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    private UUID teacherId;
    private UUID quizId;
    private String quizTitle;
    private String pin;
    @Enumerated(EnumType.STRING)
    private GameStatus status;
    private int currentIndex;
    private int taskCount;
    private boolean locked;
    private Instant countdownEndsAt;
    private Instant endsAt;
    private Instant gradingStartedAt;
    private Instant createdAt;
    private Instant startedAt;
    private Instant finishedAt;
    private Instant lastActivityAt;
    private long seq;
    @Embedded
    private GameSettings settings;
    /** Server shu paytda o'zi davom ettiradi. Faqat REVEAL va SCOREBOARD da, avtomatik davom etish yoqilganda. */
    private Instant autoplayAt;

    protected Game() {
    }

    public Game(UUID teacherId, UUID quizId, String quizTitle, String pin, GameSettings settings, Instant now) {
        this.teacherId = teacherId;
        this.quizId = quizId;
        this.quizTitle = quizTitle;
        this.pin = pin;
        this.settings = settings;
        this.status = GameStatus.LOBBY;
        this.currentIndex = -1;
        this.createdAt = now;
        this.lastActivityAt = now;
    }

    /** O'qituvchi ekranida ko'rgan holat hali ham o'sha ekanini tekshiradi (ikki marta bosishdan himoya). */
    void expect(GameStatus expectedStatus, int expectedIndex) {
        if (status != expectedStatus || currentIndex != expectedIndex) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
        requireNotFinished();
    }

    void requireNotFinished() {
        if (status == GameStatus.FINISHED) {
            throw new ApiException(ErrorCode.GAME_OVER);
        }
    }

    void start(int taskCount, Instant now) {
        require(GameStatus.LOBBY);
        this.taskCount = taskCount;
        this.startedAt = now;
        beginCountdown(0, now);
    }

    /** Test savoli: javoblardan oldin faqat matni ko'rinadi. 1-savolda avval odatdagi 3-2-1 ham sanaladi. */
    void addReadingTime(Duration reading, Instant now) {
        require(GameStatus.COUNTDOWN);
        countdownEndsAt = (currentIndex == 0 ? countdownEndsAt : now).plus(reading);
    }

    void openQuestion(int timeLimitSeconds, Instant now) {
        require(GameStatus.COUNTDOWN);
        status = GameStatus.QUESTION;
        countdownEndsAt = null;
        endsAt = now.plusSeconds(timeLimitSeconds);
        touch(now);
    }

    /**
     * Server savol paytida o'chib yondi. Shu orada yuborilgan javoblar mijozlarda qayta urinib turibdi, muddat esa
     * o'tib ketgan bo'lishi mumkin: ular yetib kelguncha savol yopilmaydi. Ball baribir asl vaqtdan hisoblanadi.
     */
    void resume(Instant now) {
        Instant minimum = now.plus(RESUME);
        if (status == GameStatus.QUESTION && endsAt.isBefore(minimum)) {
            endsAt = minimum;
        }
        Instant shown = now.plus(RESUME_AUTOPLAY);
        if (autoplayAt != null && autoplayAt.isBefore(shown)) {
            autoplayAt = shown;
        }
    }

    void closeQuestion(Instant now) {
        require(GameStatus.QUESTION);
        status = GameStatus.GRADING;
        gradingStartedAt = now;
        touch(now);
    }

    void reveal(Instant now) {
        require(GameStatus.GRADING);
        status = GameStatus.REVEAL;
        clearQuestionTimes();
        touch(now);
    }

    /** REVEAL dan reytingga, reytingdan keyingi savolga yoki yakunga. */
    void next(Instant now) {
        switch (status) {
            case REVEAL -> {
                status = GameStatus.SCOREBOARD;
                touch(now);
            }
            case SCOREBOARD -> {
                if (currentIndex + 1 < taskCount) {
                    beginCountdown(currentIndex + 1, now);
                } else {
                    toPodium(now);
                }
            }
            default -> throw new ApiException(ErrorCode.WRONG_PHASE);
        }
    }

    /**
     * Natija yoki reyting ochildi (yoki shu paytda avtomatik davom etish almashdi).
     *
     * @param shown shuncha ko'rinib turadi
     */
    void planNext(Duration shown, Instant now) {
        boolean waitsForNext = status == GameStatus.REVEAL || status == GameStatus.SCOREBOARD;
        autoplayAt = settings.autoplay() && waitsForNext ? now.plus(shown) : null;
    }

    /** Lobbida hammasi, o'yin paytida faqat avtomatik davom etish almashadi: qolgani boshlanishda ishlatib bo'lingan. */
    void changeSettings(GameSettings changed, Instant now) {
        requireNotFinished();
        if (status != GameStatus.LOBBY && !changed.equals(settings.withAutoplay(changed.autoplay()))) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
        settings = changed;
        touch(now);
    }

    void toPodium(Instant now) {
        if (status == GameStatus.LOBBY || status == GameStatus.PODIUM || status == GameStatus.FINISHED) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
        status = GameStatus.PODIUM;
        countdownEndsAt = null;
        clearQuestionTimes();
        touch(now);
    }

    void finish(Instant now) {
        requireNotFinished();
        status = GameStatus.FINISHED;
        countdownEndsAt = null;
        clearQuestionTimes();
        finishedAt = now;
        touch(now);
    }

    void setLocked(boolean locked) {
        this.locked = locked;
    }

    void touch(Instant now) {
        lastActivityAt = now;
    }

    long nextSeq() {
        return ++seq;
    }

    /** Shu paytgacha (shu payt ham kiradi) server qabul qilgan javob o'tadi. Faqat QUESTION va GRADING da. */
    public Instant acceptUntil() {
        Instant closed = gradingStartedAt != null && gradingStartedAt.isBefore(endsAt) ? gradingStartedAt : endsAt;
        return closed.plus(GRACE);
    }

    boolean isIdle(Instant now) {
        return !now.isBefore(lastActivityAt.plus(IDLE));
    }

    boolean isGradingTimedOut(Instant now) {
        return !now.isBefore(gradingStartedAt.plus(GRADING_TIMEOUT));
    }

    boolean isGradingDelayed(Instant now) {
        return !now.isBefore(gradingStartedAt.plus(GRADING_DELAY));
    }

    /** Server hozir o'zi biror narsa qilishi kerakmi. */
    boolean isDue(Instant now) {
        if (status == GameStatus.FINISHED) {
            return false;
        }
        return isIdle(now) || switch (status) {
            case COUNTDOWN -> !now.isBefore(countdownEndsAt);
            case QUESTION, GRADING -> !now.isBefore(acceptUntil());
            case REVEAL, SCOREBOARD -> autoplayAt != null && !now.isBefore(autoplayAt);
            default -> false;
        };
    }

    /** Keyingi tekshirish vaqti, tugagan o'yinda null. */
    Instant nextDeadline(Instant now) {
        if (status == GameStatus.FINISHED) {
            return null;
        }
        Instant idle = lastActivityAt.plus(IDLE);
        Instant phase = switch (status) {
            case COUNTDOWN -> countdownEndsAt;
            case QUESTION -> acceptUntil();
            case GRADING -> now.isBefore(acceptUntil()) ? acceptUntil()
                    : earliest(now.plus(GRADING_RECHECK), gradingStartedAt.plus(GRADING_TIMEOUT));
            case REVEAL, SCOREBOARD -> autoplayAt == null ? idle : autoplayAt;
            default -> idle;
        };
        return earliest(phase, idle);
    }

    private void beginCountdown(int index, Instant now) {
        status = GameStatus.COUNTDOWN;
        currentIndex = index;
        countdownEndsAt = now.plus(COUNTDOWN);
        clearQuestionTimes();
        touch(now);
    }

    private void clearQuestionTimes() {
        endsAt = null;
        gradingStartedAt = null;
        autoplayAt = null;
    }

    private void require(GameStatus expected) {
        if (status != expected) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
    }

    private static Instant earliest(Instant a, Instant b) {
        return a.isBefore(b) ? a : b;
    }

    public UUID getId() {
        return id;
    }

    public UUID getTeacherId() {
        return teacherId;
    }

    public UUID getQuizId() {
        return quizId;
    }

    public String getQuizTitle() {
        return quizTitle;
    }

    public String getPin() {
        return pin;
    }

    public GameStatus getStatus() {
        return status;
    }

    public int getCurrentIndex() {
        return currentIndex;
    }

    public int getTaskCount() {
        return taskCount;
    }

    public boolean isLocked() {
        return locked;
    }

    public Instant getCountdownEndsAt() {
        return countdownEndsAt;
    }

    public Instant getEndsAt() {
        return endsAt;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }

    public long getSeq() {
        return seq;
    }

    public GameSettings getSettings() {
        return settings;
    }

    Instant getAutoplayAt() {
        return autoplayAt;
    }
}
