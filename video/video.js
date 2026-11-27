/* Moteur de motion design déterministe : renderAt(t) dessine l'image exacte au temps t.
   Les scènes déclarent aussi leurs bruitages (sfx) pour que l'audio soit synchronisé à l'image près. */

const C = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const E = {
  lin: t => t,
  outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: t => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutExpo: t => t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2,
  outBack: t => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};
const P = (t, s, d, e = 'outExpo') => E[e](C((t - s) / d));
const L = (a, b, p) => a + (b - a) * p;
const nz = (i, t) => 0.5 + 0.5 * Math.sin(i * 12.9898 + t * 5.3 + Math.sin(i * 4.1 + t * 2.3) * 2.2);

function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
function css(e, o) { Object.assign(e.style, o); return e; }
function abs(e, x, y) { return css(e, { position: 'absolute', left: x + 'px', top: y + 'px' }); }

let FID = 0;
function dirBlur(target) {
  const ns = 'http://www.w3.org/2000/svg';
  const id = 'mb' + (FID++);
  const f = document.createElementNS(ns, 'filter');
  f.setAttribute('id', id); f.setAttribute('x', '-60%'); f.setAttribute('width', '220%');
  f.setAttribute('y', '-60%'); f.setAttribute('height', '220%');
  const g = document.createElementNS(ns, 'feGaussianBlur');
  g.setAttribute('stdDeviation', '0 0');
  f.appendChild(g);
  document.getElementById('fdefs').appendChild(f);
  return {
    set(x, y) {
      if (x < 0.3 && y < 0.3) { target.style.filter = 'none'; return; }
      g.setAttribute('stdDeviation', `${x.toFixed(2)} ${y.toFixed(2)}`);
      target.style.filter = `url(#${id})`;
    },
  };
}

function words(parent, text, lineCls = '', wordCls = '') {
  const line = el('div', 'line ' + lineCls, parent);
  return text.split(' ').map(s => { const w = el('span', 'w ' + wordCls, line); w.textContent = s; return w; });
}
function wIn(ws, t, s, { st = 0.06, d = 0.75, y = 46, b = 18, e = 'outExpo' } = {}) {
  ws.forEach((w, i) => {
    const p = P(t, s + i * st, d, e);
    w.style.opacity = C(p * 1.5);
    w.style.filter = p < 0.995 ? `blur(${((1 - p) * b).toFixed(2)}px)` : 'none';
    w.style.transform = `translateY(${((1 - p) * y).toFixed(2)}px)`;
  });
}
function popIn(e, t, s, { d = 0.6, from = 0.6, b = 14 } = {}) {
  const p = P(t, s, d, 'outBack'), q = P(t, s, d * 0.7, 'outCubic');
  e.style.opacity = C(q * 1.3);
  e.style.transform = `scale(${L(from, 1, p).toFixed(4)})`;
  e.style.filter = q < 0.995 ? `blur(${((1 - q) * b).toFixed(2)}px)` : 'none';
}
function slam(e, f, t, s, d, dx, dy = 0) {
  const p = P(t, s, d), p2 = P(t + 1 / 30, s, d);
  e.style.opacity = t < s ? 0 : 1;
  e.style.transform = `translate(${((1 - p) * dx).toFixed(1)}px,${((1 - p) * dy).toFixed(1)}px)`;
  f.set(Math.min(Math.abs((p2 - p) * dx) * 0.55, 90), Math.min(Math.abs((p2 - p) * dy) * 0.55, 90));
}
function typeText(e, full, t, s, d) {
  const n = Math.floor(full.length * C((t - s) / d));
  e.textContent = full.slice(0, n);
}
function typingTicks(s, d, len, gain = 0.5) {
  const out = []; const step = d / len;
  for (let i = 0; i < len; i += 2) out.push([s + i * step, 'tick', gain]);
  return out;
}

/* ---------- composants réutilisables ---------- */
function stepRows(parent, labels) {
  return labels.map((lab, i) => {
    const r = el('div', 'row', parent);
    if (i === labels.length - 1) r.style.borderBottom = 'none';
    el('div', 'num', r, String(i + 1));
    el('div', 'rtxt', r, lab);
    const tg = el('div', 'tog', r); const k = el('div', 'knob', tg);
    return { r, tg, k };
  });
}
function setToggle(row, p) {
  row.k.style.left = L(7, 63, p) + 'px';
  const c1 = [217, 222, 236], c2 = [47, 75, 255];
  row.tg.style.background = `rgb(${c1.map((v, j) => Math.round(L(v, c2[j], p))).join(',')})`;
  row.tg.style.boxShadow = p > 0.5 ? `0 0 ${30 * p}px rgba(47,75,255,${0.45 * p})` : 'none';
}

function pillScene(label, bg = 'dark') {
  return {
    bg, dur: 2.6,
    sfx: [[0.0, 'whoosh', 0.7], [0.12, 'impact', 0.9]],
    build(root) {
      const S = { bars: [] };
      const wrap = abs(el('div', '', root), 0, 0); css(wrap, { width: '1920px', height: '1080px' });
      for (let i = 0; i < 64; i++) {
        const b = el('div', 'bar', wrap);
        const side = i < 32 ? -1 : 1, k = i % 32;
        const x = 960 + side * (380 + k * 22);
        css(b, { left: x + 'px' });
        S.bars.push({ b, k, side });
      }
      S.sph = el('div', 'sphere', root); css(S.sph, { width: '120px', height: '120px', left: '250px', top: '170px' });
      S.cube = el('div', 'cube', root); css(S.cube, { width: '74px', height: '74px', left: '1600px', top: '210px' });
      S.pill = el('div', 'pill', root, label); css(S.pill, { position: 'relative' });
      return S;
    },
    update(S, t) {
      popIn(S.pill, t, 0.08, { d: 0.7, from: 0.55 });
      const env = P(t, 0.1, 0.9);
      S.bars.forEach(({ b, k, side }, i) => {
        const fall = Math.pow(1 - k / 32, 1.4);
        const h = (14 + 150 * nz(i, t) * fall) * env;
        css(b, { height: h + 'px', top: (540 - h / 2) + 'px', opacity: (0.25 + 0.75 * fall) * env });
      });
      S.sph.style.transform = `translate(${Math.sin(t * 1.3) * 18}px,${Math.cos(t * 1.1) * 14 + (1 - P(t, 0, 1)) * 80}px)`;
      S.sph.style.opacity = P(t, 0.1, 0.6);
      S.cube.style.transform = `translate(${Math.cos(t) * 12}px,${Math.sin(t * 1.4) * 16 - (1 - P(t, 0.15, 1)) * 80}px) rotate(${12 + t * 14}deg)`;
      S.cube.style.opacity = P(t, 0.15, 0.6);
    },
  };
}

