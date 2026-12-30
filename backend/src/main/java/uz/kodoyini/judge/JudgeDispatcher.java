package uz.kodoyini.judge;

import java.util.UUID;
import java.util.concurrent.Executor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import uz.kodoyini.submission.SubmissionRepository;
import uz.kodoyini.submission.SubmissionService;

/** Javobni commit dan keyin, tranzaksiyadan tashqarida tekshiruvchiga beradi va natijani yozib qo'yadi. */
@Component
public class JudgeDispatcher {

    private static final Logger log = LoggerFactory.getLogger(JudgeDispatcher.class);

    private final Judge judge;
    private final SubmissionRepository submissions;
    private final SubmissionService service;
    private final Executor executor;

    JudgeDispatcher(Judge judge, SubmissionRepository submissions, SubmissionService service,
            @Qualifier("judgeExecutor") Executor executor) {
        this.judge = judge;
        this.submissions = submissions;
        this.service = service;
        this.executor = executor;
    }

    @TransactionalEventListener
    void onQueued(SubmissionService.Queued event) {
        executor.execute(() -> dispatch(event.submissionId()));
    }

    /** Server o'chganda tekshirilmay qolgan javoblar. */
    public void redispatchUnfinished() {
        submissions.findUnfinished().forEach(id -> executor.execute(() -> dispatch(id)));
    }

    /** Redis tozalangan, tekshiruvchi uzoq o'chib turgan va hokazo: tekshiruvchida yo'q javoblar qayta beriladi. */
    public void redispatchLost() {
        judge.lost(submissions.findUnfinished()).forEach(id -> executor.execute(() -> dispatch(id)));
    }

    @EventListener
    void onLateResult(RedisJudge.LateResult event) {
        service.grade(event.submissionId(), event.result());
    }

    private void dispatch(UUID submissionId) {
        try {
            submissions.findForJudge(submissionId).ifPresent(work ->
                    judge.judge(work.toRequest(submissionId)).whenCompleteAsync(
                            (result, error) -> record(submissionId, result, error), executor));
        } catch (RuntimeException e) {
            record(submissionId, null, e);
        }
    }

    private void record(UUID submissionId, JudgeResult result, Throwable error) {
        if (error != null) {
            // Xabar matnida o'quvchi kodi bo'lishi mumkin, shuning uchun faqat xato turi yoziladi.
            log.error("Javob {} tekshirilmadi: {}", submissionId, error.getClass().getSimpleName());
        }
        try {
            service.grade(submissionId, result == null ? new JudgeResult.Unavailable() : result);
        } catch (RuntimeException e) {
            // Javob PENDING qoladi, 60 soniyadan keyin server uni UNGRADED qiladi.
            log.error("Javob {} natijasi yozilmadi", submissionId, e);
        }
    }

    /** Tekshirish uchun kerak bo'lgan qism. */
    public record Work(String code, uz.kodoyini.quiz.TaskContent task) {

        JudgeRequest toRequest(UUID submissionId) {
            return new JudgeRequest(submissionId, code, JudgeTest.allOf(task), task.solution());
        }

        @Override
        public String toString() {
            return "Work";
        }
    }
}
