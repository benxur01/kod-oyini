package uz.kodoyini.judge;

import java.util.List;
import java.util.UUID;

/**
 * @param submissionId      javob id si, yechim tekshirilayotganda tasodifiy
 * @param tests             avval namuna test, keyin yashirin testlar
 * @param referenceSolution faqat FakeJudge uchun, haqiqiy tekshiruvchi testlarga qaraydi
 */
public record JudgeRequest(UUID submissionId, String code, List<JudgeTest> tests, String referenceSolution) {

    /** Kod logga tushib qolmasin. */
    @Override
    public String toString() {
        return "JudgeRequest[" + submissionId + ", tests=" + tests.size() + "]";
    }
}
