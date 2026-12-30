# Kod tekshiruvchi (judge)

O'quvchi kodi haqiqatan ishga tushiriladigan yagona joy. Ishga tushirish va sozlamalar: [`../judge/README.md`](../judge/README.md).

## Tuzilishi

```
 backend ──ish──▶ Redis ──ish──▶ worker ──▶ bitta javob = bitta yangi konteyner
         ◀─natija─      ◀─natija─  (alohida server, Docker soketi faqat shunda)
```

- **Backend** (`RedisJudge`) javobni navbatga qo'yadi va natijani o'qiydi. Docker'ga tegmaydi.
- **Worker** (`judge/worker`) ishni oladi, konteynerga kod va tekshiruv kodlarini beradi, chiqqan matnni kutilgan natija bilan o'zi solishtiradi.
- **Konteyner** ichida `runner.py` testlarni ketma-ket ishlatadi: har test yangi Python jarayonida (`child.py`), yangi bo'sh papkada. Testlar orasida qolgan hamma jarayon o'ldiriladi, `/work` tozalanadi.

Tekshiruv brauzerdagi bilan bir xil: o'quvchi kodi (oxiridagi bo'shliqlarsiz) + yangi qator + tekshiruv kodi, `__main__` sifatida. O'quvchi kodi alohida ham kompilyatsiya bo'lishi kerak. Butun chiqish solishtiriladi, qator oxiridagi bo'shliq va oxirgi bo'sh qatorlar hisobga olinmaydi. Xato bilan tugagan yoki tekshiruv oxiriga yetmagan test o'tmagan hisoblanadi.

## Ishonch chegarasi

Konteynerdan chiqqan hamma narsa ishonchsiz. Shuning uchun:

