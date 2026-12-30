// ekran.html: bitta ekranni chizadi va maket ichidagi mayda harakatlarni bajaradi (server yo'q)
(function (K) {
  const q = new URLSearchParams(location.search);
  const $ = (s, ota = document) => ota.querySelector(s);
  const ildiz = $('#ildiz');
  const { ekran, holat, html, fon } = K.chiz(q.get('s'), q.get('h'));
  document.documentElement.dataset.yuza = ekran.yuza;
  document.body.dataset.fon = fon;
  document.body.dataset.ekran = ekran.id;
  document.title = `${ekran.nom}: ${holat.nom} (Kod o'yini)`;
  ildiz.innerHTML = html;
  if (window.parent !== window) window.parent.postMessage({ kodOyini: true, s: ekran.id, h: holat.id }, '*');

  const ot = manzil => { const [s, h] = manzil.split('/'); location.search = `?s=${s}&h=${h}`; };

  /* Modal: fokus ichida, Esc yopadi, yopilganda fokus joyiga qaytadi */
  let qaytish = null;
  const oynasi = () => $('.modal:not(.modal--demo)');
  const fokusla = m => { $('.page').inert = true; [...m.querySelectorAll('button:not(:disabled)')].pop()?.focus(); };
  const yop = () => { const m = oynasi(); if (!m) return; m.remove(); $('.page').inert = false; qaytish?.focus(); };
  const och = (nom, ism) => { qaytish = document.activeElement; ildiz.insertAdjacentHTML('beforeend', K.M[nom](ism)); fokusla(oynasi()); };
  if (oynasi()) fokusla(oynasi());
  document.addEventListener('keydown', e => {
    const m = oynasi();
    if (!m) return;
    if (e.key === 'Escape') { e.preventDefault(); yop(); }
    if (e.key === 'Tab') {
      const t = [...m.querySelectorAll('button:not(:disabled)')], i = t.indexOf(document.activeElement);
      e.preventDefault();
      t[(i + (e.shiftKey ? -1 : 1) + t.length) % t.length]?.focus();
    }
  });

  const AMAL = {
    yop,
    parol: b => { const i = b.parentElement.querySelector('input'), k = i.type === 'password'; i.type = k ? 'text' : 'password'; b.innerHTML = K.ik(k ? 'eyeoff' : 'eye'); b.setAttribute('aria-label', k ? 'Parolni yashirish' : "Parolni ko'rsatish"); },
    ovoz: b => { const o = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', o); b.innerHTML = `${K.ik(o ? 'mute' : 'sound')}<span>${o ? 'Ovozni yoqish' : "Ovozni o'chirish"}</span>`; },
    tasodif: () => { const i = $('#ism'), r = K.D.taxalluslar, n = (r.indexOf(i.value) + 1) % r.length; i.value = r[n]; i.dispatchEvent(new Event('input', { bubbles: true })); },
    belgi: b => { const t = $('#kod'); if (!t) return; t.focus(); t.setRangeText(b.dataset.belgi, t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); },
    kod: b => { document.querySelectorAll('.who[aria-current]').forEach(x => x.removeAttribute('aria-current')); b.setAttribute('aria-current', 'true'); $('#kod-korish').innerHTML = K.kodKorish(+b.dataset.i, yashirin); },
    ismlar: b => {
      yashirin = !yashirin;
      b.setAttribute('aria-pressed', yashirin);
      b.innerHTML = `${K.ik(yashirin ? 'eye' : 'eyeoff')}<span>${yashirin ? "Ismlarni ko'rsatish" : 'Ismlarni yashirish'}</span>`;
      document.querySelectorAll('.who__name').forEach(x => { x.textContent = yashirin ? x.dataset.raqam : x.dataset.ism; });
      $('#kod-korish').innerHTML = K.kodKorish(+$('.who[aria-current]').dataset.i, yashirin);
    }
  };
  let yashirin = false;

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ot], [data-amal]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    if (b.type === 'submit') e.preventDefault();
    if (b.dataset.ot) return ot(b.dataset.ot);
    const [nom, arg] = b.dataset.amal.split(':');
    if (nom === 'modal') och(arg, b.dataset.ism); else AMAL[nom](b);
  });
  document.addEventListener('submit', e => { e.preventDefault(); const b = e.target.querySelector('[type=submit]'); if (b && !b.disabled && b.dataset.ot && b.getAttribute('aria-disabled') !== 'true') ot(b.dataset.ot); });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'pin') { const r = t.value.replace(/\D/g, '').slice(0, 6); t.value = r.length > 3 ? `${r.slice(0, 3)} ${r.slice(3)}` : r; }
    if (t.matches('.editor textarea')) { // matn o'zgarsa bo'yash va qator raqamlari yangilanadi
      const ed = t.closest('.editor');
      $('pre', ed).innerHTML = K.qatorlar(t.value);
      $('.editor__gutter', ed).innerHTML = K.raqamlar(t.value);
    }
    const kerak = $(`[data-kerak="${t.id}"]`);
    if (kerak && !K.uzildi) kerak.disabled = t.id === 'pin' ? t.value.length < 7 : !t.value.trim();
  });

  /* Tab ro'yxati: chap va o'ng strelka */
  $('[role=tablist]')?.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation();
    const t = [...e.currentTarget.children], i = t.indexOf(document.activeElement);
    ot(t[(i + 1) % t.length].dataset.ot);
  });

  /* Reyting: qatorlar oldingi joyidan yangi joyiga 300ms da suriladi */
  const kam = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const qator = ekran.id === 'reyting' && !kam ? [...document.querySelectorAll('.board__row[data-oldin]')] : [];
  if (qator.length) {
    const y = qator.map(r => r.offsetTop);
    qator.forEach((r, i) => { r.style.transform = `translateY(${y[+r.dataset.oldin] - y[i]}px)`; });
    setTimeout(() => qator.forEach(r => { r.classList.add('is-moving'); r.style.transform = ''; }), 700);
  }

  /* Sinov natijasi yoki klaviatura ochiq holatda kerakli joy ko'rinib turadi */
  const joy = () => { $('#sinov')?.scrollIntoView({ block: 'end' }); if ($('.kbd') && getComputedStyle($('.kbd')).display !== 'none') $('#muharrir').scrollIntoView({ block: 'start' }); };
  joy();
  document.fonts?.ready.then(joy);
})(window.KO);
