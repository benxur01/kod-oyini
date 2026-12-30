package uz.kodoyini.judge;

/**
 * Bitta testning tafsiloti. Yashirin testni oshkor qiladi, shuning uchun faqat o'qituvchi o'z yechimini
 * tekshirganda ({@link Judge#check}) yasaladi.
 *
 * @param actual kod chiqargan matn (ko'pi bilan 2 000 belgi), ERROR da oxirgi xato qatori
 */
public record TestOutcome(Reason reason, String actual) {

    public enum Reason {
        OK, DIFFERENT, ERROR, TIMEOUT, OUTPUT, NOT_RUN
    }

    /** Matn logga tushib qolmasin. */
    @Override
    public String toString() {
        return "TestOutcome[" + reason + "]";
    }
}
