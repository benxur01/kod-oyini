# Yuklama va uzilishlar sinovi

Bir vaqtda bir nechta sinf to'liq o'yin o'ynaydi: o'qituvchi o'yin yaratadi, o'quvchilar PIN bilan kiradi, haqiqiy Python kodini yuboradi, haqiqiy tekshiruvchi baholaydi. O'rtada internet uziladi, server o'chadi. Oxirida har bir javob, ball va ekran bazadan mustaqil qayta hisoblab tekshiriladi.

Docker, Python 3.14 va loyihaning o'zi kerak. `.env` o'qilmaydi, ishlab turgan "kod-oyini" loyihasiga tegilmaydi: loyiha nomi `kodoyini-yuklama`, portlar 28080 va 26379, image va tekshiruvchi nomi ham boshqa. Oxirida faqat o'zi yoqqani o'chiriladi.

```bash
yuklama/boshla.sh                          # 5 xona x 30 o'quvchi, hamma uzilishlar bilan, 6 daqiqa
yuklama/boshla.sh --qayta 3                # uch marta, har safar boshqa tasodif
yuklama/boshla.sh --zarba                  # 150 javob birdaniga: baholash tezligi
yuklama/boshla.sh --xonalar 15 --uzilishlar tarmoq,kech,oqituvchi
yuklama/boshla.sh --davomiylik 30 --uzilishlar tarmoq,kech,oqituvchi    # 30 daqiqa ketma-ket o'yinlar
yuklama/boshla.sh --testlar 0               # faqat kod savollari (odatda 6 savoldan bittasi test)
yuklama/boshla.sh --urug 101               # oldingi ssenariyni takrorlash (raqami hisobotda)
```

Hammasi o'tsa chiqish kodi 0. Raqamlar `natija/` da ham saqlanadi. Muhitni yoqib qoldirish uchun `--saqla`, keyin `python3 yuklama/muhit.py ochir`.

## Nima sinaladi

| Uzilish | Nima bo'ladi |
| --- | --- |
| `tarmoq` | O'quvchilarning 20 foizi tasodifiy paytda 1–15 soniyaga uziladi (1–3 marta). Yarmida brauzer uzilganini biladi, yarmida yo'q. Uchdan birida sahifa qayta ochiladi: faqat token va saqlangan javob qoladi |
| `kech` | 5 foizi o'yin boshlangandan keyin kiradi |
| `oqituvchi` | O'qituvchi ikki marta uziladi, ba'zan sahifasini yangilaydi |
| `tekshiruvchi` | 2-savolda worker `SIGKILL` bilan o'ldiriladi, 3 soniyadan keyin qaytadi |
| `redis` | 3-savolda Redis o'ldiriladi va bo'sh holda yonadi |
| `backend` | Ikki marta `SIGKILL`: 4-savol o'rtasida va 5-savol tugashiga 1–6 soniya qolganda, ya'ni savol muddati server o'chiq paytga to'g'ri keladi |

Doim bo'ladigani: javoblarning 40 foizi oxirgi 5 soniyada, bir qismi vaqt tugaganda o'zi ketadi, 3 foizi cheksiz sikl, bir qismi ikki marta yuboriladi, ba'zi o'quvchi PIN ni xato yozadi, ba'zi qurilmaning soati 2 daqiqagacha noto'g'ri.

## Nima tekshiriladi

- **Yo'qolgan javob 0.** 202 olgan yoki muddatdan oldin (2 soniya imkon bilan) internet bor paytda yuborilgan har bir javob bazada aynan o'sha kod bilan turishi kerak. O'quvchining o'z interneti muddat o'tguncha qaytmagan bo'lsa, javob yo'qolgan hisoblanmaydi, lekin soni alohida yoziladi.
- **Hisob.** Ball, seriya va o'rin `docs/api.md` bo'yicha bazadagi vaqt va baholardan qaytadan hisoblanadi (`hisob.py`, backend kodidan mustaqil) va hodisalar, `GET /state`, hisobot, CSV va baza bilan solishtiriladi.
- **Baho.** Har kod shu kompyuterda ham ishlatiladi, o'tgan testlar soni tekshiruvchiniki bilan bir xil bo'lishi kerak. Test savolida (2 baravar ball bilan) tanlangan javob, har javobni tanlaganlar soni va to'g'ri javob matni ham solishtiriladi.
- **Ekran.** Har bosqich oxirida ulangan hamma mijoz server bilan bir holatda.
- **Vaqt.** Savol 1 soniyada hamma ulangan ekranda, baholash 30 soniyadan oshmaydi.

