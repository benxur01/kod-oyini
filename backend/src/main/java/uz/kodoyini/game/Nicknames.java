package uz.kodoyini.game;

import java.text.Normalizer;
import uz.kodoyini.common.ApiException;

final class Nicknames {

    static final int MAX_LENGTH = 20;

    private Nicknames() {
    }

    /** Bo'sh joylarni bittaga keltiradi, ko'rinmas belgilarni olib tashlaydi (ular bilan band ismni takrorlash mumkin). */
    static String normalize(String raw) {
        String name = raw == null ? "" : Normalizer.normalize(raw, Normalizer.Form.NFKC)
                .replaceAll("[\\s\\p{Z}\\p{Cc}]+", " ")
                .replaceAll("\\p{Cf}", "")
                .strip();
        if (name.isEmpty() || name.codePointCount(0, name.length()) > MAX_LENGTH) {
            throw ApiException.validation("nickname", "Taxallus 1 tadan 20 tagacha belgidan iborat bo'lsin.");
        }
        return name;
    }
}
