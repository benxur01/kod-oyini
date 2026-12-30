// "Komponentlar" sahifasi: har bir komponent va uning ko'rinishlari
(function (K) {
  const { D, Button, Input, Badge } = K;
  const bolim = (nom, ichi, izoh = '') => `<section class="kit__sec"><div class="kit__head"><h2 class="h2">${nom}</h2>${izoh ? `<p class="muted small">${izoh}</p>` : ''}</div><div class="kit__row">${ichi}</div></section>`;
  const nusxa = (nom, ichi, sinf = '') => `<div class="kit__item ${sinf}"><p class="small muted">${nom}</p>${ichi}</div>`;
  const ranglar = [['lime', '--lime'], ['sky', '--sky'], ['calm', '--calm'], ['white', '--white'], ['ink', '--ink'], ['coral', '--coral'], ['yellow', '--yellow'], ['ok', '--ok'], ['bad', '--bad']];

  K.E.komponentlar = h => {
    const A = [
      bolim('Ranglar', ranglar.map(([n, v]) => `<div class="swatch"><span style="background:var(${v})"></span><b class="small">${n}</b></div>`).join('')),
      bolim('Button', nusxa('Asosiy', Button({ matn: 'Yuborish', tur: 'primary', ikon: 'send' })) + nusxa('Ikkilamchi', Button({ matn: "Sinab ko'rish", ikon: 'play' })) + nusxa('Xavfli', Button({ matn: 'Chiqarish', tur: 'danger' })) + nusxa('Matnli', Button({ matn: 'Bekor qilish', tur: 'link' }))
        + nusxa('Bosilgan', Button({ matn: 'Yuborish', tur: 'primary', sinf: 'is-active' })) + nusxa('Fokus', Button({ matn: "Sinab ko'rish", sinf: 'is-focus' })) + nusxa('Yuklanmoqda', Button({ matn: 'Yuborilmoqda', tur: 'primary', yuk: true })) + nusxa("O'chiq", Button({ matn: 'Yuborish', tur: 'primary', och: true })) + nusxa('Ikonli', Button({ matn: 'Ovoz', ikon: 'sound', faqatIkon: true }))),
      bolim('Input', nusxa("Bo'sh", Input({ id: 'k1', yorliq: 'Taxallus', izoh: '20 ta belgigacha', attr: 'placeholder="Masalan, Sevara"' }), 'w') + nusxa("To'ldirilgan", Input({ id: 'k2', yorliq: 'Taxallus', qiymat: 'Sevara' }), 'w') + nusxa('Fokus', Input({ id: 'k3', yorliq: 'Taxallus', qiymat: 'Sev', sinf: 'is-focus' }), 'w') + nusxa('Xato', Input({ id: 'k4', yorliq: 'Parol', parol: true, qiymat: 'kod2026', xato: 'Kamida 10 ta belgi kerak' }), 'w')),
      bolim('Card', ['', 'card--lime', 'card--sky', 'card--yellow', 'card--calm'].map((c, i) => `<div class="card ${c}"><p class="strong">${['Oq', 'Lime', 'Sky', 'Yellow', 'Calm'][i]} karta</p><p class="small">Kontur va qattiq soya</p></div>`).join('')),
      bolim('Stiker va belgi', K.Sticker('3-savol / 10', { rang: 'yellow', sinf: 'tilt-l' }) + K.KodStiker('print()', 'tilt-r sticker--sky') + Badge('3 / 3', 'ok', 'check') + Badge('2 / 3', 'part', 'half') + Badge('0 / 3', 'bad', 'x') + Badge("O'tkazdi", 'sky', 'skip')),
      bolim('PinDisplay va QrCard', K.PinDisplay() + K.PinDisplay({ kichik: true }) + `<div style="width:11rem">${K.QrCard()}</div>`, 'QR faqat namuna, skaner qilinmaydi'),
      bolim('PlayerChip', `<div class="chips">${K.PlayerChip('Madina')}${K.PlayerChip('Diyor', 'yuklanmoqda')}${K.PlayerChip('Otabek', 'chiqarish')}</div>`, "Tayyor, Python yuklanmoqda, chiqarish (ustiga borilganda)")
    ];
    const B = [
      bolim('Timer', nusxa('Proyektor', K.TimerBar(D.vaqt), 'full kit__timer') + nusxa('Oxirgi 10 soniya', K.TimerBar({ ...D.oxirgi, tur: 'last', izoh: 'Oxirgi soniyalar' }), 'full kit__timer') + nusxa('Telefon', K.TimerRing(D.vaqt)) + nusxa('Telefon, oxirgi 10', K.TimerRing({ ...D.oxirgi, oxirgi: true }))),
      bolim('ProgressBar', nusxa('18 / 25', K.ProgressBar(18, 25, 'Yuborganlar'), 'full')),
      bolim('StatBar', `<div class="full stack">${K.StatBar({ nom: "To'g'ri", son: 14, ikon: 'check', rang: 'ok' })}${K.StatBar({ nom: 'Xato', son: 8, ikon: 'x', rang: 'bad', izoh: "5 tasi qisman to'g'ri (sariq)", bolaklar: [[3, 'c-bad'], [5, 'c-part']] })}${K.StatBar({ nom: "O'tkazib yubordi", son: 3, ikon: 'skip', rang: 'skip' })}</div>`),
      bolim('Leaderboard', `<div class="full">${K.Leaderboard(D.reyting)}</div>`),
      bolim('Podium', `<div class="full">${K.Podium(D.oquvchilar, 3)}</div>`),
      bolim('CodeEditor', nusxa('Oddiy', K.CodeEditor({ kod: D.kod.togri, id: 'ke1', yozish: true, yorliq: 'Kod' }), 'half') + nusxa('Xato qator', K.CodeEditor({ kod: D.kod.ikkinuqta, id: 'ke2', yozish: true, yorliq: 'Xatoli kod', xato: 4 }), 'half')),
      bolim('LintBar', ["Kod yozing. Xato bo'lsa, shu yerda ko'rinadi", ["Python yuklanmoqda", 'kut'], ["4-qatorda xato: qator oxirida ':' yetishmayapti", 'bad', "SyntaxError: expected ':'"], ["Hali tayyor emas: 'Account' obyektida 'withdraw' yo'q", 'warn'], ["Namuna testdan o'tdi", 'ok', 'Endi javobni yuboring']].map(a => `<div class="full">${K.LintBar(...[].concat(a))}</div>`).join('')),
      bolim('KeyRow', `<div class="full">${K.KeyRow()}</div>`)
    ];
    const C = [
      bolim('Toast', K.Toast('Havola emailga yuborildi') + K.Toast('Savol saqlandi', 'ok') + K.Toast("O'yin boshlanmadi. Yana bir marta bosing.", 'bad')),
      bolim('Modal', `<div class="full">${K.Modal({ demo: true, sarlavha: 'Otabek chiqarilsinmi?', matn: "U o'yindan chiqadi. PIN bilan yana kirishi mumkin.", tugmalar: Button({ matn: 'Chiqarish', tur: 'danger' }) + Button({ matn: 'Qoldirish' }) })}</div>${Button({ matn: 'Haqiqiy modalni ochish', amal: 'modal:otkazish' })}`, "Esc yopadi, fokus ichida qoladi"),
      bolim('EmptyState', `<div class="card half">${K.EmptyState({ ikon: 'code', sarlavha: "Hali o'yin yo'q", matn: "O'zingiz tuzing yoki tayyorini tanlang.", tugmalar: Button({ matn: "O'yin tuzish", tur: 'primary', ikon: 'plus' }) })}</div><div class="card half">${K.EmptyState({ ikon: 'warn', xato: true, sarlavha: 'Hisobot ochilmadi', matn: 'Biroz kutib, qayta urining.', tugmalar: Button({ matn: 'Qayta urinish', ikon: 'refresh' }) })}</div>`),
      bolim('ConnectionBanner', `<div class="full kit__banner">${K.ConnectionBanner()}</div>`),
      bolim('Skelet', `<div class="full stack">${K.Skel('60%', '1.5rem')}${K.Skel('100%', '3rem')}</div>`),
      bolim('Ikonlar', K.IKONLAR.map(i => `<span class="kit__icon" title="${i}">${K.ik(i)}</span>`).join(''))
    ];
    return K.Page(`<main class="wrap kit"><h1 class="h1">Komponentlar</h1>${{ asosiy: A, oyin: B, xabar: C }[h].join('')}</main>`);
  };
})(window.KO);