/* ---------- les scènes ---------- */
const SCENES = [
  // 1. HOOK
  {
    bg: 'dark', dur: 3.2, enter: 0.12,
    sfx: [[0.0, 'impact', 1.0], [0.9, 'whoosh', 0.6]],
    build(root) {
      const S = {};
      S.glow = abs(el('div', 'blob', root), 560, 260);
      css(S.glow, { width: '800px', height: '500px', background: 'rgba(60,90,255,.35)' });
      S.l1 = words(root, 'Cette vidéo', 'h1');
      S.l2 = words(root, 'n’a été animée par personne.', 'h2', 'grad');
      S.l2[0].parentNode.style.marginTop = '18px';
      return S;
    },
    update(S, t) {
      wIn(S.l1, t, 0.0, { st: 0.1, d: 0.8, y: 60, b: 22 });
      wIn(S.l2, t, 0.85, { st: 0.09 });
      S.glow.style.opacity = 0.6 + 0.4 * Math.sin(t * 2);
    },
  },
  // 2. Sans outils
  {
    bg: 'dark', dur: 3.4,
    sfx: [[0.0, 'whoosh', 0.5], [0.55, 'pop', 0.6], [0.73, 'pop', 0.6], [0.91, 'pop', 0.6], [1.45, 'strike', 0.7], [1.8, 'strike', 0.7], [2.15, 'strike', 0.7]],
    build(root) {
      const S = {};
      S.card = el('div', 'glass', root); css(S.card, { width: '620px', height: '360px', position: 'relative', marginBottom: '70px' });
      S.sph = el('div', 'sphere', S.card); css(S.sph, { width: '130px', height: '130px', left: '245px', top: '115px' });
      S.cube = el('div', 'cube', S.card); css(S.cube, { width: '90px', height: '90px', left: '265px', top: '135px' });
      const row = el('div', '', root); css(row, { display: 'flex', gap: '28px' });
      S.chips = ['After Effects', 'Monteur', 'Caméra'].map(txt => {
        const c = el('div', 'chip', row); css(c, { position: 'relative', fontSize: '46px', padding: '22px 40px' });
        el('span', 'dot', c); const s = el('span', '', c, txt);
        const k = el('div', '', c); css(k, { position: 'absolute', left: '30px', right: '30px', top: '50%', height: '5px', background: '#fff', borderRadius: '3px', transformOrigin: '0 50%' });
        return { c, k, s };
      });
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 0.9);
      S.card.style.transform = `perspective(1400px) translateY(${(1 - p) * 80}px) rotateX(${(1 - p) * 25 + 4}deg) rotateY(${Math.sin(t) * 6}deg)`;
      const a = t * 2.2;
      S.sph.style.transform = `translate(${Math.cos(a) * 170}px,${Math.sin(a) * 50}px) scale(${0.85 + 0.2 * Math.sin(a)})`;
      S.sph.style.zIndex = Math.sin(a) > 0 ? 2 : 0;
      S.cube.style.transform = `rotate(${t * 40}deg)`; S.cube.style.zIndex = 1;
      S.chips.forEach((ch, i) => {
        popIn(ch.c, t, 0.5 + i * 0.18, { d: 0.6 });
        const sp = P(t, 1.45 + i * 0.35, 0.35, 'outCubic');
        ch.k.style.transform = `translateY(-50%) scaleX(${sp})`;
        ch.c.style.opacity = C(P(t, 0.5 + i * 0.18, 0.4)) * (1 - 0.55 * sp);
      });
    },
  },
  // 3. Le prompt
  {
    bg: 'blue', dur: 4.0,
    sfx: [[0.0, 'whoosh', 0.6], ...typingTicks(0.45, 1.5, 40, 0.35), [2.05, 'send', 0.8], [2.85, 'pop', 0.7]],
    build(root) {
      const S = {};
      S.panel = el('div', 'glass', root);
      css(S.panel, { width: '1360px', height: '600px', position: 'relative', background: 'linear-gradient(160deg,rgba(255,255,255,.16),rgba(255,255,255,.05))' });
      const hd = abs(el('div', '', S.panel), 48, 40); css(hd, { display: 'flex', gap: '14px', alignItems: 'center' });
      ['#FF6B6B', '#FFC94D', '#5BE08C'].forEach(c => css(el('div', '', hd), { width: '20px', height: '20px', borderRadius: '50%', background: c, opacity: .9 }));
      css(el('div', '', hd, 'Nouvelle conversation'), { marginLeft: '20px', fontSize: '30px', fontWeight: 600, opacity: .7 });
      S.ub = abs(el('div', '', S.panel), 0, 150);
      css(S.ub, { right: '50px', left: 'auto', background: '#fff', color: '#0D1233', fontSize: '52px', fontWeight: 650, padding: '30px 44px', borderRadius: '36px 36px 10px 36px', boxShadow: '0 20px 60px rgba(0,0,40,.3)', minHeight: '124px' });
      S.ut = el('span', '', S.ub); S.uc = el('span', 'caret', S.ub);
      S.ai = abs(el('div', '', S.panel), 50, 340); css(S.ai, { display: 'flex', alignItems: 'center', gap: '28px' });
      const av = el('div', 'sphere', S.ai); css(av, { position: 'relative', width: '90px', height: '90px', flex: 'none' });
      S.ab = el('div', '', S.ai); css(S.ab, { fontSize: '52px', fontWeight: 650, padding: '30px 44px', borderRadius: '36px 36px 36px 10px', background: 'rgba(10,20,90,.55)', border: '1.5px solid rgba(255,255,255,.2)', display: 'flex', gap: '14px', alignItems: 'center', minHeight: '124px' });
      S.dots = [0, 1, 2].map(() => css(el('div', '', S.ab), { width: '18px', height: '18px', borderRadius: '50%', background: '#fff' }));
      S.resp = words(S.ab, 'Avec plaisir. Je m’occupe de tout.', '');
      S.resp[0].parentNode.style.display = 'none';
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 0.9);
      S.panel.style.transform = `perspective(1600px) translateY(${(1 - p) * 90}px) rotateX(${(1 - p) * 14}deg) scale(${0.95 + 0.06 * t / 4})`;
      typeText(S.ut, 'Fais-moi une vidéo ultra pro pour TikTok.', t, 0.45, 1.5);
      S.uc.style.opacity = t < 2.05 ? (Math.floor(t * 3) % 2 ? 1 : 0.15) : 0;
      const sent = P(t, 2.05, 0.4, 'outBack');
      S.ub.style.transform = `scale(${t < 2.05 ? 1 : 0.96 + 0.04 * sent})`;
      S.ub.style.opacity = t < 0.3 ? P(t, 0.15, 0.3) : 1;
      popIn(S.ai, t, 2.25, { d: 0.5, from: 0.8 });
      const showResp = t >= 2.85;
      S.dots.forEach((d, i) => { d.style.display = showResp ? 'none' : 'block'; d.style.transform = `translateY(${Math.sin(t * 10 - i) * 6}px)`; d.style.opacity = 0.5 + 0.5 * Math.sin(t * 10 - i); });
      S.resp[0].parentNode.style.display = showResp ? 'flex' : 'none';
      wIn(S.resp, t, 2.85, { st: 0.06, y: 20, b: 10 });
    },
  },
  // 4. Juste une IA.
  {
    bg: 'dark', dur: 2.6,
    sfx: [[0.0, 'whooshfast', 0.9], [0.14, 'impact', 1.0], [1.05, 'pop', 0.5]],
    build(root) {
      const S = {};
      S.big = el('div', 'h1', root, 'Juste une <span class="grad">IA.</span>');
      css(S.big, { fontSize: '200px' });
      S.f = dirBlur(S.big);
      S.sub = words(root, 'Et 5 réglages précis.', 'h3 mut');
      S.sub[0].parentNode.style.marginTop = '30px';
      return S;
    },
    update(S, t) {
      slam(S.big, S.f, t, 0.02, 0.75, 1300);
      wIn(S.sub, t, 1.0, { st: 0.07 });
    },
  },
  // 5. Voici comment
  {
    bg: 'light', dur: 3.0,
    sfx: [[0.0, 'whoosh', 0.6], [1.1, 'swish', 0.6]],
    build(root) {
      const S = {};
      S.l1 = words(root, 'Voici exactement', 'h2 ink');
      S.l2 = words(root, 'comment elle s’y prend.', 'h2 ink');
      S.l2[0].classList.add('blue'); S.l2[0].style.position = 'relative';
      S.u = el('div', '', S.l2[0]);
      css(S.u, { position: 'absolute', left: 0, right: 0, bottom: '-6px', height: '10px', borderRadius: '6px', background: '#2F4BFF', transformOrigin: '0 50%' });
      return S;
    },
    update(S, t) {
      wIn(S.l1, t, 0.05, { st: 0.08 });
      wIn(S.l2, t, 0.45, { st: 0.08 });
      S.u.style.transform = `scaleX(${P(t, 1.1, 0.6, 'inOutCubic')})`;
    },
  },
  // 6. Les 5 réglages (off)
  {
    bg: 'light', dur: 3.6,
    sfx: [[0.0, 'whoosh', 0.6], [0.35, 'pop', 0.4], [0.47, 'pop', 0.4], [0.59, 'pop', 0.4], [0.71, 'pop', 0.4], [0.83, 'pop', 0.4]],
    build(root) {
      const S = {};
      S.str = abs(el('div', '', root), 0, 0);
      css(S.str, { width: '1920px', height: '1080px', background: 'repeating-linear-gradient(90deg,rgba(255,255,255,.0) 0 40px,rgba(255,255,255,.55) 60px,rgba(200,210,240,.25) 80px)', opacity: .7 });
      S.card = el('div', 'wcard', root); css(S.card, { width: '1040px', padding: '22px 10px', position: 'relative' });
      S.rows = stepRows(S.card, ['Script', 'Design', 'Mouvement', 'Son', 'Format']);
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 1);
      S.card.style.transform = `perspective(1800px) translateY(${(1 - p) * 100}px) rotateY(${-10 + 6 * t / 3.6}deg) rotateX(${(1 - p) * 10}deg)`;
      S.str.style.transform = `translateX(${-t * 30}px)`;
      S.rows.forEach((r, i) => {
        const q = P(t, 0.35 + i * 0.12, 0.7);
        r.r.style.opacity = q; r.r.style.transform = `translateX(${(1 - q) * 60}px)`;
        setToggle(r, 0);
      });
    },
  },
  // 7.
  pillScene('1 · Script'),
  // 8. Script
  {
    bg: 'dark', dur: 4.2,
    sfx: [[0.0, 'whoosh', 0.5], ...typingTicks(0.4, 0.7, 20, 0.3), ...typingTicks(1.5, 0.8, 28, 0.3), ...typingTicks(2.6, 0.7, 20, 0.3)],
    build(root) {
      const S = {};
      S.card = el('div', 'glass', root);
      css(S.card, { width: '1280px', padding: '56px 70px 70px', position: 'relative', boxShadow: '0 0 0 1.5px rgba(120,150,255,.25),0 0 120px rgba(60,90,255,.35),0 40px 120px rgba(0,0,30,.6)' });
      css(el('div', '', S.card, 'Script'), { fontSize: '36px', fontWeight: 700, opacity: .6, marginBottom: '26px' });
      S.lines = ['Une idée par phrase.', 'Une accroche en 3 secondes.', 'Une promesse tenue.'].map(txt => {
        const r = el('div', '', S.card); css(r, { fontSize: '68px', fontWeight: 700, letterSpacing: '-.02em', margin: '14px 0', display: 'flex', alignItems: 'center', gap: '26px', minHeight: '86px' });
        const d = el('div', '', r); css(d, { width: '16px', height: '16px', borderRadius: '50%', background: '#6F86FF', flex: 'none' });
        const tx = el('span', '', r); const c = el('span', 'caret', r);
        return { r, tx, c, txt, d };
      });
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 0.9);
      S.card.style.transform = `perspective(1600px) translateY(${(1 - p) * 80}px) rotateX(${(1 - p) * 16}deg) scale(${0.97 + 0.04 * t / 4.2})`;
      const st = [0.4, 1.5, 2.6], du = [0.7, 0.8, 0.7];
      S.lines.forEach((l, i) => {
        typeText(l.tx, l.txt, t, st[i], du[i]);
        const active = t >= st[i] && (i === 2 || t < st[i + 1]);
        l.c.style.opacity = active ? (Math.floor(t * 3) % 2 ? 1 : 0.2) : 0;
        l.d.style.opacity = t >= st[i] ? 1 : 0;
      });
    },
  },
  // 9. Courbe d'attention
  {
    bg: 'light', dur: 3.8,
    sfx: [[0.0, 'whoosh', 0.5], [0.4, 'swishlong', 0.5], [1.5, 'swishlong', 0.6], [2.5, 'pop', 0.6], [2.7, 'pop', 0.6]],
    build(root) {
      const S = {};
      S.card = el('div', 'wcard', root); css(S.card, { width: '1300px', height: '660px', position: 'relative' });
      abs(el('div', '', S.card, 'Attention'), 70, 50).style.cssText += 'font-size:48px;font-weight:800;color:#0D1233;letter-spacing:-.02em';
      S.card.insertAdjacentHTML('beforeend', `
        <svg width="1120" height="420" style="position:absolute;left:90px;top:160px">
          <g stroke="#E3E7F2" stroke-width="2">
            <line x1="0" y1="0" x2="1120" y2="0"/><line x1="0" y1="140" x2="1120" y2="140"/>
            <line x1="0" y1="280" x2="1120" y2="280"/><line x1="0" y1="420" x2="1120" y2="420"/></g>
          <path id="pa" d="M0,30 C160,50 260,330 1100,390" fill="none" stroke="#A8B0C8" stroke-width="8" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
          <path id="pb" d="M0,30 C320,10 620,90 1100,80" fill="none" stroke="#2F4BFF" stroke-width="10" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
          <circle id="ca" cx="1100" cy="390" r="16" fill="#A8B0C8"/><circle id="cb" cx="1100" cy="80" r="18" fill="#2F4BFF"/>
        </svg>`);
      S.pa = S.card.querySelector('#pa'); S.pb = S.card.querySelector('#pb');
      S.ca = S.card.querySelector('#ca'); S.cb = S.card.querySelector('#cb');
      S.la = abs(el('div', 'chip l', S.card, 'Sans accroche'), 820, 455); css(S.la, { fontSize: '34px', color: '#7A83A6' });
      S.lb = abs(el('div', 'chip l', S.card, 'Avec accroche'), 830, 130); css(S.lb, { fontSize: '34px', background: '#2F4BFF', color: '#fff', border: 'none' });
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 0.9);
      S.card.style.transform = `perspective(1800px) translateY(${(1 - p) * 90}px) rotateX(${(1 - p) * 12}deg)`;
      S.pa.setAttribute('stroke-dashoffset', 1 - P(t, 0.4, 1.0, 'inOutCubic'));
      S.pb.setAttribute('stroke-dashoffset', 1 - P(t, 1.5, 1.0, 'inOutCubic'));
      S.ca.style.opacity = P(t, 1.35, 0.2); S.cb.style.opacity = P(t, 2.45, 0.2);
      popIn(S.la, t, 2.5, { d: 0.5 }); popIn(S.lb, t, 2.7, { d: 0.5 });
    },
  },
  // 10.
  pillScene('2 · Design', 'blue'),
  // 11. Palette
  {
    bg: 'light', dur: 3.4,
    sfx: [[0.0, 'whoosh', 0.5], [0.3, 'pop', 0.6], [0.48, 'pop', 0.6], [0.66, 'pop', 0.6], [1.0, 'swish', 0.6]],
    build(root) {
      const S = {};
      const row = el('div', '', root); css(row, { display: 'flex', alignItems: 'center', gap: '150px' });
      const sw = el('div', '', row); css(sw, { display: 'flex', gap: '44px' });
      S.sw = [['#2F4BFF', 'Bleu'], ['#FFFFFF', 'Blanc'], ['#070B22', 'Nuit']].map(([c, n]) => {
        const w = el('div', '', sw); css(w, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '22px' });
        css(el('div', '', w), { width: '190px', height: '190px', borderRadius: '50%', background: c, border: '2px solid rgba(13,18,51,.08)', boxShadow: '0 24px 60px rgba(40,60,140,.22)' });
        css(el('div', '', w, n), { fontSize: '36px', fontWeight: 700, color: '#0D1233' });
        css(el('div', '', w, c), { fontSize: '26px', fontWeight: 500, color: '#8A93B8', fontFamily: 'JetBrains Mono' });
        return w;
      });
      S.spec = el('div', 'wcard', row); css(S.spec, { width: '520px', height: '420px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' });
      css(el('div', '', S.spec, 'Aa'), { fontSize: '230px', fontWeight: 800, color: '#0D1233', letterSpacing: '-.05em', lineHeight: 1 });
      css(el('div', '', S.spec, 'Inter Display'), { fontSize: '36px', fontWeight: 600, color: '#8A93B8', marginTop: '14px' });
      return S;
    },
    update(S, t) {
      S.sw.forEach((w, i) => popIn(w, t, 0.3 + i * 0.18, { d: 0.7, from: 0.4 }));
      const q = P(t, 1.0, 0.9);
      S.spec.style.opacity = q;
      S.spec.style.transform = `perspective(1400px) translateX(${(1 - q) * 120}px) rotateY(${(1 - q) * -30 - 6 + Math.sin(t) * 3}deg)`;
    },
  },
  // 12. Deux couleurs
  {
    bg: 'light', dur: 3.0,
    sfx: [[0.05, 'pop', 0.6], [0.65, 'pop', 0.6], [1.25, 'impact', 0.6]],
    build(root) {
      const S = {};
      S.a = words(root, 'Deux couleurs.', 'h2 ink');
      S.b = words(root, 'Une police.', 'h2 ink');
      S.c = words(root, 'Zéro bruit.', 'h2 blue');
      return S;
    },
    update(S, t) {
      wIn(S.a, t, 0.05); wIn(S.b, t, 0.65); wIn(S.c, t, 1.25, { b: 26, y: 70 });
    },
  },
  // 13.
  pillScene('3 · Mouvement'),
  // 14. Easing
  {
    bg: 'light', dur: 4.2,
    sfx: [[0.0, 'whoosh', 0.5], [0.7, 'swishlong', 0.9], [0.85, 'tick', 0.6], [1.5, 'tick', 0.6], [2.2, 'tick', 0.6], [2.4, 'impact', 0.45]],
    build(root) {
      const S = {};
      S.card = el('div', 'wcard', root); css(S.card, { width: '1400px', height: '560px', position: 'relative' });
      css(abs(el('div', '', S.card, 'Easing'), 70, 50), { fontSize: '40px', fontWeight: 800, color: '#0D1233' });
      S.card.insertAdjacentHTML('beforeend', `
        <svg width="260" height="150" style="position:absolute;right:70px;top:46px">
          <rect x="0" y="0" width="260" height="150" rx="20" fill="#F1F3FA"/>
          <path id="ez" d="M20,130 C120,130 140,20 240,20" fill="none" stroke="#2F4BFF" stroke-width="7" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
        </svg>`);
      S.ez = S.card.querySelector('#ez');
      const track = abs(el('div', '', S.card), 120, 290); css(track, { width: '1160px', height: '8px', borderRadius: '4px', background: '#E2E6F2' });
      for (let i = 0; i <= 10; i++) css(abs(el('div', '', track), i * 116 - 2, -12), { width: '4px', height: '32px', background: '#D2D7E6', borderRadius: '2px' });
      S.ghosts = [];
      for (let g = 0; g < 7; g++) { const d = abs(el('div', '', track), 0, -34); css(d, { width: '76px', height: '76px', borderRadius: '50%', background: '#2F4BFF', opacity: .12 }); S.ghosts.push(d); }
      S.dot = abs(el('div', '', track), 0, -34);
      css(S.dot, { width: '76px', height: '76px', borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%,#9FB0FF,#2F4BFF 60%)', boxShadow: '0 10px 40px rgba(47,75,255,.55)' });
      S.chips = ['Lent', 'Rapide', 'Lent'].map((tx, i) => {
        const c = abs(el('div', 'chip l', S.card, tx), [120, 580, 1060][i], 400); css(c, { fontSize: '40px' }); return c;
      });
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 0.9);
      S.card.style.transform = `perspective(1800px) translateY(${(1 - p) * 90}px) rotateX(${(1 - p) * 12}deg)`;
      S.ez.setAttribute('stroke-dashoffset', 1 - P(t, 0.5, 1.1, 'inOutCubic'));
      const pos = tt => 1084 * E.inOutCubic(C((tt - 0.7) / 1.7));
      S.dot.style.transform = `translateX(${pos(t)}px)`;
      S.ghosts.forEach((g, i) => { g.style.transform = `translateX(${pos(t - (i + 1) * 0.05)}px)`; g.style.opacity = t > 0.7 && t < 2.6 ? 0.14 - i * 0.015 : 0; });
      const x = pos(t) / 1084;
      S.chips.forEach((c, i) => {
        popIn(c, t, 0.25 + i * 0.1, { d: 0.5 });
        const on = (i === 0 && t >= 0.85 && x < 0.3) || (i === 1 && x >= 0.3 && x < 0.75) || (i === 2 && x >= 0.75);
        c.style.background = on ? '#2F4BFF' : '#fff'; c.style.color = on ? '#fff' : '#0D1233';
        c.style.boxShadow = on ? '0 10px 40px rgba(47,75,255,.45)' : '0 10px 30px rgba(40,60,140,.12)';
      });
    },
  },
  // 15. Rien n'apparaît
  {
    bg: 'dark', dur: 3.4,
    sfx: [[1.25, 'whooshfast', 0.9], [1.38, 'impact', 1.0]],
    build(root) {
      const S = {};
      S.a = el('div', 'h2', root, 'Rien n’apparaît.'); css(S.a, { position: 'absolute', color: '#59618A' });
      S.b = el('div', 'h1', root, 'Tout <span class="grad">arrive.</span>'); css(S.b, { position: 'absolute', fontSize: '190px' });
      S.f = dirBlur(S.b);
      return S;
    },
    update(S, t) {
      S.a.style.opacity = C((t - 0.1) / 0.3) * (1 - C((t - 1.05) / 0.2));
      const p = P(t, 1.3, 0.8), p2 = P(t + 1 / 30, 1.3, 0.8);
      S.b.style.opacity = t < 1.3 ? 0 : 1;
      S.b.style.transform = `scale(${L(2.6, 1, p)})`;
      S.f.set(Math.min(Math.abs(p2 - p) * 300, 40), Math.min(Math.abs(p2 - p) * 300, 40));
    },
  },
  // 16.
  pillScene('4 · Son', 'blue'),
  // 17. Forme d'onde
  {
    bg: 'dark', dur: 4.2,
    sfx: [[0.0, 'whoosh', 0.4], [0.4 + 3.2 * 0.2, 'whoosh', 0.9], [0.4 + 3.2 * 0.5, 'click', 1.0], [0.4 + 3.2 * 0.8, 'impact', 1.0]],
    build(root) {
      const S = {};
      S.card = el('div', 'glass', root);
      css(S.card, { width: '1440px', height: '460px', position: 'relative', background: 'linear-gradient(160deg,rgba(15,20,55,.95),rgba(8,12,35,.95))', boxShadow: '0 0 0 1.5px rgba(120,150,255,.25),0 0 140px rgba(60,90,255,.35)' });
      S.bars = [];
      for (let i = 0; i < 124; i++) {
        const b = el('div', '', S.card); css(b, { position: 'absolute', left: (100 + i * 10) + 'px', width: '5px', borderRadius: '3px' });
        S.bars.push(b);
      }
      S.ph = abs(el('div', '', S.card), 100, 60); css(S.ph, { width: '4px', height: '340px', background: '#fff', borderRadius: '2px', boxShadow: '0 0 20px #8FA2FF' });
      S.marks = [['Whoosh', 0.2], ['Clic', 0.5], ['Impact', 0.8]].map(([n, f]) => {
        const m = abs(el('div', 'chip', root, '◆ ' + n), 0, 0);
        css(m, { left: (340 + 1240 * f - 95) + 'px', top: '215px', fontSize: '38px', background: '#fff', color: '#0D1233' });
        return { m, f };
      });
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 0.9);
      S.card.style.transform = `perspective(1600px) translateY(${(1 - p) * 80}px) rotateX(${(1 - p) * 14 + 6}deg)`;
      const f = C((t - 0.4) / 3.2);
      S.ph.style.left = (100 + 1240 * f) + 'px';
      S.bars.forEach((b, i) => {
        const x = i / 123;
        const env = 0.25 + 0.75 * Math.exp(-Math.pow((x - 0.5) / 0.28, 2));
        const spike = [0.2, 0.5, 0.8].reduce((a, c) => a + 0.9 * Math.exp(-Math.pow((x - c) / 0.025, 2)), 0);
        const h = 12 + 250 * C(env * (0.35 + 0.65 * nz(i, 1.7)) + spike * 0.6, 0, 1.1);
        css(b, { height: h + 'px', top: (230 - h / 2) + 'px', background: x <= f ? '#fff' : 'rgba(150,170,255,.35)', boxShadow: x <= f && Math.abs(x - f) < 0.03 ? '0 0 16px #9FB0FF' : 'none' });
      });
      S.marks.forEach(({ m, f: mf }) => popIn(m, t, 0.4 + 3.2 * mf - 0.02, { d: 0.5, from: 0.5 }));
    },
  },
  // 18. Chaque mouvement s'entend
  {
    bg: 'light', dur: 2.8,
    sfx: [[0.05, 'whoosh', 0.6], [0.8, 'pop', 0.7]],
    build(root) {
      const S = {};
      S.a = words(root, 'Chaque mouvement', 'h2 ink');
      S.b = words(root, 's’entend.', 'h2 blue');
      return S;
    },
    update(S, t) { wIn(S.a, t, 0.05, { st: 0.1 }); wIn(S.b, t, 0.8, { b: 24, y: 60 }); },
  },
  // 19.
  pillScene('5 · Format'),
  // 20. Le téléphone qui pivote
  {
    bg: 'light', dur: 5.0,
    sfx: [[0.0, 'whoosh', 0.5], [1.0, 'swishlong', 1.0], [1.85, 'impact', 0.7], [2.1, 'pop', 0.7], [2.3, 'pop', 0.7], [2.9, 'pop', 0.7], [3.5, 'click', 1.0]],
    build(root) {
      const S = {};
      S.ph = el('div', '', root);
      css(S.ph, { width: '380px', height: '790px', borderRadius: '70px', background: '#0B0F22', padding: '14px', position: 'relative',
        boxShadow: '0 0 0 3px #2A3155,0 60px 120px rgba(20,30,90,.35),inset 0 0 0 2px #3A4270' });
      const scr = el('div', '', S.ph);
      css(scr, { width: '100%', height: '100%', borderRadius: '58px', overflow: 'hidden', position: 'relative',
        background: 'radial-gradient(120% 80% at 50% 20%,#5A74FF,#2B45F2 50%,#1A2BC4)' });
      css(abs(el('div', '', scr), 126, 20), { width: '100px', height: '30px', borderRadius: '15px', background: '#0B0F22' });
      S.play = el('div', '', scr);
      css(S.play, { position: 'absolute', left: '50%', top: '50%', width: '130px', height: '130px', marginLeft: '-65px', marginTop: '-65px', borderRadius: '50%', background: 'rgba(255,255,255,.22)', border: '2px solid rgba(255,255,255,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' });
      S.play.innerHTML = '<svg width="50" height="56" viewBox="0 0 50 56"><path d="M6 4 L46 28 L6 52 Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/></svg>';
      S.prog = abs(el('div', '', scr), 30, 0); css(S.prog, { top: 'auto', bottom: '40px', width: '292px', height: '8px', borderRadius: '4px', background: 'rgba(255,255,255,.3)' });
      S.progf = el('div', '', S.prog); css(S.progf, { height: '100%', borderRadius: '4px', background: '#fff' });
      S.c1 = abs(el('div', 'chip', root, '16:9'), 300, 70); css(S.c1, { fontSize: '50px', background: '#2F4BFF', border: 'none', boxShadow: '0 16px 40px rgba(47,75,255,.4)' });
      S.c2 = abs(el('div', 'chip l', root, '+ de 60 s'), 1380, 70); css(S.c2, { fontSize: '50px' });
      S.btn = abs(el('div', 'chip l', root, '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0D1233" stroke-width="2.6" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Plein écran'), 0, 860);
      css(S.btn, { left: '50%', fontSize: '46px', padding: '24px 46px', transformOrigin: '50% 50%' });
      S.rip = abs(el('div', '', root), 960, 920); css(S.rip, { width: '40px', height: '40px', marginLeft: '-20px', marginTop: '-20px', borderRadius: '50%', border: '4px solid #2F4BFF' });
      return S;
    },
    update(S, t) {
      const e = P(t, 0, 0.9), r = P(t, 1.0, 0.95, 'inOutExpo');
      S.ph.style.transform = `translateY(${(1 - e) * 140 - r * 60}px) rotate(${-90 * r}deg) scale(${L(0.92, 1.42, r)})`;
      S.play.style.transform = `rotate(${90 * P(t, 1.7, 0.4, 'outCubic')}deg)`;
      S.progf.style.width = (C(t / 5) * 100) + '%';
      popIn(S.c1, t, 2.1, { d: 0.6 }); popIn(S.c2, t, 2.3, { d: 0.6 });
      const b = P(t, 2.9, 0.6, 'outBack'), q = P(t, 2.9, 0.4, 'outCubic');
      const press = t > 3.5 && t < 3.75 ? 0.92 : 1;
      S.btn.style.opacity = q;
      S.btn.style.transform = `translateX(-50%) scale(${L(0.6, 1, b) * press})`;
      S.btn.style.filter = q < 0.99 ? `blur(${(1 - q) * 12}px)` : 'none';
      if (t > 3.5 && press === 1) { S.btn.style.background = '#2F4BFF'; S.btn.style.color = '#fff'; S.btn.querySelector('svg').setAttribute('stroke', '#fff'); }
      else { S.btn.style.background = '#fff'; S.btn.style.color = '#0D1233'; S.btn.querySelector('svg').setAttribute('stroke', '#0D1233'); }
      const rp = P(t, 3.5, 0.8, 'outCubic');
      S.rip.style.opacity = t > 3.5 ? (1 - rp) : 0;
      S.rip.style.transform = `scale(${1 + rp * 9})`;
    },
  },
  // 21. L'explication
  {
    bg: 'blue', dur: 3.8,
    sfx: [[0.05, 'whoosh', 0.6], [0.95, 'impact', 0.8]],
    build(root) {
      const S = {};
      S.a = words(root, 'Horizontal + plus d’une minute', 'h3');
      S.a[0].parentNode.style.opacity = .75;
      S.b = words(root, '= bouton plein écran.', 'h2');
      S.b[0].parentNode.style.marginTop = '10px';
      return S;
    },
    update(S, t) { wIn(S.a, t, 0.05, { st: 0.07 }); wIn(S.b, t, 0.95, { st: 0.08, b: 24, y: 60 }); },
  },
  // 22. Checklist ON
  {
    bg: 'light', dur: 3.8,
    sfx: [[0.0, 'whoosh', 0.5], ...[0, 1, 2, 3, 4].map(i => [0.6 + i * 0.42, 'toggle', 0.9]), [2.9, 'success', 0.8]],
    build(root) {
      const S = {};
      S.card = el('div', 'wcard', root); css(S.card, { width: '1040px', padding: '22px 10px', position: 'relative' });
      S.rows = stepRows(S.card, ['Script', 'Design', 'Mouvement', 'Son', 'Format']);
      return S;
    },
    update(S, t) {
      const p = P(t, 0, 0.8);
      S.card.style.transform = `perspective(1800px) translateY(${(1 - p) * 70}px) rotateY(${4 - 4 * t / 3.8}deg) scale(${0.97 + 0.04 * t / 3.8})`;
      S.rows.forEach((r, i) => setToggle(r, P(t, 0.6 + i * 0.42, 0.35, 'outCubic')));
      const g = P(t, 2.9, 0.6);
      S.card.style.boxShadow = `0 40px 100px rgba(40,60,140,.18),0 0 ${120 * g}px rgba(47,75,255,${0.35 * g})`;
    },
  },
  // 23. Le résultat : le chrono réel
  {
    bg: 'dark', dur: 3.6,
    sfx: [[0.05, 'whoosh', 0.5], [1.2, 'pop', 0.7], [1.5, 'impact', 0.8]],
    build(root) {
      const S = {};
      S.a = words(root, 'Le résultat ?', 'h2 mut');
      S.b = words(root, 'Tu regardes depuis', 'h3');
      S.b[0].parentNode.style.marginTop = '40px';
      S.tm = el('div', 'pill', root); css(S.tm, { marginTop: '34px', fontSize: '120px', padding: '20px 64px', fontVariantNumeric: 'tabular-nums' });
      S.tmDot = el('span', '', S.tm); css(S.tmDot, { width: '28px', height: '28px', borderRadius: '50%', background: '#FF4D5E', boxShadow: '0 0 30px #FF4D5E' });
      S.tmt = el('span', '', S.tm);
      return S;
    },
    update(S, t, T) {
      wIn(S.a, t, 0.05); wIn(S.b, t, 1.2, { st: 0.07 });
      popIn(S.tm, t, 1.5, { d: 0.7, from: 0.5 });
      const s = Math.floor(T); S.tmt.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      S.tmDot.style.opacity = Math.floor(T * 2) % 2 ? 1 : 0.35;
    },
  },
  // 24. 100 %
  {
    bg: 'light', dur: 3.0,
    sfx: [[0.0, 'whoosh', 0.5], [0.3, 'riser', 0.7], [1.7, 'success', 0.9]],
    build(root) {
      const S = {};
      const w = el('div', '', root); css(w, { width: '1200px', position: 'relative' });
      css(el('div', '', w, 'Rétention'), { fontSize: '44px', fontWeight: 700, color: '#8A93B8' });
      S.n = el('div', '', w); css(S.n, { fontSize: '220px', fontWeight: 800, color: '#0D1233', letterSpacing: '-.05em', lineHeight: 1.05, fontVariantNumeric: 'tabular-nums', textAlign: 'right' });
      const tr = el('div', '', w); css(tr, { height: '16px', borderRadius: '8px', background: '#DDE2EF', marginTop: '20px', position: 'relative' });
      S.f = el('div', '', tr); css(S.f, { height: '100%', borderRadius: '8px', background: 'linear-gradient(90deg,#6F86FF,#2F4BFF)', boxShadow: '0 0 30px rgba(47,75,255,.5)' });
      S.k = el('div', '', tr); css(S.k, { position: 'absolute', top: '-12px', width: '40px', height: '40px', borderRadius: '50%', background: '#2F4BFF', boxShadow: '0 0 30px rgba(47,75,255,.8)', marginLeft: '-20px' });
      S.w = w;
      return S;
    },
    update(S, t) {
      const q = P(t, 0, 0.6); S.w.style.opacity = q; S.w.style.transform = `translateY(${(1 - q) * 60}px)`;
      const v = P(t, 0.3, 1.4, 'inOutCubic');
      S.n.innerHTML = Math.round(v * 100) + '<span style="font-size:110px">%</span>';
      S.f.style.width = (v * 100) + '%'; S.k.style.left = (v * 100) + '%';
      S.n.style.color = v >= 1 ? '#2F4BFF' : '#0D1233';
    },
  },
  // 25. Une idée. Un prompt. Une vidéo.
  {
    bg: 'dark', dur: 3.0,
    sfx: [[0.02, 'whooshfast', 0.8], [0.1, 'impact', 0.7], [0.72, 'whooshfast', 0.8], [0.8, 'impact', 0.8], [1.42, 'whooshfast', 0.9], [1.5, 'impact', 1.0]],
    build(root) {
      const S = { L: [] };
      ['Une idée.', 'Un prompt.', 'Une <span class="grad">vidéo.</span>'].forEach(tx => {
        const d = el('div', 'h2', root, tx); css(d, { fontSize: '130px' });
        S.L.push({ d, f: dirBlur(d) });
      });
      return S;
    },
    update(S, t) {
      S.L.forEach(({ d, f }, i) => slam(d, f, t, 0.02 + i * 0.7, 0.7, i % 2 ? 1200 : -1200));
    },
  },
  // 26. CTA
  {
    bg: 'blue', dur: 4.8,
    sfx: [[0.0, 'impact', 0.9], [0.8, 'whoosh', 0.5], [1.4, 'pop', 0.6], [1.8, 'swish', 0.4], [2.6, 'click', 1.0], [2.65, 'success', 0.9]],
    build(root) {
      const S = {};
      S.a = words(root, 'Abonne-toi.', 'h1');
      S.b = words(root, 'La partie 2 arrive : le prompt exact.', 'h3');
      S.b[0].parentNode.style.opacity = .78; S.b[0].parentNode.style.marginTop = '10px';
      S.btn = el('div', 'chip l', root, 'Suivre'); css(S.btn, { marginTop: '60px', fontSize: '56px', padding: '28px 80px', border: 'none', boxShadow: '0 20px 60px rgba(0,0,60,.35)' });
      S.cur = abs(el('div', '', root), 0, 0);
      S.cur.innerHTML = '<svg width="70" height="84" viewBox="0 0 26 31"><path d="M2 2 L2 25 L8 19.5 L12.5 29 L16.5 27.2 L12.2 18 L20 18 Z" fill="#fff" stroke="#0D1233" stroke-width="1.8" stroke-linejoin="round"/></svg>';
      S.rip = abs(el('div', '', root), 0, 0); css(S.rip, { width: '40px', height: '40px', marginLeft: '-20px', marginTop: '-20px', borderRadius: '50%', border: '4px solid #fff' });
      return S;
    },
    update(S, t) {
      wIn(S.a, t, 0.0, { b: 26, y: 70 }); wIn(S.b, t, 0.8, { st: 0.05 });
      popIn(S.btn, t, 1.4, { d: 0.6 });
      const r = S.btn.getBoundingClientRect(); const cx = r.left + r.width / 2 + 40, cy = r.top + r.height / 2 + 10;
      const m = P(t, 1.8, 0.75, 'inOutCubic');
      const press = t > 2.6 && t < 2.8;
      S.cur.style.opacity = P(t, 1.8, 0.2) * (1 - P(t, 3.8, 0.4));
      S.cur.style.transform = `translate(${L(1600, cx, m)}px,${L(1000, cy, m)}px) scale(${press ? 0.85 : 1})`;
      const done = t >= 2.6;
      S.btn.textContent = done ? 'Abonné ✓' : 'Suivre';
      S.btn.style.background = done ? '#0D1233' : '#fff'; S.btn.style.color = done ? '#fff' : '#0D1233';
      if (press) S.btn.style.transform = 'scale(0.94)';
      const rp = P(t, 2.6, 0.8, 'outCubic');
      S.rip.style.left = (r.left + r.width / 2) + 'px'; S.rip.style.top = (r.top + r.height / 2) + 'px';
      S.rip.style.opacity = t > 2.6 ? (1 - rp) * 0.9 : 0; S.rip.style.transform = `scale(${1 + rp * 12})`;
    },
  },
  // 27. Fin
  {
    bg: 'dark', dur: 1.4, noExit: true,
    sfx: [],
    build(root) { const S = {}; S.b = abs(el('div', '', root), 0, 0); css(S.b, { width: '1920px', height: '1080px', background: '#000' }); return S; },
    update(S, t) { S.b.style.opacity = P(t, 0.0, 1.2, 'outCubic'); },
  },
];

