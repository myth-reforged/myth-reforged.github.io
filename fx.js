// 动画和特效。删掉这个文件，网站照样能用，只是不动。
{
  const root = document.documentElement, $ = s => document.querySelector(s);
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  let store = null; try { store = localStorage.getItem('fx'); } catch {}
  let on = store ? store === '1' : !calm.matches;

  const hero = $('.hero'), art = $('.art'), pic = $('.art img'), gl2 = $('#fire'), cv = $('#sparks'), war = $('#warfx');
  const IW = 1556, IH = 704, HIT = [597, 410];          // 剑和铁拳相碰的位置
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  let flash = 0, nextHit = 700, view = { s: 1, x: 0, y: 0, w: 1, h: 1 };
  const rnd = (a, b) => a + Math.random() * (b - a);

  const size = () => {
    const w = pic.clientWidth, h = pic.clientHeight, s = Math.max(w / IW, h / IH);
    const [px, py] = getComputedStyle(pic).objectPosition.split(' ').map(v => parseFloat(v) / 100);
    view = { s, x: (w - IW * s) * px, y: (h - IH * s) * py, w, h };
    cv.width = w; cv.height = h; war.width = war.clientWidth; war.height = war.clientHeight;
    if (paint) paint.size();
  };

  // ---- 会动的大图 ----
  const FS = `precision highp float;
  uniform sampler2D art,mask;uniform vec2 res,img,off,mouse;uniform float scale,t,flash;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15;}
  void main(){
    vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
    vec2 uv=(px-off)/scale/img;
    uv=(uv-.5)*.975+.5;
    float a=img.x/img.y;
    float d=texture2D(mask,uv).b;
    uv+=mouse*(d-.35)*vec2(.013,.018);
    vec3 m=texture2D(mask,uv).rgb;
    uv+=m.g*vec2(sin(uv.x*46.-t*4.2+uv.y*24.)*.0022,sin(uv.x*34.-t*3.4)*.0065);
    vec2 q=vec2(uv.x*a,uv.y);
    float f=fbm(vec2(q.x*13.,q.y*11.+t*1.9));
    uv+=m.r*(f-.5)*vec2(.012,.034);
    vec3 c=texture2D(art,uv).rgb;
    float lick=fbm(vec2(q.x*7.,q.y*6.+t*1.3));
    float k=(lick-.4)*m.r;c+=k>0.?c*vec3(1.5,.75,.2)*k*2.6:c*k*1.5;
    float sky=smoothstep(.56,.85,uv.x)*smoothstep(.62,.12,uv.y);
    float s=fbm(vec2(q.x*2.6-t*.07,q.y*3.4+t*.10));
    c+=sky*smoothstep(.45,.8,s)*vec3(.19,.085,.045);
    float r=length(q-vec2(${(HIT[0] / IW).toFixed(4)}*a,${(HIT[1] / IH).toFixed(4)}));
    float glow=(.22+.16*n(vec2(t*9.,1.))+flash)*exp(-r*r*9.);
    c+=c*vec3(1.7,.85,.32)*glow+vec3(1.,.55,.2)*flash*.5*exp(-r*r*70.);
    float e=length(q-vec2(.3136*a,.1862));
    c+=vec3(1.,.24,.03)*(.55+.45*sin(t*1.7))*(exp(-e*e*9000.)*.8+exp(-e*e*700.)*.22);
    gl_FragColor=vec4(c,1.);
  }`;
  const makePaint = async () => {
    const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const [A, M] = await Promise.all([load(HERO_FX.art), load(HERO_FX.mask)]);
    const g = gl2.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!g) return null;
    const p = g.createProgram();
    for (const [k, src] of [[g.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}'], [g.FRAGMENT_SHADER, FS]]) {
      const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) { console.warn(g.getShaderInfoLog(s)); return null; }
    }
    g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'p'); g.vertexAttribPointer(g.getAttribLocation(p, 'p'), 2, g.FLOAT, false, 0, 0);
    const u = n => g.getUniformLocation(p, n);
    [A, M].forEach((im, i) => {
      g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture());
      for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, im); g.uniform1i(u(i ? 'mask' : 'art'), i);
    });
    g.uniform2f(u('img'), IW, IH);
    const U = Object.fromEntries(['res', 'off', 'mouse', 'scale', 't', 'flash'].map(k => [k, u(k)]));
    let q = 1;
    const o = {
      slower() { if (q < .5) return false; q *= .7; o.size(); return true; },
      size() { const k = q * Math.min(1, IW / view.w) * (view.w < 900 ? Math.min(devicePixelRatio, 1.5) : 1);
        gl2.width = view.w * k; gl2.height = view.h * k; g.viewport(0, 0, gl2.width, gl2.height);
        g.uniform2f(U.res, gl2.width, gl2.height); g.uniform2f(U.off, view.x * k, view.y * k); g.uniform1f(U.scale, view.s * k); },
      draw(t) { g.uniform1f(U.t, t % 1000); g.uniform1f(U.flash, flash); g.uniform2f(U.mouse, mouse.sx, mouse.sy); g.drawArrays(g.TRIANGLES, 0, 3); },
    };
    gl2.addEventListener('webglcontextlost', () => { paint = null; art.classList.remove('live'); });
    return o;
  };
  let paint = null;

  // ---- 火花和火星 ----
  let parts = [], embers = [], warEmbers = [];
  const burst = (x, y, n, v) => {
    for (let i = 0; i < n && parts.length < 420; i++) {
      const a = rnd(-Math.PI, Math.PI), k = v * Math.pow(Math.random(), .6);
      parts.push({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k - v * .25, life: 1, d: rnd(.9, 2.2), w: rnd(.8, 2.4) });
    }
  };
  const ember = (w, h, low) => ({ x: rnd(0, w), y: low ? h + 10 : rnd(0, h), v: rnd(22, 75), r: rnd(.7, 2.5), p: rnd(0, 6), s: rnd(.5, 1.6) });
  const drift = (c, list, w, h, n, dt, t) => {
    while (list.length < n) list.push(ember(w, h));
    for (const e of list) {
      e.y -= e.v * dt; e.x += (Math.sin(t * e.s + e.p) * 18 - 9) * dt;
      if (e.y < -10) Object.assign(e, ember(w, h, true));
      c.globalAlpha = Math.min(1, (h - e.y) / 60 + .1) * Math.min(1, e.y / (h * .6)) * (.55 + .45 * Math.sin(t * 5 * e.s + e.p));
      c.fillStyle = e.r > 1.8 ? '#ffc070' : '#ff7a2b';
      c.beginPath(); c.arc(e.x, e.y, e.r, 0, 7); c.fill();
      c.globalAlpha *= .22; c.beginPath(); c.arc(e.x, e.y, e.r * 3.4, 0, 7); c.fill();
    }
  };
  const sparks = (c, dt) => {
    c.lineCap = 'round';
    parts = parts.filter(p => (p.life -= dt * p.d) > 0);
    for (const p of parts) {
      p.vy += 520 * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt;
      c.globalAlpha = Math.min(1, p.life * 1.6); c.lineWidth = p.w;
      c.strokeStyle = p.life > .65 ? '#fff0c0' : p.life > .35 ? '#ffb04a' : '#ff6a1e';
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .03, p.y - p.vy * .03); c.stroke();
    }
  };
  const strike = (power = 1) => {
    const x = view.x + HIT[0] * view.s, y = view.y + HIT[1] * view.s;
    burst(x, y, 90 * power, 620 * Math.max(.6, view.s)); flash = 1.5 * power;
    art.classList.remove('hit'); void art.offsetWidth; art.classList.add('hit');
  };

  // ---- 主循环 ----
  let seeHero = true, seeWar = false, raf = 0, last = 0, slow = 0, frames = 0;
  const loop = now => {
    raf = requestAnimationFrame(loop);
    const gap = now - last; last = now;
    const dt = Math.min(gap / 1000, .05), t = now / 1000;
    if (seeHero) {
      // 电脑带不动就自动降低清晰度，再不行就停在静态图
      if (gap < 500 && ++frames > 30) { slow += gap > 34 ? 1 : 0; if (frames > 120) { if (slow > 45 && paint && !paint.slower()) { paint = null; art.classList.remove('live'); } frames = 30; slow = 0; } }
      mouse.sx += (mouse.x - mouse.sx) * .06; mouse.sy += (mouse.y - mouse.sy) * .06;
      flash *= Math.exp(-dt * 4.5);
      if ((nextHit -= dt * 1000) < 0) { strike(rnd(.6, 1)); nextHit = rnd(3500, 6500); }
      if (Math.random() < .5) burst(view.x + HIT[0] * view.s, view.y + HIT[1] * view.s, 1, 330 * view.s);
      if (paint) paint.draw(t);
      const c = cv.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'lighter';
      drift(c, embers, cv.width, cv.height, view.w < 700 ? 28 : 75, dt, t); sparks(c, dt);
    }
    if (seeWar) {
      const c = war.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, war.width, war.height); c.globalCompositeOperation = 'lighter';
      drift(c, warEmbers, war.width, war.height, war.width < 700 ? 25 : 60, dt, t);
    }
  };
  const run = () => {
    const go = on && !document.hidden && (seeHero || seeWar);
    if (go && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const see = new IntersectionObserver(es => { for (const e of es) e.target === hero ? seeHero = e.isIntersecting : seeWar = e.isIntersecting; run(); });
  see.observe(hero); see.observe($('.war'));
  document.addEventListener('visibilitychange', run);
  const sized = new ResizeObserver(size); sized.observe(art); sized.observe($('.war'));

  hero.addEventListener('pointermove', e => {
    const b = art.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    mouse.x = x / b.width * 2 - 1; mouse.y = y / b.height * 2 - 1;
    if (on && e.pointerType === 'mouse' && Math.random() < .45) burst(x, y, 1, 90);
  });
  hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = 0; });
  hero.addEventListener('pointerdown', e => { if (!on || e.target.closest('a')) return; const b = art.getBoundingClientRect(); burst(e.clientX - b.left, e.clientY - b.top, 45, 430); flash = Math.max(flash, .5); });

  // ---- 截图跟着鼠标倾斜 ----
  document.querySelectorAll('.shots figure').forEach(f => {
    f.addEventListener('pointermove', e => {
      if (!on || e.pointerType !== 'mouse') return;
      const b = f.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      f.style.transform = `perspective(900px) rotateX(${(.5 - y) * 7}deg) rotateY(${(x - .5) * 9}deg) scale(1.02)`;
      f.style.setProperty('--gx', x * 100 + '%'); f.style.setProperty('--gy', y * 100 + '%');
    });
    f.addEventListener('pointerleave', () => { f.style.transform = ''; });
  });

  // ---- 地图切换：像火烧开一样 ----
  const zi = $('#zimg'), zb = $('#zbox'); let old = zi.getAttribute('src');
  const swap = new MutationObserver(() => {
    const src = zi.getAttribute('src'); if (src === old) return;
    zb.style.backgroundImage = `url(${old})`; old = src;
    if (on) { zb.classList.remove('burn'); void zb.offsetWidth; zb.classList.add('burn'); }
  });
  swap.observe(zi, { attributes: true, attributeFilter: ['src'] });

  // ---- 开关 ----
  const btn = $('#fx');
  const apply = () => {
    root.classList.toggle('fx', on); btn.textContent = on ? '特效：开' : '特效：关'; btn.setAttribute('aria-pressed', on);
    if (!on) { for (const c of [cv, war]) c.getContext('2d').clearRect(0, 0, c.width, c.height); art.classList.remove('live'); }
    else if (paint) art.classList.add('live');
    run();
  };
  btn.hidden = false;
  btn.addEventListener('click', () => { on = !on; try { localStorage.setItem('fx', on ? '1' : '0'); } catch {} apply(); });
  document.querySelectorAll('h1 span').forEach(s => { s.dataset.t = s.textContent; });
  size(); apply();
  if (window.HERO_FX) makePaint().then(p => { paint = p; if (p) { p.size(); p.draw(0); if (on) art.classList.add('live'); } }).catch(() => {});
}
