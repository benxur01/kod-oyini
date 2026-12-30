package uz.kodoyini.common;

import org.springframework.http.HttpStatus;

/** docs/api.md dagi xato kodlari. Kod o'zgarmaydi, matnni foydalanuvchi ko'radi. */
public enum ErrorCode {
    VALIDATION(HttpStatus.BAD_REQUEST, "Ma'lumot noto'g'ri", "Yuborilgan ma'lumotda xato bor. Tekshirib, qayta yuboring."),
    BAD_CREDENTIALS(HttpStatus.UNAUTHORIZED, "Kirib bo'lmadi", "Email yoki parol noto'g'ri. Tekshirib, qayta yozing."),
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Kirish kerak", "Avval tizimga kiring."),
    ORIGIN_NOT_ALLOWED(HttpStatus.FORBIDDEN, "Ruxsat yo'q", "Bu manzildan so'rov yuborib bo'lmaydi."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "Topilmadi", "Bunday sahifa yoki ma'lumot topilmadi."),
    PIN_NOT_FOUND(HttpStatus.NOT_FOUND, "PIN topilmadi", "Bunday PIN topilmadi. Proyektordan qayta qarang."),
    UNSUPPORTED(null, "So'rov turi noto'g'ri", "Bu so'rov turi qo'llab-quvvatlanmaydi."),
    EMAIL_TAKEN(HttpStatus.CONFLICT, "Email band", "Bu email ro'yxatdan o'tgan. Kirib ko'ring."),
    NICKNAME_TAKEN(HttpStatus.CONFLICT, "Ism band", "Bu ism band, boshqasini yozing."),
    GAME_LOCKED(HttpStatus.CONFLICT, "Xona qulflangan", "Xona qulflangan. O'qituvchidan ochishni so'rang."),
    GAME_FULL(HttpStatus.CONFLICT, "Xona to'lgan", "Xonada joy qolmadi: 60 o'quvchi bor."),
    GAME_OVER(HttpStatus.CONFLICT, "O'yin tugagan", "Bu o'yin tugagan."),
    WRONG_PHASE(HttpStatus.CONFLICT, "O'yin holati o'zgargan", "Bu amal o'yinning hozirgi holatiga mos emas."),
    TOO_MANY_GAMES(HttpStatus.CONFLICT, "Ochiq o'yin ko'p", "Sizda 5 ta ochiq o'yin bor. Avval \"O'yinlarim\" sahifasidan bittasiga qaytib, uni yakunlang."),
    TOO_MANY_QUIZZES(HttpStatus.CONFLICT, "O'yin ko'p", "Hisobingizda 200 ta o'yin bor. Keraksizini tahrirlash sahifasidan o'chiring."),
    QUIZ_EMPTY(HttpStatus.CONFLICT, "Savol yo'q", "O'yinda savol yo'q. Avval savol qo'shing."),
    VERSION_CONFLICT(HttpStatus.CONFLICT, "Savol o'zgargan", "Bu savol boshqa oynada o'zgartirilgan. Sahifani yangilang."),
    RESET_TOKEN_INVALID(HttpStatus.BAD_REQUEST, "Havola ishlamaydi", "Tiklash havolasi eskirgan yoki ishlatilgan. Yangisini so'rang."),
    TOO_LATE(HttpStatus.CONFLICT, "Vaqt tugadi", "Bu savolga javob berish vaqti tugadi."),
    PAYLOAD_TOO_LARGE(HttpStatus.CONTENT_TOO_LARGE, "Ma'lumot juda katta", "Yuborilgan ma'lumot juda katta."),
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "Ko'p urinish", "Juda ko'p urinish bo'ldi. Biroz kutib, qayta urining."),
    MAIL_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "Xat yuborib bo'lmaydi", "Bu saytda xat yuborish sozlanmagan, parolni email orqali tiklab bo'lmaydi. Sayt egasiga murojaat qiling."),
    INTERNAL(HttpStatus.INTERNAL_SERVER_ERROR, "Serverda xato", "Serverda xato yuz berdi. Birozdan keyin qayta urining.");

    private final HttpStatus status;
    private final String title;
    private final String detail;

    ErrorCode(HttpStatus status, String title, String detail) {
        this.status = status;
        this.title = title;
        this.detail = detail;
    }

    /** UNSUPPORTED uchun null: status (405, 406, 415) so'rovga qarab tanlanadi. */
    public HttpStatus status() {
        return status;
    }

    public String title() {
        return title;
    }

    public String detail() {
        return detail;
    }
}