## Fayllar

| Fayl | Vazifasi |
| --- | --- |
| `boshla.sh` | Kutubxonani o'rnatadi (`aiohttp`, `.venv/` ga) va `yuklama.py` ni ishga tushiradi |
| `muhit.py` | Muhit: asosiy compose fayllaridan, `prod` sozlamalari, resurs cheklovlari bilan |
| `mijoz.py` | Brauzer mijozi: `frontend/src/game` va `student/answers.ts` ning aynan nusxasi. **U yerda qayta ulanish yoki yuborish o'zgarsa, bu ham o'zgaradi** |
| `xona.py` | Bitta xona ssenariysi |
| `javoblar.py` | O'quvchilar yozadigan kodlar. `python3 yuklama/javoblar.py` ularni tekshiradi |
| `hisob.py`, `kuzatuv.py` | Mustaqil tekshiruv, resurslarni kuzatish |

Server o'lchami muhit o'zgaruvchilaridan: `YUKLAMA_APP_CPUS` (odatda `0-1`), `YUKLAMA_JUDGE_CPUS` (`2-7`), `YUKLAMA_JUDGE_CONCURRENCY`, `YUKLAMA_BACKEND_MEM` (`2048m`; baza 1 GB va Redis 256 MB bilan jami 4 GB ga sig'adi). Dastur o'zi 8–9 yadrolarda (10 dan ko'p xonada 8–11) ishlaydi.

## O'lchangan natijalar (2026-12-30)

Bitta noutbukda (Ryzen 5 5500U): asosiy server 2 oqim va 3,3 GB, tekshiruvchi 6 oqim, `dockerd` ularga qo'shimcha.

| Sinov | Yo'qolgan | Savol ekranda, max | Baholash, max | Izoh |
| --- | --- | --- | --- | --- |
| 5 x 30, hamma uzilishlar, 3 marta | 0 / 2351 | 0,04 s | 21 s | backend o'lganidan qayta ulanguncha odatda 20 s, eng ko'pi 34 s |
| 150 javob birdaniga, 6 marta | 0 / 900 | 0,03 s | 28 s | tekshiruvchi konteynerlari 4 oqimga siqilsa 34 s, ya'ni maqsaddan oshadi |
| 10 x 30 | 0 / 1064 | 0,02 s | 18 s | |
| 15 x 30 | 0 / 1593 | 0,11 s | 25 s | |
| 20 x 30 | 0 / 2110 | 0,04 s | **44 s** | tekshiruvchi yetishmaydi; 22 ta xato PIN dan keyin butun IP bir daqiqa bloklandi (o'shanda chegara 20 edi, hozir 60 va QR bilan kirganlarga tegmaydi) |
| 5 x 30, 33 daqiqa, 35 o'yin | 0 / 5555 | 0,17 s | 13 s | GC dan keyingi xotira 72–98 MB, o'smaydi |

Birinchi bo'lib tekshiruvchi yetishmaydi. Asosiy server 20 xonada ham 2 oqimning 60 foizini ishlatadi, u faqat qayta yongandan keyingi 10 soniyada to'liq band bo'ladi.

## Bu sinov ko'rsata olmaydigan narsalar

Haqiqiy internet va maktab Wi-Fi si (kechikish, paket yo'qolishi, bitta nuqtaga 30 telefon), haqiqiy telefon va brauzerlar (Pyodide yuklanishi, batareya, fon rejimi), HTTPS proksi va TLS yuki, bulut serverning diski va yadrolari. Hammasi bitta kompyuterda, tarmoq kechikishi nolga yaqin.
