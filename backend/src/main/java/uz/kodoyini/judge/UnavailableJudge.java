package uz.kodoyini.judge;

import java.util.List;
import java.util.concurrent.CompletableFuture;

/** {@code app.judge=none}: hamma javob darhol UNGRADED bo'ladi. */
class UnavailableJudge implements Judge {

    @Override
    public CompletableFuture<JudgeResult> judge(JudgeRequest request) {
        return CompletableFuture.completedFuture(new JudgeResult.Unavailable());
    }

    @Override
    public CompletableFuture<List<TestOutcome>> check(JudgeRequest request) {
        return CompletableFuture.completedFuture(List.of());
    }

    @Override
    public boolean isWorking() {
        return false;
    }
}
