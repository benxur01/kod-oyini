// Galereya: tanlov location.hash da turadi: #ekran/holat/kenglik
(function (K) {
  const $ = id => document.getElementById(id);
  const esc = K.esc, R = window.EKRANLAR;
  const BOY = { 360: 740, 768: 1024, 1280: 800, 1920: 1080 };
  const barchasi = R.flatMap(e => e.holatlar.map(h => [e.id, h.id]));
  let hozir = null, yuklangan = '', kutish = false; // kutish: iframe biz so'ragan ekranni hali ochmagan

  const oqi = () => {
    const [s, h, w] = location.hash.slice(1).split('/');
    const e = R.find(x => x.id === s) || R[0], x = e.holatlar.find(y => y.id === h) || e.holatlar[0];
    return { e, x, w: BOY[w] ? +w : e.kenglik };
  };
  const yoz = (s, h, w) => { location.hash = `${s}/${h}/${w}`; };

  function joyla() {
    const { e, w } = hozir, b = e.yuza === 'proyektor' && w >= 1280 ? w * 9 / 16 : BOY[w], s = $('sahna'), P = 20;
    const k = Math.min(1, (s.clientWidth - P * 2) / w, (s.clientHeight - P * 2) / b), f = $('oyna');
    f.style.width = w + 'px';
    f.style.height = b + 'px';
    f.style.transform = `translate(${Math.max(P, (s.clientWidth - w * k) / 2)}px, ${P}px) scale(${k})`;
    $('malumot').textContent = `${w} x ${b}, ${Math.round(k * 100)}%`;
  }

  function chiz() {
    hozir = oqi();
    const { e, x, w } = hozir;
    $('royxat').innerHTML = [...new Set(R.map(r => r.guruh))].map(g => `<section><h2>${g}</h2>${R.filter(r => r.guruh === g).map(r => `<button type="button" class="g__item" data-s="${r.id}" ${r === e ? 'aria-current="true"' : ''}><span>${esc(r.nom)}</span><small>${r.holatlar.length}</small></button>`).join('')}</section>`).join('');
    $('holatlar').innerHTML = e.holatlar.map(h => `<button type="button" role="tab" class="g__tab" data-h="${h.id}" aria-selected="${h === x}">${esc(h.nom)}</button>`).join('');
    const url = `ekran.html?s=${e.id}&h=${x.id}`;
    $('kengliklar').innerHTML = Object.keys(BOY).map(b => `<button type="button" class="g__tab" data-w="${b}" aria-pressed="${+b === w}">${b}</button>`).join('') + `<button type="button" class="g__tab" data-qayta aria-label="Ekranni qayta yuklash">${K.ik('refresh')}</button><a href="${url}" target="_blank" rel="noopener">Alohida ochish</a>`;
    joyla();
    if (yuklangan !== url) { yuklangan = url; kutish = true; $('oyna').src = url; }
    document.querySelector('.g__item[aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function yur(d) {
    const i = barchasi.findIndex(([s, h]) => s === hozir.e.id && h === hozir.x.id);
    const [s, h] = barchasi[(i + d + barchasi.length) % barchasi.length];
    yoz(s, h, s === hozir.e.id ? hozir.w : R.find(r => r.id === s).kenglik);
  }

  document.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    const { e, x, w } = hozir, d = b.dataset;
    if (d.s) { const r = R.find(y => y.id === d.s); yoz(r.id, r.holatlar[0].id, r.kenglik); }
    else if (d.h) yoz(e.id, d.h, w);
    else if (d.w) yoz(e.id, x.id, d.w);
    else if ('qayta' in d) $('oyna').src = yuklangan;
  });
  document.addEventListener('keydown', ev => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'ArrowRight') { ev.preventDefault(); yur(1); }
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); yur(-1); }
  });
  // iframe ichida tugma bosilib boshqa ekranga o'tilsa, galereya ham o'sha ekranni ko'rsatadi
  addEventListener('message', ev => {
    const m = ev.data;
    if (ev.source !== $('oyna').contentWindow || !m || !m.kodOyini) return;
    if (m.s === hozir.e.id && m.h === hozir.x.id) { kutish = false; return; }
    if (kutish) return;
    const r = R.find(y => y.id === m.s);
    if (!r) return;
    yuklangan = `ekran.html?s=${m.s}&h=${m.h}`;
    yoz(m.s, m.h, m.s === hozir.e.id ? hozir.w : r.kenglik);
  });
  addEventListener('hashchange', chiz);
  addEventListener('resize', joyla);
  chiz();
})(window.KO);