let acc = 0;
SCENES.forEach(s => { s.start = acc; acc += s.dur; });
const TOTAL = acc;
const SFX = [];
SCENES.forEach(s => (s.sfx || []).forEach(([dt, type, g]) => SFX.push({ t: +(s.start + dt).toFixed(3), type, g: g ?? 0.7 })));
SFX.sort((a, b) => a.t - b.t);
const MARKS = SCENES.map(s => ({ t: s.start, bg: s.bg }));

if (typeof module !== 'undefined') module.exports = { TOTAL, SFX, MARKS };

if (typeof window !== 'undefined') {
  const bgs = { dark: document.getElementById('bg-dark'), light: document.getElementById('bg-light'), blue: document.getElementById('bg-blue') };
  // vagues de fond (sombre + bleu)
  const waves = [];
  [['dark', 0.10], ['blue', 0.07]].forEach(([k, a]) => {
    for (let i = 0; i < 7; i++) {
      const w = el('div', 'wave', bgs[k]);
      const s = 900 + i * 260;
      css(w, { width: s + 'px', height: s + 'px', left: (i % 2 ? 1500 : -400) - s / 2 + 'px', top: (i % 3 ? 1300 : -300) - s / 2 + 'px', borderColor: `rgba(160,180,255,${a})` });
      waves.push({ w, i, k });
    }
  });
  const blobs = [];
  [['light', '#9DB0FF', 0.45], ['light', '#C9D3FF', 0.6], ['blue', '#7F95FF', 0.5]].forEach(([k, c, o], i) => {
    const b = el('div', 'blob', bgs[k]); css(b, { width: '900px', height: '700px', background: c, opacity: o }); blobs.push({ b, i });
  });

  const root = document.getElementById('scenes');
  const ST = new Map();

  window.renderAt = function (T) {
    let idx = SCENES.findIndex(s => T >= s.start && T < s.start + s.dur);
    if (idx < 0) idx = SCENES.length - 1;
    const sc = SCENES[idx], x = T - sc.start;

    // fond : fondu court entre scènes
    let from = sc.bg, to = sc.bg, m = 0;
    if (x < 0.12 && idx > 0) { from = SCENES[idx - 1].bg; to = sc.bg; m = 0.5 + x / 0.24; }
    else if (sc.dur - x < 0.12 && idx < SCENES.length - 1) { from = sc.bg; to = SCENES[idx + 1].bg; m = 0.5 - (sc.dur - x) / 0.24; }
    Object.entries(bgs).forEach(([k, e]) => { e.style.zIndex = 0; e.style.opacity = 0; });
    bgs[from].style.opacity = 1; bgs[from].style.zIndex = 1;
    if (to !== from) { bgs[to].style.opacity = m; bgs[to].style.zIndex = 2; }
    waves.forEach(({ w, i }) => { w.style.transform = `rotate(${T * (i % 2 ? 2.5 : -2)}deg) scale(${1 + 0.03 * Math.sin(T * 0.4 + i)})`; });
    blobs.forEach(({ b, i }) => { b.style.left = (200 + 900 * (0.5 + 0.5 * Math.sin(T * 0.25 + i * 2.1))) + 'px'; b.style.top = (-150 + 500 * (0.5 + 0.5 * Math.cos(T * 0.21 + i * 1.7))) + 'px'; });

    SCENES.forEach((s, i) => { const st = ST.get(i); if (st && i !== idx) st.root.style.display = 'none'; });
    let st = ST.get(idx);
    if (!st) { const r = el('div', 'scene', root); st = { root: r, S: sc.build(r) }; ST.set(idx, st); }
    st.root.style.display = 'flex';
    sc.update(st.S, x, T);

    // enveloppe de scène : entrée floue, sortie floue, léger travelling
    const en = sc.enter ?? 0.28;
    const pin = E.outCubic(C(x / en));
    const pout = sc.noExit ? 1 : C((sc.dur - x) / 0.2);
    const qo = 1 - pout;
    const blur = (1 - pin) * 16 + qo * qo * 18;
    st.root.style.opacity = Math.min(C(pin * 1.4), C(pout * 1.2));
    st.root.style.filter = blur > 0.3 ? `blur(${blur.toFixed(2)}px)` : 'none';
    st.root.style.transform = `scale(${(L(0.965, 1, pin) * (1 + 0.025 * x / sc.dur) * (1 + qo * qo * 0.06)).toFixed(5)})`;
  };
  window.TOTAL = TOTAL;
  window.SFX = SFX;
}
