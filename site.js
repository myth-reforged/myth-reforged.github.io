// ===== 以后要改的东西都在这里 =====
const SITE = {
  name: '神话：归来',            // 全站的名字
  mark: ['神话', '归来'],         // 首页大标题，分两行显示
  en: 'Myth Reforged',            // 英文名
  tagline: '64 位重制，老友再聚',  // 副标题
  status: '筹备中，还没开放',      // 右上角的状态。开服后改成“已开放”
  qq: '781986305',
  // 活动时间按这个时区算，访客看到的倒计时在哪里都一样准
  zone: 'Asia/Shanghai', zoneName: '北京时间',
  // day: 0 是周日，3 是周三，6 是周六
  events: [
    { day: 3, hour: 20, name: '三区石像战' },
    { day: 6, hour: 20, name: '三区石像战' },
    { day: 0, hour: 20, name: '首领集结' },
  ],
};
// ==================================

{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  for (const e of $$('[data-site]')) e.textContent = SITE[e.dataset.site];
  $$('[data-mark]').forEach(e => { e.textContent = SITE.mark[e.dataset.mark]; });
}

// 下面的只有首页才有
if (document.querySelector('#news')) {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  document.title = `${SITE.name} ${SITE.en}`;

  // 公告分类
  const tabs = $$('.tabs button');
  tabs.forEach(b => b.addEventListener('click', () => {
    tabs.forEach(t => t.setAttribute('aria-pressed', t === b));
    $$('.news details').forEach(d => { d.hidden = b.dataset.k !== 'all' && d.dataset.k !== b.dataset.k; });
  }));

  // 地图
  const ZONES = {
    1: ['卡罗特兰', '人类新手区', '1 到 41 级', '从艾迪亚港口出发，主线和支线任务都集中在这里。', '远古守卫，45 级'],
    2: ['雷汉地区', '兽族新手区', '1 到 41 级', '兽族的起点。10 级回主城找训练师转职。', '火焰恶魔，45 级'],
    4: ['塞伊纳岛', '人类二岛', '39 到 65 级', '40 级左右跨海过来，跟着任务一路练到 65 级。', '狮子战士，70 级'],
    5: ['痛苦之岛', '兽族二岛', '39 到 65 级', '兽族 40 到 65 级练级和做任务的地方。', '骷髅王，70 级'],
    8: ['肯娜', '两族公共高级区', '65 到 95 级', '两族在这里碰面。90 级以后没有常规任务，要靠组队刷怪冲满级。', '复生恶魔，115 级'],
    3: ['三区战场', '两族公共战场', '70 到 95 级', '石像战和高级首领都在这里，不是单纯练级的地图。', '鱼人王，100 级'],
  };
  const zs = $$('.route button');
  const show = z => {
    const [n, side, lv, txt, boss] = ZONES[z];
    const i = $('#zimg'); i.src = `img/zone${z}.webp`; i.alt = `${n}地图`;
    $('#zname').textContent = n; $('#zside').textContent = `${z} 区，${side}`;
    $('#zlv').textContent = lv; $('#ztxt').textContent = txt; $('#zboss').textContent = boss;
    zs.forEach(b => b.setAttribute('aria-pressed', b.dataset.z === String(z)));
  };
  zs.forEach(b => b.addEventListener('click', () => show(b.dataset.z)));
  show(1);

  // 首领：先放静止图，动画载好、又在屏幕里、特效开着时才换上
  const beast = $('#beast'), bosses = $$('.boss button'), root = document.documentElement;
  let boss = bosses[0], seen = false;
  const still = b => `img/boss-${b.dataset.b}-0.webp`, moving = b => `img/boss-${b.dataset.b}${innerWidth < 700 ? '-s' : ''}.webp`;
  const move = () => {
    const b = boss, want = () => boss === b && seen && root.classList.contains('fx');
    if (!want()) { if (!beast.src.endsWith(still(b))) beast.src = still(b); return; }
    if (beast.src.endsWith(moving(b))) return;
    const i = new Image(); i.onload = () => { if (want()) beast.src = i.src; }; i.src = moving(b);
  };
  bosses.forEach(b => b.addEventListener('click', () => {
    if (b === boss) return;
    boss = b; bosses.forEach(x => x.setAttribute('aria-pressed', x === b));
    const d = b.dataset, name = $('b', b).textContent;
    beast.src = still(b); beast.alt = name + '的游戏模型';
    for (const k of ['h', 'x', 'y']) beast.style.setProperty('--' + k, d[k]);
    beast.style.aspectRatio = d.r; beast.classList.toggle('wide', d.b === 'wing');
    beast.classList.remove('in'); void beast.offsetWidth; beast.classList.add('in');
    $('#bname').textContent = name; $('#bzone').textContent = $('span', b).textContent;
    move();
  }));
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; move(); }, { rootMargin: '100px' }).observe($('#boss'));
  new MutationObserver(move).observe(root, { attributes: true, attributeFilter: ['class'] });

  // 截图放大
  const dlg = $('#big');
  $$('.shots button, .jobs button').forEach(b => b.addEventListener('click', () => {
    const i = $('img', b), o = $('img', dlg); o.src = b.dataset.full || i.src; o.alt = i.alt; dlg.showModal();
  }));
  dlg.addEventListener('click', () => dlg.close());

  // 倒计时
  const parts = t => Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: SITE.zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(t).map(p => [p.type, +p.value]));
  const offset = t => { const p = parts(t); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000; };
  const next = now => {
    const p = parts(now), list = [];
    for (let d = 0; d < 8; d++) {
      const day = new Date(Date.UTC(p.year, p.month - 1, p.day + d)).getUTCDay();
      for (const e of SITE.events) if (e.day === day) {
        const wall = Date.UTC(p.year, p.month - 1, p.day + d, e.hour);
        const at = wall - offset(wall - offset(now));
        if (at > now) list.push({ ...e, at });
      }
    }
    return list.sort((a, b) => a.at - b.at)[0];
  };
  const two = n => String(n).padStart(2, '0');
  const tick = () => {
    const now = Date.now(), e = next(now), s = Math.floor((e.at - now) / 1000);
    $('#evname').textContent = e.name;
    $('#evwhen').textContent = `周${'日一二三四五六'[e.day]}晚 ${e.hour - 12} 点，${SITE.zoneName}`;
    // 访客不在这个时区时，换算成当地时间（夏令时由浏览器处理）
    const l = new Date(e.at), p = parts(e.at), far = l.getHours() !== p.hour || l.getDate() !== p.day || l.getMinutes() !== p.minute;
    $('#evlocal').hidden = !far;
    $('#evlocal').textContent = far ? `你那边是周${'日一二三四五六'[l.getDay()]} ${two(l.getHours())}:${two(l.getMinutes())}` : '';
    $('#cd').textContent = `${Math.floor(s / 86400)} 天 ${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  };
  tick(); setInterval(tick, 1000);
}
