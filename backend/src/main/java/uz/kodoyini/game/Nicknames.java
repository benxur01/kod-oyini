package uz.kodoyini.game;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.random.RandomGenerator;
import uz.kodoyini.common.ApiException;

final class Nicknames {

    static final int MAX_LENGTH = 20;
    /**
     * Sayt beradigan taxalluslar: istalgan juftligi bola uchun yoqimli va betaraf. Yangi so'z qo'shilsa, u hamma
     * juftlikda o'qib ko'rilsin: kamsitadigan yoki ikki ma'noli so'z, siyosat va din bo'lmasin.
     */
    static final List<String> FIRST = List.of("Tezkor", "Chaqqon", "Zukko", "Quvnoq", "Epchil", "Botir", "Dovyurak",
            "Sinchkov", "Shijoatli", "Mohir", "Yorqin", "Ziyrak", "G'ayratli", "Hushyor", "Mard", "Oltin", "Kumush",
            "Samimiy", "Ilhomli", "Tinchliksevar", "Jonkuyar", "Topqir", "Mehnatkash", "Sabrli");
    static final List<String> SECOND = List.of("Lochin", "Burgut", "Yulduz", "Kaptar", "Kiyik", "Delfin", "Quyosh",
            "Shamol", "Daryo", "Bulut", "Chaqmoq", "Raketa", "Sayyora", "Kamalak", "Dengiz", "Arslon", "Yo'lbars",
            "Qoplon", "Sayyoh", "Kema", "Olov", "Buloq", "Osmon", "Chinor");
    private static final List<String> ALL = FIRST.stream()
            .flatMap(first -> SECOND.stream().map(second -> first + " " + second))
            .filter(name -> name.length() <= MAX_LENGTH).toList();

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

    /**
     * Xonada hali yo'q taxallus. O'yin qatori qulflangan bo'lsin: ikki o'quvchiga bir xili berilmaydi.
     *
     * @param taken shu xonadagi hamma ismlar (chiqarilganlarniki ham), kichik harfda
     */
    static String pick(Set<String> taken, RandomGenerator random) {
        List<String> free = new ArrayList<>(ALL);
        free.removeIf(name -> taken.contains(name.toLowerCase(Locale.ROOT)));
        // Xonada 60 o'rin bor, shuncha ism faqat yuzlab o'quvchi chiqarilib, qayta kirsa tugaydi.
        for (int number = 1; free.isEmpty(); number++) {
            String name = "O'quvchi " + number;
            if (!taken.contains(name.toLowerCase(Locale.ROOT))) {
                free.add(name);
            }
        }
        return free.get(random.nextInt(free.size()));
    }
}
