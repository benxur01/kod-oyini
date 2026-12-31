package uz.kodoyini.quiz;

import java.time.Duration;

/** Savol turi. Faqat {@link #CODE} ni tekshiruvchi (judge) baholaydi, qolganlarini backendning o'zi. */
public enum TaskType {
    /** Python kodi yoziladi */
    CODE,
    /** 2-4 javobdan bittasi tanlanadi */
    QUIZ,
    /** Ikki o'zgarmas javob: To'g'ri va Noto'g'ri */
    TRUE_FALSE;

    /** Javoblar chiqishidan oldin savol matni yolg'iz ko'rinib turadigan vaqt. */
    public static final Duration READING = Duration.ofSeconds(5);

    /** O'quvchi tayyor javoblardan tanlaydi. */
    public boolean isChoice() {
        return this != CODE;
    }

    int minSeconds() {
        return this == CODE ? 20 : 5;
    }

    int maxSeconds() {
        return this == CODE ? 600 : 240;
    }
}
