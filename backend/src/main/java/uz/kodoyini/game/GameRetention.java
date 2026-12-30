package uz.kodoyini.game;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Bolalarning ismi va kodi abadiy saqlanmaydi: eski o'yinlar har kecha o'chiriladi. */
@Component
class GameRetention {

    private static final Logger log = LoggerFactory.getLogger(GameRetention.class);
    /** Bitta o'yinda 3 000 tagacha javob bor, shuning uchun kichik bo'lak: baza uzoq band bo'lmaydi. */
    static final int BATCH = 20;

    private final GameRepository games;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final int months;

    /** @param months tugagan o'yin shuncha oy saqlanadi, 0: o'chirilmaydi */
    GameRetention(GameRepository games, TransactionTemplate tx, Clock clock,
            @Value("${app.retention-months}") int months) {
        if (months < 0) {
            throw new IllegalStateException("RETENTION_MONTHS manfiy bo'lmasin (0: o'yinlar o'chirilmaydi).");
        }
        this.games = games;
        this.tx = tx;
        this.clock = clock;
        this.months = months;
    }

    @Scheduled(cron = "0 45 3 * * *", zone = "UTC")
    void deleteOld() {
        if (months == 0) {
            return;
        }
        Instant before = clock.instant().atZone(ZoneOffset.UTC).minusMonths(months).toInstant();
        int total = 0;
        int deleted;
        do {
            deleted = tx.execute(status -> games.deleteFinishedBefore(before, BATCH));
            total += deleted;
        } while (deleted == BATCH);
        if (total > 0) {
            log.info("{} oydan eski {} ta o'yin o'chirildi", months, total);
        }
    }
}
