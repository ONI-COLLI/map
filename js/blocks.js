// Блоки и их пиксельные текстуры 16×16. Все текстуры рисуются кодом, файлов игры здесь нет.
(function () {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mul = (c, f) => c.map(v => Math.max(0, Math.min(255, v * f)));
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

  // Каждый рисовальщик возвращает функцию (x, y) -> [r, g, b, (a)]
  const K = {
    grain(r, c, amp = .1) {
      const n = Array.from({ length: 256 }, () => r()), b = Array.from({ length: 16 }, () => r());
      return (x, y) => mul(c, 1 + (n[y * 16 + x] - .5) * amp + (b[(y >> 2) * 4 + (x >> 2)] - .5) * amp);
    },
    planks(r, c) {
      const g = K.grain(r, c, .07), row = [0, 1, 2, 3].map(() => [.93 + r() * .14, (r() * 14 | 0) + 1]), s = Array.from({ length: 64 }, () => r());
      return (x, y) => { const i = y >> 2; let f = row[i][0]; if (y % 4 === 3) f *= .7; else if (x === row[i][1]) f *= .78; else if (s[y * 4 + (x >> 2)] > .72) f *= .9; return mul(g(x, y), f); };
    },
    bricks(r, c, m, bw = 8, bh = 4) {
      const g = K.grain(r, c, .1), t = Array.from({ length: 64 }, () => .88 + r() * .24);
      return (x, y) => { const j = y / bh | 0, u = (x + (j % 2) * bw / 2) % 16; if (y % bh === bh - 1 || u % bw === bw - 1) return mul(hex(m), .95 + r() * .1); let f = t[j * 8 + (u / bw | 0)]; if (y % bh === 0) f *= 1.08; return mul(g(x, y), f); };
    },
    cobble(r, c) {
      const p = Array.from({ length: 11 }, () => [r() * 16, r() * 16, .8 + r() * .4]), g = K.grain(r, c, .1);
      return (x, y) => { const d = p.map(q => { const a = Math.abs(x + .5 - q[0]), b = Math.abs(y + .5 - q[1]); return [Math.hypot(Math.min(a, 16 - a), Math.min(b, 16 - b)), q[2]]; }).sort((a, b) => a[0] - b[0]); return mul(g(x, y), d[1][0] - d[0][0] < 1 ? .64 : d[0][1]); };
    },
    tiles(r, c, n = 8) {
      const g = K.grain(r, c, .07), t = Array.from({ length: 16 }, () => .92 + r() * .16);
      return (x, y) => { let f = t[(y / n | 0) * 4 + (x / n | 0)]; if (x % n === n - 1 || y % n === n - 1) f *= .76; else if (!(x % n) || !(y % n)) f *= 1.08; return mul(g(x, y), f); };
    },
    slab(r, c) { const g = K.grain(r, c, .045); return (x, y) => mul(g(x, y), y === 15 || x === 15 ? .88 : y === 0 || x === 0 ? 1.04 : 1); },
    bark(r, c, depth = .34) {
      const col = Array.from({ length: 16 }, () => 1 - r() * depth), n = Array.from({ length: 256 }, () => r());
      return (x, y) => mul(c, col[(x + (n[(y >> 2) * 16] > .6 ? 1 : 0)) % 16] * (.92 + n[y * 16 + x] * .16));
    },
    rings(r, c, bark) { return (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) | 0; return mul(d === 7 ? hex(bark) : c, (d % 2 ? .86 : 1.03) * (.96 + r() * .08)); }; },
    leaves(r, c) { return () => { const v = r(); return [...mul(c, .6 + r() * .65), v < .2 ? 0 : 255]; }; },
    bloom(r, c, f) { return () => { const v = r(); return [...mul(v > .68 ? hex(f) : c, .75 + r() * .4), v < .14 ? 0 : 255]; }; },
    glass(r, c) { return (x, y) => x === 0 || y === 0 || x === 15 || y === 15 ? [...mul(c, .92), 235] : [...mul(c, (x + y) % 13 < 2 ? 1.2 : .72), 110]; },
    door(r, c) { const p = K.planks(r, c); return (x, y) => mul(p(x, y), x < 2 || x > 13 || y < 2 || y > 13 || y === 7 ? .7 : 1); },
    glow(r, c) { return (x, y) => x < 5 || x > 10 || y % 8 === 0 ? [62, 60, 66] : mul(c, 1 + r() * .15); },
  };
  const over = (kind, mod) => (r, c, ...a) => { const f = K[kind](r, c, ...a), n = Array.from({ length: 64 }, () => r()); return (x, y) => mod(f(x, y), n[(y >> 1) * 8 + (x >> 1)], r(), x, y); };
  K.mossC = over('cobble', (c, a, b) => a + b * .5 > .85 ? mul([92, 116, 48], .8 + b * .4) : c);
  K.mossB = over('bricks', (c, a, b) => a + b * .5 > .92 ? mul([92, 116, 48], .8 + b * .4) : c);
  K.crack = over('bricks', (c, a, b, x, y) => Math.abs((x * 3 + (y * y >> 2)) % 17 - 8) < 1 ? mul(c, .6) : c);
  K.spots = over('grain', (c, a) => a > .72 ? mul(c, .82) : a < .15 ? mul(c, 1.12) : c);

  // Трава и цветы: прозрачный фон, стебли и головки
  K.blades = (r, c) => { const h = Array.from({ length: 16 }, () => r() < .62 ? 3 + r() * 11 : 0); return (x, y) => [...mul(c, .7 + r() * .5), 15 - y < h[x] ? 255 : 0]; };
  K.flower = (r, c, f) => (x, y) => { const d = Math.hypot(x - 7.5, y - 5); return d < 3.2 ? [...mul(hex(f), .8 + r() * .35), 255] : (x === 7 || x === 8) && y > 5 || y > 10 && Math.abs(x - 7.5) < 3 && r() < .5 ? [...mul(c, .8 + r() * .3), 255] : [...c, 0]; };
  K.petals = (r, c) => { const n = Array.from({ length: 64 }, () => r()); return (x, y) => [...mul(c, .85 + r() * .25), n[(y >> 1) * 8 + (x >> 1)] < .45 ? 255 : 0]; };

  // id | название | рисунок | цвет | параметры | есть ли ступени в игре
  const T = [
    ['smooth_stone', 'Гладкий камень', 'slab', '#9f9f9f', [], 0], ['polished_deepslate', 'Полированный глубинный сланец', 'slab', '#48484b', [], 0],
    ['stone', 'Камень', 'spots', '#7f7f7f', [.08], 1], ['cobblestone', 'Булыжник', 'cobble', '#858585', [], 1],
    ['mossy_cobblestone', 'Замшелый булыжник', 'mossC', '#808280', [], 1], ['andesite', 'Андезит', 'spots', '#8a8b8c', [.12], 1],
    ['polished_andesite', 'Полированный андезит', 'slab', '#878a8a', [], 1], ['stone_bricks', 'Каменные кирпичи', 'bricks', '#7f7e7f', ['#5d5c5d', 16, 8], 1],
    ['mossy_stone_bricks', 'Замшелые каменные кирпичи', 'mossB', '#7c7e78', ['#595a56', 16, 8], 1], ['cracked_stone_bricks', 'Потрескавшиеся каменные кирпичи', 'crack', '#7a797a', ['#585758', 16, 8], 0],
    ['tuff', 'Туф', 'spots', '#6c6d66', [.12], 1], ['tuff_bricks', 'Туфовые кирпичи', 'bricks', '#666a62', ['#494c47', 8, 8], 1],
    ['cobbled_deepslate', 'Колотый глубинный сланец', 'cobble', '#555558', [], 1], ['deepslate_bricks', 'Кирпичи из глубинного сланца', 'bricks', '#4c4c4f', ['#303033', 8, 4], 1],
    ['deepslate_tiles', 'Плитка из глубинного сланца', 'tiles', '#3b3b3e', [4], 1], ['polished_blackstone_bricks', 'Кирпичи из чернита', 'bricks', '#35303a', ['#201d24', 8, 8], 1],
    ['bricks', 'Кирпичи', 'bricks', '#9d5f4d', ['#8f8078', 8, 4], 1], ['mud_bricks', 'Глиняные кирпичи', 'bricks', '#8d6c53', ['#6d523f', 8, 4], 1],
    ['packed_mud', 'Плотная грязь', 'spots', '#90694f', [.08], 0], ['granite', 'Гранит', 'spots', '#976a59', [.12], 1], ['polished_granite', 'Полированный гранит', 'slab', '#9c6d5b', [], 1],
    ['terracotta', 'Терракота', 'grain', '#985e44', [.04], 0], ['orange_terracotta', 'Оранжевая терракота', 'grain', '#a25426', [.04], 0], ['red_terracotta', 'Красная терракота', 'grain', '#8f3d2f', [.04], 0],
    ['brown_terracotta', 'Коричневая терракота', 'grain', '#4d3324', [.04], 0], ['white_terracotta', 'Белая терракота', 'grain', '#d2b2a1', [.04], 0], ['yellow_terracotta', 'Жёлтая терракота', 'grain', '#ba8523', [.04], 0],
    ['cyan_terracotta', 'Бирюзовая терракота', 'grain', '#575b5b', [.04], 0], ['light_blue_terracotta', 'Голубая терракота', 'grain', '#716d8a', [.04], 0],
    ['white_concrete', 'Белый бетон', 'grain', '#d2d7d8', [.02], 0], ['light_gray_concrete', 'Светло-серый бетон', 'grain', '#8b8b83', [.02], 0], ['gray_concrete', 'Серый бетон', 'grain', '#3a3d41', [.02], 0], ['black_concrete', 'Чёрный бетон', 'grain', '#14161a', [.04], 0],
    ['red_concrete', 'Красный бетон', 'grain', '#8e2120', [.02], 0], ['blue_concrete', 'Синий бетон', 'grain', '#2c2e8f', [.02], 0], ['light_blue_concrete', 'Голубой бетон', 'grain', '#2389c6', [.02], 0], ['green_concrete', 'Зелёный бетон', 'grain', '#495b24', [.02], 0], ['yellow_concrete', 'Жёлтый бетон', 'grain', '#f0af15', [.02], 0],
    ['orange_concrete', 'Оранжевый бетон', 'grain', '#e06101', [.02], 0],
    ['magenta_concrete', 'Пурпурный бетон', 'grain', '#a9309f', [.02], 0],
    ['purple_concrete', 'Фиолетовый бетон', 'grain', '#64209c', [.02], 0],
    ['cyan_concrete', 'Бирюзовый бетон', 'grain', '#157788', [.02], 0],
    ['pink_concrete', 'Розовый бетон', 'grain', '#d5658f', [.02], 0],
    ['lime_concrete', 'Лаймовый бетон', 'grain', '#5ea918', [.02], 0],
    ['brown_concrete', 'Коричневый бетон', 'grain', '#603c20', [.02], 0],
    ['magenta_terracotta', 'Пурпурная терракота', 'grain', '#95586c', [.04], 0],
    ['purple_terracotta', 'Фиолетовая терракота', 'grain', '#764656', [.04], 0],
    ['pink_terracotta', 'Розовая терракота', 'grain', '#a14e4e', [.04], 0],
    ['lime_terracotta', 'Лаймовая терракота', 'grain', '#677534', [.04], 0],
    ['blue_terracotta', 'Синяя терракота', 'grain', '#4a3b5b', [.04], 0],
    ['green_terracotta', 'Зелёная терракота', 'grain', '#4c532a', [.04], 0],
    ['white_wool', 'Белая шерсть', 'grain', '#e6e9ea', [.09], 0], ['calcite', 'Кальцит', 'grain', '#dfe0dc', [.06], 0], ['smooth_quartz', 'Гладкий кварц', 'slab', '#ece6df', [], 1], ['quartz_bricks', 'Кварцевые кирпичи', 'bricks', '#ebe5dd', ['#cfc6ba', 8, 4], 0],
    ['diorite', 'Диорит', 'spots', '#bdbcbd', [.14], 1], ['polished_diorite', 'Полированный диорит', 'slab', '#c1c1c3', [], 1], ['mushroom_stem', 'Грибная ножка', 'grain', '#cbc4b9', [.05], 0],
    ['sandstone', 'Песчаник', 'bricks', '#d9cb9c', ['#c3b27f', 16, 8], 1], ['smooth_sandstone', 'Гладкий песчаник', 'slab', '#dfd2a5', [], 1], ['cut_sandstone', 'Резной песчаник', 'tiles', '#d8ca9a', [16], 0], ['sand', 'Песок', 'grain', '#dbcfa3', [.07], 0],
    ['red_sandstone', 'Красный песчаник', 'bricks', '#ba631d', ['#9a4f15', 16, 8], 1], ['smooth_red_sandstone', 'Гладкий красный песчаник', 'slab', '#b5621f', [], 1],
    ['oak_planks', 'Дубовые доски', 'planks', '#ad8a55', [], 1], ['spruce_planks', 'Еловые доски', 'planks', '#7d5a35', [], 1], ['birch_planks', 'Берёзовые доски', 'planks', '#cbb883', [], 1], ['dark_oak_planks', 'Доски из тёмного дуба', 'planks', '#4a2f17', [], 1],
    ['jungle_planks', 'Тропические доски', 'planks', '#a97b57', [], 1], ['acacia_planks', 'Акациевые доски', 'planks', '#b1623a', [], 1], ['mangrove_planks', 'Мангровые доски', 'planks', '#7d3a35', [], 1], ['cherry_planks', 'Вишнёвые доски', 'planks', '#e5b7b0', [], 1], ['crimson_planks', 'Багровые доски', 'planks', '#6d3449', [], 1], ['warped_planks', 'Искажённые доски', 'planks', '#2f716d', [], 1],
    ['cut_copper', 'Резная медь', 'tiles', '#c2714f', [8], 1], ['exposed_cut_copper', 'Потемневшая резная медь', 'tiles', '#9e7e69', [8], 1], ['weathered_cut_copper', 'Состаренная резная медь', 'tiles', '#6e946c', [8], 1], ['oxidized_cut_copper', 'Окисленная резная медь', 'tiles', '#509b82', [8], 1],
    ['prismarine', 'Призмарин', 'cobble', '#69a498', [], 1], ['prismarine_bricks', 'Призмариновые кирпичи', 'bricks', '#66ab9d', ['#4b8a80', 8, 8], 1], ['dark_prismarine', 'Тёмный призмарин', 'tiles', '#35604f', [8], 1],
    ['nether_bricks', 'Незерские кирпичи', 'bricks', '#321a1e', ['#1c0e11', 8, 4], 1], ['red_nether_bricks', 'Красные незерские кирпичи', 'bricks', '#520a0c', ['#2e0507', 8, 4], 1], ['purpur_block', 'Пурпур', 'tiles', '#a97da9', [8], 1],
  ];
  const LOGS = [['oak_log', 'Дубовое бревно', '#6f5635', '#b08d57'], ['spruce_log', 'Еловое бревно', '#402a13', '#7d5a35'], ['birch_log', 'Берёзовое бревно', '#d5d4cd', '#c4b07b'], ['dark_oak_log', 'Бревно тёмного дуба', '#3f3019', '#4d321a'], ['mangrove_log', 'Мангровое бревно', '#574630', '#7d3a35'], ['cherry_log', 'Вишнёвое бревно', '#39222c', '#dcaea6'],
    ['stripped_oak_log', 'Обтёсанный дуб', '#b29059', '#a5844f'], ['stripped_spruce_log', 'Обтёсанная ель', '#755a35', '#6b5030'], ['stripped_dark_oak_log', 'Обтёсанный тёмный дуб', '#63482c', '#4d351d'], ['stripped_birch_log', 'Обтёсанная берёза', '#c8b57b', '#bfac74'], ['stripped_mangrove_log', 'Обтёсанный мангр', '#79373a', '#6e2f30'], ['stripped_crimson_stem', 'Обтёсанный багровый стебель', '#8a3a5c', '#7a3350']];

  const layers = [], BLOCKS = {};
  function addTex(name, kind, color, args = []) {
    const r = rng(hash(name)), f = K[kind](r, hex(color), ...args), d = new Uint8Array(1024), s = [0, 0, 0]; let n = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = f(x, y), i = (y * 16 + x) * 4, a = c[3] ?? 255;
      for (let k = 0; k < 3; k++) { d[i + k] = c[k]; if (a > 99) s[k] += d[i + k]; }
      d[i + 3] = a; if (a > 99) n++;
    }
    layers.push(d); return { layer: layers.length - 1, avg: s.map(v => v / (n || 1)) };
  }
  function add(id, ru, side, top, opt = {}) { BLOCKS[id] = { id, ru, side: side.layer, top: (top || side).layer, avg: side.avg, ...opt, bottom: (opt.bottom || top || side).layer }; }
  for (const [id, ru, k, c, a, st] of T) add(id, ru, addTex(id, k, c, a), null, { st: !!st, build: true });
  for (const [id, ru] of T) if (/cut_copper$/.test(id)) BLOCKS['waxed_' + id] = { ...BLOCKS[id], id: 'waxed_' + id, ru: 'Вощёная ' + ru[0].toLowerCase() + ru.slice(1), build: false };
  for (const [id, ru, c, t] of LOGS) add(id, ru, addTex(id, 'bark', c, id.startsWith('stripped') ? [.12] : []), addTex(id + '_top', 'rings', t, [c]), { log: true });
  const dirt = addTex('dirt', 'spots', '#866043', [.14]);
  add('grass_block', 'Дёрн', dirt, addTex('grass', 'grain', '#7fa653', [.2]), { bottom: dirt });
  add('moss_block', 'Мох', addTex('moss', 'grain', '#667f35', [.2]));
  add('dirt_path', 'Тропа', addTex('path', 'spots', '#98804a', [.14]));
  add('dirt', 'Земля', dirt);
  add('gravel', 'Гравий', addTex('gravel', 'cobble', '#8c8784'));
  add('oak_leaves', 'Дубовая листва', addTex('oak_leaves', 'leaves', '#5f8a3a'), null, { cut: true });
  add('cherry_leaves', 'Вишнёвая листва', addTex('cherry_leaves', 'leaves', '#e9afca'), null, { cut: true });
  add('flowering_azalea_leaves', 'Цветущая азалия', addTex('azalea', 'bloom', '#63793a', ['#c46fd0']), null, { cut: true });
  add('glass', 'Стекло', addTex('glass', 'glass', '#c4e2ea'), null, { glass: true });
  add('gray_stained_glass', 'Серое стекло', addTex('gglass', 'glass', '#6d8590'), null, { glass: true });
  add('cyan_stained_glass', 'Бирюзовое стекло', addTex('cyan_glass', 'glass', '#2f9fb5'), null, { glass: true });
  add('light_blue_stained_glass', 'Голубое стекло', addTex('light_blue_glass', 'glass', '#6fb6ea'), null, { glass: true });
  add('magenta_stained_glass', 'Пурпурное стекло', addTex('magenta_glass', 'glass', '#c850d8'), null, { glass: true });
  add('purple_stained_glass', 'Фиолетовое стекло', addTex('purple_glass', 'glass', '#8a44c8'), null, { glass: true });
  add('pink_stained_glass', 'Розовое стекло', addTex('pink_glass', 'glass', '#f58fb4'), null, { glass: true });
  add('yellow_stained_glass', 'Жёлтое стекло', addTex('yellow_glass', 'glass', '#ecdc40'), null, { glass: true });
  add('orange_stained_glass', 'Оранжевое стекло', addTex('orange_glass', 'glass', '#e08a3c'), null, { glass: true });
  add('lime_stained_glass', 'Лаймовое стекло', addTex('lime_glass', 'glass', '#86d424'), null, { glass: true });
  add('red_stained_glass', 'Красное стекло', addTex('red_glass', 'glass', '#b03a3a'), null, { glass: true });
  add('blue_stained_glass', 'Синее стекло', addTex('blue_glass', 'glass', '#3c54c0'), null, { glass: true });
  add('black_stained_glass', 'Чёрное стекло', addTex('black_glass', 'glass', '#2a2c32'), null, { glass: true });
  for (const [id, ru, c] of [['ochre_froglight', 'Охристый лягушачий свет', '#f8e08c'], ['verdant_froglight', 'Изумрудный лягушачий свет', '#b8f0b0'], ['sea_lantern', 'Морской фонарь', '#a8ecf0'], ['shroomlight', 'Грибосвет', '#f59a48']]) add(id, ru, addTex(id, 'grain', c, [.1]), null, { glow: true });
  add('end_rod', 'Стержень Края', addTex('end_rod', 'grain', '#ffffff', [.04]), null, { glow: true });
  add('bookshelf', 'Книжная полка', addTex('bookshelf', 'bricks', '#8a4f3a', ['#ad8a55', 4, 8]));
  add('barrel', 'Бочка', addTex('barrel', 'planks', '#80603a'));
  add('soul_sand', 'Песок душ', addTex('soul_sand', 'spots', '#513e32', [.14]));
  add('ladder', 'Лестница', addTex('ladder', 'planks', '#8d6d3e'));
  add('water', 'Вода', addTex('water', 'glass', '#3f76e4'), null, { glass: true });
  add('bubble_column', 'Вода с пузырьками (над песком душ)', addTex('bubbles', 'glass', '#69a8f4'), null, { glass: true });
  add('lantern', 'Фонарь', addTex('lantern', 'glow', '#ffd27a'), null, { glow: true });
  add('pearlescent_froglight', 'Жемчужный лягушачий свет', addTex('froglight', 'grain', '#f4e4d6', [.08]), null, { glow: true });
  add('spruce_door', 'Еловая дверь', addTex('sdoor', 'door', '#7a5834'));
  add('dark_oak_door', 'Дверь из тёмного дуба', addTex('ddoor', 'door', '#4f341b'));
  add('iron_bars', 'Железная решётка', addTex('bars', 'grain', '#74777a', [.1]));
  add('torch', 'Факел', addTex('torch', 'grain', '#ffc861', [.12]), null, { glow: true });
  add('lightning_rod', 'Громоотвод', addTex('rod', 'grain', '#c2714f', [.1]));

  // Мелкие детали и блоки для района у бухты
  const plain = [['polished_tuff', 'Полированный туф', 'slab', '#626862'], ['chiseled_tuff_bricks', 'Резные туфовые кирпичи', 'tiles', '#5f655f'], ['chiseled_deepslate', 'Резной глубинный сланец', 'tiles', '#363637'], ['polished_blackstone', 'Полированный чернит', 'slab', '#353139'], ['polished_basalt', 'Полированный базальт', 'bark', '#58585b'],
    ['waxed_copper_block', 'Вощёный медный блок', 'tiles', '#c06b4f'], ['waxed_exposed_copper', 'Вощёная потемневшая медь', 'tiles', '#a17d68'], ['waxed_oxidized_copper', 'Вощёная окисленная медь', 'tiles', '#52a285'], ['waxed_chiseled_copper', 'Вощёная чеканная медь', 'tiles', '#b8644a'],
    ['iron_block', 'Железный блок', 'slab', '#dcdcdc'], ['light_gray_wool', 'Светло-серая шерсть', 'grain', '#8e8e86'], ['yellow_wool', 'Жёлтая шерсть', 'grain', '#f8c527'], ['bamboo_planks', 'Бамбуковые доски', 'planks', '#c1ad50'], ['resin_bricks', 'Смоляные кирпичи', 'bricks', '#c4541b', ['#8f3a10', 8, 4]], ['pale_oak_planks', 'Доски бледного дуба', 'planks', '#e3d9d8'], ['redstone_block', 'Блок редстоуна', 'grain', '#b01905']];
  for (const [id, ru, k, c, a] of plain) add(id, ru, addTex(id, k, c, a || []), null, /_block|copper|wool/.test(id) ? {} : { st: /tuff$|tuff_bricks|bricks|planks|blackstone$/.test(id) && !/chiseled/.test(id) });
  for (const [id, ru, c] of [['waxed_copper_grate', 'Вощёная медная решётка', '#c06b4f'], ['waxed_oxidized_copper_grate', 'Вощёная окисленная решётка', '#52a285'], ['waxed_exposed_copper_grate', 'Вощёная потемневшая решётка', '#a17d68']]) add(id, ru, addTex(id, 'leaves', c), null, { cut: true });
  for (const [id, ru, c] of [['waxed_copper_bulb', 'Вощёная медная лампа', '#e8a25c'], ['waxed_oxidized_copper_bulb', 'Вощёная окисленная лампа', '#a6d8a8']]) add(id, ru, addTex(id, 'grain', c, [.1]), null, { glow: true });
  for (const [id, ru, c] of [['white_stained_glass', 'Белое стекло', '#f0f0f0'], ['light_gray_stained_glass', 'Светло-серое стекло', '#a0a09a'], ['green_stained_glass', 'Зелёное стекло', '#5f8a3a'], ['brown_stained_glass', 'Коричневое стекло', '#7a5230']]) add(id, ru, addTex(id, 'glass', c), null, { glass: true });
  const small = [['iron_trapdoor', 'Железный люк', '#c8c8c8'], ['waxed_copper_trapdoor', 'Вощёный медный люк', '#c06b4f'], ['waxed_oxidized_copper_trapdoor', 'Вощёный окисленный люк', '#52a285'], ['waxed_exposed_copper_trapdoor', 'Вощёный потемневший люк', '#a17d68'], ['spruce_trapdoor', 'Еловый люк', '#7d5a35'], ['dark_oak_trapdoor', 'Люк из тёмного дуба', '#4a2f17'], ['bamboo_trapdoor', 'Бамбуковый люк', '#c1ad50'],
    ['stone_button', 'Каменная кнопка', '#7f7f7f'], ['polished_blackstone_button', 'Чернитовая кнопка', '#353139'], ['spruce_button', 'Еловая кнопка', '#7d5a35'], ['crimson_button', 'Багровая кнопка', '#6d3449'], ['bamboo_button', 'Бамбуковая кнопка', '#c1ad50'], ['warped_button', 'Искажённая кнопка', '#2b6963'],
    ['lever', 'Рычаг', '#858585'], ['spruce_wall_sign', 'Табличка', '#7d5a35'], ['dark_oak_wall_sign', 'Табличка', '#4a2f17'], ['pale_oak_wall_sign', 'Табличка', '#e3d9d8'], ['crimson_wall_sign', 'Табличка', '#6d3449'], ['warped_wall_sign', 'Табличка', '#2b6963'], ['dark_oak_wall_hanging_sign', 'Подвесная табличка', '#4a2f17'], ['crimson_wall_hanging_sign', 'Подвесная табличка', '#6d3449'], ['warped_wall_hanging_sign', 'Подвесная табличка', '#2b6963'],
    ['rail', 'Рельсы', '#8a7355'], ['powered_rail', 'Энергорельсы', '#8a6a2c'], ['gray_carpet', 'Серый ковёр', '#3e4447'], ['red_carpet', 'Красный ковёр', '#a02722'], ['cyan_carpet', 'Бирюзовый ковёр', '#158991'], ['moss_carpet', 'Моховой ковёр', '#667f35'], ['waxed_copper_bars', 'Вощёная медная решётка', '#c06b4f'], ['waxed_oxidized_copper_bars', 'Вощёная окисленная решётка', '#52a285'], ['waxed_exposed_copper_bars', 'Вощёная потемневшая решётка', '#a17d68'], ['flower_pot', 'Цветочный горшок', '#7c4536'], ['waxed_lightning_rod', 'Вощёный громоотвод', '#c2714f'], ['daylight_detector', 'Датчик дневного света (солнечная панель)', '#6a6d70']];
  for (const [id, ru, c] of small) add(id, ru, addTex(id, 'grain', c, [.12]));

  // Парк: земля, кора, листва разных деревьев, трава и цветы
  for (const [id, ru, k, c, a] of [['podzol', 'Подзол', 'spots', '#5c3f18', [.16]], ['coarse_dirt', 'Каменистая земля', 'spots', '#77553b', [.18]], ['rooted_dirt', 'Корнистая земля', 'spots', '#90674c', [.16]], ['mud', 'Ил', 'spots', '#3c393c', [.1]], ['clay', 'Глина', 'grain', '#a0a6b3', [.06]], ['amethyst_block', 'Аметист', 'cobble', '#8561bf', []]]) add(id, ru, addTex(id, k, c, a));
  for (const [id, ru, c] of [['oak_wood', 'Дубовая древесина', '#6d5532'], ['spruce_wood', 'Еловая древесина', '#3a2510'], ['dark_oak_wood', 'Древесина тёмного дуба', '#3c2e1a'], ['birch_wood', 'Берёзовая древесина', '#d8d7d2'], ['cherry_wood', 'Вишнёвая древесина', '#36212c']]) add(id, ru, addTex(id, 'bark', c), null, { log: true });
  add('mangrove_roots', 'Мангровые корни', addTex('mangrove_roots', 'leaves', '#4b3c27'), null, { cut: true });
  for (const [id, ru, c] of [['birch_leaves', 'Берёзовая листва', '#647f46'], ['spruce_leaves', 'Еловая хвоя', '#3f633f'], ['dark_oak_leaves', 'Листва тёмного дуба', '#4c7420'], ['jungle_leaves', 'Тропическая листва', '#5b8a24'], ['azalea_leaves', 'Листва азалии', '#5a732c'], ['mangrove_leaves', 'Мангровая листва', '#5a862a'], ['pale_oak_leaves', 'Бледная листва', '#737a72']]) add(id, ru, addTex(id, 'leaves', c), null, { cut: true });
  const PL = { cut: true, plant: true };
  for (const [id, ru, k, c, a] of [['short_grass', 'Трава', 'blades', '#7fa653'], ['fern', 'Папоротник', 'blades', '#6b9447'], ['bush', 'Куст', 'blades', '#6f9549'], ['firefly_bush', 'Куст со светлячками', 'blades', '#5f7d3f'], ['sugar_cane', 'Тростник', 'blades', '#94c05f'], ['amethyst_cluster', 'Друза аметиста', 'blades', '#b48be6'],
    ['dandelion', 'Одуванчик', 'flower', '#5f8a3a', ['#f0d040']], ['azure_bluet', 'Хоустония', 'flower', '#5f8a3a', ['#e8ecec']], ['oxeye_daisy', 'Ромашка', 'flower', '#5f8a3a', ['#e6e6e0']], ['cornflower', 'Василёк', 'flower', '#5f8a3a', ['#4668c8']], ['allium', 'Лук-аллиум', 'flower', '#5f8a3a', ['#b078d8']], ['lily_of_the_valley', 'Ландыш', 'flower', '#4a7a30', ['#f2f2f2']], ['white_tulip', 'Белый тюльпан', 'flower', '#5f8a3a', ['#e8f0e8']], ['pink_tulip', 'Розовый тюльпан', 'flower', '#5f8a3a', ['#e6b0dc']], ['poppy', 'Мак', 'flower', '#5f8a3a', ['#c43c2c']], ['brown_mushroom', 'Бурый гриб', 'flower', '#b09a80', ['#916d55']]]) add(id, ru, addTex(id, k, c, a || []), null, PL);
  for (const [id, ru, c, f] of [['tall_grass', 'Высокая трава', '#7fa653'], ['large_fern', 'Большой папоротник', '#6b9447'], ['lilac', 'Сирень', '#5f8a3a', '#b890b8'], ['peony', 'Пион', '#5f8a3a', '#dca8d0'], ['rose_bush', 'Розовый куст', '#4a7a30', '#b03030']]) add(id, ru, addTex(id, f ? 'flower' : 'blades', c, f ? [f] : []), null, { ...PL, two: true });
  for (const [id, ru, c] of [['lily_pad', 'Кувшинка', '#208030'], ['pink_petals', 'Розовые лепестки', '#f0b4dc'], ['wildflowers', 'Полевые цветы', '#e8d878'], ['leaf_litter', 'Опавшие листья', '#8a6238']]) add(id, ru, addTex(id, 'petals', c), null, PL);

  function lab(c) {
    const l = c.map(v => { v /= 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; });
    const f = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
    const X = f((.4124 * l[0] + .3576 * l[1] + .1805 * l[2]) / .9505), Y = f(.2126 * l[0] + .7152 * l[1] + .0722 * l[2]), Z = f((.0193 * l[0] + .1192 * l[1] + .9505 * l[2]) / 1.089);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  }
  for (const b of Object.values(BLOCKS)) b.lab = lab(b.avg);
  const dist = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.3, (a[2] - b[2]) * 1.3);
  // Несколько ближайших по цвету блоков, от тёмного к светлому: из них складывается градиент
  function matchBlocks(rgb, role, n = 4) {
    const t = lab(rgb), ok = b => role === 'frame' ? b.log : role === 'roof' || role === 'trim' ? b.build && b.st : b.build;
    const s = Object.values(BLOCKS).filter(ok).map(b => [dist(b.lab, t), b]).sort((a, b) => a[0] - b[0]);
    return s.slice(0, role === 'frame' || role === 'trim' ? 1 : n).filter((q, i) => i < 3 || q[0] < s[0][0] + 16).map(q => q[1]).sort((a, b) => a.lab[0] - b.lab[0]).map(b => b.id);
  }
  const cache = {};
  // Ближайший по цвету блок, у которого в игре есть ступени
  const stairOf = id => BLOCKS[id].st ? id : cache[id] ||= Object.values(BLOCKS).filter(b => b.st).sort((a, b) => dist(a.lab, BLOCKS[id].lab) - dist(b.lab, BLOCKS[id].lab))[0].id;
  // То же для стенок и для деревянных деталей: заборов и люков
  const near = ok => { const m = {}; return id => ok(BLOCKS[id]) ? id : m[id] ||= Object.values(BLOCKS).filter(ok).sort((a, b) => dist(a.lab, BLOCKS[id].lab) - dist(b.lab, BLOCKS[id].lab))[0].id; };
  const WALLS = new Set('andesite bricks cobbled_deepslate cobblestone deepslate_bricks deepslate_tiles diorite granite mossy_cobblestone mossy_stone_bricks mud_bricks nether_bricks polished_blackstone_bricks prismarine red_nether_bricks red_sandstone sandstone stone_bricks tuff tuff_bricks'.split(' '));
  const wallOf = near(b => WALLS.has(b.id)), plankOf = near(b => b.id.endsWith('_planks'));
  window.MC = { BLOCKS, layers, rng, hash, lab, matchBlocks, stairOf, wallOf, plankOf };
})();
