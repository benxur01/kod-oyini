package uz.kodoyini.judge;

import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;
import uz.kodoyini.judge.TestOutcome.Reason;

/**
 * Faqat dev va test uchun. Kodni ishga tushirmaydi, matnini yechim bilan solishtiradi: teng bo'lsa hamma test
 * o'tadi, "# qisman" belgisi bo'lsa yarmi, aks holda hech biri. Yechim o'ziga doim teng, shuning uchun
 * {@link #check} da hamma test o'tadi, ichida "# qisman" bo'lsa faqat birinchi yarmi.
 */
class FakeJudge implements Judge {

    static final String PARTIAL_MARKER = "# qisman";

    @Override
    public CompletableFuture<JudgeResult> judge(JudgeRequest request) {
        int total = request.tests().size();
        int passed = 0;
        String solution = normalize(request.referenceSolution());
        if (!solution.isEmpty() && normalize(request.code()).equals(solution)) {
            passed = total;
        } else if (request.code().contains(PARTIAL_MARKER)) {
            passed = total / 2;
        }
        return CompletableFuture.completedFuture(new JudgeResult.Graded(passed, total));
    }

    @Override
    public CompletableFuture<List<TestOutcome>> check(JudgeRequest request) {
        int total = request.tests().size();
        int passed = request.code().contains(PARTIAL_MARKER) ? total / 2 : total;
        return CompletableFuture.completedFuture(IntStream.range(0, total).mapToObj(i -> i < passed
                ? new TestOutcome(Reason.OK, request.tests().get(i).output())
                : new TestOutcome(Reason.DIFFERENT, "soxta natija")).toList());
    }

    @Override
    public boolean isWorking() {
        return true;
    }

    private static String normalize(String code) {
        return code.replaceAll("\\s+", " ").strip();
    }
}
