// O'quvchi ekranlari
(function (K) {
  const { D, E, M, esc, ik, spin, son, Button, Input, Sticker, KodStiker, LintBar, CodeEditor, Output, Notice } = K;
  const S = D.savol;

  // Bitta kartali ekran: PIN, taxallus, kutish va h.k.
  const Sahifa = (ichi, sinf = '') => K.Page(`<main class="solo ${sinf}">${ichi}</main>`, 'student');
  const bezak = `<div class="solo__deco" aria-hidden="true">${KodStiker('def', 'tilt-ll d1 sticker--yellow')}${KodStiker('print()', 'tilt-r d2 sticker--sky')}${KodStiker('class', 'tilt-rr d3 sticker--coral')}${KodStiker('self', 'tilt-l d4')}</div>`;
  const qayta = ot => Button({ matn: 'Qayta urinish', tur: 'primary', ikon: 'refresh', blok: true, tarmoq: true, ot });

  E.pin = h => {
    const q = h === 'bosh' ? '' : h === 'xato' ? '482 931' : D.pin, kop = h === 'kop-urinish', yuk = h === 'yuklanmoqda';
    return Sahifa(`${bezak}${K.Logo('logo--big')}
      <form class="card solo__card" novalidate><h1 class="h1">O'yinga kirish</h1>
        ${kop ? Notice("Juda ko'p urinish bo'ldi. 1 daqiqa kutib, qayta yozing.", 'warn') : ''}
        ${Input({ id: 'pin', yorliq: 'PIN kod', qiymat: q, sinf: 'input--pin', izoh: 'Kod proyektorda yozilgan, 6 ta raqam', xato: h === 'xato' ? 'Bunday PIN topilmadi. Proyektordan qayta qarang.' : '', attr: `inputmode="numeric" autocomplete="off" maxlength="7" placeholder="000 000" ${kop || yuk ? 'readonly' : ''}` })}
        ${Button({ matn: yuk ? 'Tekshirilmoqda' : kop ? '1:00 dan keyin' : 'Davom etish', tur: 'primary', turi: 'submit', blok: true, katta: true, yuk, tarmoq: true, och: kop || h === 'bosh', ikonOng: yuk || kop ? '' : 'right', ot: 'ism/bosh', attr: h === 'bosh' ? 'data-kerak="pin"' : '' })}
      </form>`);
  };

  E.ism = h => {
    const yuk = h === 'yuklanmoqda', qulf = h === 'qulflangan';
    return Sahifa(`${bezak}${Sticker(`PIN ${D.pin}`, { sinf: 'tilt-l' })}
      <form class="card solo__card" novalidate><h1 class="h1">Sizni qanday ataymiz?</h1>
        ${qulf ? Notice("Xona qulflangan. O'qituvchidan ochishni so'rang.", 'warn') : ''}
        ${Input({ id: 'ism', yorliq: 'Taxallus', qiymat: h === 'bosh' ? '' : 'Sevara', izoh: 'Bu nom proyektorda chiqadi. Familiya yozmang.', xato: h === 'band' ? "Bu taxallus band. Boshqasini yozing, masalan Sevara 2." : '', attr: `maxlength="20" autocomplete="off" placeholder="Masalan, Sevara" ${yuk ? 'readonly' : ''}` })}
        ${Button({ matn: yuk ? 'Kirilmoqda' : qulf ? 'Yana urinish' : 'Kirish', tur: 'primary', turi: 'submit', blok: true, katta: true, yuk, tarmoq: true, och: h === 'bosh', ot: 'kutish/yuklanmoqda', attr: h === 'bosh' ? 'data-kerak="ism"' : '' })}
        ${Button({ matn: 'Tasodifiy taxallus', ikon: 'shuffle', blok: true, amal: 'tasodif', och: yuk })}
      </form>`);
  };

  E.kutish = h => {
    if (h === 'chiqarildi') return Sahifa(`<div class="card solo__card">${K.EmptyState({ ikon: 'exit', sarlavha: "Siz o'yindan chiqarildingiz", matn: "O'qituvchidan so'rang yoki boshqa taxallus bilan kiring.", tugmalar: Button({ matn: 'Qayta kirish', tur: 'primary', blok: true, ot: 'pin/bosh' }) })}</div>`);
    if (h === 'yopildi') return Sahifa(`<div class="card solo__card">${K.EmptyState({ ikon: 'lock', sarlavha: "O'yin yopildi", matn: "O'qituvchi bu xonani yopdi. Yangi PIN so'rang.", tugmalar: Button({ matn: 'Yangi PIN yozish', tur: 'primary', blok: true, ot: 'pin/bosh' }) })}</div>`);
    const py = h === 'yuklanmoqda' ? `<div class="notice" role="status">${spin()}<span>Python yuklanmoqda. Bu 10 soniyacha vaqt oladi.</span></div>`
      : h === 'xato' ? Notice("Python yuklanmadi, lekin o'ynay olasiz. Kodingizni server tekshiradi.", 'warn') : Notice('Python tayyor', 'ok');
    return Sahifa(`${bezak}<p class="h2">Kirdingiz!</p><p class="nametag display">Sevara</p>
      <div class="card solo__card"><h1 class="h2">O'qituvchi boshlashini kuting</h1><p>Taxallusingizni proyektordan toping. O'yin o'zi ochiladi.</p>${py}
      ${h === 'xato' ? Button({ matn: 'Pythonni qayta yuklash', ikon: 'refresh', blok: true, tarmoq: true, ot: 'kutish/yuklanmoqda' }) : ''}</div>`);
  };

  const keyingi = { 3: 'tayyorlanish-o/2', 2: 'tayyorlanish-o/1', 1: 'kod/bosh' };
  E['tayyorlanish-o'] = h => {
    const n = K.uzildi ? 3 : +h;
    return Sahifa(`${Sticker(`${D.savolN}-savol / ${D.savolJami}`, { rang: 'yellow', sinf: 'tilt-l' })}<h1 class="h1">Tayyorlaning</h1><button type="button" class="count__num count__num--${n}" data-ot="${keyingi[n]}" aria-label="${n}">${n}</button><p class="h2">${S.nom}</p>`);
  };

  /* ---------- Kod yozish. Tartib Index.html dagidek: sarlavha, shart, muharrir, xato qatori, tekshiruv kodi, kutilgan natija, tugmalar ---------- */
  const tayyorEmas = ["Hali tayyor emas: 'Account' obyektida 'withdraw' yo'q", 'warn', "AttributeError: 'Account' object has no attribute 'withdraw'"];
  const otdi = ["Namuna testdan o'tdi", 'ok', 'Endi javobni yuboring'];
  // Sevaraning kodi namunadan o'tadi, lekin chegaradagi testda yiqiladi: keyin "qisman" natija shundan chiqadi
  const HOLAT = {
    bosh: [S.boshlangich, ["Kod yozing. Xato bo'lsa, shu yerda ko'rinadi", '']],
    yozilmoqda: [D.kod.chala, tayyorEmas],
    xato: [D.kod.ikkinuqta, ["4-qatorda xato: qator oxirida ':' yetishmayapti", 'bad', "SyntaxError: expected ':'"], 4],
    tayyor: [D.kod.chegara, otdi],
    klaviatura: [D.kod.chala, tayyorEmas],
    'sinov-xato': [D.kod.qaytmas, ["Kodda xato yo'q, lekin natija hali mos emas", 'warn']],
    'sinov-togri': [D.kod.chegara, otdi],
    yuborilmoqda: [D.kod.chegara, otdi],
    otkazish: [D.kod.chala, tayyorEmas],
    'oxirgi-10': [D.kod.chegara, otdi],
    yuklanmoqda: [S.boshlangich, ['Python yuklanmoqda. Kod yozing, javobni yuborish ham mumkin', 'kut']],
    uzildi: [D.kod.chala, tayyorEmas]
  };
  E.kod = h => {
    const [kod, lint, xato] = HOLAT[h], yuk = h === 'yuborilmoqda', klav = h === 'klaviatura';
    const sinov = h === 'sinov-xato' ? `<section class="stack-s" id="sinov"><h2 class="strong">Sizning natijangiz</h2>${Output('False None 60')}${Notice("Natija mos emas. Ikkinchi qiymat True bo'lishi kerak edi, None chiqdi.", 'bad')}</section>`
      : h === 'sinov-togri' ? `<section class="stack-s" id="sinov"><h2 class="strong">Sizning natijangiz</h2>${Output(S.kutilgan)}${Notice("Natija to'g'ri. Endi javobni yuboring.", 'ok')}</section>` : '';
    const vaqt = h === 'oxirgi-10' ? { ...D.oxirgi, oxirgi: true } : D.vaqt;
    return K.Page(`<header class="codehead"><div class="codehead__in"><p class="codehead__n"><b>${D.savolN} / ${D.savolJami}</b><span class="sr">savol</span></p><p class="codehead__score"><b>${son(1930)}</b> ball</p>${K.TimerRing(vaqt)}</div></header>
      <main class="codewrap">
        <h1 class="h1">${S.nom}</h1><p class="codewrap__text">${esc(S.shart)}</p>
        <div id="muharrir">${CodeEditor({ kod, id: 'kod', yorliq: 'Python kodi', yozish: true, xato, minQator: 7, och: yuk })}</div>
        ${LintBar(...lint)}
        <section class="stack-s"><h2 class="strong">Tekshiruv kodi</h2>${CodeEditor({ kod: S.tekshiruv, yorliq: 'Tekshiruv kodi' })}</section>
        <section class="stack-s"><h2 class="strong">Kutilgan natija</h2>${Output(S.kutilgan, 'Kutilgan natija')}</section>
        ${sinov}
      </main>
      <footer class="actions ${klav ? 'actions--klav' : ''}"><div class="actions__in">
        ${Button({ matn: "Sinab ko'rish", ikon: 'play', sinf: 'a-try', och: yuk || h === 'yuklanmoqda', ot: 'kod/sinov-togri' })}
        ${Button({ matn: yuk ? 'Yuborilmoqda' : 'Javobni yuborish', tur: 'primary', ikon: 'send', sinf: 'a-send', yuk, tarmoq: true, ot: 'tekshirilmoqda-o/yuborildi' })}
        ${Button({ matn: "O'tkazib yuborish", sinf: 'a-skip', och: yuk, tarmoq: true, amal: 'modal:otkazish' })}
      </div></footer>${klav ? klaviatura() : ''}`, 'student code', 'Internet uzildi. Kodingiz saqlangan')
      + (h === 'otkazish' ? M.otkazish() : '');
  };
  M.otkazish = () => K.Modal({ sarlavha: "O'tkazib yuborasizmi?", matn: 'Bu savolga 0 ball beriladi. Keyin qaytib bo\'lmaydi.', tugmalar: Button({ matn: "O'tkazib yuborish", tur: 'danger', tarmoq: true, ot: 'natija-o/otkazildi' }) + Button({ matn: 'Yozishda davom etish', amal: 'yop' }) });
  // Telefon klaviaturasi maketi: haqiqiy ilovada uni telefonning o'zi chizadi, faqat KeyRow bizniki
  const klaviatura = () => `<div class="kbd"><div class="kbd__row">${K.KeyRow()}</div><div class="kbd__mock" aria-hidden="true">${['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map(r => `<div>${[...r].map(x => `<i>${x}</i>`).join('')}</div>`).join('')}<div><i class="w2">123</i><i class="w5">bo'sh joy</i><i class="w2">Enter</i></div></div></div>`;

  /* ---------- Yuborilgandan keyin ---------- */
  E['tekshirilmoqda-o'] = h => {
    const [ikon, sarlavha, matn, rang] = {
      yuborildi: ['check', 'Javob yuborildi', "Vaqt tugashini kuting. Natija hammaga birga ochiladi.", '--ok'],
      tekshirilmoqda: ['', 'Kod tekshirilmoqda', 'Server kodingizni 3 ta testda sinamoqda.', '--white'],
      'vaqt-tugadi': ['clock', 'Vaqt tugadi', "Yozgan kodingiz o'zi yuborildi. Natijani kuting.", '--yellow'],
      kechikdi: ['warn', 'Tekshiruv kechikyapti', "Kodingiz saqlangan. Shu sahifada kuting. Tekshirib bo'lmasa, seriyangiz saqlanadi.", '--yellow'],
      uzildi: ['offline', 'Natija kutilmoqda', "Javobingiz serverda. Internet qaytganda natija o'zi ochiladi.", '--white']
    }[h];
    return Sahifa(`<div class="bigicon" style="background:var(${rang})">${ikon ? ik(ikon) : spin()}</div><h1 class="h1" role="status">${sarlavha}</h1><p class="lead">${matn}</p>
      <div class="card solo__card solo__card--row"><span>${D.savolN}-savol: ${S.nom}</span><b>${h === 'vaqt-tugadi' ? '0:00' : son(1930) + ' ball'}</b></div>`);
  };

  /* ---------- Savol natijasi ---------- */
  E['natija-o'] = h => {
    if (h === 'yuklanmoqda' || h === 'uzildi') return Sahifa(`<div class="bigicon">${h === 'uzildi' ? ik('offline') : spin()}</div><h1 class="h1" role="status">Natija ochilmoqda</h1><p class="lead">${h === 'uzildi' ? "Ballaringiz saqlangan. Internet qaytganda natija o'zi ochiladi." : 'Bir necha soniya kuting.'}</p>`);
    if (h === 'ochilmadi') return Sahifa(`<div class="card solo__card">${K.EmptyState({ ikon: 'warn', xato: true, sarlavha: 'Natija ochilmadi', matn: "Ballaringiz saqlangan. Qayta urinib ko'ring.", tugmalar: qayta('natija-o/qisman') })}</div>`);
    const N = {
      togri: { ikon: 'check', soz: "To'g'ri!", ball: `+${son(1050)}`, izoh: [['Tezlik uchun', '850'], ['Ketma-ket 3 ta uchun', '200']], ism: 'Jasur', jami: 2905, orin: 2, siljish: 3, farq: "1-o'ringa 215 ball qoldi" },
      qisman: { ikon: 'half', soz: "Qisman to'g'ri", ball: '+200', izoh: [["O'tgan testlar", '2 / 3']], ism: 'Sevara', jami: 2130, orin: 3, siljish: -1, farq: "2-o'ringa 775 ball qoldi", yordam: "Yashirin testda xato bor: hamma pulni yechib ko'ring." },
      xato: { ikon: 'x', soz: 'Xato', ball: '0', izoh: [["O'tgan testlar", '0 / 3']], yordam: "Yechim proyektorda. Solishtirib ko'ring." },
      otkazildi: { ikon: 'skip', soz: "O'tkazib yubordingiz", ball: '0', yordam: "Yechim proyektorda. Keyingi savolda urinib ko'ring." },
      'javob-yoq': { ikon: 'clock', soz: "Javob yo'q", ball: '0', yordam: "Kod yozilmagani uchun yuborilmadi. Keyingi savolda tezroq boshlang." }
    }[h];
    return Sahifa(`<div class="bigicon">${ik(N.ikon)}</div><h1 class="result__word display">${N.soz}</h1><p class="result__score display tilt-l">${N.ball} <small>ball</small></p>
      ${N.izoh ? `<dl class="card solo__card breakdown">${N.izoh.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>` : ''}
      ${N.yordam ? `<p class="strong result__tip">${N.yordam}</p>` : ''}
      ${N.orin ? `<div class="card solo__card myrank"><p class="myrank__top"><b class="display">${N.orin}-o'rin</b>${K.Move(N.siljish)}</p><p>${N.ism}, jami <b>${son(N.jami)}</b> ball</p><p class="strong">${N.farq}</p></div>` : ''}`, 'result');
  };

  /* ---------- Yakun ---------- */
  E.yakun = h => {
    const boshSahifa = (tur = 'primary') => Button({ matn: 'Bosh sahifa', tur, blok: true, ot: 'pin/bosh' });
    if (h === 'yuklanmoqda' || h === 'uzildi') return Sahifa(`<div class="bigicon">${h === 'uzildi' ? ik('offline') : ik('trophy')}</div><h1 class="h1" role="status">O'yin tugadi</h1><p class="lead row row--center">${h === 'uzildi' ? "Ballaringiz saqlangan. Internet qaytganda o'rningiz chiqadi." : `${spin()}O'rningiz hisoblanmoqda`}</p>`);
    if (h === 'xato') return Sahifa(`<div class="card solo__card">${K.EmptyState({ ikon: 'warn', xato: true, sarlavha: "O'rningiz ochilmadi", matn: "Ballaringiz saqlangan. Qayta urinib ko'ring.", tugmalar: qayta('yakun/shohsupada') })}</div>`);
    if (h === 'bosh') return Sahifa(`<div class="bigicon">${ik('trophy')}</div><h1 class="h1">O'yin tugadi</h1><div class="card solo__card myrank"><p class="myrank__top"><b class="display">0 ball</b></p><p>Bu safar ball to'planmadi. Yechimlarni o'qituvchi bilan ko'rib chiqing va yana urinib ko'ring.</p></div>${boshSahifa()}`);
    const top = h === 'shohsupada';
    return Sahifa(`${top ? K.Confetti(26) : ''}<h1 class="h2 onpaper">${top ? "Shohsupaga chiqdingiz!" : "O'yin tugadi"}</h1>
      <p class="place display ${top ? 'place--top' : ''}">${top ? 3 : 6}<small>o'rin</small></p>
      <div class="card solo__card myrank"><p class="myrank__top"><b class="display">${son(top ? 8125 : 6340)} ball</b></p><p>${top ? 'Sevara' : 'Otabek'}, ${D.oquvchiJami} o'quvchi ichida</p><p class="strong">${top ? "2-o'ringa 815 ball yetmadi" : "5-o'ringa 565 ball yetmadi"}</p></div>
      ${boshSahifa()}`, top ? 'yakun' : '');
  };
})(window.KO);