- Kutilgan natijalar konteynerga **kirmaydi**. Ichkaridagi runner butunlay egallab olinsa ham, eng ko'pi "kod oxirigacha bordi" degan yolg'on xabar chiqadi. Ball uchun baribir yashirin testning to'g'ri javobi kerak.
- Yashirin tekshiruv kodi konteynerga kiradi (busiz ishlatib bo'lmaydi), lekin loglarga ham, natijaga ham yozilmaydi. Har test faqat o'zining kodini ko'radi, qolganlari runner xotirasida.
- Runner `PR_SET_DUMPABLE=0` bilan yopilgan: o'quvchi kodi bir xil foydalanuvchi nomidan ishlasa ham `/proc/1/fd`, `/proc/1/mem` va `ptrace` rad etiladi. Runner PID 1, shuning uchun ichkaridan kelgan signallar unga yetmaydi.
- Worker konteynerdan kelgan xabarlar soni, uzunligi va shaklini tekshiradi.

## Cheklovlar

| Nima | Qiymat |
| --- | --- |
| Tarmoq | yo'q (`network none`) |
| Foydalanuvchi | 10001, root emas. `cap-drop ALL`, `no-new-privileges`, standart seccomp va AppArmor |
| Fayl tizimi | faqat o'qish. `/work`: 16 MB, 2000 fayl, `noexec`, xotirada. Xostdan papka ulanmaydi |
| Xotira | 128 MB, swap yo'q |
| Protsessor | 0,5 yadro |
| Jarayonlar | 64 |
| Bitta test | 3 soniya |
| Javob | jami 20 soniya, ulgurmagan testlar o'tmagan hisoblanadi. 25 soniyada worker konteynerni o'chiradi |
| Chiqish | har testda 64 KB, oshsa test to'xtatiladi va o'tmaydi |
| Boshqa | 128 ochiq fayl, bitta fayl 16 MB, core dump, `/dev/shm`, SysV IPC va mqueue yopiq |

Docker serverda bu cheklovlardan birini qo'llay olmasa (seccomp, xotira, swap, protsessor, jarayonlar soni), worker ishga tushmaydi. Ishga tushganda bitta sinov javobini ham tekshirib ko'radi.

## Xabarlar

Hammasi JSON, `v` = 1. Kalitlar `judge:` bilan boshlanadi.

| Kalit | Kim yozadi | Mazmuni |
| --- | --- | --- |
| `judge:jobs` (oqim, guruh `workers`) | backend | `data`: `{"v":1,"id":"<javob uuid>"}` |
| `judge:checks` (oqim, guruh `workers`) | backend | O'qituvchi tekshirayotgan yechimlar, shakli `judge:jobs` bilan bir xil, id tasodifiy |
| `judge:job:{id}` (60 soniya yashaydi, yechimda 25) | backend | `{"v":1,"code":"...","tests":[{"check":"...","output":"..."}]}`, birinchisi namuna |
| `judge:results` (oqim, guruh `backend`) | worker | `data`: `{"v":1,"id":"...","status":"graded","passed":3,"total":4}` yoki `{"v":1,"id":"...","status":"unavailable"}`. Yechimda ustiga `"tests":[{"reason":"DIFFERENT","actual":"..."}]` |
| `judge:workers` (tartiblangan to'plam) | worker | nomi va oxirgi belgi vaqti (Redis soati, ms) |

- Kod tekshirilishi bilan Redis'dan o'chadi: `judge:job:{id}` o'rnida 60 soniya bo'sh belgi qoladi. Hech kim olmasa ham 60 soniyada o'zi o'chadi.
- Chegaralar: ish 4 MB va 50 test, oqimlar 10 000 yozuv. Buzuq xabar tashlab yuboriladi.

## O'qituvchi yechimini tekshirish

O'qituvchi o'z yechimini xuddi shu konteynerda sinaydi (`POST .../check`, [`api.md`](api.md)). Farqi faqat ikkita:

- **Tafsilot.** `judge:checks` oqimidagi ishda har testning sababi va chiqqan matni (2000 belgigacha, xatoda oxirgi xato qatori) qaytadi. Tafsilotni ishning o'zi emas, oqim tanlaydi: `judge:jobs` dagi o'quvchi javobida u yasalmaydi, natijaga ham, logga ham tushmaydi. Kutilgan natijalar bu yerda ham konteynerga kirmaydi.
- **Navbat.** O'rin bo'shaganda avval `judge:jobs` qaraladi, `judge:checks` faqat u bo'sh bo'lsa. Yechimlar o'rinlarning ko'pi bilan choragini oladi (kamida bitta), shuning uchun sekin yechimlar jonli darsni to'xtatib qo'ymaydi. Bitta o'rinli worker'da (`JUDGE_CONCURRENCY=1`) boshlangan yechim javobni 20 soniyagacha kuttirishi mumkin.

Backend natijani 25 soniya kutadi, ish ham shu muddatda Redis'dan o'chadi. Ulgurmasa yoki worker eski versiya bo'lsa (`judge:checks` ni o'qimaydi), o'qituvchi "tekshiruvchi javob bermadi" degan xabarni ko'radi, o'yinlarga ta'siri yo'q. Eski backend bilan yangi worker ham ishlayveradi.

| `reason` | Qachon |
| --- | --- |
| `OK`, `DIFFERENT` | Kod oxirigacha bordi, natija mos keldi yoki kelmadi |
| `ERROR` | Xato, `exit()`, xotira tugashi yoki runner'ni buzgan kod. Xato matni bo'lmasligi mumkin |
| `TIMEOUT`, `OUTPUT` | 3 soniya yoki 64 KB tugadi, `actual` da shungacha chiqqan matn boshi |
| `NOT_RUN` | Jami 20 soniya tugadi yoki test boshlanmadi |

`actual` konteynerdan keladi, ya'ni unga ishonib bo'lmaydi: uni faqat o'sha kodni yozgan o'qituvchining o'zi ko'radi va matn sifatida chiqariladi.

## Nosozlikda

Baholanmagan javoblar bazada `PENDING` turadi, navbat faqat vosita.

| Nima bo'ldi | Natija |
| --- | --- |
| Worker o'ldi | Ish 8 soniya belgisiz qolsa, istalgan worker oladi. 5 urinishdan keyin `unavailable` |
| Konteyner yaratilmadi yoki yiqildi | Yangi konteynerda darhol yana bir marta, keyin navbatga qaytadi |
| Kod runner'ni ikki marta buzdi | Xato javob (0). `UNGRADED` emas: aks holda yomon kod seriyani saqlab qolardi |
| Redis tozalandi yoki ish 60 soniyada olinmadi | Backend 5 soniyada bir tekshiradi va yo'qolgan javobni qayta beradi, savol ochiq yoki baholanayotgan bo'lsa |
| Backend qayta yondi | Kutib turgan natijalar o'qiladi, `PENDING` javoblar qayta beriladi. Takroriy natija hech narsani o'zgartirmaydi |
| Worker umuman yo'q | GRADING boshlanganidan 60 soniya keyin `UNGRADED`: ball yo'q, seriya saqlanadi |

Worker 10 soniya belgi bermasa, o'qituvchi lobbida "Kod tekshiruvchi ishlamayapti" degan yozuvni ko'radi va o'yinni boshlashdan oldin ogohlantiriladi. Backend logida ham tekshiruvchi ulangani va jim qolgani yoziladi. Micrometer qiymatlari: `judge.queue.size` va `judge.worker.silence.seconds` (-1: hech qachon ko'rinmagan). HTTP orqali ochilmagan.

