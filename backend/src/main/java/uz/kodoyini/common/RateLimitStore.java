package uz.kodoyini.common;

import java.time.Duration;

/** Vaqt oynasidagi hisoblagichlar. */
public interface RateLimitStore {

    /** @param count hozirgi son, @param remaining oyna tugashiga qolgan vaqt */
    record Counter(long count, Duration remaining) {
    }

    /** Bittaga oshiradi. Oyna birinchi oshirishdan boshlanadi. */
    Counter increment(String key, Duration window);

    /** Bittaga kamaytiradi. Oyna tugagan bo'lsa hech narsa qilmaydi. */
    void decrement(String key);

    /** Oshirmasdan o'qiydi. */
    Counter current(String key);

    void reset(String key);
}
