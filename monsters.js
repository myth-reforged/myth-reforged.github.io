// 怪物图鉴：列表、筛选、详情。资料在 mobs.js，立体显示在 mob3d.js。
{
  const $ = s => document.querySelector(s), root = document.documentElement;
  const ZONES = { 1: '卡罗特兰', 2: '雷汉地区', 4: '塞伊纳岛', 5: '痛苦之岛', 8: '肯娜', 3: '三区战场' };
  const KIND = ['', '头目', '首领', '石像'], MOVES = { wait: '待机', walk: '走路', attack: '攻击' };
  const mobs = MOBS.map(([id, name, level, kind, model, at]) => ({ id, name, level, kind, model, at })), byId = new Map(mobs.map(m => [String(m.id), m]));
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const press = (box, b) => [...box.children].forEach(x => x.setAttribute('aria-pressed', x === b));
  const wide = matchMedia('(min-width:901px)'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const label = m => m.kind === 3 ? '石像' : `${m.level} 级${m.kind ? ' ' + KIND[m.kind] : ''}`;

  // 列表
  const cards = mobs.map(m => {
    const a = el('a', { href: '#m' + m.id, className: 'k' + m.kind }, el('img', { src: `mob/i/${m.model}.webp`, alt: '', width: 200, height: 200, loading: 'lazy', decoding: 'async' }), el('b', { textContent: m.name }), el('span', { textContent: label(m) }));
    return m.card = el('li', {}, a);
  });
  $('#cards').append(...cards);
  for (const z of [1, 2, 4, 5, 8, 3]) { const b = el('button', { textContent: ZONES[z] }); b.dataset.z = z; b.setAttribute('aria-pressed', false); $('#zones').append(b); }
  let kind = '', zone = '', shown = mobs;
  const filter = () => {
    const q = $('#q').value.trim();
    shown = mobs.filter(m => (!kind || m.kind == kind) && (!zone || m.at[zone]) && (!q || m.name.includes(q) || String(m.level) === q.replace(/\s*级$/, '')));
    const on = new Set(shown); mobs.forEach(m => { m.card.hidden = !on.has(m); });
    $('#count').textContent = shown.length ? `${shown.length} 种，按等级从低到高` : '没有找到，换个名字或地图试试';
  };
  $('#q').addEventListener('input', filter);
  $('#kinds').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.k; press($('#kinds'), b); filter(); } });
  $('#zones').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { zone = b.dataset.z; press($('#zones'), b); filter(); } });
  filter();

  // 地图和位置
  const svg = (n, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const place = (m, z) => {
    const p = m.at[z], step = m.kind ? 4 : 2, many = [];
    $('#map').src = `mob/map${z}.webp`; $('#map').alt = `${ZONES[z]}地图，标出${m.name}的位置`;
    for (let i = 0; i < p.length; i += step) many.push(p.slice(i, i + step));
    const big = m.kind > 1;
    $('#dots').replaceChildren(...many.flatMap(([cx, cy]) => big ? [svg('circle', { cx, cy, r: 18, class: 'ring' }), svg('circle', { cx, cy, r: 7, class: 'boss' })] : [svg('circle', { cx, cy, r: m.kind ? 5 : 3.2 })]));
    $('#spot').textContent = big ? `${m.kind === 2 ? '刷新位置' : '位置'}：${ZONES[z]}，坐标 ${many.map(c => `${c[2]}, ${c[3]}`).join('；')}` : `红点是它在${ZONES[z]}出没的地方`;
    press($('#where'), [...$('#where').children].find(b => b.dataset.z == z));
  };
  $('#where').addEventListener('click', e => { const b = e.target.closest('button'); if (b) place(now, b.dataset.z); });

  // 立体模型
  let view = null, now = null, broken = false;
  const stage = $('.stage');
  const model = async m => {
    stage.classList.remove('ready'); $('#moves').replaceChildren(); $('#pic').src = `mob/i/${m.model}.webp`; $('#pic').alt = m.name;
    if (!view && !broken) try { view = new Mob3D($('#view')); view.frozen = calm; } catch { broken = true; }
    $('.turn').hidden = broken;
    if (broken) { $('#note').textContent = '这个浏览器不能显示立体模型，先看图片'; return; }
    $('#note').textContent = '正在请它出来…'; view.start();
    try { if (!await view.load(m.model) || now !== m) return; } catch { if (now === m) $('#note').textContent = '模型没载好，请检查网络再点一次'; return; }
    stage.classList.add('ready'); $('#note').textContent = calm ? '点动作按钮播放' : '';
    const names = ['wait', 'walk', 'attack'].filter(k => view.clips.includes(k));
    if (names.length > 1) $('#moves').replaceChildren(...names.map(k => { const b = el('button', { textContent: MOVES[k] }); b.setAttribute('aria-pressed', k === 'wait' && !calm); b.addEventListener('click', () => { view.frozen = false; $('#note').textContent = ''; view.play(k); press($('#moves'), b); }); return b; }));
    if (calm) view.frozen = true;
  };
  $('#left').addEventListener('click', () => view && view.turn(-.6)); $('#right').addEventListener('click', () => view && view.turn(.6));

  const open = (m, user) => {
    if (now === m && view) view.start();
    root.classList.toggle('open', user); if (now === m) return;
    if (now) now.card.firstChild.removeAttribute('aria-current');
    now = m; m.card.firstChild.setAttribute('aria-current', 'true');
    $('#name').textContent = m.name; $('#level').textContent = label(m);
    const zs = [1, 2, 4, 5, 8, 3].filter(z => m.at[z]);
    $('#where').replaceChildren(...zs.map(z => { const b = el('button', { textContent: ZONES[z] }); b.dataset.z = z; return b; }));
    place(m, zone && m.at[zone] ? zone : zs[0]); $('#detail').scrollTop = 0; model(m);
  };
  const route = () => {
    const m = byId.get(location.hash.slice(2));
    if (m) { open(m, true); if (!wide.matches) $('#detail').focus({ preventScroll: true }); }
    else { const was = root.classList.contains('open'); root.classList.remove('open'); if (wide.matches) { if (!now) open(byId.get('4001') || mobs[0], false); } else { if (view) view.stop(); if (was && now) now.card.firstChild.focus({ preventScroll: true }); } }
  };
  { const n = $('.top nav'), a = $('.top [aria-current]'); n.scrollLeft = a.offsetLeft - n.offsetLeft - 40; }
  let inside = false;
  addEventListener('hashchange', () => { inside = true; route(); });
  const close = () => { if (inside) history.back(); else { history.replaceState(null, '', location.pathname); route(); } };
  $('#close').addEventListener('click', close);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !wide.matches && root.classList.contains('open')) close(); });
  // 上一只、下一只不堆进返回记录，按一次返回就回到列表
  const step = d => { const l = shown.includes(now) ? shown : mobs, m = l[(l.indexOf(now) + d + l.length) % l.length]; history.replaceState(history.state, '', '#m' + m.id); route(); };
  $('#prev').addEventListener('click', () => step(-1)); $('#next').addEventListener('click', () => step(1));
  wide.addEventListener('change', route);
  document.addEventListener('visibilitychange', () => { if (view) document.hidden ? view.stop() : (wide.matches || root.classList.contains('open')) && view.start(); });
  route();
}