## Nima himoyalanmagan

Ochiq aytilishi kerak bo'lgan joylar:

1. **Umumiy yadro.** Konteyner xost yadrosini ishlatadi. Linux yadrosi yoki runc'dagi yangi zaiflik konteynerdan chiqishga imkon berishi mumkin. Shuning uchun tekshiruvchi alohida serverda turadi, u yerda boshqa hech narsa saqlanmaydi va tizim yangilab boriladi. Kuchliroq to'siq uchun gVisor: `JUDGE_RUNTIME=runsc` (sinab ko'rilmagan).
2. **Worker root'ga teng.** Docker soketi tekshiruvchi serverda to'liq huquq beradi. Worker'ning o'zi buzilsa, shu server ham buzilgan hisoblanadi va u soxta baho yubora oladi. Asosiy server, baza va boshqa Redis kalitlariga yo'l yo'q.
3. **"Oxirigacha bordi" belgisini soxtalashtirish mumkin.** Belgi (tasodifiy token) o'quvchi kodi bilan bitta jarayonda turadi, Python ichini yaxshi biladigan odam uni topadi. Bu yashirin testlarda ball bermaydi: kutilgan natija konteynerda yo'q. Namuna testda ham yangi imkoniyat emas, chunki uning javobi ochiq va uni shundoq ham `print` qilib qo'yish mumkin.
4. **Yashirin testsiz savol.** Faqat namuna testi bor savolda javobni yozib qo'yish to'liq ball beradi. Har savolda yashirin test bo'lsin.
5. **Kod o'zini tekshirayotgan kodni o'qiy oladi**, lekin uni tashqariga chiqaradigan yo'l yo'q: tarmoq yopiq, natijada faqat o'tgan testlar soni qaytadi, har savolga bitta javob qabul qilinadi.
6. **Hamma birdan cheksiz sikl yuborsa**, navbat cho'ziladi (4 testli savolda har biri bitta o'rinni 12 soniya band qiladi) va kech qolganlar `UNGRADED` bo'lishi mumkin.
7. **Vaqt soat bo'yicha o'lchanadi.** Tekshiruvchi serverda boshqa og'ir ish ishlasa, to'g'ri, lekin sekin yechim 3 soniyaga sig'may qolishi mumkin.
