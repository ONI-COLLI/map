// Карта города: обзор, полёт и прогулка. Вдали клетки 4×4×4 и 2×2×2 с готовой раскраской, рядом настоящие блоки.
(function () {
  const $ = id => document.getElementById(id), PHONE = matchMedia('(pointer: coarse)').matches, { BLOCKS, layers } = MC;
  const fail = t => { $('intro').hidden = false; $('bar').hidden = true; $('say').textContent = t; };
  const cv = $('gl'), gl = cv.getContext('webgl2', { antialias: !PHONE, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return fail('Браузер не поддерживает WebGL 2, поэтому карта не откроется. Обновите браузер или откройте ссылку в свежем Chrome или Safari.');
  if (location.protocol === 'file:') return fail('С диска карта не запускается. Откройте её по ссылке в интернете.');
  if (typeof DecompressionStream === 'undefined') return fail('Браузер слишком старый для этой карты. Нужен Chrome 80, Safari 16.4 или новее.');
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; }); cv.addEventListener('webglcontextrestored', () => location.reload());
  let lost = false, meta, W, H, D, UX, UY, NX, NY, NZ, OX, OY, OZ, SEA, info;
  const units = new Map(), TW = 2048;

  // ---------- блоки: у каждого кубика 16×16×16 своя палитра, номер блока занимает один байт
  let world = null;
  function openWorld(b) {
    const m = meta.world, [CX, CY, CZ] = m.dims, dir = new Int32Array(b, 0, m.vox * 2), ids = new Int32Array(b, m.vox * 8, m.light), p0 = m.vox * 8 + m.light * 4, pals = new Uint16Array(b, p0, m.pals), b0 = p0 + (m.pals + m.pals % 2) * 2, body = new Uint8Array(b, b0, m.vox * 4096), lv = new Uint8Array(b, b0 + m.vox * 4096, m.light * 1024);
    const vi = new Int32Array(CX * CY * CZ).fill(-1), li = new Int32Array(CX * CY * CZ).fill(-1); for (let i = 0; i < m.vox; i++) vi[dir[i * 2]] = i; for (let i = 0; i < m.light; i++) li[ids[i]] = i;
    const at = (x, y, z) => { if (x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return 0; const i = vi[((x >> 4) * CZ + (z >> 4)) * CY + (y >> 4)]; return i < 0 ? 0 : pals[dir[i * 2 + 1] + body[i * 4096 + ((x & 15) << 8 | (z & 15) << 4 | y & 15)]]; };
    // клетки и свет для сборки куска, с запасом в один блок
    const cut = (ux, uy, uz) => {
      const C = new Uint16Array(34 * 34 * 66), L = new Uint16Array(34 * 34 * 66).fill(0xF0F1), x0 = ux * UX - 1, y0 = uy * UY - 1, z0 = uz * UX - 1;
      for (let x = 0; x < 34; x++) for (let z = 0; z < 34; z++) { const X = x0 + x, Z = z0 + z; if (X < 0 || Z < 0 || X >= W || Z >= D) continue; const r = ((X >> 4) * CZ + (Z >> 4)) * CY, o = (x * 34 + z) * 66, v = (X & 15) << 8 | (Z & 15) << 4, l = (X & 15) >> 1 << 6 | (Z & 15) >> 1 << 3; for (let y = 0; y < 66;) { const Y = y0 + y; if (Y < 0) { y++; continue; } if (Y >= H) break; const n = Math.min(66, y + 16 - (Y & 15)), i = vi[r + (Y >> 4)], k = li[r + (Y >> 4)]; for (let j = y; j < n; j++) { const q = Y + j - y & 15; if (i >= 0) C[o + j] = pals[dir[i * 2 + 1] + body[i * 4096 + (v | q)]]; if (k >= 0) { const e = k * 1024 + (l | q >> 1); L[o + j] = lv[e] << 8 | lv[e + 512]; } } y = n; } }
      return [C, L];
    };
    for (let i = 0; i < m.vox; i++) { const k = dir[i * 2], y = k % CY, r = (k - y) / CY, z = r % CZ, x = (r - z) / CZ; unit(x >> 1, y >> 2, z >> 1).vox = true; }
    world = { at, get: (x, y, z) => info[at(x, y, z)] || undefined, cut };
  }
  function unit(x, y, z) { const k = (x * NZ + z) * NY + y; let u = units.get(k); if (!u) units.set(k, u = { k, x, y, z, of: [x * UX, y * UY, z * UX], lo: [x * UX, y * UY, z * UX], hi: [x * UX + UX, y * UY + UY, z * UX + UX], far: -1, mid: -1, vox: false, m0: null, m1: null, busy: false, lv: 2 }); return u; }

  // ---------- шейдеры
  const prog = (v, f, names) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\n' + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (const n of names.split(' ')) u[n] = gl.getUniformLocation(p, n); return { p, u }; };
  const COMMON = `precision highp float;
uniform mat4 vp; uniform vec3 of, eye, sun, am, su, lc; uniform float fog;
const vec3 NN[6]=vec3[6](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1));
vec3 amb(vec3 n){ return (mix(vec3(.36,.36,.37),vec3(.52,.60,.70),n.y*.5+.5)+vec3(.05)*abs(n.x))*am; }
float haze(vec3 p){ float q=distance(p,eye)*fog; return exp(-q*q); }
`;
  const P0 = prog(COMMON + `layout(location=0) in uvec4 a; layout(location=1) in uvec4 b; out vec3 uv; out vec3 li; out float fg;
void main(){ vec3 p=vec3(a.xyz)/48.+of, n=NN[int(b.y&7u)]; uv=vec3(float(a.w&255u)/240.,float(a.w>>8)/240.,float(b.x)+256.*float(b.y>>3));
  float o=.49+.17*float(b.w>>5), sky=float((b.w>>1)&15u)/15., s=float(b.z>>4)/15., l=float(b.z&15u)/15.;
  li=amb(n)*(.3+.7*sky)*o*o+su*s*max(dot(n,sun),0.)+lc*pow(l,1.7)*(.55+.45*o); if((b.w&1u)==1u) li=vec3(1.35);
  fg=haze(p); gl_Position=vp*vec4(p,1.); }`,
    `precision mediump float; precision mediump sampler2DArray; in highp vec3 uv; in vec3 li; in float fg; uniform sampler2DArray tex; uniform vec3 hz; uniform float gs; out vec4 o;
void main(){ vec4 c=texture(tex,uv); if(gs<.5&&c.a<.45) discard; o=vec4(sqrt(mix(hz,c.rgb*c.rgb*li,fg)),gs>.5?mix(1.,c.a,fg):1.); }`, 'vp of eye sun am su lc fog tex hz gs');
  const P1 = prog(COMMON + `layout(location=0) in uvec4 a; layout(location=1) in uvec2 b; uniform float n; uniform vec2 ts; out vec2 uv; out float fg; flat out vec3 A; flat out vec3 S; flat out vec4 cl;
void main(){ int d=int(a.w>>2)&7, k=int(a.w&3u), x=d>>1; vec2 c=vec2(k==1||k==2?1.:0.,k>1?1.:0.); vec3 q=vec3(float(a.x)+256.*float(a.w>>5),a.yz), e=vec3(0.); e[x]=(d&1)==0?1.:0.; e[x==0?2:0]=c.x; e[x==1?2:1]=c.y;
  vec3 p=(q+e)*n+of, N=NN[d]; uv=(vec2(b)+n*c)/ts; cl=vec4(vec2(b)+.1,vec2(b)+n-.1)/ts.xyxy; A=amb(N); S=su*max(dot(N,sun),0.); fg=haze(p); gl_Position=vp*vec4(p,1.); }`,
    `precision mediump float; in highp vec2 uv; in float fg; flat in vec3 A; flat in vec3 S; flat in highp vec4 cl; uniform mediump sampler2D tc, tl; uniform vec3 hz, lc; out vec4 o;
void main(){ highp vec2 t=clamp(uv,cl.xy,cl.zw), dx=dFdx(uv), dy=dFdy(uv); vec3 c=textureGrad(tc,t,dx,dy).rgb; vec4 l=textureGrad(tl,t,dx,dy); float k=.62+.38*l.b; vec3 q=A*(.3+.7*l.a)*k*k+S*l.r*k+lc*pow(l.g,1.7); q=mix(q,vec3(1.35),smoothstep(.94,1.,l.g)); o=vec4(sqrt(mix(hz,c*c*q,fg)),1.); }`, 'vp of eye sun am su lc fog n ts tc tl hz');
  const P2 = prog(`precision highp float; out vec2 q; void main(){ q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(q,.99999,1.); }`,
    `precision highp float; in vec2 q; uniform vec3 R,U,F,zn,hz,sun; uniform float day,flat_; out vec4 o; float h(vec2 p){ p=fract(p*vec2(.1031,.1130)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
void main(){ vec3 d=normalize(F+q.x*R+q.y*U); float y=flat_>.5?q.y*.5+.35:d.y; vec3 c=mix(hz,zn,pow(clamp(y,0.,1.),.6));
  if(flat_<.5){ float k=max(dot(d,sun),0.); c+=vec3(1.,.8,.5)*(smoothstep(.9988,.9992,k)*.9+pow(k,40.)*.18)*day; if(day<.5&&d.y>0.){ vec2 g=vec2(atan(d.z,d.x)*57.,d.y*60.), f=fract(g)-.5; if(h(floor(g)+7.)>.97&&max(abs(f.x),abs(f.y))<.12) c+=vec3(.6)*smoothstep(0.,.2,d.y); } }
  o=vec4(sqrt(c),1.); }`, 'R U F zn hz sun day flat_');
  const P3 = prog(`precision highp float; uniform mat4 vp; layout(location=0) in vec3 a; out vec3 q; void main(){ q=a; gl_Position=vp*vec4(a,1.); }`, `precision highp float; in vec3 q; uniform vec3 hz, sc, eye; uniform float fog; out vec4 o; void main(){ float f=distance(q,eye)*fog; o=vec4(sqrt(mix(hz,sc,exp(-f*f))),1.); }`, 'vp eye fog hz sc');
  const none = gl.createVertexArray();

  // ---------- текстуры и вершины
  function blockTextures() {
    const A = gl.TEXTURE_2D_ARRAY, soft = new Set(); for (const b of Object.values(BLOCKS)) if (b.glass) for (const k of ['side', 'top', 'bottom']) soft.add(b[k]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(A, gl.createTexture()); gl.texStorage3D(A, 4, gl.RGBA8, 16, 16, layers.length);
    const sea = new Set(['water', 'bubble_column'].flatMap(b => BLOCKS[b] ? [BLOCKS[b].side, BLOCKS[b].top, BLOCKS[b].bottom] : [])); // вода рисуется непрозрачной: так она одинаковая вблизи и вдали
    layers.forEach((d, i) => { if (sea.has(i)) d = d.map((v, k) => k % 4 === 3 ? 255 : v); for (let l = 0, n = 16; l < 4; l++, n >>= 1) { if (l) { const p = d; d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 0; const c = [0, 0, 0]; for (const o of [0, 1, 2 * n, 2 * n + 1]) { const q = (y * 4 * n + x * 2 + o) * 4, w = p[q + 3] + 1; a += w; for (let k = 0; k < 3; k++) c[k] += p[q + k] * w; } const q = (y * n + x) * 4; for (let k = 0; k < 3; k++) d[q + k] = c[k] / a; d[q + 3] = Math.min(255, (a / 4 - 1) * (soft.has(i) ? 1 : 1.35)); } } gl.texSubImage3D(A, l, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, d instanceof Uint8Array ? d : new Uint8Array(d)); } });
    for (const [k, v] of [[gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(A, k, v);
  }
  const atlas = (slot, d, fmt, type, lv) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2); gl.texStorage2D(gl.TEXTURE_2D, lv, fmt === gl.RGB ? gl.RGB565 : gl.RGBA4, d.TW, d.TH); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, d.TW, d.TH, fmt, type, fmt === gl.RGB ? d.C : d.L); gl.generateMipmap(gl.TEXTURE_2D); for (const [k, v] of [[gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  let quads = null;
  function makeIndex(n) { const a = new Uint32Array(n * 6); for (let i = 0, k = 0; i < n; i++) { const v = i * 4; a[k++] = v; a[k++] = v + 1; a[k++] = v + 2; a[k++] = v; a[k++] = v + 2; a[k++] = v + 3; } quads = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quads); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW); }
  function buffer(V, near) { const vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); if (near) { gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_SHORT, 12, 0); gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_BYTE, 12, 8); } else { gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_BYTE, 8, 0); gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_SHORT, 8, 4); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quads); gl.bindVertexArray(null); return { vao, vb }; }
  const free = m => { if (m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); } return null; };
  const quad = (a, b) => gl.drawElements(gl.TRIANGLES, (b - a) * 6, gl.UNSIGNED_INT, a * 24);

  // ---------- загрузка: сначала дальний план, потом остальное в фоне
  let far = null, mid = null, loader, maker, got = 0, total = 0, stage = 0; const jobs = new Set();
  const tell = () => { const mb = v => (v / 1e6).toFixed(1).replace('.', ','); if (!far) { $('say').textContent = `Загружаю карту: ${mb(got)} из ${mb(total)} МБ`; $('fill').style.transform = `scaleX(${Math.min(1, got / total)})`; } else { $('more').hidden = !!world; $('more').textContent = `Подгружаю детали: ${Math.min(99, Math.round(got / total * 100))}%`; } };
  async function start() {
    const r = await fetch('data/meta.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('нет файла с описанием карты'); meta = await r.json();
    ({ W, H, D } = meta); [UX, UY, NX, NY, NZ] = meta.unit; [OX, OY, OZ] = meta.at; SEA = 62 - OY + .9;
    info = meta.pal.map(p => { if (!p) return null; const [b, s, d, ax] = p, B = BLOCKS[b]; return { b, s, d, ax, ru: B.ru, side: B.side, top: B.top, bottom: B.bottom, trap: B.trap ?? -1, hi: B.hi ?? -1, log: !!B.log, glass: !!B.glass, cut: !!B.cut, glow: !!B.glow, water: /^(water|bubble_column)$/.test(b), cube: s === 'cube', full: s === 'cube' && !B.glass && !B.cut }; });
    const cols = meta.cols.map(c => c.slice()); for (const i of meta.glass) cols[i] = cols[i].map((v, k) => v * .5 + [16, 24, 32][k] * .5 | 0);
    blockTextures(); makeIndex(meta.far.faces);
    loader = new Worker('js/worker.js?v=4'); maker = new Worker('js/worker.js?v=4'); maker.postMessage({ info }); loader.onmessage = maker.onmessage = e => take(e.data); loader.onerror = maker.onerror = e => fail('Карта не запустилась: ' + (e.message || 'ошибка в фоновой работе') + '. Обновите страницу.');
    const file = n => new URL(`data/${n}.bin?v=${meta.v}`, location.href).href;
    const order = [['far', () => ({ lod: 'far', url: file('far'), m: { ...meta.far, unit: meta.unit }, cols, TW })], ['mid', () => ({ lod: 'mid', url: file('mid'), m: { ...meta.mid, unit: meta.unit }, cols, TW })], ['world', () => ({ world: file('world') })]];
    next = () => { const o = order[stage++]; if (!o) return; total = meta.size[o[0]] + (stage === 3 ? meta.size.mid : 0); if (stage === 2) { got = 0; total = meta.size.mid + meta.size.world; } if (stage === 3) total = meta.size.mid + meta.size.world; loader.postMessage(o[1]()); tell(); }; next();
  }
  let next = () => {};
  function take(d) {
    if (d.got) { got += d.got; tell(); return; }
    if (d.error) { if (!far) return fail('Карта не загрузилась: ' + d.error + '. Проверьте интернет и обновите страницу.'); $('more').hidden = false; $('more').textContent = 'Детали не загрузились. Обновите страницу.'; return; }
    if (d.V && d.id !== undefined) { jobs.delete(d.id); const u = units.get(d.id); u.busy = false; if (u.d < R0 + 60) { free(u.m0); u.m0 = { ...buffer(d.V, true), off: d.off }; } dirty = true; return; }
    if (d.name === 'far') {
      far = { ...buffer(d.V, false), start: d.start, n: meta.far.units, list: [], TH: d.TH }; atlas(1, d, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, 3); atlas(2, d, gl.RGBA, gl.UNSIGNED_SHORT_4_4_4_4, 3);
      for (let i = 0; i < far.n; i++) { const u = unit(d.hd[i * 10], d.hd[i * 10 + 1], d.hd[i * 10 + 2]); u.far = i; far.list.push(u); }
      $('intro').hidden = true; document.body.classList.add('ready'); view('home', true);
    } else if (d.name === 'mid') {
      mid = { hd: d.hd, p: d.planes, TH: d.TH }; atlas(3, d, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, 2); atlas(4, d, gl.RGBA, gl.UNSIGNED_SHORT_4_4_4_4, 2); for (let i = 0; i < meta.mid.units; i++) unit(d.hd[i * 10], d.hd[i * 10 + 1], d.hd[i * 10 + 2]).mid = i;
    } else if (d.name === 'world') { openWorld(d.b); $('more').hidden = true; }
    dirty = true; tell(); next();
  }
  function midMesh(u) { const F = meta.mid.faces, per = TW / 2, h = u.mid * 10 + 3, a = mid.hd[h], n = mid.hd[h + 6] - a, V = new Uint32Array(n * 8), p = mid.p; for (let i = 0; i < n; i++) { const f = a + i, w = p[f] | p[F + f] << 8 | p[2 * F + f] << 16, t = f % per * 2 | (f / per | 0) * 2 << 16, d = p[3 * F + f] << 2; for (let c = 0; c < 4; c++) { V[i * 8 + c * 2] = w | (d | c) << 24; V[i * 8 + c * 2 + 1] = t; } } u.m1 = { ...buffer(V, false), off: Array.from({ length: 7 }, (_, i) => mid.hd[h + i] - a) }; }

  // ---------- камера и время суток
  const M = {
    mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; },
    persp(f, as, n, r) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); },
    look(e, d) { const nz = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = nz(d.map(v => -v)), x = nz(cr([0, 1, 0], z)), y = cr(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x, e), -dt(y, e), -dt(z, e), 1]); },
  };
  const TIMES = [
    { n: 'День', am: [1, 1, 1], su: [1.22, 1.10, .90], lc: [.25, .18, .10], hz: [.52, .70, .88], zn: [.11, .30, .72], day: 1 },
    { n: 'Вечер', am: [.42, .42, .56], su: [.85, .40, .16], lc: [1.0, .68, .36], hz: [.80, .36, .17], zn: [.10, .10, .26], day: .6 },
    { n: 'Ночь', am: [.13, .16, .28], su: [.07, .09, .16], lc: [1.75, 1.16, .62], hz: [.012, .020, .050], zn: [.002, .004, .016], day: 0 }];
  let time = 0, dirty = true, R0 = PHONE ? 64 : 128, R1 = PHONE ? 260 : 420, scale = 1, ms = 16, slow = 27, last = 0;
  const cam = { yaw: .62, pitch: .36, dist: 1200, t: [W / 2, 40, D / 2] };
  const dirOf = () => { const c = Math.cos(cam.pitch); return [-Math.sin(cam.yaw) * c, -Math.sin(cam.pitch), -Math.cos(cam.yaw) * c]; };
  const eyeOf = () => { if (walk) return [walk.x, walk.eye, walk.z]; const d = dirOf(); return cam.t.map((v, i) => v - d[i] * cam.dist); };
  let stats = {};

  function paint() {
    const T = TIMES[time], r = Math.min(devicePixelRatio || 1, PHONE ? 1.75 : 2) * scale, w = Math.max(1, cv.clientWidth * r | 0), h = Math.max(1, cv.clientHeight * r | 0), eye = eyeOf(), dir = dirOf(), fov = walk ? 1.15 : w < h ? .95 : .72;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    // расстояния и уровни подробности
    let min = 1e9; const all = [...units.values()]; for (const u of all) { u.d = Math.hypot(...eye.map((v, i) => Math.max(u.lo[i] - v, 0, v - u.hi[i]))); if (u.d < min) min = u.d; }
    const near = Math.max(walk ? .12 : .3, .3 * min), vw = M.look(eye, dir), vp = M.mul(M.persp(fov, w / h, near, walk ? 2600 : cam.dist * 2 + 900), vw), row = i => [vp[i], vp[4 + i], vp[8 + i], vp[12 + i]], e = row(3), PL = [0, 1].flatMap(i => [1, -1].map(s => row(i).map((v, n) => e[n] + v * s))); PL.push(e.map((v, n) => v + row(2)[n]));
    cam.vp = vp; const l0 = [], l1 = []; let made = 0; const want = [], t0 = performance.now();
    for (const u of all) {
      u.see = PL.every(p => p[0] * (p[0] > 0 ? u.hi[0] : u.lo[0]) + p[1] * (p[1] > 0 ? u.hi[1] : u.lo[1]) + p[2] * (p[2] > 0 ? u.hi[2] : u.lo[2]) + p[3] > 0);
      if (u.m0 && u.d > R0 + 60) u.m0 = free(u.m0); if (u.m1 && u.d > R1 + 90) u.m1 = free(u.m1);
      if (world && u.vox && u.d < R0 + (u.lv === 0 ? 14 : 0)) { if (u.m0) { u.lv = 0; if (u.see) l0.push(u); continue; } if (!u.busy) want.push(u); }
      if (mid && u.mid >= 0 && u.d < R1 + (u.lv === 1 ? 20 : 0)) { if (!u.m1 && made < 6 && (!made || performance.now() - t0 < 4)) { midMesh(u); made++; } if (u.m1) { u.lv = 1; if (u.see) l1.push(u); continue; } }
      u.lv = 2;
    }
    if (want.length && jobs.size < 3) { want.sort((a, b) => a.d - b.d + (b.see - a.see) * 40); for (const u of want.slice(0, 1)) { const [cells, light] = world.cut(u.x, u.y, u.z); u.busy = true; jobs.add(u.k); maker.postMessage({ id: u.k, cells, light }, [cells.buffer, light.buffer]); } }
    more = made > 0 || want.length > 0 || jobs.size > 0;

    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); let calls = 0, tris = 0;
    const fog = walk ? (T.day > .5 ? .0009 : .0011) : 0, use = P => { gl.useProgram(P.p); const u = P.u; gl.uniformMatrix4fv(u.vp, false, vp); gl.uniform3fv(u.eye, eye); gl.uniform1f(u.fog, fog); gl.uniform3fv(u.hz, T.hz); if (u.sun) { gl.uniform3fv(u.sun, meta.sun); gl.uniform3fv(u.am, T.am); gl.uniform3fv(u.su, T.su); gl.uniform3fv(u.lc, T.lc); } return u; };
    // соседние стороны, повёрнутые к камере, идут одним вызовом
    const sides = (u, off, k) => { for (let i = 0; i < 6; i++) { const j = i; while (i < 6 && (i & 1 ? eye[i >> 1] < u.hi[i >> 1] : eye[i >> 1] > u.lo[i >> 1])) i++; if (off[k + i] > off[k + j]) { quad(off[k + j], off[k + i]); calls++; tris += (off[k + i] - off[k + j]) * 2; } } };
    l0.sort((a, b) => a.d - b.d);
    if (l0.length) { const u = use(P0); gl.uniform1i(u.tex, 0); gl.uniform1f(u.gs, 0); for (const q of l0) { gl.uniform3fv(u.of, q.of); gl.bindVertexArray(q.m0.vao); sides(q, q.m0.off, 0); if (q.d < 44) sides(q, q.m0.off, 6); } }
    const u1 = use(P1); if (l1.length) { l1.sort((a, b) => a.d - b.d); gl.uniform1i(u1.tc, 3); gl.uniform1i(u1.tl, 4); gl.uniform1f(u1.n, 2); gl.uniform2f(u1.ts, TW, mid.TH); for (const q of l1) { gl.uniform3fv(u1.of, q.of); gl.bindVertexArray(q.m1.vao); sides(q, q.m1.off, 0); } }
    gl.uniform1i(u1.tc, 1); gl.uniform1i(u1.tl, 2); gl.uniform1f(u1.n, 4); gl.uniform2f(u1.ts, TW, far.TH); gl.uniform3f(u1.of, 0, 0, 0); gl.bindVertexArray(far.vao);
    for (let d = 0; d < 6; d++) { let a = -1, b = -1; const s = far.start, n = far.n, ax = d >> 1, flush = () => { if (a >= 0 && b > a) { quad(a, b); calls++; tris += (b - a) * 2; } a = -1; }; for (let i = 0; i < n; i++) { const q = far.list[i], ok = q.lv === 2 && q.see && (d & 1 ? eye[ax] < q.hi[ax] : eye[ax] > q.lo[ax]); if (ok) { if (a < 0) a = s[d * n + i]; b = s[d * n + i + 1]; } else flush(); } flush(); }
    if (walk) { const u = use(P3); gl.uniform3fv(u.sc, meta.cols[meta.water].map((v, i) => (v / 255) ** 2 * ([.52, .60, .70][i] * T.am[i] + T.su[i] * meta.sun[1]))); gl.bindVertexArray(sea()); gl.drawArrays(gl.TRIANGLES, 0, 24); }
    { const u = P2.u, t = Math.tan(fov / 2); gl.useProgram(P2.p); gl.bindVertexArray(none); gl.depthFunc(gl.LEQUAL); gl.uniform3fv(u.R, [vw[0], vw[4], vw[8]].map(v => v * t * w / h)); gl.uniform3fv(u.U, [vw[1], vw[5], vw[9]].map(v => v * t)); gl.uniform3fv(u.F, dir); gl.uniform3fv(u.zn, T.zn); gl.uniform3fv(u.hz, T.hz); gl.uniform3fv(u.sun, meta.sun); gl.uniform1f(u.day, T.day); gl.uniform1f(u.flat_, walk ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS); }
    if (l0.length) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); const u = use(P0); gl.uniform1i(u.tex, 0); gl.uniform1f(u.gs, 1); for (let i = l0.length - 1; i >= 0; i--) { const q = l0[i], o = q.m0.off, b = q.d < 44 ? 14 : 13; if (o[b] > o[12]) { gl.uniform3fv(u.of, q.of); gl.bindVertexArray(q.m0.vao); quad(o[12], o[b]); calls++; tris += (o[b] - o[12]) * 2; } } gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.bindVertexArray(null); stats = { calls, tris, l0: l0.length, l1: l1.length, want: want.length, w, h };
  }
  let more = false, seaV = null;
  function sea() { if (seaV) return seaV; const F = 4000, y = SEA, v = []; for (const [a, b, c, d] of [[-F, -F, W + F, 0], [-F, D, W + F, D + F], [-F, 0, 0, D], [W, 0, W + F, D]]) v.push(a, y, b, c, y, b, c, y, d, a, y, b, c, y, d, a, y, d); seaV = gl.createVertexArray(); gl.bindVertexArray(seaV); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); return seaV; }

  // ---------- прогулка и полёт
  let walk = null, glide = null; const held = new Set(), stick = { x: 0, y: 0, id: -1 }, PASS = /door|gate|lamp|rod|trap(?!T)|ladder|torch|bush|btn|sign|lever|carpet|rail|plate|pot|plant|pad/;
  function hits(x, y, z) {
    for (let i = Math.floor(x - .28); i <= Math.floor(x + .28); i++) for (let k = Math.floor(z - .28); k <= Math.floor(z + .28); k++) for (let j = Math.floor(y); j <= Math.floor(y + 1.7); j++) { const c = world.get(i, j, k); if (!c || PASS.test(c.s) || /water|bubble/.test(c.b)) continue; const a = c.s === 'slabT' ? .5 : 0, b = c.s === 'slab' ? .5 : c.s === 'panel' ? .375 : 1; if (y < j + b && y + 1.7 > j + a) return true; }
    return y < (x < 0 || z < 0 || x > W || z > D ? SEA : 0);
  }
  const wish = () => { let f = held.has('KeyW') - held.has('KeyS') - stick.y, s = held.has('KeyD') - held.has('KeyA') + stick.x; const l = Math.max(1, Math.hypot(f, s)); f /= l; s /= l; return [-Math.sin(cam.yaw) * f + Math.cos(cam.yaw) * s, -Math.cos(cam.yaw) * f - Math.sin(cam.yaw) * s, f]; };
  function flyStep(dt) {
    const [x, z, f] = wish(), sp = walk.fast ? 85 : 28, k = 1 - Math.exp(-dt * 6), up = held.has('Space') - held.has('ShiftLeft') - (stick.id >= 0 || held.size ? Math.sin(cam.pitch) * f * .9 : 0), to = [x * sp, up * sp * .8, z * sp], K = ['x', 'y', 'z'];
    for (let i = 0; i < 3; i++) { walk.v[i] += (to[i] - walk.v[i]) * k; let m = walk.v[i] * dt; while (Math.abs(m) > 1e-5) { const q = Math.sign(m) * Math.min(.3, Math.abs(m)), p = { x: walk.x, y: walk.y, z: walk.z }, stuck = hits(p.x, p.y, p.z); p[K[i]] += q; if (!stuck && hits(p.x, p.y, p.z)) { walk.v[i] = 0; break; } walk[K[i]] = p[K[i]]; m -= q; } }
    walk.x = Math.max(-300, Math.min(W + 300, walk.x)); walk.z = Math.max(-300, Math.min(D + 300, walk.z)); walk.y = Math.max(0, Math.min(620, walk.y)); walk.eye = walk.y + 1.6;
  }
  function step(dt) {
    if (walk.fly) return flyStep(dt);
    const [wx, wz] = wish(), v = (held.has('ShiftLeft') || walk.fast ? 11 : 5.5) * dt, dx = wx * v, dz = wz * v, at = world.get(Math.floor(walk.x), Math.floor(walk.y + .4), Math.floor(walk.z)), wet = at && /water|bubble/.test(at.b), ground = hits(walk.x, walk.y - .05, walk.z);
    for (const [a, b] of [[dx, 0], [0, dz]]) { if (!hits(walk.x + a, walk.y, walk.z + b)) { walk.x += a; walk.z += b; } else if ((ground || wet) && (a || b)) for (const up of [.51, 1.01]) if (!hits(walk.x, walk.y + up, walk.z) && !hits(walk.x + a, walk.y + up, walk.z + b)) { walk.x += a; walk.z += b; walk.y += up; break; } }
    if (wet) walk.vy = at.b === 'bubble_column' ? 9 : held.has('Space') ? 5 : -5; else if (ground && walk.vy <= 0) walk.vy = held.has('Space') ? 8.2 : 0; else walk.vy = Math.max(-30, walk.vy - 25 * dt);
    let m = walk.vy * dt; while (Math.abs(m) > 1e-4) { const q = Math.sign(m) * Math.min(.2, Math.abs(m)); if (hits(walk.x, walk.y + q, walk.z)) { if (q < 0) walk.y = Math.max(Math.round((walk.y + q) * 2) / 2 - (hits(walk.x, Math.round((walk.y + q) * 2) / 2, walk.z) ? -.5 : 0), 0); walk.vy = 0; break; } walk.y += q; m -= q; }
    walk.eye += (walk.y + 1.6 - walk.eye) * Math.min(1, dt * 14);
  }
  const NEED = 'Подождите немного: блоки ещё загружаются.';
  function enter(fly, p) {
    if (!world) { toast(NEED); return; } glide = null; card(null);
    if (!p) { if (fly) { const d = dirOf(), k = Math.min(cam.dist, 420); p = cam.t.map((v, i) => v - d[i] * k); p[1] = Math.max(SEA + 2, Math.min(600, p[1])); } else p = walk ? [walk.x, walk.y, walk.z] : [2012.5 - OX, 63 - OY, 2222.5 - OZ, 3.14]; }
    const keep = walk; walk = { x: p[0], y: p[1], z: p[2], eye: p[1] + 1.6, v: [0, 0, 0], vy: 0, fly, fast: false };
    if (p.length > 3) { cam.yaw = p[3]; cam.pitch = .02; } else if (!fly && !keep) cam.pitch = .02;
    for (let n = 0; n < 200 && hits(walk.x, walk.y, walk.z); n++) walk.y += .5; walk.eye = walk.y + 1.6; mode();
  }
  function leave() { if (!walk) return; const d = dirOf(); cam.pitch = Math.max(.25, cam.pitch); cam.dist = 160; cam.t = [walk.x + d[0] * 40, Math.max(28, walk.y - 10), walk.z + d[2] * 40]; walk = null; mode(); }
  function mode() { const m = walk ? walk.fly ? 'fly' : 'walk' : 'map'; document.body.dataset.mode = m; for (const b of ['map', 'fly', 'walk']) $(b).setAttribute('aria-pressed', b === m); if (!walk) $('toast').hidden = true; held.clear(); stick.id = -1; stick.x = stick.y = 0; $('fast').setAttribute('aria-pressed', !!walk?.fast); $('up').setAttribute('aria-label', m === 'fly' ? 'Выше' : 'Прыжок'); if (m !== 'map' && !mode[m]) { mode[m] = 1; toast(PHONE ? 'Слева палец ведёт, справа поворачивает взгляд.' : m === 'fly' ? 'W A S D лететь, пробел вверх, Shift вниз, мышь поворачивает. Esc: назад к карте.' : 'W A S D идти, Shift бегом, пробел прыжок. Esc: назад к карте.', 5000); } dirty = true; }
  let tt = 0; function toast(t, n = 2600) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => { $('toast').hidden = true; }, n); }

  // ---------- места и подпись дома по касанию
  function go(t, dist, yaw = cam.yaw, pitch = cam.pitch, now) { if (walk) { walk = null; mode(); } let dy = (yaw - cam.yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2; const to = { t, dist, yaw: cam.yaw + dy, pitch }; if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(cam, to, { t: t.slice() }); dirty = true; return; } glide = { a: { t: cam.t.slice(), dist: cam.dist, yaw: cam.yaw, pitch: cam.pitch }, b: to, k: 0 }; }
  function view(id, now) { if (id === 'home') { const a = cv.clientWidth / (cv.clientHeight || 1); go(a < 1 ? [W * .5, 110, D * .53] : [W * .52, 140, D * .54], (a < 1 ? 1420 + 560 * (1 / a - 1) : 1450) * Math.hypot(W, D) / 1189, .62, a < 1 ? .5 : .4, now); return; } const p = meta.places[id]; go([p.t[0] - OX, p.t[1] - OY, p.t[2] - OZ], p.r * (cv.clientWidth < cv.clientHeight ? 1.45 : 1), p.yaw, p.pitch); }
  function ray(px, py) { const b = cv.getBoundingClientRect(), t = Math.tan((cv.width < cv.height ? .95 : .72) / 2), a = b.width / b.height, x = ((px - b.left) / b.width * 2 - 1) * t * a, y = (1 - (py - b.top) / b.height * 2) * t, d = dirOf(), r = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)], u = [r[1] * d[2] - r[2] * d[1], r[2] * d[0] - r[0] * d[2], r[0] * d[1] - r[1] * d[0]], v = d.map((q, i) => q + r[i] * x + u[i] * y), l = Math.hypot(...v); return v.map(q => q / l); }
  function pick(o, d) { // первый блок по лучу
    let t0 = 0; [W, H, D].forEach((m, i) => { if (o[i] < 0 && d[i] > 0) t0 = Math.max(t0, -o[i] / d[i]); if (o[i] > m && d[i] < 0) t0 = Math.max(t0, (m - o[i]) / d[i]); }); o = o.map((v, i) => v + d[i] * (t0 + .01));
    const p = o.map(Math.floor), s = d.map(Math.sign), n = d.map((v, i) => v ? ((v > 0 ? p[i] + 1 : p[i]) - o[i]) / v : 1e9), q = d.map(v => v ? Math.abs(1 / v) : 1e9);
    for (let k = 0; k < 2600; k++) { const c = world.get(...p); if (c) return { c, p }; const i = n[0] < n[1] ? n[0] < n[2] ? 0 : 2 : n[1] < n[2] ? 1 : 2; p[i] += s[i]; n[i] += q[i]; if (p[1] < 0) return; }
  }
  // схематика в этой точке мира: коробки файла, в которые не попадают соседи. Недостроенная часть высотки уже стоит в мире, у неё берём файл достройки
  const near = (q, w, m) => w[0] >= q.at[0] - m && w[2] >= q.at[2] - m && w[0] < q.at[0] + q.s[0] + m && w[2] < q.at[2] + q.s[2] + m, inBox = (q, w) => { const [x, y, z] = w.map((v, i) => v - q.at[i]), b = q.b; for (let i = 0; i < b.length; i += 6) if (x >= b[i] && y >= b[i + 1] && z >= b[i + 2] && x < b[i] + b[i + 3] && y < b[i + 1] + b[i + 4] && z < b[i + 2] + b[i + 5]) return true; return false; };
  function shemAt(w) { const S = meta.shem || [], y = w[1]; return S.find(q => near(q, w, 0) && inBox(q, w)) || S.find(q => q.d === '3-doma' && y < q.at[1] && near(q, w, 0)) || S.find(q => q.d === '3-doma' && q.at[1] > 66 && y > 62 && y < q.at[1] + q.s[1] && near(q, w, 6)); }
  let spot = null;
  function tap(x, y) { if (!world) { toast(NEED); return; } const h = pick(eyeOf(), ray(x, y)); if (!h) { card(null); return; } const w = [h.p[0] + OX, h.p[1] + OY, h.p[2] + OZ]; let best = null; for (const q of meta.parts) if (w.every((v, i) => v >= q.a[i] && v <= q.b[i]) && (!best || q.v < best.v)) best = q; const wet = /water/.test(h.c.b), q = shemAt(w) || wet && best && /^(Канал, участок|Водослив|Круглая шахта)/.test(best.n) && (meta.shem || []).find(q => q.n === best.n); card({ q, name: q ? q.n : wet ? 'Вода' : 'Окрестности', w, p: h.p, part: best }); }
  function card(s) { spot = s; $('card').hidden = !s; if (s) { $('cname').textContent = s.name; const [x, y, z] = s.q ? s.q.at : s.w; $('cwhat').textContent = s.q ? 'Начало схематики' : 'Схематики здесь нет. Вы нажали на точку'; $('cpos').textContent = `X ${x}   Y ${y}   Z ${z}`; $('cfile').textContent = s.q ? s.q.f + '.litematic' : ''; $('cfile').hidden = !s.q; } }
  $('cgo').onclick = () => { const [x, y, z] = spot.p; let Y = y + 1; enter(false, [x + .5, Y, z + .5]); };
  $('csee').onclick = () => { const p = spot.part; card(null); if (p && p.v < 3e6) { const s = p.b.map((v, i) => v - p.a[i] + 1); go(p.a.map((v, i) => v + s[i] / 2 - [OX, OY, OZ][i]), Math.max(60, Math.hypot(...s) * (cv.clientWidth < cv.clientHeight ? 1.35 : .95)), cam.yaw, .3); } };
  $('cx').onclick = () => card(null);

  // ---------- управление
  const ptr = new Map(); let pinch = null, down = null;
  const pan = (dx, dy) => { const k = cam.dist * (cv.clientWidth < cv.clientHeight ? .95 : .72) / cv.clientHeight, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), f = dy / Math.max(.35, Math.sin(Math.max(.1, cam.pitch))); cam.t[0] = Math.max(-60, Math.min(W + 60, cam.t[0] + (-dx * c - f * s) * k)); cam.t[2] = Math.max(-60, Math.min(D + 60, cam.t[2] + (dx * s - f * c) * k)); };
  const zoom = f => { cam.dist = Math.max(14, Math.min(2300 * Math.hypot(W, D) / 1189, cam.dist * f)); };
  const turn = (dx, dy, k) => { cam.yaw -= dx * k; cam.pitch = Math.max(walk ? -1.5 : .04, Math.min(1.5, cam.pitch + dy * k)); };
  cv.addEventListener('pointerdown', e => {
    glide = null; try { cv.setPointerCapture(e.pointerId); } catch { /* уже захвачено */ } $('places').hidden = true; $('more-places').setAttribute('aria-expanded', false);
    if (walk && e.pointerType !== 'mouse' && stick.id < 0 && e.clientX < innerWidth * .45) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); return; }
    if (walk && e.pointerType === 'mouse') { try { cv.requestPointerLock?.()?.catch?.(() => {}); } catch { /* останется перетаскивание */ } }
    ptr.set(e.pointerId, [e.clientX, e.clientY]); down = ptr.size === 1 ? [e.clientX, e.clientY, performance.now()] : null; pinch = null; dirty = true;
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = Math.abs(x) < .12 ? 0 : x; stick.y = Math.abs(y) < .12 ? 0 : y; $('knob').style.transform = `translate(${x * 40}px,${y * 40}px)`; return; }
    const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 9) down = null;
    if (walk) { if (document.pointerLockElement !== cv) turn(e.pointerType === 'mouse' ? -dx : dx, e.pointerType === 'mouse' ? -dy : dy, e.pointerType === 'mouse' ? .004 : -.0058); }
    else if (ptr.size === 2) { const [a, b] = [...ptr.values()], q = [Math.hypot(a[0] - b[0], a[1] - b[1]), Math.atan2(a[1] - b[1], a[0] - b[0])]; if (pinch) { zoom(pinch[0] / Math.max(1, q[0])); let r = q[1] - pinch[1]; if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; cam.yaw += r; } pinch = q; pan(dx / 2, dy / 2); }
    else if (e.pointerType === 'mouse' && (e.buttons & 6 || e.shiftKey)) pan(dx, dy); else turn(dx, dy, .0062);
    dirty = true;
  });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { if (e.pointerId === stick.id) { stick.id = -1; stick.x = stick.y = 0; $('knob').style.transform = ''; $('stick').classList.remove('on'); $('stick').style.left = $('stick').style.top = ''; return; } if (t === 'pointerup' && down && !walk && ptr.size === 1 && performance.now() - down[2] < 350 && e.button === 0) tap(e.clientX, e.clientY); ptr.delete(e.pointerId); pinch = null; down = null; });
  addEventListener('mousemove', e => { if (walk && document.pointerLockElement === cv) turn(e.movementX, e.movementY, .0024); });
  cv.addEventListener('contextmenu', e => e.preventDefault()); for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); if (!walk) { glide = null; zoom(Math.exp(e.deltaY * .0011)); dirty = true; } }, { passive: false });
  addEventListener('keydown', e => { if (e.code === 'Escape') { $('places').hidden = true; if (walk) leave(); card(null); return; } if (!walk || !/^(Key[WASD]|Space|ShiftLeft)$/.test(e.code) || e.ctrlKey || e.metaKey) return; e.preventDefault(); held.add(e.code); }); addEventListener('keyup', e => held.delete(e.code)); addEventListener('blur', () => held.clear());
  for (const [id, code] of [['up', 'Space'], ['down', 'ShiftLeft']]) { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); held.add(code); try { b.setPointerCapture(e.pointerId); } catch { /* палец уже поднят */ } }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => held.delete(code)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  $('fast').onclick = () => { if (walk) { walk.fast = !walk.fast; $('fast').setAttribute('aria-pressed', walk.fast); } };
  $('map').onclick = () => walk ? leave() : view('home'); $('fly').onclick = () => { if (!walk?.fly) enter(true, walk ? [walk.x, walk.y + 1, walk.z] : null); }; $('walk').onclick = () => { if (!walk || walk.fly) enter(false, walk ? [walk.x, walk.y, walk.z] : null); };
  const setTime = i => { time = i; $('time').textContent = TIMES[i].n; document.body.classList.toggle('dark', i > 0); dirty = true; }; $('time').onclick = () => setTime((time + 1) % 3);
  $('more-places').onclick = () => { const p = $('places'); p.hidden = !p.hidden; $('more-places').setAttribute('aria-expanded', !p.hidden); if (!p.childElementCount && meta) p.append(...meta.places.map((q, i) => { const b = document.createElement('button'); b.textContent = q.n; b.onclick = () => { p.hidden = true; $('more-places').setAttribute('aria-expanded', false); card(null); view(i); }; return b; })); };
  new ResizeObserver(() => { dirty = true; }).observe(cv);

  // ---------- кадр: карту рисуем только когда что-то изменилось, это бережёт батарею
  let hud = 0;
  function frame(t) {
    requestAnimationFrame(frame); const real = Math.max(0, t - last); last = t; if (!far || lost) return; let dt = Math.min(.1, real / 1000);
    if (glide) { glide.k = Math.min(1, glide.k + dt / 1.1); const k = 1 - (1 - glide.k) ** 3, { a, b } = glide, m = (p, q) => p + (q - p) * k; cam.t = a.t.map((v, i) => m(v, b.t[i])); cam.dist = Math.exp(m(Math.log(a.dist), Math.log(b.dist))); cam.yaw = m(a.yaw, b.yaw); cam.pitch = m(a.pitch, b.pitch); if (glide.k >= 1) glide = null; dirty = true; }
    if (walk) { while (dt > 0) { step(Math.min(dt, .02)); dt -= .02; } if (t - hud > 150) { hud = t; $('pos').textContent = `X ${Math.floor(walk.x) + OX}  Y ${Math.floor(walk.y) + OY}  Z ${Math.floor(walk.z) + OZ}`; } }
    if (!walk && !dirty && !more) return; dirty = false;
    // если устройство не успевает, рисуем чуть мельче и ближе
    if (real < 400) ms += (real - ms) * .06; if (ms > slow) { if (scale > .6) scale -= .08; else if (slow < 40 && ms > 31.5 && ms < 35.5) { slow = 42; scale = 1; } /* телефон сам держит 30 кадров, мельчить незачем */ else if (R0 > 40) { R0 -= 12; R1 -= 40; } ms = 20; } else if (ms < 17.6 && scale < 1) { scale = Math.min(1, scale + .02); }
    paint();
  }
  window.karta = { cam, paint, enter, leave, step, hits, go, view, setTime, tap, pick, held, stick, units, get stats() { return stats; }, get walk() { return walk; }, get world() { return world; }, get ready() { return !!world; }, set R0(v) { R0 = v; }, set R1(v) { R1 = v; }, get lod() { return [R0, R1, scale]; } };
  mode(); setTime(0); start().then(() => requestAnimationFrame(frame)).catch(e => fail('Карта не загрузилась: ' + e.message + '. Обновите страницу.'));
})();
