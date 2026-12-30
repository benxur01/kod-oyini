// Komponentlar: har biri HTML satr qaytaradi
(function (K) {
  const { esc, ik, spin, D } = K;
  K.uzildi = false; // "uzildi" holatida tarmoq tugmalari o'chadi (ekranlar.js qo'yadi)

  // tur: primary | secondary | danger | link; tarmoq: internet kerak; ot: "ekran/holat"; amal: ekran.js dagi amal
  K.Button = ({ matn, tur = 'secondary', ikon, ikonOng, yuk, och, tarmoq, katta, blok, faqatIkon, ot, amal, sinf = '', attr = '', turi = 'button' }) => {
    const c = tur === 'link' ? 'link' : `btn btn--${tur}${katta ? ' btn--big' : ''}${blok ? ' btn--block' : ''}${faqatIkon ? ' btn--icon' : ''}`;
    const a = [
      och || (tarmoq && K.uzildi) ? 'disabled' : '',
      yuk ? 'aria-disabled="true" aria-busy="true"' : '',
      ot ? `data-ot="${ot}"` : '', amal ? `data-amal="${amal}"` : '',
      faqatIkon ? `aria-label="${esc(matn)}" title="${esc(matn)}"` : '', attr
    ].filter(Boolean).join(' ');
    return `<button type="${turi}" class="${c} ${sinf}" ${a}>${yuk ? spin() : ikon ? ik(ikon) : ''}${faqatIkon ? '' : `<span>${esc(matn)}</span>`}${ikonOng ? ik(ikonOng) : ''}</button>`;
  };

  K.Input = ({ id, yorliq, qiymat = '', turi = 'text', izoh, xato, ikon, parol, sinf = '', attr = '', yorliqYashirin }) => {
    const izohId = xato ? `${id}-xato` : izoh ? `${id}-izoh` : '';
    return `<div class="field">
      <label class="field__label ${yorliqYashirin ? 'sr' : ''}" for="${id}">${esc(yorliq)}</label>
      <div class="field__box ${parol ? 'field__box--btn' : ''}">
        ${ikon ? `<span class="field__icon">${ik(ikon)}</span>` : ''}
        <input class="input ${ikon ? 'input--icon' : ''} ${sinf}" id="${id}" type="${parol ? 'password' : turi}" value="${esc(qiymat)}" ${izohId ? `aria-describedby="${izohId}"` : ''} ${xato ? 'aria-invalid="true"' : ''} ${attr}>
        ${parol ? `<button type="button" class="field__btn" data-amal="parol" aria-label="Parolni ko'rsatish">${ik('eye')}</button>` : ''}
      </div>
      ${xato ? `<p class="field__error" id="${izohId}">${ik('alert')}<span>${esc(xato)}</span></p>` : izoh ? `<p class="field__hint" id="${izohId}">${esc(izoh)}</p>` : ''}
    </div>`;
  };

  K.Card = (ichi, sinf = '') => `<div class="card ${sinf}">${ichi}</div>`;
  K.Logo = (sinf = '') => `<span class="logo ${sinf}" role="img" aria-label="Kod o'yini"><b>Kod</b><span>o'yini</span></span>`;
  K.Sticker = (matn, { rang = '', ikon, sinf = '' } = {}) => `<span class="sticker ${rang ? 'sticker--' + rang : ''} ${sinf}">${ikon ? ik(ikon) : ''}${esc(matn)}</span>`;
  K.KodStiker = (matn, sinf = '') => `<span class="sticker sticker--code ${sinf}" aria-hidden="true">${esc(matn)}</span>`;
  K.Badge = (matn, tur = '', ikon) => `<span class="badge ${tur ? 'badge--' + tur : ''}">${ikon ? ik(ikon) : ''}${esc(matn)}</span>`;

  K.PinDisplay = ({ kichik } = {}) => `<div class="ticket ${kichik ? 'pin--small' : 'ticket--tilt'}">
    <p class="pin__label">${kichik ? 'PIN' : "O'yin PIN kodi"}</p><p class="pin__code">${D.pin}</p></div>`;

  // Soxta QR: faqat ko'rinish, skaner o'qimaydi
  K.QrCard = () => {
    const n = 25, kv = [];
    const burchak = (x, y) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!burchak(x, y) && (x * 7 + y * 13 + x * y * 3 + (x ^ y)) % 5 < 2) kv.push(`M${x} ${y}h1v1h-1z`);
    const koz = (x, y) => `<path d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z" fill-rule="evenodd"/>`;
    return `<figure class="card qr" title="namuna"><svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR kod, namuna"><path d="${kv.join('')}"/>${koz(0, 0)}${koz(n - 7, 0)}${koz(0, n - 7)}</svg><figcaption>Skaner qiling</figcaption></figure>`;
  };

  // holat: tayyor | yuklanmoqda | chiqarish
  K.PlayerChip = (ism, holat = 'tayyor') => `<button type="button" class="chip ${holat === 'yuklanmoqda' ? 'chip--wait' : ''} ${holat === 'chiqarish' ? 'chip--kick' : ''}" data-amal="modal:chiqarish" data-ism="${esc(ism)}" aria-label="${esc(ism)}, ${holat === 'yuklanmoqda' ? 'Python yuklanmoqda' : 'tayyor'}. Chiqarish" ${K.uzildi ? 'disabled' : ''}>${holat === 'yuklanmoqda' ? `<span class="chip__state">${spin()}</span>` : ''}<span>${esc(ism)}</span>${ik('x', 'icon--kick')}</button>`;

  // Proyektor taymeri. tur: '' | last | done
  K.TimerBar = ({ matn, foiz, tur = '', izoh = '' }) => `<div class="timer-bar ${tur ? 'timer-bar--' + tur : ''}" role="timer" aria-label="Qolgan vaqt ${esc(matn)}">
    <span class="timer-bar__fill" style="width:${foiz}%"></span><span class="timer-bar__time">${esc(matn)}</span>${izoh ? `<span class="timer-bar__cue">${esc(izoh)}</span>` : ''}</div>`;
  // Telefon taymeri: halqa
  K.TimerRing = ({ matn, foiz, oxirgi }) => {
    const l = 2 * Math.PI * 15;
    return `<div class="ring ${oxirgi ? 'ring--last' : ''}" role="timer" aria-label="Qolgan vaqt ${matn}">
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle class="ring__track" cx="20" cy="20" r="15"/><circle class="ring__bg" cx="20" cy="20" r="15"/><circle class="ring__val" cx="20" cy="20" r="15" stroke-dasharray="${(l * foiz / 100).toFixed(1)} ${l.toFixed(1)}"/></svg>
      <span class="ring__txt"><span class="ring__time">${matn}</span>${oxirgi ? '<span class="ring__cue">Shoshiling</span>' : ''}</span></div>`;
  };

  K.ProgressBar = (qiymat, jami, yorliq, sinf = '') => `<span class="progress ${sinf}" role="progressbar" aria-label="${esc(yorliq)}" aria-valuemin="0" aria-valuemax="${jami}" aria-valuenow="${qiymat}"><span class="progress__fill" style="width:${qiymat / jami * 100}%"></span></span>`;

  // 25 katak: bolaklar = [[soni, sinf], ...]
  K.Cells = (bolaklar, jami = D.oquvchiJami) => {
    const s = bolaklar.flatMap(([n, c]) => Array(n).fill(c));
    return `<div class="cells" aria-hidden="true">${Array.from({ length: jami }, (_, i) => `<i class="${s[i] || ''}"></i>`).join('')}</div>`;
  };
  K.StatBar = ({ nom, son, ikon, rang, izoh, bolaklar }) => `<div class="statbar">
    <div class="statbar__top"><span class="statbar__icon tone-${rang}">${ik(ikon)}</span><div><p class="statbar__label">${esc(nom)}</p>${izoh ? `<p class="statbar__note">${esc(izoh)}</p>` : ''}</div><p class="statbar__num">${son}</p></div>
    ${K.Cells(bolaklar || [[son, 'c-' + rang]])}</div>`;

  K.Move = n => n > 0 ? `<span class="move move--up">${ik('up')}${n} pog'ona yuqori</span>` : n < 0 ? `<span class="move move--down">${ik('down')}${-n} pog'ona past</span>` : `<span class="move">${ik('minus')}O'zgarmadi</span>`;
  K.Leaderboard = qatorlar => `<ol class="board">${qatorlar.map(([ism, ball, oldin, siljish], i) => `<li class="board__row ${i ? '' : 'board__row--first'}" data-oldin="${oldin}">
    <span class="board__rank">${i + 1}</span><span class="board__name">${esc(ism)}</span>${K.Move(siljish)}<span class="board__score">${K.son(ball)}</span></li>`).join('')}</ol>`;

  // qadam: 1 (faqat 3-o'rin), 2, 3 (hammasi)
  K.Podium = (uchlik, qadam = 3) => `<ol class="podium">${[2, 1, 3].map(o => {
    const [ism, ball] = uchlik[o - 1], yopiq = o < 4 - qadam;
    return `<li class="podium__place podium__place--${o} ${yopiq ? 'is-hidden' : ''} ${o === 4 - qadam ? 'is-new' : ''}">
      <div class="podium__name">${yopiq ? '<b>?</b><span>ball</span>' : `<b>${esc(ism)}</b><span>${K.son(ball)} ball</span>`}</div>
      <div class="podium__block" aria-label="${o}-o'rin">${o}</div></li>`;
  }).join('')}</ol>`;
  K.Confetti = (n = 70) => {
    const r = ['--coral', '--yellow', '--sky', '--white', '--ok'];
    const t = x => { const y = Math.sin(x) * 43758.5; return (y - Math.floor(y)) * 100; }; // har safar bir xil "tasodifiy" joy
    return `<div class="confetti" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="left:${t(i * 12.99 + 1).toFixed(1)}%;top:${(t(i * 78.23 + 2) * .9).toFixed(1)}%;rotate:${(i * 47) % 180}deg;background:var(${r[i % 5]});animation-delay:${(i % 12) * 60}ms"></i>`).join('')}</div>`;
  };

  const xabarIkon = { info: 'info', ok: 'check', bad: 'alert', warn: 'warn' };
  K.Toast = (matn, tur = 'info', tugma = '') => `<div class="toast toast--${tur}" role="${tur === 'bad' ? 'alert' : 'status'}"><span class="toast__icon">${ik(xabarIkon[tur])}</span><span>${esc(matn)}</span>${tugma}</div>`;
  K.Notice = (matn, tur = 'info') => `<div class="notice notice--${tur}" role="${tur === 'bad' ? 'alert' : 'status'}">${ik(xabarIkon[tur])}<span>${esc(matn)}</span></div>`;

  // tur: '' | kut | bad | warn | ok
  K.LintBar = (matn, tur = '', izoh = '') => `<div class="lint ${tur && tur !== 'kut' ? 'lint--' + tur : ''}" role="status" aria-live="polite">${tur === 'kut' ? spin() : ik({ bad: 'x', warn: 'warn', ok: 'check' }[tur] || 'pencil')}<div>${esc(matn)}${izoh ? `<small class="${/Error/.test(izoh) ? 'mono' : ''}">${esc(izoh)}</small>` : ''}</div></div>`;

  K.Modal = ({ sarlavha, matn, tugmalar, demo }) => `<div class="modal ${demo ? 'modal--demo' : ''}"><div class="modal__box" ${demo ? '' : 'role="dialog" aria-modal="true" aria-labelledby="modal-nom" aria-describedby="modal-matn"'}>
    <h2 class="h2" ${demo ? '' : 'id="modal-nom"'}>${esc(sarlavha)}</h2><p ${demo ? '' : 'id="modal-matn"'}>${esc(matn)}</p><div class="modal__acts">${tugmalar}</div></div></div>`;

  // Python uchun oddiy bo'yash
  const KALIT = /^(class|def|if|elif|else|return|pass|for|while|in|not|and|or|is|import|from|as|with|try|except|raise|True|False|None|lambda)$/;
  K.boya = satr => satr.replace(/(#.*)|("[^"]*"?|'[^']*'?)|(@?[A-Za-z_]\w*)|(\b\d+(?:\.\d+)?)|([&<>])|([^\w\s#"'&<>@]+|@)/g, (m, izoh, qosh, soz, son, bel, boshqa, joy) => {
    const o = (c, t) => `<span class="t-${c}">${esc(t)}</span>`;
    if (izoh) return o('c', m);
    if (qosh) return o('s', m);
    if (son) return o('n', m);
    if (soz) return KALIT.test(m) ? o('k', m) : /^[A-Z]/.test(m) ? o('t', m) : /^\s*\(/.test(satr.slice(joy + m.length)) ? o('f', m) : esc(m);
    return esc(m);
  });
  K.qatorlar = (kod, xato) => kod.split('\n').map((s, i) => `<span class="ln ${i + 1 === xato ? 'is-bad' : ''}">${K.boya(s) || '\u200b'}</span>`).join('');
  K.raqamlar = (kod, xato) => kod.split('\n').map((_, i) => `<span class="${i + 1 === xato ? 'is-bad' : ''}">${i + 1}</span>`).join('');
  // yozish: true bo'lsa ustida shaffof textarea turadi
  K.CodeEditor = ({ kod, id = '', yorliq = 'Kod', yozish, xato = 0, nom, minQator = 0, och }) => `<div class="editor" ${yozish ? '' : `role="group" aria-label="${esc(yorliq)}"`}>
    ${nom ? `<p class="editor__name">${ik('code')}${esc(nom)}</p>` : ''}
    <div class="editor__body"><div class="editor__gutter" aria-hidden="true">${K.raqamlar(kod, xato)}</div>
    <div class="editor__scroll" ${yozish ? '' : `tabindex="0" aria-label="${esc(yorliq)}"`}><div class="editor__grid" ${minQator ? `style="min-height:${minQator * 1.6}em"` : ''}><pre ${yozish ? 'aria-hidden="true"' : ''}>${K.qatorlar(kod, xato)}</pre>${yozish ? `<textarea id="${id}" aria-label="${esc(yorliq)}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" ${och ? 'readonly' : ''} ${xato ? 'aria-invalid="true"' : ''}>${esc(kod)}</textarea>` : ''}</div></div></div></div>`;
  K.Output = (matn, yorliq = 'Natija') => `<pre class="output" aria-label="${esc(yorliq)}">${esc(matn)}</pre>`;

  K.EmptyState = ({ ikon, sarlavha, matn, tugmalar = '', yuk, xato }) => `<div class="empty" ${yuk || xato ? `role="${xato ? 'alert' : 'status'}"` : ''}>
    <div class="empty__art" ${xato ? 'style="background:var(--coral)"' : ''}>${yuk ? spin() : ik(ikon || 'alert')}</div><h2 class="h2">${esc(sarlavha)}</h2>${matn ? `<p class="lead">${esc(matn)}</p>` : ''}${tugmalar ? `<div class="empty__acts">${tugmalar}</div>` : ''}</div>`;

  K.ConnectionBanner = (matn = 'Internet uzildi. Qayta ulanmoqda') => `<div class="offline" role="status" aria-live="polite">${spin()}<span>${esc(matn)}</span></div>`;

  K.BELGILAR = [':', '(', ')', '=', '"'];
  K.KeyRow = () => `<div class="keyrow" role="group" aria-label="Belgilar qatori">${K.BELGILAR.map(b => `<button type="button" class="key" data-amal="belgi" data-belgi="${esc(b)}" aria-label="${{ ':': 'Ikki nuqta', '(': 'Ochuvchi qavs', ')': 'Yopuvchi qavs', '=': 'Teng', '"': "Qo'shtirnoq" }[b]}">${esc(b)}</button>`).join('')}</div>`;

  K.Skel = (en, boy, sinf = '') => `<span class="skel ${sinf}" style="width:${en};height:${boy}"></span>`;
})(window.KO);
