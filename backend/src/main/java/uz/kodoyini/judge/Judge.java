package uz.kodoyini.judge;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

/** O'quvchi kodini testlar bilan tekshiradi. Qaysi biri ishlashini {@code app.judge} tanlaydi. */
public interface Judge {

    /** Yechim tekshiruvi shuncha kutadi (docs/api.md, "Yechimni tekshirish"). */
    Duration CHECK_TIMEOUT = Duration.ofSeconds(25);

    /** Chaqiruvchini kutdirmaydi. Xato bilan tugasa ham {@link JudgeResult.Unavailable} deb olinadi. */
    CompletableFuture<JudgeResult> judge(JudgeRequest request);

    /**
     * O'qituvchining o'z yechimini har testning tafsiloti bilan tekshiradi. O'quvchi javobi bu yerga berilmaydi.
     *
     * @return {@link #CHECK_TIMEOUT} ichida har test uchun bittadan natija, tekshirib bo'lmasa bo'sh ro'yxat
     */
    CompletableFuture<List<TestOutcome>> check(JudgeRequest request);

    /** Tekshiruvchi hozir javob beradimi: o'qituvchi o'yinni boshlashdan oldin biladi. */
    boolean isWorking();

    /** @return shulardan qaysilari tekshiruvchiga yetmagan yoki yo'lda yo'qolgan: ularni qayta berish kerak */
    default List<UUID> lost(List<UUID> submissionIds) {
        return List.of();
    }
}
