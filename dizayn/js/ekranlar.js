// Ekranlar ro'yxati: galereya, ekran.html va tekshiruv skripti shundan foydalanadi
(function (K) {
  const h = s => s.split('|').map(x => { const i = x.indexOf(':'); return { id: x.slice(0, i), nom: x.slice(i + 1) }; });
  const UZ = '|uzildi:Internet uzildi';
  const T = "O'qituvchi", O = "O'quvchi";
  // yuza: ish (kompyuter), proyektor, telefon. fon: satr yoki holatga qarab funksiya
  window.EKRANLAR = [
    { id: 'kirish', guruh: T, nom: 'Kirish', kenglik: 1280, yuza: 'ish', fon: 'calm', holatlar: h("asosiy:Asosiy|bosh:Bo'sh|yuklanmoqda:Yuklanmoqda|xato:Xato|royxat:Ro'yxatdan o'tish|tiklash:Parolni tiklash|yangi-parol:Yangi parol" + UZ) },
    { id: 'kutubxona', guruh: T, nom: 'Kutubxona', kenglik: 1280, yuza: 'ish', fon: 'calm', holatlar: h("asosiy:Asosiy|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh|topilmadi:Topilmadi|xato:Xato" + UZ) },
    { id: 'muharrir', guruh: T, nom: 'Muharrir', kenglik: 1280, yuza: 'ish', fon: 'calm', holatlar: h("asosiy:Asosiy|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh|tekshirilmoqda:Tekshirilmoqda|xato:Xato" + UZ) },
    { id: 'lobbi', guruh: T, nom: 'Lobbi', kenglik: 1920, yuza: 'proyektor', fon: 'lime', holatlar: h("asosiy:Asosiy|kop:60 o'quvchi|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh|qulflangan:Qulflangan|chiqarish:Chiqarish|xato:Xato" + UZ) },
    { id: 'tayyorlanish', guruh: T, nom: 'Tayyorlanish', kenglik: 1920, yuza: 'proyektor', fon: 'sky', holatlar: h('3:3|2:2|1:1' + UZ) },
    { id: 'savol', guruh: T, nom: 'Savol', kenglik: 1920, yuza: 'proyektor', fon: 'sky', holatlar: h("asosiy:Asosiy|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh, 0 / 25|oxirgi-10:Oxirgi 10 soniya|tekshirilmoqda:Tekshirilmoqda|xato:Kechikyapti" + UZ) },
    { id: 'natija', guruh: T, nom: 'Natija', kenglik: 1920, yuza: 'proyektor', fon: 'sky', holatlar: h("asosiy:Asosiy|kodlar:O'quvchilar kodi|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh|xato:Xato" + UZ) },
    { id: 'reyting', guruh: T, nom: 'Reyting', kenglik: 1920, yuza: 'proyektor', fon: 'lime', holatlar: h("asosiy:Asosiy|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh|xato:Xato" + UZ) },
    { id: 'shohsupa', guruh: T, nom: 'Shohsupa', kenglik: 1920, yuza: 'proyektor', fon: 'lime', holatlar: h("qadam-1:3-o'rin|qadam-2:2-o'rin|qadam-3:G'olib|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh|xato:Xato" + UZ) },
    { id: 'hisobot', guruh: T, nom: 'Hisobot', kenglik: 1280, yuza: 'ish', fon: 'calm', holatlar: h("oquvchilar:O'quvchilar|savollar:Savollar|yuklanmoqda:Yuklanmoqda|bosh:Bo'sh|xato:Xato" + UZ) },
    { id: 'pin', guruh: O, nom: 'PIN', kenglik: 360, yuza: 'telefon', fon: 'lime', holatlar: h("bosh:Bo'sh|yozildi:Yozildi|yuklanmoqda:Yuklanmoqda|xato:Xato|kop-urinish:Ko'p urinish" + UZ) },
    { id: 'ism', guruh: O, nom: 'Taxallus', kenglik: 360, yuza: 'telefon', fon: 'lime', holatlar: h("bosh:Bo'sh|yozildi:Yozildi|yuklanmoqda:Yuklanmoqda|band:Band|qulflangan:Qulflangan" + UZ) },
    { id: 'kutish', guruh: O, nom: 'Kutish', kenglik: 360, yuza: 'telefon', fon: 'lime', holatlar: h('asosiy:Asosiy|yuklanmoqda:Python yuklanmoqda|xato:Python yuklanmadi|chiqarildi:Chiqarildi|yopildi:Yopildi' + UZ) },
    { id: 'tayyorlanish-o', guruh: O, nom: 'Tayyorlanish', kenglik: 360, yuza: 'telefon', fon: 'sky', holatlar: h('3:3|2:2|1:1' + UZ) },
    { id: 'kod', guruh: O, nom: 'Kod yozish', kenglik: 360, yuza: 'telefon', fon: 'calm', holatlar: h("bosh:Bo'sh|yozilmoqda:Yozilmoqda|xato:Xato|tayyor:Tayyor|klaviatura:Klaviatura ochiq|sinov-xato:Sinov, xato|sinov-togri:Sinov, to'g'ri|yuborilmoqda:Yuborilmoqda|otkazish:O'tkazish|oxirgi-10:Oxirgi 10 soniya|yuklanmoqda:Python yuklanmoqda" + UZ) },
    { id: 'tekshirilmoqda-o', guruh: O, nom: 'Tekshirilmoqda', kenglik: 360, yuza: 'telefon', fon: 'sky', holatlar: h('yuborildi:Yuborildi|tekshirilmoqda:Tekshirilmoqda|vaqt-tugadi:Vaqt tugadi|kechikdi:Kechikdi' + UZ) },
    { id: 'natija-o', guruh: O, nom: 'Savol natijasi', kenglik: 360, yuza: 'telefon', fon: x => ({ togri: 'ok', qisman: 'yellow', xato: 'bad', otkazildi: 'sky' }[x] || 'calm'), holatlar: h("togri:To'g'ri|qisman:Qisman|xato:Xato|otkazildi:O'tkazildi|javob-yoq:Javob yo'q|yuklanmoqda:Yuklanmoqda|ochilmadi:Ochilmadi" + UZ) },
    { id: 'yakun', guruh: O, nom: 'Yakun', kenglik: 360, yuza: 'telefon', fon: 'lime', holatlar: h("shohsupada:Shohsupada|orta:O'rtada|yuklanmoqda:Yuklanmoqda|bosh:0 ball|xato:Xato" + UZ) },
    { id: 'komponentlar', guruh: 'Komponentlar', nom: 'Komponentlar', kenglik: 1280, yuza: 'ish', fon: 'calm', holatlar: h("asosiy:Asosiy|oyin:O'yin|xabar:Xabarlar") }
  ];
  // Ekranni topib, HTML va sahifa sozlamasini qaytaradi
  K.chiz = (s, holat) => {
    const e = window.EKRANLAR.find(x => x.id === s) || window.EKRANLAR[0];
    const x = e.holatlar.find(y => y.id === holat) || e.holatlar[0];
    K.uzildi = x.id === 'uzildi';
    return { ekran: e, holat: x, html: K.E[e.id](x.id), fon: typeof e.fon === 'function' ? e.fon(x.id) : e.fon };
  };
})(window.KO);
