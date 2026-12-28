import { BUILD } from '../core/config.js';
import * as THREE from 'three';
import { FOODS } from '../data/foods.js';
import { PANS } from '../data/pans.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { LANGS, STR, t, nm, getLang } from './i18n.js';
import { createThumbs, panSvg } from './thumbs.js';
// Tudo que é DOM: placar em texto, textos flutuantes, comanda, dicas, abertura, caderno e recibo.
const el = (cls, html = '', tagName = 'div') => { const e = document.createElement(tagName); e.className = cls; e.innerHTML = html; return e; };
// ícones de linha dos atalhos laterais
const icon = d => `<i><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg></i>`;
const ICONS = {
  e_sink: icon('<path d="M3 14h18l-1.3 4.6a3 3 0 0 1-2.9 2.4H7.2a3 3 0 0 1-2.9-2.4z"/><path d="M8 14V7a3.5 3.5 0 0 1 7 0v1"/><path d="M15 10.500v1"/>'),
  e_fridge: icon('<rect x="6" y="2.5" width="12" height="19" rx="2.2"/><path d="M6 10h12M9 5.5v2M9 13v4"/>'),
  e_board: icon('<rect x="4" y="7" width="12" height="13.500" rx="2"/><path d="M8.500 7V3.500h3V7M20 3v9.500l-1.500 1V21"/><path d="M20 3c-2 2-2.500 6-1.500 9.500"/>'),
  e_plate: icon('<path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 10V8.200"/><circle cx="12" cy="7" r="1.200"/><path d="M6 20h12"/>'),
  e_stove: icon('<path d="M12 3c1 3.5 5 5.2 5 10a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500.2 1.5.9 2.3 1.8 2.6C10.400 8.500 11 5.500 12 3z"/>')
};
const pulse = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
export function createUI(app, root) {
  const v = new THREE.Vector3(), save = app.save, thumbs = createThumbs(app);
  root.innerHTML = '';
  const hud = el('hud', '<div><div class="score">0</div><div class="lives"></div><div class="order"><span></span><span class="bar"><i></i></span></div></div><div class="combo"><b></b><span class="bar"><i></i></span></div>');
  const $ = s => hud.querySelector(s), score = $('.score'), lives = $('.lives'), order = $('.order'), otext = $('.order span'), obar = $('.order .bar i'), combo = $('.combo'), ctext = $('.combo b'), cbar = $('.combo .bar i');
  const edges = [['l', 0], ['r', 0], ['l far', 1], ['r far', 1]].map(([c, f], k) => ({ e: el('edge ' + c, '', 'button'), side: k % 2, far: f, to: '' })), ghost = el('ghost'), tip = el('tip'), gauge = el('gauge', '<span></span>'), slip = el('slip', '<small></small><b></b><em></em>'), toast = el('toast', '<small></small><b></b><p></p>'), ripple = el('ripple');
  edges.forEach(o => { o.e.type = 'button'; o.e.addEventListener('click', () => { app.play('knob', { gain: 0.4 }); if (o.to) app.goto(o.to); o.e.blur(); }); });
  tip.setAttribute('role', 'status'); toast.setAttribute('role', 'status');
  const floats = Array.from({ length: 10 }, () => el('float', '<span></span>'));
  root.append(...edges.map(o => o.e), ...floats, gauge, ghost, tip, ripple, hud, slip, toast);
  let fi = 0, g = null, gt = 0, slipT = 0, toastT = 0, gaugeT = 0, queue = [], book = null, tab = 'options', receipt = null, title = null, lastDraw = 0, floatAt = { t: -999, n: 0 };
  const toScreen = p => { v.copy(p).project(app.ctx.camera); return [(v.x + 1) / 2 * root.clientWidth, (1 - v.y) / 2 * root.clientHeight]; };
  const xy = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
  const clampX = x => Math.max(74, Math.min(root.clientWidth - 74, x)), clampY = y => Math.max(120, Math.min(root.clientHeight - 60, y));

  const ui = {
    root,
    play(on) { root.classList.toggle('play', on); },
    score(n) { score.textContent = n.toLocaleString(getLang() === 'en' ? 'en' : 'pt-BR'); if (n) pulse(score, 'bump'); },
    lives(n) { lives.innerHTML = n || app.rules?.running ? [0, 1, 2].map(i => `<i class="${i < n ? '' : 'lost'}"></i>`).join('') : ''; lives.hidden = save.data.mode === 'free'; },
    combo(n) { combo.classList.toggle('on', n > 1); ctext.textContent = 'x' + n; if (n > 1) pulse(combo, 'bump'); },
    comboTime(f) { cbar.style.transform = `scaleX(${Math.max(0, f).toFixed(3)})`; },
    order(o, text) { order.classList.toggle('on', !!o); order.classList.remove('hurry'); if (o) otext.textContent = text + (o.need > 1 ? ` (${o.got}/${o.need})` : ''); },
    orderTime(f, hurry) { obar.style.transform = `scaleX(${Math.max(0, f).toFixed(3)})`; order.classList.toggle('hurry', hurry); },
    float(text, pos, cls = '') {
      const e = floats[fi = (fi + 1) % floats.length], [x, y] = pos ? toScreen(pos) : [root.clientWidth / 2, root.clientHeight * 0.4];
      // vários avisos no mesmo instante se empilham em vez de se sobrepor
      const now = performance.now(), stack = now - floatAt.t < 550 ? floatAt.n + 1 : 0; floatAt = { t: now, n: stack };
      e.firstChild.textContent = text; e.className = 'float ' + cls; const hw = e.offsetWidth / 2 + 12, W = root.clientWidth, top = slipT > 0 ? slip.offsetTop + slip.offsetHeight + 20 : 120;
      xy(e, Math.max(hw, Math.min(W - hw, x)), Math.max(top + stack * 30, Math.min(root.clientHeight - 60, y) - stack * 30)); pulse(e, 'go');
    },
    gauge(text, pos, cls = '') { gauge.classList.toggle('on', !!text); if (!text) return; gauge.firstChild.textContent = text; gauge.firstChild.className = cls; const [x, y] = toScreen(pos); xy(gauge, clampX(x), clampY(y - 46)); gaugeT = 1.1; },
    slip(o) { slip.children[0].textContent = o.title; slip.children[1].textContent = o.text; slip.children[2].textContent = o.note || ''; slip.classList.add('on'); root.classList.add('slipped'); slipT = 3.4; },
    toast(o) { queue.push(o); },
    touch(x, y) { ripple.style.translate = `${x}px ${y}px`; ripple.style.animation = 'none'; void ripple.offsetWidth; ripple.style.animation = 'rip .35s ease-out'; },
    ghost(o) { g = o; gt = 0; tip.classList.toggle('on', !!o); tip.classList.toggle('high', !!o?.high); if (o) tip.textContent = o.text; if (!o?.path) ghost.style.opacity = 0; },
    edges(call) { // vizinha imediata em cima, a seguinte embaixo; call = área que o tutorial pede
      const all = ['sink', 'board', 'stove', 'plate', 'fridge'], at = all.indexOf(app.view); if (call !== undefined) ui.call = call || '';
      for (const o of edges) { const to = all[at + (o.side ? 1 : -1) * (o.far + 1)] || '', k = 'e_' + to, e = o.e; e.classList.toggle('on', !!to); if (to && (o.to !== to || e.textContent !== t(k))) { e.innerHTML = `${ICONS[k]}<span>${t(k)}</span>`; e.setAttribute('aria-label', t(k)); } o.to = to; e.tabIndex = to ? 0 : -1; e.classList.toggle('call', !!to && ui.call === to); }
    },
    get modal() { return !!(book || receipt || title); },
    update(dt) {
      if (slipT > 0 && (slipT -= dt) <= 0) { slip.classList.remove('on'); root.classList.remove('slipped'); }
      if (gaugeT > 0 && (gaugeT -= dt) <= 0) gauge.classList.remove('on');
      if (toastT > 0) { if ((toastT -= dt) <= 0.35) { toast.classList.remove('on'); root.classList.remove('toasted'); } }
      else if (queue.length && slipT <= 0) { const o = queue.shift(); toast.children[0].textContent = o.kicker || ''; toast.children[1].textContent = o.title; toast.children[2].textContent = o.text || ''; toast.classList.add('on'); root.classList.add('toasted'); toastT = o.time || (o.text ? 3.6 : 2); }
      if (g?.path) {
        gt = (gt + dt / (g.mode === 'flick' ? 1.5 : g.mode === 'rub' ? 1 : 2)) % 1;
        let u, op;
        if (g.mode === 'rub') { u = 0.5 - 0.5 * Math.cos(gt * Math.PI * 2); op = 1; }
        else if (g.mode === 'flick') { u = gt < 0.35 ? 0 : Math.min(1, Math.pow((gt - 0.35) / 0.2, 2)); op = gt < 0.12 ? gt / 0.12 : gt > 0.65 ? 1 - (gt - 0.65) / 0.35 : 1; }
        else if (g.mode === 'tap') { u = 0; op = 0.5 + 0.5 * Math.cos(gt * Math.PI * 4); }
        else { const q = Math.min(1, Math.max(0, (gt - 0.12) / 0.62)); u = q * q * (3 - 2 * q); op = gt < 0.12 ? gt / 0.12 : gt > 0.8 ? 1 - (gt - 0.8) / 0.2 : 1; }
        const [a, b] = g.path; v.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
        const [x, y] = toScreen(v); xy(ghost, x, y); ghost.style.opacity = op.toFixed(2);
      }
      if (book && tab === 'pantry' && performance.now() - lastDraw > 40) {          // uma miniatura por vez
        const n = book.querySelector('.th[data-id]'); if (n) { const url = thumbs.make(n.dataset.id); if (url) { const im = new Image(); im.className = 'th'; im.alt = ''; im.src = url; n.replaceWith(im); } else { n.classList.add('none'); n.textContent = '?'; n.removeAttribute('data-id'); } } lastDraw = performance.now();
      }
    },

    // ---- abertura ----
    showTitle(onStart) {
      title = el('title'); root.append(title);
      const draw = () => {
        title.innerHTML = `<div><h1 class="wm" aria-label="WILL IT FRY?"><span>WILL</span><span>IT</span><span>FRY?</span></h1></div><div><p class="tag">${t('tag')}</p><p class="start">${t('tap')}</p><div class="langs">${Object.entries(LANGS).map(([k, n]) => `<button data-l="${k}" aria-pressed="${k === getLang()}">${n}</button>`).join('')}</div><p class="by">${t('by')}</p></div>`;
        if (logo) title.querySelector('.wm').replaceWith(logo);
      };
      let logo = null; const im = new Image(); im.className = 'logo'; im.alt = 'WILL IT FRY?'; im.onload = () => { logo = im; if (title) draw(); }; im.src = 'assets/logo.png';
      draw();
      const go = () => { if (!title) return; const e = title; title = null; e.classList.add('out'); setTimeout(() => e.remove(), 650); removeEventListener('keydown', key); onStart(); };
      const key = e => { if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); go(); } };
      addEventListener('keydown', key);
      title.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { app.setLanguage(b.dataset.l); draw(); } else go(); });
    },

    // ---- recibo do turno ----
    showReceipt(s, onAgain) {
      const got = s.unlocked.length ? `<p>${t('unlocked')}: ${s.unlocked.map(nm).join(', ')}</p>` : '';
      receipt = el('receipt', `<div role="dialog" aria-label="${t('over_t')}"><h2>${t('over_t')}</h2><div class="big">${s.score.toLocaleString()}</div>${s.score > s.best && s.score > 0 ? `<div class="rec">${t('record')}</div>` : ''}<dl><dt>${t('orders_n')}</dt><dd>${s.orders}</dd><dt>${t('served_n')}</dt><dd>${s.served}</dd><dt>${t('combo_n')}</dt><dd>x${s.combo}</dd><dt>${t('best')}</dt><dd>${Math.max(s.best, s.score).toLocaleString()}</dd></dl>${got}<p class="again">${t('again')}</p></div>`);
      root.append(receipt); const born = performance.now();
      const close = () => { if (!receipt || performance.now() - born < 700) return; receipt.remove(); receipt = null; removeEventListener('keydown', key); onAgain(); };
      const key = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); } };
      addEventListener('keydown', key); receipt.addEventListener('click', close);
    },

    // ---- caderno ----
    get bookOpen() { return !!book; },
    openBook() { if (book) return; book = el('book'); book.addEventListener('click', onBook); root.append(book); drawBook(); },
    closeBook() { if (!book) return; book.remove(); book = null; app.onBookClosed(); }
  };

  const seg = (act, cur, list) => `<div class="seg">${list.map(([k, n]) => `<button data-a="${act}" data-v="${k}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div>`;
  const achName = id => { const a = ACHIEVEMENTS.find(x => x.id === id); return a ? nm(a) : ''; };
  const pages = {
    options: () => `<h2>${t('options')}</h2><h3>${t('mode')}</h3>${seg('mode', save.data.mode, [['shift', t('shift')], ['free', t('free')]])}<p class="hint">${t(save.data.mode + '_d')}</p>
      <h3>${t('graphics')}</h3>${seg('quality', save.data.quality, ['auto', 'low', 'medium', 'high', 'ultra'].map(q => [q, t('q_' + q)]))}${save.data.quality === 'auto' ? `<p class="hint">${t('q_now', { q: t('q_' + app.ctx.settings.quality) })}</p>` : ''}
      <h3>${t('language')}</h3>${seg('lang', getLang(), Object.entries(LANGS))}<h3>${t('sound')}</h3>${seg('sound', String(save.data.sound), [['true', t('on')], ['false', t('off')]])}
      <button class="danger" data-a="reset">${t('reset')}</button>`,
    pans: () => `<h2>${t('pans')}</h2><div class="grid">${PANS.map(p => { const ok = app.isUnlocked(p); return ok ? `<button class="card" data-a="pan" data-v="${p.id}" aria-pressed="${save.data.pan === p.id}">${panSvg(p)}<b>${nm(p)}</b>${save.data.pan === p.id ? `<small>${t('using')}</small>` : ''}</button>` : `<div class="card lock">${panSvg(p)}<b>${nm(p)}</b><small>${t('unlock_by', { a: achName(p.unlock) })}</small></div>`; }).join('')}</div>`,
    pantry: () => `<h2>${t('pantry')}</h2><div class="grid">${FOODS.map(f => { const ok = app.isUnlocked(f), n = save.data.fried[f.id], u = thumbs.get(f.id); return `<div class="card ${ok ? '' : 'lock'}">${u ? `<img class="th" alt="" src="${u}">` : `<div class="th" data-id="${f.id}"></div>`}<b>${nm(f)}</b><small>${ok ? (n ? t('fried_n', { n }) : t('never')) : t('unlock_by', { a: achName(f.unlock) })}</small></div>`; }).join('')}</div>`,
    ach: () => `<h2>${t('ach')}</h2><p>${t('best')}: <b>${save.data.stats.bestScore.toLocaleString()}</b></p><ul class="ach">${ACHIEVEMENTS.map(a => { const got = save.data.ach.includes(a.id), un = [...FOODS, ...PANS].filter(x => x.unlock === a.id).map(nm).join(', '); return `<li class="${got ? 'got' : ''}"><i></i><b>${nm(a)}</b><u>${Math.min(a.goal, save.data.stats[a.stat])}/${a.goal}</u><span>${a.desc[getLang()]}${un ? `. <em>${un}</em>` : ''}</span></li>`; }).join('')}</ul>`,
    how: () => `<h2>${t('how')}</h2><dl class="how">${STR[getLang()].how_l.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`,
    credits: () => `<h2>WILL IT FRY?</h2><p><b>BUILD ${BUILD}</b></p><p>${t('made')}<br><b>${t('madeby')}</b></p><p>${t('tech')}</p>`
  };
  function drawBook(keep) {
    const top = keep ? book.querySelector('.page').scrollTop : 0, tl = book.querySelector('.tabs')?.scrollLeft || 0;
    book.innerHTML = `<div class="cover" role="dialog" aria-modal="true" aria-label="${t('book')}"><div class="sheet"><div class="tabs" role="tablist">${Object.keys(pages).map(k => `<button role="tab" data-a="tab" data-v="${k}" aria-selected="${k === tab}">${t(k)}</button>`).join('')}</div><div class="page">${pages[tab]()}</div><button class="back" data-a="close">${t('continue')}</button></div></div>`;
    if (keep || tl) book.querySelector('.cover').style.animation = 'none';
    book.querySelector('.page').scrollTop = top; const ts = book.querySelector('.tabs'); ts.scrollLeft = tl; ts.querySelector('[aria-selected=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function onBook(e) {
    if (e.target === book) { ui.closeBook(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return; const { a, v: val } = b.dataset;
    app.play('page', { gain: 0.5 });
    if (a === 'close') return ui.closeBook();
    if (a === 'tab') { tab = val; return drawBook(); }
    if (a === 'reset') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = t('reset2'); return; } app.resetProgress(); }
    if (a === 'mode') app.setMode(val);
    if (a === 'quality') app.setQualityMode(val);
    if (a === 'lang') app.setLanguage(val);
    if (a === 'sound') app.setSound(val === 'true');
    if (a === 'pan') app.usePan(val);
    drawBook(true);
  }
  return ui;
}
