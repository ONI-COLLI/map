// Фоновая работа: загрузка данных и сборка граней рядом с камерой, чтобы экран не подвисал.
(function () {
  const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1]; // 0 восток, 1 юг, 2 запад, 3 север
  const half = (d, a, b) => d === 0 ? [.5, a, 0, 1, b, 1] : d === 1 ? [0, a, .5, 1, b, 1] : d === 2 ? [0, a, 0, .5, b, 1] : [0, a, 0, 1, b, .5];
  const quarter = (i, j, a, b) => { const p = half(i, a, b), q = half(j, a, b); return [Math.max(p[0], q[0]), a, Math.max(p[2], q[2]), Math.min(p[3], q[3]), b, Math.min(p[5], q[5])]; };
  const panel = (d, t) => d === 0 ? [1 - t, 0, 0, 1, 1, 1] : d === 1 ? [0, 0, 1 - t, 1, 1, 1] : d === 2 ? [0, 0, 0, t, 1, 1] : [0, 0, 0, 1, 1, t];

  // накладка на стене: сторона d, толщина t, отступ по бокам m, от a до b по высоте
  const nub = (d, t, m, a, b) => d === 0 ? [1 - t, a, m, 1, b, 1 - m] : d === 1 ? [m, a, 1 - t, 1 - m, b, 1] : d === 2 ? [0, a, m, t, b, 1 - m] : [m, a, 0, 1 - m, b, t];
  function boxes(c, at) {
    const { x, y, z, s, d } = c;
    switch (s) {
      case 'cube': return [[0, 0, 0, 1, 1, 1]];
      case 'slab': return [[0, 0, 0, 1, .5, 1]];
      case 'slabT': return [[0, .5, 0, 1, 1, 1]];
      case 'trap': case 'door': return [panel(d, .1875)];
      case 'trapB': return [[0, 0, 0, 1, .1875, 1]];
      case 'lamp': return [[.3125, 0, .3125, .6875, .5, .6875], [.375, .5, .375, .625, .625, .625]];
      case 'lampH': return [[.31, .1, .31, .69, .6, .69], [.46, .6, .46, .54, 1, .54]];
      case 'torch': return [[.43, 0, .43, .57, .62, .57]];
      case 'rod': return [[.42, 0, .42, .58, 1, .58]];
      case 'rodH': return d % 2 ? [[.42, .42, 0, .58, .58, 1]] : [[0, .42, .42, 1, .58, .58]];
      case 'ladder': return [panel(d, .125)];
      case 'gate': return d % 2 ? [[0, .3, .43, .125, 1, .57], [.875, .3, .43, 1, 1, .57]] : [[.43, .3, 0, .57, 1, .125], [.43, .3, .875, .57, 1, 1]];
      case 'trapT': return [[0, .8125, 0, 1, 1, 1]];
      case 'btn': return [nub(d, .125, .3125, .375, .625)];
      case 'btnF': return [d % 2 ? [.3125, 0, .375, .6875, .125, .625] : [.375, 0, .3125, .625, .125, .6875]];
      case 'btnC': return [d % 2 ? [.3125, .875, .375, .6875, 1, .625] : [.375, .875, .3125, .625, 1, .6875]];
      case 'sign': return [nub(d, .125, 0, .28, .78)];
      case 'lever': return [nub(d, .1875, .3125, .25, .75), nub(d, .4, .44, .62, .74)];
      case 'hsignW': return d % 2 ? [[0, .875, .375, 1, 1, .625], [.06, 0, .44, .94, .625, .56], [.2, .625, .48, .26, .875, .52], [.74, .625, .48, .8, .875, .52]] : [[.375, .875, 0, .625, 1, 1], [.44, 0, .06, .56, .625, .94], [.48, .625, .2, .52, .875, .26], [.48, .625, .74, .52, .875, .8]];
      case 'carpet': case 'rail': return [[0, 0, 0, 1, .0625, 1]];
      case 'railA': return [0, 1, 2, 3].map(k => { const a = k / 4, b = a + .25, y = a + .0625; return d === 0 ? [a, y, 0, b, y + .0625, 1] : d === 2 ? [1 - b, y, 0, 1 - a, y + .0625, 1] : d === 1 ? [0, y, a, 1, y + .0625, b] : [0, y, 1 - b, 1, y + .0625, 1 - a]; });
      case 'plate': return [[.0625, 0, .0625, .9375, .0625, .9375]];
      case 'panel': return [[0, 0, 0, 1, .375, 1]];
      case 'pot': return [[.3125, 0, .3125, .6875, .375, .6875]];
      case 'plant': return [[0, 0, .5, 1, 1, .5], [.5, 0, 0, .5, 1, 1]]; // трава и цветы: две плоские картинки крест-накрест
      case 'pad': return [[0, .0625, 0, 1, .0625, 1]];
      case 'bush': return [[.1, 0, .1, .9, .75, .9]];
    }
    if (s === 'stair' || s === 'stairT') { // угловые ступени складываются по тем же правилам, что в игре
      const up = s === 'stair', a = up ? .5 : 0, b = up ? 1 : .5, base = up ? [0, 0, 0, 1, .5, 1] : [0, .5, 0, 1, 1, 1];
      const nb = k => { const n = at(x + DX[k], y, z + DZ[k]); return n && n.s === s ? n : null; };
      const free = k => { const n = nb(k); return !n || n.d !== d; };
      const f = nb(d); if (f && (f.d + d) % 2 && free((f.d + 2) % 4)) return [base, quarter(d, f.d, a, b)];
      const r = nb((d + 2) % 4); if (r && (r.d + d) % 2 && free(r.d)) return [base, half(d, a, b), quarter((d + 2) % 4, r.d, a, b)];
      return [base, half(d, a, b)];
    }
    // забор, стенка, стеклянная панель
    const w = s === 'fence' ? .125 : s === 'wall' ? .25 : .0625;
    const arm = (k, w, a, b) => k === 0 ? [.5 + w, a, .5 - w, 1, b, .5 + w] : k === 1 ? [.5 - w, a, .5 + w, .5 + w, b, 1] : k === 2 ? [0, a, .5 - w, .5 - w, b, .5 + w] : [.5 - w, a, 0, .5 + w, b, .5 - w];
    const out = [[.5 - w, 0, .5 - w, .5 + w, 1, .5 + w]];
    for (let k = 0; k < 4; k++) {
      const n = at(x + DX[k], y, z + DZ[k]); if (!n || !(n.s === s || n.s === 'cube' && !n.cut)) continue;
      if (s === 'fence') out.push([...arm(k, .125, .38, .56)], [...arm(k, .125, .75, .94)]); else out.push(arm(k, s === 'wall' ? .19 : w, 0, s === 'wall' ? .87 : 1));
    }
    return out;
  }

  // Собирает грани куска 32×64×32. Клетки с запасом в один блок по краям: (x*34+z)*66+y
  const STEP = [34 * 66, 1, 66]; let info = [];
  const groups = Array.from({ length: 14 }, () => ({ a: new Uint32Array(3072), n: 0 }));
  function mesh(id, cells, light) {
    const at = (x, y, z) => x < -1 || y < -1 || z < -1 || x > 32 || y > 64 || z > 32 ? undefined : info[cells[((x + 1) * 34 + z + 1) * 66 + y + 1]] || undefined;
    for (const g of groups) g.n = 0;
    const ao = [0, 0, 0, 0], q = [0, 0, 0], CUBE = [[0, 0, 0, 1, 1, 1]], w = new Uint32Array(12);
    for (let x = 0; x < 32; x++) for (let z = 0; z < 32; z++) for (let y = 0; y < 64; y++) {
      const here = ((x + 1) * 34 + z + 1) * 66 + y + 1, c = info[cells[here]]; if (!c) continue; c.x = x; c.y = y; c.z = z;
      for (const bx of c.cube ? CUBE : boxes(c, at)) for (let fi = 0; fi < 6; fi++) {
        const a = fi >> 1, s = fi & 1 ? -1 : 1, face = s > 0 ? bx[a + 3] : bx[a], edge = face === (s > 0 ? 1 : 0), next = here + STEP[a] * s;
        if (edge) { const n = info[cells[next]]; if (n && (n.full || c.glass && c.cube && n.b === c.b && n.cube)) continue; }
        const ax = c.log && c.ax >= 0 ? c.ax : 1, va = a === ax ? (a === 1 ? 2 : 1) : ax, ua = 3 - a - va, tex = c.s === 'plant' && c.hi >= 0 ? (at(x, y - 1, z)?.b === c.b ? c.hi : c.side) : c.s === 'trap' && c.trap >= 0 ? c.trap : c.s === 'door' && c.hi >= 0 ? (at(x, y - 1, z)?.b === c.b ? c.hi : c.side) : a === ax ? (s > 0 ? c.top : c.bottom) : c.side;
        if (bx[ua] === bx[ua + 3] || bx[va] === bx[va + 3]) continue;
        for (let k = 0; k < 4; k++) {
          const cu = k === 1 || k === 2, cv = k > 1; let o = 3, sun = 0, lamp = 0, sky = 0;
          q[a] = face; q[ua] = bx[ua + (cu ? 3 : 0)]; q[va] = bx[va + (cv ? 3 : 0)];
          if (edge) {
            const du = STEP[ua] * (cu ? 1 : -1), dv = STEP[va] * (cv ? 1 : -1), s1 = info[cells[next + du]]?.full ? 1 : 0, s2 = info[cells[next + dv]]?.full ? 1 : 0, s3 = s1 && s2 ? 1 : info[cells[next + du + dv]]?.full ? 1 : 0; o = s1 && s2 ? 0 : 3 - s1 - s2 - s3;
            let n = 0; const add = i => { const l = light[i]; sun += l >> 12; lamp += l >> 8 & 15; sky += l >> 4 & 15; n++; }; add(next); if (!s1) add(next + du); if (!s2) add(next + dv); if (!s3) add(next + du + dv); sun /= n; lamp /= n; sky /= n;
          } else { const l = light[here]; sun = l >> 12; lamp = l >> 8 & 15; sky = l >> 4 & 15; o = 2; }
          ao[k] = o; const rot = a === 1 && c.d % 2 === 0 && (c.s === 'rail' || c.s === 'railA'), u = (rot ? q[va] : q[ua]) * 240 | 0, v = (rot ? q[ua] : a === 1 ? q[va] : 1 - q[va]) * 240 | 0, j = k * 3;
          w[j] = (x + q[0]) * 48 | (y + q[1]) * 48 << 16; w[j + 1] = (z + q[2]) * 48 | u << 16 | v << 24;
          w[j + 2] = tex & 255 | (fi | tex >> 8 << 3) << 8 | (Math.round(sun) << 4 | Math.round(lamp)) << 16 | (o << 5 | Math.round(sky) << 1 | (c.glow ? 1 : 0)) << 24;
        }
        const deep = light[edge ? next : here] & 1 ? 0 : 1, g = groups[c.glass && !c.water ? 12 + deep : fi + deep * 6], f = ao[0] + ao[2] >= ao[1] + ao[3] ? 0 : 3;
        if (g.n + 12 > g.a.length) { const b = new Uint32Array(g.a.length * 2); b.set(g.a); g.a = b; }
        for (let k = 0; k < 12; k++) g.a[g.n++] = w[(k + f) % 12];
      }
    }
    let n = 0; const off = [0]; for (const g of groups) { n += g.n; off.push(n / 12); }
    const V = new Uint32Array(n); n = 0; for (const g of groups) { V.set(g.a.subarray(0, g.n), n); n += g.n; }
    postMessage({ id, V, off }, [V.buffer]);
  }

  // Скачать и распаковать; по дороге сообщаем, сколько пришло
  async function load(url) {
    const r = await fetch(url); if (!r.ok) throw new Error('файл не скачался (' + r.status + ')'); let got = 0;
    const count = new TransformStream({ transform(c, t) { got += c.byteLength; postMessage({ got: c.byteLength }); t.enqueue(c); } });
    return new Response(r.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  // Упрощённая копия карты: цвета и свет в две текстуры, грани далёкой копии сразу в готовые вершины
  async function lod(name, url, m, cols, TW) {
    const buf = await load(url), n = m.n, F = m.faces, hd = new Int32Array(buf, 0, m.units * 10), U8 = new Uint8Array(buf, m.units * 40), px = n * n, T = [0, 1, 2].map(k => U8.subarray(F * 4 + k * F * px, F * 4 + (k + 1) * F * px)), per = TW / n, TH = Math.ceil(F / per) * n, C = new Uint16Array(TW * TH), L = new Uint16Array(TW * TH);
    const c565 = cols.map(([r, g, b]) => r >> 3 << 11 | g >> 2 << 5 | b >> 3);
    for (let f = 0, i = 0; f < F; f++) { const o = (f / per | 0) * n * TW + f % per * n; for (let v = 0; v < n; v++) for (let u = 0; u < n; u++, i++) { const p = o + v * TW + u, s = T[1][i], d = T[2][i]; C[p] = c565[T[0][i]]; L[p] = (s >> 4) << 12 | (s & 15) << 8 | d; } }
    const planes = U8.slice(0, F * 4), out = { name, C, L, TW, TH, hd: hd.slice() }, tr = [C.buffer, L.buffer, out.hd.buffer];
    if (name === 'far') { // порядок «сторона, потом участок»: весь дальний план рисуется несколькими вызовами
      const V = new Uint32Array(F * 8), start = new Int32Array(6 * m.units + 1), [UX, UY] = m.unit; let k = 0;
      for (let d = 0; d < 6; d++) for (let i = 0; i < m.units; i++) { start[d * m.units + i] = k; const h = i * 10, bx = hd[h] * UX / n, by = hd[h + 1] * UY / n, bz = hd[h + 2] * UX / n; for (let f = hd[h + 3 + d]; f < hd[h + 4 + d]; f++, k++) for (let c = 0; c < 4; c++) { const X = planes[f] + bx; V[k * 8 + c * 2] = X & 255 | planes[F + f] + by << 8 | planes[2 * F + f] + bz << 16 | (X >> 8 << 5 | d << 2 | c) << 24; // X не влезает в байт на картах шире 1024
        V[k * 8 + c * 2 + 1] = f % per * n | (f / per | 0) * n << 16; } }
      start[6 * m.units] = k; out.V = V; out.start = start; tr.push(V.buffer, start.buffer);
    } else { out.planes = planes; tr.push(planes.buffer); }
    postMessage(out, tr);
  }
  onmessage = async e => {
    const d = e.data;
    try {
      if (d.info) info = d.info; else if (d.cells) mesh(d.id, d.cells, d.light); else if (d.lod) await lod(d.lod, d.url, d.m, d.cols, d.TW); else if (d.world) { const b = await load(d.world); postMessage({ name: 'world', b }, [b]); }
    } catch (x) { postMessage({ error: String(x && x.message || x), what: d.lod || (d.world ? 'world' : 'mesh') }); }
  };
})();
