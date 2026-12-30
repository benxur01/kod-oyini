// O'qituvchi ekranlari. Har bir funksiya holat id sini olib, HTML satr qaytaradi
(function (K) {
  const { D, esc, ik, spin, Button, Input, Card, Badge, Sticker, KodStiker, EmptyState, CodeEditor, Output, Skel, Toast, Notice, son } = K;
  const S = D.savol;
  const E = K.E = {}; // ekran funksiyalari
  const M = K.M = {}; // modallar

  K.Page = (ichi, sinf = '', banner) => `<div class="page ${sinf}">${K.uzildi ? K.ConnectionBanner(banner) : ''}${ichi}</div>`;
  const qayta = (attr = {}) => Button({ matn: 'Qayta urinish', tur: 'primary', ikon: 'refresh', tarmoq: true, ...attr });

  /* ---------- Kirish ---------- */
  E.kirish = h => {
    const forma = (sarlavha, izoh, ichi) => `<form class="auth__form card" novalidate><div class="stack-s"><h1 class="h1">${sarlavha}</h1>${izoh ? `<p class="muted">${izoh}</p>` : ''}</div>${ichi}</form>`;
    const email = (q, x = {}) => Input({ id: 'email', yorliq: 'Email', turi: 'email', qiymat: q, attr: 'autocomplete="email" placeholder="ism@maktab.uz"', ...x });
    const parol = (q, x = {}) => Input({ id: 'parol', yorliq: 'Parol', parol: true, qiymat: q, attr: 'autocomplete="current-password"', ...x });
    let f;
    if (h === 'royxat') f = forma("Ro'yxatdan o'tish", "O'qituvchi uchun hisob oching.", `
      ${email(D.email)}
      ${parol('kod2026', { xato: 'Kamida 10 ta belgi kerak', attr: 'autocomplete="new-password"' })}
      ${Button({ matn: 'Hisob ochish', tur: 'primary', turi: 'submit', blok: true, tarmoq: true, ot: 'kutubxona/bosh' })}
      <div class="row row--center">${Button({ matn: 'Hisobim bor, kirish', tur: 'link', ot: 'kirish/bosh' })}</div>`);
    else if (h === 'tiklash') f = forma('Parolni tiklash', 'Emailingizga havola yuboramiz. Havola 30 daqiqa ishlaydi.', `
      ${email(D.email)}
      ${Button({ matn: 'Havolani yuborish', tur: 'primary', ikon: 'send', turi: 'submit', blok: true, tarmoq: true, ot: 'kirish/yangi-parol' })}
      <div class="row row--center">${Button({ matn: 'Kirishga qaytish', tur: 'link', ikon: 'left', ot: 'kirish/bosh' })}</div>`);
    else if (h === 'yangi-parol') f = forma('Yangi parol', "Yangi parolni ikki marta yozing.", `
      ${Input({ id: 'parol1', yorliq: 'Yangi parol', parol: true, izoh: 'Kamida 10 ta belgi', attr: 'autocomplete="new-password"' })}
      ${Input({ id: 'parol2', yorliq: 'Parolni takrorlang', parol: true, attr: 'autocomplete="new-password"' })}
      ${Button({ matn: 'Parolni saqlash', tur: 'primary', turi: 'submit', blok: true, tarmoq: true, ot: 'kirish/asosiy' })}`);
    else {
      const bosh = h === 'bosh', xato = h === 'xato', yuk = h === 'yuklanmoqda';
      f = forma('Xush kelibsiz', "O'qituvchi hisobiga kiring.", `
        ${xato ? Notice("Email yoki parol noto'g'ri. Tekshirib, qayta yozing.", 'bad') : ''}
        ${email(bosh ? '' : D.email, xato ? { attr: 'aria-invalid="true"' } : {})}
        ${parol(bosh ? '' : 'namuna-parol', xato ? { attr: 'aria-invalid="true"' } : {})}
        ${Button({ matn: yuk ? 'Kirilmoqda' : 'Kirish', tur: 'primary', turi: 'submit', blok: true, tarmoq: true, yuk, ot: 'kutubxona/asosiy' })}
        <div class="row row--between">${Button({ matn: 'Parolni unutdim', tur: 'link', ot: 'kirish/tiklash' })}${Button({ matn: "Ro'yxatdan o'tish", tur: 'link', ot: 'kirish/royxat' })}</div>`);
    }
    return K.Page(`<main class="auth">
      <section class="auth__side" aria-label="Kod o'yini haqida">
        ${K.Logo('logo--big')}
        <p class="auth__title display">Dars o'yinga aylanadi, kod esa haqiqiy</p>
        <div class="auth__art" aria-hidden="true">
          <div class="ticket ticket--tilt auth__ticket"><p class="pin__label">O'yin PIN kodi</p><p class="pin__code">${D.pin}</p></div>
          ${KodStiker('def', 'auth__s1 sticker--yellow')}${KodStiker('print()', 'auth__s2 sticker--sky')}${KodStiker('self', 'auth__s3')}${KodStiker('True', 'auth__s4 sticker--coral')}
        </div>
        <p class="auth__text strong">O'quvchilar PIN bilan kiradi, Python yozadi va natijani darhol ko'radi.</p>
      </section>
      <section class="auth__main">${f}</section></main>`);
  };

  /* ---------- Umumiy yuqori panel ---------- */
  const Topbar = (chap = '') => `<header class="topbar"><div class="topbar__in">${K.Logo()}${chap}<div class="topbar__user"><span class="avatar" aria-hidden="true">DK</span><span class="topbar__name strong">${D.oqituvchi}</span>${Button({ matn: 'Chiqish', tur: 'link', ikon: 'exit', ot: 'kirish/bosh' })}</div></div></header>`;

  /* ---------- Kutubxona ---------- */
  E.kutubxona = h => {
    const qidiruv = h === 'topilmadi' ? 'rekursiya' : '';
    const bosh = `<div class="pagehead"><div><h1 class="h1">O'yinlarim</h1><p class="muted">${h === 'bosh' ? "Bu yerda siz tuzgan o'yinlar turadi" : h === 'yuklanmoqda' ? "O'yinlar yuklanmoqda" : h === 'xato' ? "Ro'yxat ochilmadi" : h === 'topilmadi' ? "6 ta o'yindan 0 tasi mos keldi" : "6 ta o'yin"}</p></div>
      <div class="pagehead__acts">${h === 'bosh' ? '' : `<form class="search" role="search">${Input({ id: 'qidir', yorliq: "O'yin qidirish", yorliqYashirin: true, ikon: 'search', turi: 'search', qiymat: qidiruv, attr: `placeholder="O'yin nomi"` })}</form>`}
      ${Button({ matn: "Yangi o'yin", tur: h === 'xato' || h === 'bosh' ? 'secondary' : 'primary', ikon: 'plus', tarmoq: true, ot: 'muharrir/bosh' })}</div></div>`;
    let tana;
    if (h === 'yuklanmoqda') tana = `<ul class="quizgrid" aria-busy="true" aria-label="Yuklanmoqda">${Array(6).fill(`<li class="card quiz"><div class="quiz__top">${Skel('100%', '100%')}</div><div class="quiz__body">${Skel('75%', '1.5rem')}${Skel('55%', '1.125rem')}<div class="row">${Skel('8rem', '3rem')}${Skel('6rem', '1.5rem')}</div></div></li>`).join('')}</ul>`;
    else if (h === 'bosh') tana = `<div class="card empty--card">${EmptyState({ ikon: 'code', sarlavha: "Hali o'yin yo'q", matn: "O'zingiz tuzing yoki tayyor 50 ta topshiriqdan tanlang.", tugmalar: Button({ matn: "O'yin tuzish", tur: 'primary', ikon: 'plus', tarmoq: true, ot: 'muharrir/bosh' }) + Button({ matn: 'Tayyor 50 topshiriq', tarmoq: true, ot: 'kutubxona/asosiy' }) })}</div>`;
    else if (h === 'topilmadi') tana = EmptyState({ ikon: 'search', sarlavha: 'Hech narsa topilmadi', matn: '"rekursiya" degan o\'yin yo\'q. Boshqa so\'z bilan qidiring.', tugmalar: Button({ matn: 'Qidiruvni tozalash', ikon: 'x', ot: 'kutubxona/asosiy' }) });
    else if (h === 'xato') tana = EmptyState({ ikon: 'warn', xato: true, sarlavha: "O'yinlar ochilmadi", matn: 'Server javob bermadi. Biroz kutib, qayta urining.', tugmalar: qayta({ ot: 'kutubxona/asosiy' }) });
    else tana = `<ul class="quizgrid">${D.kutubxona.map(([nom, n, vaqt, sana, kod, rang], i) => `<li class="card quiz"><div class="quiz__top card--${rang}">${KodStiker(kod, i % 2 ? 'tilt-r' : 'tilt-ll')}</div>
      <div class="quiz__body"><h2 class="h2 quiz__name">${esc(nom)}</h2><p class="muted small">${n} ta savol, har biriga ${vaqt}</p><p class="small strong">${i === 5 ? sana : `Oxirgi o'yin: ${sana.toLowerCase()}`}</p>
      <div class="row quiz__acts">${Button({ matn: 'Boshlash', ikon: 'play', tarmoq: true, ot: 'lobbi/asosiy' })}${Button({ matn: 'Tahrirlash', tur: 'link', tarmoq: true, ot: 'muharrir/asosiy' })}</div></div></li>`).join('')}</ul>`;
    return K.Page(`${Topbar()}<main class="wrap">${bosh}${tana}</main>`);
  };

  /* ---------- Muharrir ---------- */
  E.muharrir = h => {
    const yuk = h === 'yuklanmoqda', bosh = h === 'bosh', tek = h === 'tekshirilmoqda', xato = h === 'xato';
    const saqlash = xato ? `<span class="save save--bad" role="alert">${ik('alert')}<span>Saqlanmadi</span></span>${Button({ matn: 'Qayta saqlash', tur: 'link', ot: 'muharrir/asosiy' })}`
      : K.uzildi ? `<span class="save" role="status">${ik('offline')}<span>Internet kelganda saqlanadi</span></span>`
        : yuk ? `<span class="save" role="status">${spin()}<span>Ochilmoqda</span></span>`
          : `<span class="save" role="status">${ik('check')}<span>${bosh ? "O'yin yaratildi" : 'Saqlandi, 14:32'}</span></span>`;
    const nav = `<div class="edbar"><div class="edbar__in">${Button({ matn: "O'yinlarim", tur: 'link', ikon: 'left', ot: 'kutubxona/asosiy' })}<h1 class="h2 edbar__name">${bosh ? "Nomsiz o'yin" : D.oyin}</h1><div class="edbar__save">${saqlash}</div>${Button({ matn: 'Boshlash', ikon: 'play', tarmoq: true, och: bosh || yuk, ot: 'lobbi/bosh' })}</div></div>`;
    const royxat = `<nav class="qlist card" aria-label="Savollar"><p class="strong">${bosh ? 'Savollar' : `Savollar, ${D.savolJami} ta`}</p>${yuk ? Array(7).fill(Skel('100%', '2.75rem')).join('') : bosh ? '<p class="muted small">Birinchi savolni qo\'shing, u shu yerda chiqadi.</p>' : `<ol>${D.savollar.map((n, i) => `<li><button type="button" class="qitem" ${i === 2 ? 'aria-current="true"' : ''}><span class="qitem__n">${i + 1}</span><span>${esc(n)}</span></button></li>`).join('')}</ol>`}
      ${bosh ? '' : Button({ matn: "Savol qo'shish", ikon: 'plus', blok: true, och: yuk })}</nav>`;
    if (bosh) return K.Page(`${nav}<main class="wrap ed ed--bosh">${royxat}<div class="card empty--card">${EmptyState({ ikon: 'pencil', sarlavha: "Hali savol yo'q", matn: "Yangi savol yozing yoki tayyor 50 ta topshiriqdan qo'shing.", tugmalar: Button({ matn: "Birinchi savolni qo'shish", tur: 'primary', ikon: 'plus', ot: 'muharrir/asosiy' }) + Button({ matn: 'Tayyor topshiriqlar' }) })}</div></main>`);
    if (yuk) return K.Page(`${nav}<main class="wrap ed" aria-busy="true">${royxat}<div class="card edform">${Skel('30%', '1.25rem')}${Skel('100%', '3rem')}${Skel('30%', '1.25rem')}${Skel('100%', '6rem')}${Skel('30%', '1.25rem')}${Skel('100%', '9rem')}${Skel('30%', '1.25rem')}${Skel('100%', '9rem')}</div><div class="edside"><div class="card stack">${Skel('60%', '1.25rem')}${Skel('100%', '3rem')}</div></div></main>`);
    const test = (t, i) => {
      const belgi = tek ? `<span class="badge">${spin()}Tekshirilmoqda</span>` : xato ? (t.xato ? Badge("O'tmadi", 'bad', 'x') : Badge("O'tdi", 'ok', 'check')) : '';
      return `<li class="hidtest"><div class="row row--between"><h3 class="strong">${i + 1}-test</h3>${belgi}</div><pre class="mono">${K.qatorlar(t.kod).replace(/class="t-\w"/g, '')}</pre><p class="small">Kutilgan: <code>${t.natija}</code>${xato && t.xato ? `. Chiqdi: <code>${t.xato}</code>` : ''}</p></li>`;
    };
    return K.Page(`${nav}<main class="wrap ed">${royxat}
      <form class="card edform" novalidate>
        <div class="row row--between"><h2 class="h2">3-savol</h2>${Button({ matn: "Savolni o'chirish", tur: 'link', ikon: 'trash' })}</div>
        ${Input({ id: 'nom', yorliq: 'Savol nomi', qiymat: S.nom })}
        <div class="field"><label class="field__label" for="shart">Shart</label><textarea class="input" id="shart" rows="3">${esc(S.shart)}</textarea></div>
        <div class="field"><span class="field__label">Boshlang'ich kod</span>${CodeEditor({ kod: S.boshlangich, id: 'boshkod', yorliq: "Boshlang'ich kod", yozish: true })}<p class="field__hint">O'quvchi shu koddan boshlaydi.</p></div>
        <div class="field"><span class="field__label">Namuna test</span>${CodeEditor({ kod: S.tekshiruv, id: 'namuna', yorliq: 'Namuna test', yozish: true })}<p class="field__hint">O'quvchiga ko'rinadi, kodidan keyin ishga tushadi.</p></div>
        ${Input({ id: 'kutilgan', yorliq: 'Namuna testning kutilgan natijasi', qiymat: S.kutilgan, sinf: 'mono' })}
        <div class="field"><span class="field__label">Yechim</span>${CodeEditor({ kod: xato ? D.kod.chegara : S.yechim, id: 'yechim', yorliq: 'Yechim', yozish: true })}<p class="field__hint">Savol tugagach proyektorda ko'rsatiladi.</p></div>
        <section class="stack-s"><div class="row"><h3 class="field__label">Yashirin testlar</h3>${Badge("o'quvchiga ko'rinmaydi", '', 'eyeoff')}</div><ol class="hidtests">${S.testlar.map(test).join('')}</ol><div>${Button({ matn: "Test qo'shish", ikon: 'plus' })}</div></section>
      </form>
      <aside class="edside"><div class="card stack">
        ${tek ? `<div class="notice notice--info" role="status">${spin()}<span>3 ta test ishlamoqda</span></div>` : xato ? Notice("Yechim 3 testdan 2 tasidan o'tdi", 'bad') : ''}
        ${Button({ matn: tek ? 'Tekshirilmoqda' : 'Yechimni tekshirish', tur: 'primary', blok: true, yuk: tek, tarmoq: true, ot: 'muharrir/tekshirilmoqda' })}
        <p class="small muted">${xato ? "2-test o'tmadi. Yechimni tuzating va qayta tekshiring." : "Yechim yashirin testlarning hammasidan o'tishi kerak."}</p></div>
        <div class="card stack"><div class="field"><label class="field__label" for="vaqt">Vaqt</label><select class="input" id="vaqt"><option>30 soniya</option><option>1 daqiqa</option><option selected>2 daqiqa</option><option>3 daqiqa</option><option>5 daqiqa</option></select></div></div>
        <div class="card card--yellow stack-s"><p class="strong">Ball qanday beriladi</p><p class="small">To'g'ri javob: 500 dan 1000 gacha, tez yuborgan ko'proq oladi.</p><p class="small">Qisman to'g'ri javob: 300 gacha.</p></div></aside></main>`);
  };

  /* ---------- Proyektor sahnasi ---------- */
  const Sahna = (bosh, tana, past, sinf = '') => K.Page(`<header class="stage__head">${bosh}</header><main class="stage__main">${tana}</main>${past ? `<footer class="stage__foot">${past}</footer>` : ''}`, 'stage ' + sinf);
  const ovoz = () => Button({ matn: "Ovozni o'chirish", ikon: 'sound', amal: 'ovoz', attr: 'aria-pressed="false"' });
  const savolBosh = (oxiri = K.PinDisplay({ kichik: true })) => `${Sticker(`${D.savolN}-savol / ${D.savolJami}`, { rang: 'yellow', sinf: 'tilt-l sticker--xl' })}${oxiri}`;

  /* ---------- Lobbi ---------- */
  const kutayotgan = new Set(['Diyor', 'Laylo', 'Rustam']);
  const chiplar = n => {
    const ismlar = [...D.oquvchilar.map(o => o[0]), ...D.qoshimcha].slice(0, n);
    return `<div class="chips ${n > 30 ? 'chips--many' : ''}">${ismlar.map(i => K.PlayerChip(i, kutayotgan.has(i) ? 'yuklanmoqda' : 'tayyor')).join('')}</div>`;
  };
  E.lobbi = h => {
    if (h === 'yuklanmoqda') return Sahna(K.Logo(), EmptyState({ yuk: true, sarlavha: 'Xona ochilmoqda', matn: 'PIN kod bir necha soniyada chiqadi.' }), '');
    const n = h === 'bosh' ? 0 : h === 'kop' ? 60 : 18, qulf = h === 'qulflangan';
    return Sahna(`<div class="lobby__pin"><p class="h2">Telefonda oching: <span class="lobby__url">${D.manzil}</span></p>${K.PinDisplay()}</div>${K.QrCard()}`,
      `<div class="row row--between lobby__info"><h1 class="h2">${n ? `${n} o'quvchi kirdi` : "Hali hech kim kirmadi"}</h1>
        ${h === 'xato' ? Toast("O'yin boshlanmadi. Yana bir marta bosing.", 'bad') : qulf ? Sticker("Xona qulflangan, yangi o'quvchi kira olmaydi", { rang: 'coral', ikon: 'lock' }) : n ? `<p class="row small strong">${spin()}Shu belgi bor o'quvchida Python hali yuklanmoqda</p>` : ''}</div>
      ${n ? chiplar(n) : '<p class="lead">PIN kodni kiriting yoki QR kodni skaner qiling. Ismlar shu yerda chiqadi.</p>'}`,
      `${Button({ matn: qulf ? 'Qulfni ochish' : 'Xonani qulflash', ikon: qulf ? 'unlock' : 'lock', tarmoq: true, attr: `aria-pressed="${qulf}"`, ot: qulf ? 'lobbi/asosiy' : 'lobbi/qulflangan' })}${ovoz()}${Button({ matn: 'Bekor qilish', tur: 'link', amal: 'modal:bekor' })}
      <div class="stage__cta">${Button({ matn: "O'yinni boshlash", tur: 'primary', katta: true, ikon: 'play', tarmoq: true, och: !n, ot: 'tayyorlanish/3' })}</div>`, `lobby ${h === 'kop' ? 'lobby--kop' : ''}`)
      + (h === 'chiqarish' ? M.chiqarish('Otabek') : '');
  };
  M.chiqarish = ism => K.Modal({ sarlavha: `${ism} chiqarilsinmi?`, matn: "U o'yindan chiqadi. PIN bilan yana kirishi mumkin.", tugmalar: Button({ matn: 'Chiqarish', tur: 'danger', tarmoq: true, amal: 'yop' }) + Button({ matn: 'Qoldirish', amal: 'yop' }) });
  M.bekor = () => K.Modal({ sarlavha: "O'yin bekor qilinsinmi?", matn: "Xona yopiladi va hamma o'quvchi chiqadi.", tugmalar: Button({ matn: "O'yinni bekor qilish", tur: 'danger', tarmoq: true, ot: 'kutubxona/asosiy' }) + Button({ matn: 'Davom etish', amal: 'yop' }) });

  /* ---------- Tayyorlanish ---------- */
  const keyingi = { 3: 'tayyorlanish/2', 2: 'tayyorlanish/1', 1: 'savol/asosiy' };
  E.tayyorlanish = h => {
    const n = K.uzildi ? 3 : +h;
    return Sahna(savolBosh(), `<div class="count"><h1 class="h1">Tayyorlaning</h1><button type="button" class="count__num count__num--${n}" data-ot="${keyingi[n]}" aria-label="${n}">${n}</button><p class="h2">${S.nom}, 2 daqiqa</p></div>`, '');
  };

  /* ---------- Savol ---------- */
  E.savol = h => {
    if (h === 'yuklanmoqda') return Sahna(savolBosh(), `<div class="stack" aria-busy="true"><h1 class="h2 row" role="status">${spin()}Savol yuklanmoqda</h1>${Skel('100%', '10rem')}<div class="qgrid"><div class="stack">${Skel('70%', '4rem')}${Skel('100%', '2.25rem')}${Skel('100%', '2.25rem')}${Skel('60%', '2.25rem')}</div>${Skel('100%', '22rem')}</div></div>`, '');
    const oxir = h === 'oxirgi-10', tugadi = h === 'tekshirilmoqda' || h === 'xato', n = h === 'bosh' ? 0 : oxir ? 22 : D.yubordi;
    const taymer = tugadi ? K.TimerBar({ matn: 'Vaqt tugadi', foiz: 0, tur: 'done', izoh: '' })
      : oxir ? K.TimerBar({ ...D.oxirgi, tur: 'last', izoh: "Oxirgi soniyalar, javobni yuboring" })
        : h === 'bosh' ? K.TimerBar({ matn: '1:58', foiz: 98.3 }) : K.TimerBar(D.vaqt);
    const past = h === 'xato' ? `<div class="grow">${Notice("Tekshiruv kechikyapti, javoblar saqlangan. Tekshirib bo'lmagan javobga 0 ball beriladi, seriya saqlanadi.", 'warn')}</div>${Button({ matn: 'Qayta tekshirish', tur: 'primary', ikon: 'refresh', tarmoq: true, ot: 'savol/tekshirilmoqda' })}`
      : tugadi ? `<div class="sent card"><p class="row sent__txt" role="status">${spin()}<span>21 / 25 tekshirildi</span></p>${K.Cells([[21, 'c-ok']])}</div>${Button({ matn: 'Natijani ochish', tur: 'primary', och: true })}`
        : `<div class="sent card"><p class="sent__txt" role="status">${n} / ${D.oquvchiJami} yubordi</p>${K.Cells([[n, 'c-in']])}</div>${Button({ matn: 'Vaqtni tugatish', tur: 'primary', ikon: 'clock', tarmoq: true, ot: 'savol/tekshirilmoqda' })}`;
    return Sahna(savolBosh(`<div class="row">${K.PinDisplay({ kichik: true })}${ovoz()}</div>`), `${taymer}
      <div class="qgrid"><section class="card qcard"><h1 class="h1">${S.nom}</h1><p class="qcard__text">${esc(S.shart)}</p></section>
      <section class="stack">${CodeEditor({ kod: S.tekshiruv, yorliq: 'Tekshiruv kodi', nom: 'Tekshiruv kodi' })}<div class="card expect"><p class="strong">Kutilgan natija</p><p class="expect__val mono">${S.kutilgan}</p></div></section></div>`, past, 'question');
  };

  /* ---------- Natija ---------- */
  K.natijaTuri = c => ({ T: ['ok', 'check'], Q: ['part', 'half'], X: ['bad', 'x'], O: ['sky', 'skip'] }[c]);
  const testlar = (i, c) => c === 'T' ? '3 / 3' : c === 'Q' ? (i > 18 ? '1 / 3' : '2 / 3') : c === 'X' ? '0 / 3' : "O'tkazdi";
  E.natija = h => {
    const past = `${h === 'kodlar' ? Button({ matn: 'Natijaga qaytish', ikon: 'left', ot: 'natija/asosiy' }) + Button({ matn: 'Ismlarni yashirish', ikon: 'eyeoff', amal: 'ismlar', attr: 'aria-pressed="false"' }) : Button({ matn: "O'quvchilar kodi", ikon: 'code', tarmoq: true, och: h === 'yuklanmoqda' || h === 'bosh', ot: 'natija/kodlar' })}<div class="stage__cta">${Button({ matn: 'Reytingni ochish', tur: h === 'xato' ? 'secondary' : 'primary', katta: true, ikonOng: 'right', tarmoq: true, och: h === 'yuklanmoqda', ot: 'reyting/asosiy' })}</div>`;
    const bosh = savolBosh(`<h1 class="h2">${S.nom}: natija</h1>`);
    if (h === 'xato') return Sahna(bosh, EmptyState({ ikon: 'warn', xato: true, sarlavha: 'Natija ochilmadi', matn: 'Javoblar saqlangan. Qayta urinib ko\'ring.', tugmalar: qayta({ ot: 'natija/asosiy' }) }), past);
    const yechim = `<section>${CodeEditor({ kod: S.yechim, yorliq: 'Namuna yechim', nom: 'Namuna yechim' })}</section>`;
    if (h === 'yuklanmoqda') return Sahna(bosh, `<div class="rgrid" aria-busy="true"><section class="card stats"><p class="row strong" role="status">${spin()}Natija hisoblanmoqda</p>${Array(3).fill(`<div class="stack">${Skel('50%', '3.5rem')}${Skel('100%', '3rem')}</div>`).join('')}</section>${yechim}</div>`, past);
    if (h === 'bosh') return Sahna(bosh, `<div class="rgrid"><section class="card stats">${EmptyState({ ikon: 'users', sarlavha: 'Hech kim javob yubormadi', matn: "Yechimni birga ko'rib chiqing, keyin davom eting." })}</section>${yechim}</div>`, past);
    if (h === 'kodlar') {
      const tanlangan = 2;
      return Sahna(bosh, `<div class="codes"><ul class="codes__list">${D.oquvchilar.map(([ism, , m], i) => { const [t, ic] = K.natijaTuri(m[2]); return `<li><button type="button" class="who" data-amal="kod" data-i="${i}" ${i === tanlangan ? 'aria-current="true"' : ''}><span class="who__name" data-ism="${esc(ism)}" data-raqam="${i + 1}-o'quvchi">${esc(ism)}</span>${Badge(testlar(i, m[2]), t, ic)}</button></li>`; }).join('')}</ul><section class="codes__view" id="kod-korish" aria-live="polite">${K.kodKorish(tanlangan)}</section></div>`, past, 'stage--tight');
    }
    const N = D.natija;
    return Sahna(bosh, `<div class="rgrid"><section class="card stats" aria-label="25 o'quvchining javoblari">
      ${K.StatBar({ nom: "To'g'ri", son: N.togri, ikon: 'check', rang: 'ok' })}
      ${K.StatBar({ nom: 'Xato', son: N.xato, ikon: 'x', rang: 'bad', izoh: `${N.qisman} tasi qisman to'g'ri (sariq)`, bolaklar: [[N.xato - N.qisman, 'c-bad'], [N.qisman, 'c-part']] })}
      ${K.StatBar({ nom: "O'tkazib yubordi", son: N.otkazdi, ikon: 'skip', rang: 'skip' })}
      <p class="small strong">Har katak bitta o'quvchi, jami ${D.oquvchiJami} ta</p></section>${yechim}</div>`, past);
  };
  // Tanlangan o'quvchining kodi (kodlar holati)
  K.kodKorish = (i, yashirin) => {
    const [ism, , m] = D.oquvchilar[i], c = m[2], [t, ic] = K.natijaTuri(c), nom = yashirin ? `${i + 1}-o'quvchi` : ism;
    const kod = c === 'T' ? D.kod.togri : c === 'Q' ? (i > 18 ? D.kod.qaytmas : D.kod.chegara) : c === 'X' ? D.kod.shartsiz : S.boshlangich;
    const izoh = c === 'T' ? "Hamma testdan o'tdi." : c === 'O' ? "Savolni o'tkazib yubordi, kod boshlang'ich holatda." : c === 'X' ? "Pul yetishini tekshirmaydi, True va False qaytarmaydi." : i > 18 ? 'Pul ayrilganda True qaytarmaydi.' : "2-testda xato: hamma pulni yechganda True 0 chiqishi kerak, False 50 chiqdi.";
    return `<div class="row row--between"><h2 class="h2">${esc(nom)}</h2>${Badge(testlar(i, c), t, ic)}</div>${CodeEditor({ kod, yorliq: `${nom} kodi` })}<p class="strong">${izoh}</p>`;
  };

  /* ---------- Reyting ---------- */
  E.reyting = h => {
    const past = `${Button({ matn: "O'yinni yakunlash", tarmoq: true, och: h === 'yuklanmoqda', ot: 'shohsupa/qadam-1' })}<div class="stage__cta">${Button({ matn: 'Keyingi savol', tur: h === 'xato' ? 'secondary' : 'primary', katta: true, ikonOng: 'right', tarmoq: true, och: h === 'yuklanmoqda', ot: 'tayyorlanish/3' })}</div>`;
    const bosh = `<h1 class="h1">Reyting</h1>${Sticker(`${D.savolN}-savoldan keyin`, { rang: 'sky', sinf: 'tilt-r sticker--xl' })}`;
    if (h === 'yuklanmoqda') return Sahna(bosh, `<div class="stack" aria-busy="true"><p class="row strong" role="status">${spin()}Ballar hisoblanmoqda</p>${Array(5).fill(`<div class="board__row">${Skel('4rem', '4rem')}${Skel('45%', '2.5rem')}${Skel('10rem', '2.5rem')}${Skel('10rem', '2.5rem')}</div>`).join('')}</div>`, past);
    if (h === 'bosh') return Sahna(bosh, EmptyState({ ikon: 'trophy', sarlavha: "Hali hech kimda ball yo'q", matn: "Birinchi to'g'ri javobdan keyin reyting shu yerda chiqadi." }), past);
    if (h === 'xato') return Sahna(bosh, EmptyState({ ikon: 'warn', xato: true, sarlavha: 'Reyting ochilmadi', matn: "Ballar saqlangan. Qayta urinib ko'ring.", tugmalar: qayta({ ot: 'reyting/asosiy' }) }), past);
    return Sahna(bosh, `<div class="rank"><section aria-label="Birinchi beshlik">${K.Leaderboard(D.reyting)}</section>
      <aside class="rank__side"><div class="card card--yellow streak"><span class="streak__icon">${ik('flame')}</span><p class="streak__num display">3</p><p class="streak__text">Jasur ketma-ket 3 ta savolni to'g'ri yechdi</p></div></aside></div>`, past);
  };

  /* ---------- Shohsupa ---------- */
  E.shohsupa = h => {
    const bosh = m => `<h1 class="h1 podium-title">${m}</h1>${Sticker(D.oyin, { sinf: 'tilt-r sticker--xl' })}`;
    const hisobot = tur => Button({ matn: 'Hisobotni ochish', tur, katta: true, ikon: 'chart', tarmoq: true, och: h === 'yuklanmoqda', ot: 'hisobot/oquvchilar' });
    if (h === 'yuklanmoqda') return Sahna(bosh("G'oliblar"), EmptyState({ yuk: true, sarlavha: 'Yakuniy ballar hisoblanmoqda', matn: 'Bir necha soniya kuting.' }), `<div class="stage__cta">${hisobot('primary')}</div>`);
    if (h === 'bosh') return Sahna(bosh("O'yin tugadi"), EmptyState({ ikon: 'trophy', sarlavha: "Hech kim ball to'plamadi", matn: "Hisobotda qaysi savol qiyin bo'lganini ko'rasiz." }), `<div class="stage__cta">${hisobot('primary')}</div>`);
    if (h === 'xato') return Sahna(bosh("G'oliblar"), EmptyState({ ikon: 'warn', xato: true, sarlavha: "G'oliblar ochilmadi", matn: "Ballar saqlangan. Qayta urinib ko'ring.", tugmalar: qayta({ ot: 'shohsupa/qadam-1' }) }), `<div class="stage__cta">${hisobot('secondary')}</div>`);
    const q = K.uzildi ? 3 : +h.slice(-1);
    const past = q < 3 ? `<div class="stage__cta">${Button({ matn: q === 1 ? "2-o'rinni ochish" : "G'olibni ochish", tur: 'primary', katta: true, ikonOng: 'right', ot: `shohsupa/qadam-${q + 1}` })}</div>`
      : `<ol class="rest" start="4">${D.oquvchilar.slice(3, 7).map(([i, b], k) => `<li class="rest__item"><b>${k + 4}</b><span>${esc(i)}</span><span class="rest__ball">${son(b)}</span></li>`).join('')}</ol>${hisobot('primary')}`;
    return Sahna(bosh(q === 1 ? "3-o'rin" : q === 2 ? "2-o'rin" : "G'olib: Madina"), K.Podium(D.oquvchilar, q), past, 'winners').replace('<header', (q === 3 ? K.Confetti() : '') + '<header');
  };

  /* ---------- Hisobot ---------- */
  const sana = c => q => D.oquvchilar.filter(o => o[2][q] === c).length;
  const soni = (m, c) => m.split(c).length - 1;
  E.hisobot = h => {
    const tab = h === 'savollar' ? 1 : 0, ok = !['yuklanmoqda', 'bosh', 'xato'].includes(h);
    const jamiT = D.oquvchilar.reduce((a, o) => a + soni(o[2], 'T'), 0);
    const orta = Math.round(jamiT / (D.oquvchiJami * D.savolJami) * 100);
    const togrilar = D.savollar.map((_, q) => sana('T')(q)), qiyin = togrilar.indexOf(Math.min(...togrilar));
    const bosh = `${Button({ matn: "O'yinlarim", tur: 'link', ikon: 'left', ot: 'kutubxona/asosiy' })}<div class="pagehead"><div><h1 class="h1">Hisobot: ${D.oyin}</h1><p class="muted">29-dekabr 2026, PIN ${D.pin}</p></div><div class="pagehead__acts">${Button({ matn: 'CSV yuklab olish', tur: h === 'xato' || h === 'bosh' ? 'secondary' : 'primary', ikon: 'download', tarmoq: true, och: !ok })}</div></div>`;
    let tana;
    if (h === 'yuklanmoqda') tana = `<div class="stack" aria-busy="true"><p class="row strong" role="status">${spin()}Hisobot tayyorlanmoqda</p><div class="tiles">${Array(4).fill(Skel('100%', '6rem')).join('')}</div><div class="card stack">${Array(8).fill(Skel('100%', '2rem')).join('')}</div></div>`;
    else if (h === 'bosh') tana = `<div class="card empty--card">${EmptyState({ ikon: 'chart', sarlavha: "Hisobot uchun javob yo'q", matn: "Bu o'yinda hech kim javob yubormadi. O'yinni qayta o'tkazib ko'ring.", tugmalar: Button({ matn: "Qayta o'ynash", tur: 'primary', ikon: 'play', tarmoq: true, ot: 'lobbi/bosh' }) })}</div>`;
    else if (h === 'xato') tana = EmptyState({ ikon: 'warn', xato: true, sarlavha: 'Hisobot ochilmadi', matn: "Natijalar saqlangan. Biroz kutib, qayta urining.", tugmalar: qayta({ ot: 'hisobot/oquvchilar' }) });
    else {
      const th = (t, c = '') => `<th scope="col" class="${c}">${t}</th>`;
      const jadval = tab ? `<table class="table"><caption class="sr">Savollar bo'yicha natija</caption><thead><tr>${th('Savol')}${th("To'g'ri foizi")}${th("To'g'ri", 'num')}${th('Qisman', 'num')}${th('Xato', 'num')}${th("O'tkazdi", 'num')}</tr></thead><tbody>${D.savollar.map((n, q) => { const f = togrilar[q] / D.oquvchiJami * 100; return `<tr><th scope="row">${q + 1}. ${esc(n)}</th><td><div class="pct"><span class="pct__bar">${K.ProgressBar(togrilar[q], D.oquvchiJami, `${n}: to'g'ri javoblar`, 'progress--thin')}</span><b>${Math.round(f)}%</b></div></td><td class="num">${togrilar[q]}</td>${['Q', 'X', 'O'].map(c => `<td class="num">${sana(c)(q)}</td>`).join('')}</tr>`; }).join('')}</tbody></table>`
        : `<table class="table"><caption class="sr">O'quvchilar bo'yicha natija</caption><thead><tr>${th("O'rin", 'num')}${th('Taxallus')}${th('Ball', 'num')}${th("To'g'ri", 'num')}${th('Qisman', 'num')}${th('Xato', 'num')}${th("O'tkazdi", 'num')}</tr></thead><tbody>${D.oquvchilar.map(([i, b, m], k) => `<tr><td class="num">${k + 1}</td><th scope="row">${esc(i)}</th><td class="num">${son(b)}</td>${['T', 'Q', 'X', 'O'].map(c => `<td class="num">${soni(m, c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      const plitka = (son, matn, rang) => `<div class="card tile card--${rang}"><p class="tile__num display">${son}</p><p class="strong small">${matn}</p></div>`;
      tana = `<div class="tiles">${plitka(D.oquvchiJami, "o'quvchi qatnashdi", 'lime')}${plitka(D.savolJami, 'savol berildi', 'sky')}${plitka(orta + '%', "javob to'g'ri", 'yellow')}${plitka(`${qiyin + 1}-savol`, `eng qiyini: ${esc(D.savollar[qiyin].toLowerCase())}`, 'white')}</div>
        <div class="tabs" role="tablist" aria-label="Hisobot turi">${["O'quvchilar", 'Savollar'].map((t, i) => `<button type="button" role="tab" class="tab" id="tab-${i}" aria-selected="${i === tab}" aria-controls="panel" tabindex="${i === tab ? 0 : -1}" data-ot="hisobot/${i ? 'savollar' : 'oquvchilar'}">${t}</button>`).join('')}</div>
        <div class="table-wrap" id="panel" role="tabpanel" aria-labelledby="tab-${tab}" tabindex="0">${jadval}</div>`;
    }
    return K.Page(`${Topbar()}<main class="wrap">${bosh}${tana}</main>`);
  };
})(window.KO);
