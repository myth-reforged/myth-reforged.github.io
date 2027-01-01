// 怪物立体显示：下载一只怪物的模型和动作，放到画布上，可以转、可以放大、可以换动作。
(() => {
  const TICKS = 35;              // 原版动作每秒 35 格
  const VS = `#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 uv;
uniform mat4 V,L;out vec3 w,N;out vec2 t;out vec4 s;void main(){w=p;N=n;t=uv;s=L*vec4(p,1.);gl_Position=V*vec4(p,1.);}`;
  const FS = `#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 w,N;in vec2 t;in vec4 s;uniform sampler2D T;uniform sampler2DShadow Z;uniform vec3 eye;uniform float gain;out vec4 o;
void main(){vec4 a=texture(T,t);if(a.a<.35)discard;vec3 al=pow(a.rgb,vec3(2.2)),v=normalize(eye-w),n=normalize(N);if(dot(n,v)<-.15)n=-n;
vec3 q=s.xyz*.5+.5;float sd=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)sd+=texture(Z,vec3(q.xy+vec2(i,j)/1024.*1.3,q.z-.005));sd/=9.;
vec3 k=normalize(vec3(-.55,.95,.9));float nl=max(dot(n,k),0.)*sd,sp=pow(max(dot(n,normalize(k+v)),0.),34.)*nl*.35;
float fr=pow(1.-max(dot(n,v),0.),2.2),r=max(dot(n,normalize(vec3(-.9,.35,-.75))),0.)*1.5+max(dot(n,normalize(vec3(.95,.5,-.6))),0.)*1.1;
vec3 amb=mix(vec3(.34,.16,.11),vec3(.36,.37,.46),n.y*.5+.5)*.95;
vec3 c=al*(vec3(1.,.93,.82)*2.7*nl+amb)+vec3(1.,.9,.75)*sp+vec3(2.6,.95,.28)*r*(.3+fr*1.5)*(al*1.5+.04);
c*=gain;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`;
  const ZS = `#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=2)in vec2 uv;uniform mat4 L;out vec2 t;void main(){t=uv;gl_Position=L*vec4(p,1.);}`;
  const ZF = `#version 300 es
precision mediump float;in vec2 t;uniform sampler2D T;void main(){if(texture(T,t).a<.35)discard;}`;

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const look = (e, t) => { const z = unit(sub(e, t)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; };
  const mul = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j]; return r; };

  // 读文件：压缩过的二进制，前面是目录，后面是数组
  async function read(url) {
    const res = await fetch(url); if (!res.ok) throw Error(res.status);
    const b = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
    const at = (T, off, len) => new T(b, o + off, len);
    const bones = h.bones.length, inv = at(Float32Array, h.inv, bones * 12);
    const parts = h.parts.map(p => {
      const q = at(Uint16Array, p.p, p.n * 3), nr = at(Int8Array, p.nr, p.n * 3), uq = at(Int16Array, p.uv, p.n * 2), P = new Float32Array(p.n * 3), U = new Float32Array(p.n * 2), W = new Float32Array(p.n);
      for (let i = 0; i < P.length; i++) P[i] = p.lo[i % 3] + q[i] / 65535 * p.sz[i % 3];
      for (let i = 0; i < U.length; i++) U[i] = uq[i] / 32767 * p.us;
      const w = at(Uint8Array, p.w, p.n); for (let i = 0; i < p.n; i++) W[i] = w[i] / 255;
      return { ...p, P, U, W, nr, A: at(Uint8Array, p.a, p.n), B: at(Uint8Array, p.b, p.n), I: at(Uint16Array, p.i, p.f), out: new Float32Array(p.n * 6) };
    });
    const clips = {};
    for (const [name, groups] of Object.entries(h.clips)) clips[name] = groups.map(g => {
      if (!g) return null;
      const c = at(Uint16Array, g.c, g.n * 2), k = at(Int16Array, g.k, g.kn), m = at(Int16Array, g.mv, g.mn * 3), r = at(Int16Array, g.rt, g.rn * 4), tr = []; let ki = 0, mi = 0, ri = 0;
      for (let i = 0; i < g.n; i++) { const a = c[i * 2], d = c[i * 2 + 1]; tr.push([ki, a, mi, ki + a, d, ri]); ki += a + d; mi += a; ri += d; }
      return { len: g.len, k, m, r, ms: g.ms, tr };
    });
    return { bones: h.bones, inv, parts, clips, tex: h.tex };
  }

  // 一条骨骼在某一刻的位置和朝向，写进 out 的第 i 格（3 个位移 + 4 个旋转）
  function sample(g, ch, t, out, i) {
    const tr = g.tr[ch]; if (!tr) return;
    const find = (o, n) => { let a = 0; while (a < n - 1 && g.k[o + a + 1] <= t) a++; const b = Math.min(a + 1, n - 1), d = g.k[o + b] - g.k[o + a]; return [a, b, d > 0 ? Math.min(1, Math.max(0, (t - g.k[o + a]) / d)) : 0]; };
    let [a, b, f] = find(tr[0], tr[1]), o = i * 7;
    for (let j = 0; j < 3; j++) { const x = g.m[(tr[2] + a) * 3 + j], y = g.m[(tr[2] + b) * 3 + j]; out[o + j] = (x + (y - x) * f) / 32767 * g.ms; }
    [a, b, f] = find(tr[3], tr[4]);
    nlerp(g.r, (tr[5] + a) * 4, g.r, (tr[5] + b) * 4, f, out, o + 3);
  }
  function nlerp(A, a, B, b, f, out, o) {
    let d = 0, l = 0; for (let j = 0; j < 4; j++) d += A[a + j] * B[b + j];
    const s = d < 0 ? -1 : 1; const q = [0, 0, 0, 0];
    for (let j = 0; j < 4; j++) { q[j] = A[a + j] * (1 - f) + s * B[b + j] * f; l += q[j] * q[j]; }
    l = Math.sqrt(l) || 1; for (let j = 0; j < 4; j++) out[o + j] = q[j] / l;
  }

  class Mob3D {
    constructor(canvas) {
      this.c = canvas; this.yaw = Math.PI + .35; this.zoom = 1; this.t = 0; this.last = 0; this.run = 0; this.mob = null; this.auto = true;
      const g = this.g = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
      if (!g || !window.DecompressionStream) throw Error('no webgl2');
      const prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o)); g.attachShader(p, o); } g.linkProgram(p); return new Proxy({ p }, { get: (o, k) => k in o ? o[k] : o[k] = g.getUniformLocation(p, k) }); };
      this.main = prog(VS, FS); this.zed = prog(ZS, ZF);
      const z = this.zt = g.createTexture(); g.bindTexture(g.TEXTURE_2D, z); g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH_COMPONENT24, 1024, 1024, 0, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null);
      for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b);
      this.zf = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.zf); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, z, 0); g.bindFramebuffer(g.FRAMEBUFFER, null);
      this.hands();
    }
    // 手指或鼠标：横着拖是转，滚轮或两指是放大缩小
    hands() {
      const c = this.c, pts = new Map(); let gap = 0;
      c.addEventListener('pointerdown', e => { pts.set(e.pointerId, e.clientX); try { c.setPointerCapture(e.pointerId); } catch {} pts.set(e.pointerId, [e.clientX, e.clientY]); this.auto = false; gap = 0; });
      c.addEventListener('pointermove', e => {
        const a = pts.get(e.pointerId); if (!a) return;
        if (pts.size === 1) this.yaw += (e.clientX - a[0]) * .011;
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 2) { const [p, q] = [...pts.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (gap) this.scale(d / gap); gap = d; }
        this.wake();
      });
      for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, e => { pts.delete(e.pointerId); gap = 0; });
      c.addEventListener('wheel', e => { e.preventDefault(); this.scale(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    }
    scale(k) { this.zoom = Math.min(2.6, Math.max(.6, this.zoom * k)); this.wake(); }
    turn(k) { this.auto = false; this.yaw += k; this.wake(); }
    free() { const g = this.g; if (this.mob) { for (const p of this.mob.parts) for (const k of ['vb', 'ub', 'ib']) g.deleteBuffer(p[k]); this.mob.T.forEach(t => g.deleteTexture(t)); } this.mob = null; }
    async load(key, base = '') {
      const me = this.want = {}, g = this.g;
      const m = await read(`${base}mob/m/${key}.bin`);
      const imgs = await Promise.all(m.tex.map(async t => { const i = new Image(); i.src = `${base}mob/t/${t}.webp`; await i.decode(); return i; }));
      if (this.want !== me) return false;
      this.free();
      m.T = imgs.map(i => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, i); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); const e = g.getExtension('EXT_texture_filter_anisotropic'); if (e) g.texParameterf(g.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; });
      const buf = (T, d, u) => { const b = g.createBuffer(); g.bindBuffer(T, b); g.bufferData(T, d, u); return b; };
      for (const p of m.parts) { p.vb = buf(g.ARRAY_BUFFER, p.out.byteLength, g.DYNAMIC_DRAW); p.ub = buf(g.ARRAY_BUFFER, p.U, g.STATIC_DRAW); p.ib = buf(g.ELEMENT_ARRAY_BUFFER, p.I, g.STATIC_DRAW); }
      const n = m.bones.length; m.pose = new Float32Array(n * 7); m.from = new Float32Array(n * 7); m.F = new Float32Array(n * 12); m.S = new Float32Array(n * 12);
      for (let i = 0; i < n; i++) m.pose[i * 7 + 6] = 1;
      this.mob = m; this.clip = m.clips.wait ? 'wait' : Object.keys(m.clips)[0]; this.t = 0; this.fade = 1; this.auto = true; this.yaw = Math.PI + .35; this.zoom = 1;
      // 用待机的几个姿势量出大小，镜头从头到尾不跳
      let lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
      const len = Math.min(this.len(), 210); for (let s = 0; s < 8; s++) { this.t = len * s / 8; this.skin(0); const b = this.bounds(); for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], b[0][j]); hi[j] = Math.max(hi[j], b[1][j]); } }
      this.t = 0; m.mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]; m.span = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
      this.wake(); return true;
    }
    get clips() { return this.mob ? Object.keys(this.mob.clips) : []; }
    len() { const c = this.mob.clips[this.clip]; return c ? Math.max(...c.filter(Boolean).map(g => g.len)) - 1 : 1; }
    play(name) { if (!this.mob || !this.mob.clips[name]) return; this.mob.from.set(this.mob.pose); this.fade = 0; this.clip = name; this.t = 0; this.wake(); }
    bounds() { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (const p of this.mob.parts) for (let i = 0; i < p.out.length; i += 6) for (let j = 0; j < 3; j++) { const v = p.out[i + j]; if (v < a[j]) a[j] = v; if (v > b[j]) b[j] = v; } return [a, b]; }
    skin(yaw) {
      const m = this.mob, c = m.clips[this.clip], n = m.bones.length, idle = m.clips.wait, P = m.pose, F = m.F, S = m.S, cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (let i = 0; i < n; i++) { const [, gr, ch] = m.bones[i], g = (c && c[gr]) || (idle && idle[gr]); if (g) sample(g, ch, this.t % Math.max(1, g.len - 1), P, i); }
      if (this.fade < 1) for (let i = 0; i < n; i++) { const o = i * 7; for (let j = 0; j < 3; j++) P[o + j] = m.from[o + j] + (P[o + j] - m.from[o + j]) * this.fade; nlerp(m.from, o + 3, P, o + 3, this.fade, P, o + 3); }
      const R = new Float32Array(12);
      for (let i = 0; i < n; i++) {
        const o = i * 7, x = P[o + 3], y = P[o + 4], z = P[o + 5], w = P[o + 6], p = m.bones[i][0], f = i * 12;
        R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y + z * w); R[2] = 2 * (x * z - y * w); R[3] = 2 * (x * y - z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z + x * w); R[6] = 2 * (x * z + y * w); R[7] = 2 * (y * z - x * w); R[8] = 1 - 2 * (x * x + y * y); R[9] = P[o]; R[10] = P[o + 1]; R[11] = P[o + 2];
        if (p < 0) for (let r = 0; r < 4; r++) { const a = R[r * 3], b = R[r * 3 + 2]; F[f + r * 3] = a * cy + b * sy; F[f + r * 3 + 1] = R[r * 3 + 1]; F[f + r * 3 + 2] = -a * sy + b * cy; }
        else joint(R, 0, F, p * 12, F, f);
        joint(m.inv, f, F, f, S, f);
      }
      for (const p of m.parts) {
        const { P: V, nr: N, W, A, B, out: O } = p, M = p.rigid < 0 ? S : F;
        for (let i = 0; i < p.n; i++) {
          const a = (p.rigid < 0 ? A[i] : p.rigid) * 12, b = (p.rigid < 0 ? B[i] : p.rigid) * 12, u = W[i], v = 1 - u, x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], o = i * 6;
          for (let j = 0; j < 3; j++) {
            const c0 = M[a + j] * u + M[b + j] * v, c1 = M[a + 3 + j] * u + M[b + 3 + j] * v, c2 = M[a + 6 + j] * u + M[b + 6 + j] * v;
            O[o + j] = (x * c0 + y * c1 + z * c2 + M[a + 9 + j] * u + M[b + 9 + j] * v) * .01; O[o + 3 + j] = nx * c0 + ny * c1 + nz * c2;
          }
        }
      }
    }
    wake() { if (!this.run && !this.stopped) { this.last = 0; this.run = requestAnimationFrame(t => this.tick(t)); } }
    stop() { this.stopped = true; cancelAnimationFrame(this.run); this.run = 0; }
    start() { this.stopped = false; this.wake(); }
    tick(now) {
      this.run = 0; const dt = this.last ? Math.min(.1, (now - this.last) / 1000) : 0; this.last = now;
      if (this.mob) {
        if (!this.frozen) { this.t += dt * TICKS; this.fade = Math.min(1, this.fade + dt * TICKS / 6); const l = this.len(); if (this.t >= l) this.t %= l; if (this.auto) this.sway = (this.sway || 0) + dt; }
        this.draw();
      }
      if (!this.stopped && !(this.frozen && this.fade >= 1)) { this.run = requestAnimationFrame(t => this.tick(t)); }
    }
    draw() {
      const g = this.g, m = this.mob, c = this.c, dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(c.clientWidth * dpr) || c.width, H = Math.round(c.clientHeight * dpr) || c.height;
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const yaw = this.yaw + (this.auto && !this.frozen ? Math.sin((this.sway || 0) * .7) * .35 : 0); this.skin(yaw);
      const ar = W / H, [sx, sy, sz] = m.span, wide = Math.hypot(sx, sz * .7), size = Math.max(sy, wide / ar * .92, .01), all = Math.max(sx, sy, sz) * 1.1, dist = size * 3.1 + sz * .4, f = 2 * dist / size * .82 * this.zoom;
      const cy = Math.cos(yaw), si = Math.sin(yaw), mid = [m.mid[0] * cy + m.mid[2] * si, m.mid[1], -m.mid[0] * si + m.mid[2] * cy];
      mid[1] += Math.min(.25 * size, Math.max(0, .78 * dist / f - sy / 2)) * (this.feet === false ? 0 : 1); // 让脚落在影子上
      if (this.clip !== 'wait' || this.fade < 1) { // 跳起来、冲出去的时候镜头跟着走
        const b = this.bounds(), free = size * .16; const at = [mid[0], m.mid[1], mid[2]]; for (let j = 0; j < 3; j++) { const d = (b[0][j] + b[1][j]) / 2 - at[j]; mid[j] += Math.sign(d) * Math.max(0, Math.abs(d) - free); }
      }
      const eye = [mid[0], mid[1] - size * .05, mid[2] + dist], near = dist * .04, far = dist * 4;
      const V = mul([f / ar, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0], look(eye, mid));
      const R = all * .95, k = unit([-.55, .95, .9]), L = mul([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -1 / (2 * R), 0, 0, 0, -1, 1], look([mid[0] + k[0] * R * 2, mid[1] + k[1] * R * 2, mid[2] + k[2] * R * 2], mid));
      for (const p of m.parts) { g.bindBuffer(g.ARRAY_BUFFER, p.vb); g.bufferSubData(g.ARRAY_BUFFER, 0, p.out); }
      const pass = () => { for (const p of m.parts) { g.bindTexture(g.TEXTURE_2D, m.T[p.t]); g.bindBuffer(g.ARRAY_BUFFER, p.vb); for (const a of [0, 1]) { g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 3, g.FLOAT, false, 24, a * 12); } g.bindBuffer(g.ARRAY_BUFFER, p.ub); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 2, g.FLOAT, false, 0, 0); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, p.ib); g.drawElements(g.TRIANGLES, p.f, g.UNSIGNED_SHORT, 0); } };
      g.enable(g.DEPTH_TEST); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE0);
      g.bindFramebuffer(g.FRAMEBUFFER, this.zf); g.viewport(0, 0, 1024, 1024); g.clear(g.DEPTH_BUFFER_BIT); g.useProgram(this.zed.p); g.uniformMatrix4fv(this.zed.L, false, L); g.uniform1i(this.zed.T, 0); pass();
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      const u = this.main; g.useProgram(u.p); g.uniformMatrix4fv(u.V, false, V); g.uniformMatrix4fv(u.L, false, L); g.uniform3fv(u.eye, eye); g.uniform1f(u.gain, this.gain || .95); g.uniform1i(u.T, 0); g.uniform1i(u.Z, 1);
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.zt); g.activeTexture(g.TEXTURE0); pass();
    }
  }
  // 4×3 矩阵相乘：A 先，B 后
  function joint(A, a, B, b, O, o) {
    for (let r = 0; r < 4; r++) { const x = A[a + r * 3], y = A[a + r * 3 + 1], z = A[a + r * 3 + 2]; for (let j = 0; j < 3; j++) O[o + r * 3 + j] = x * B[b + j] + y * B[b + 3 + j] + z * B[b + 6 + j] + (r === 3 ? B[b + 9 + j] : 0); }
  }
  window.Mob3D = Mob3D;
})();
