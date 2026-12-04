// Motor de pixel art: personaje evolutivo + animaciones de ejercicios.
// Todo se dibuja por código sobre una rejilla de baja resolución que luego
// se escala sin suavizado, para conseguir el look 8-bit.
(function (root) {
  'use strict';

  const PAL = {
    K: '#0f0f1b', // contorno
    skin: '#f0a070',
    skinD: '#b85c38',
    skinL: '#ffd0a0',
    hair: '#3a2010',
    shorts: '#2850d8',
    shortsD: '#182f90',
    shirt: '#38b848',
    shirtD: '#1f7a2c',
    shoe: '#e83838',
    shoeD: '#9a1818',
    band: '#e83838',
    metal: '#c8c8d8',
    metalD: '#686878',
    plate: '#383848',
    bench: '#a0522d',
    benchD: '#5c2e14',
    machine: '#585870',
    machineD: '#34344a',
    cable: '#e8e8e8',
    gold: '#f8d830',
    goldD: '#c89810',
    floor: '#3c3c5a',
    floorD: '#2a2a40',
    eye: '#0f0f1b',
    white: '#f8f8f8',
  };
  const SHADE = { skin: 'skinD', shorts: 'shortsD', shirt: 'shirtD', shoe: 'shoeD', metal: 'metalD', bench: 'benchD', machine: 'machineD', gold: 'goldD' };

  // ---------------- Rejilla de píxeles ----------------
  class Grid {
    constructor(w, h) {
      this.w = w;
      this.h = h;
      this.px = new Array(w * h).fill(null);
    }
    set(x, y, c) {
      x = Math.round(x);
      y = Math.round(y);
      if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
    }
    get(x, y) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
      return this.px[y * this.w + x];
    }
    rect(x, y, w, h, c) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
    }
    stamp(x, y, size, c) {
      const s = Math.max(1, Math.round(size));
      const o = Math.floor((s - 1) / 2);
      this.rect(Math.round(x) - o, Math.round(y) - o, s, s, c);
    }
    line(a, b, size, c) {
      const [x0, y0] = a;
      const [x1, y1] = b;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        this.stamp(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, size, c);
      }
    }
    circle(cx, cy, r, c) {
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.3) this.set(x, y, c);
    }
    poly(pts, c) {
      const ys = pts.map((p) => p[1]);
      const xs = pts.map((p) => p[0]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
        for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++)
          if (inside(x, y, pts)) this.set(x, y, c);
    }
    // Sombra simple: luz desde arriba-izquierda
    shade() {
      const copy = this.px.slice();
      for (let y = 0; y < this.h; y++)
        for (let x = 0; x < this.w; x++) {
          const c = copy[y * this.w + x];
          if (!c || !SHADE[c]) continue;
          const r = x + 1 < this.w ? copy[y * this.w + x + 1] : null;
          if (r === null) this.px[y * this.w + x] = SHADE[c];
        }
    }
    outline(c = 'K') {
      const copy = this.px.slice();
      for (let y = 0; y < this.h; y++)
        for (let x = 0; x < this.w; x++) {
          if (copy[y * this.w + x]) continue;
          const n = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].some(([dx, dy]) => {
            const xx = x + dx;
            const yy = y + dy;
            return xx >= 0 && yy >= 0 && xx < this.w && yy < this.h && copy[yy * this.w + xx];
          });
          if (n) this.px[y * this.w + x] = c;
        }
    }
    // Halo (para la etapa final)
    aura(c, phase) {
      const copy = this.px.slice();
      for (let y = 0; y < this.h; y++)
        for (let x = 0; x < this.w; x++) {
          if (copy[y * this.w + x]) continue;
          if ((x + y + phase) % 3 !== 0) continue;
          let near = false;
          for (let dy = -2; dy <= 2 && !near; dy++)
            for (let dx = -2; dx <= 2 && !near; dx++) {
              const xx = x + dx;
              const yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < this.w && yy < this.h && copy[yy * this.w + xx]) near = true;
            }
          if (near) this.px[y * this.w + x] = c;
        }
    }
    draw(ctx, scale, ox = 0, oy = 0) {
      for (let y = 0; y < this.h; y++)
        for (let x = 0; x < this.w; x++) {
          const c = this.px[y * this.w + x];
          if (!c) continue;
          ctx.fillStyle = PAL[c] || c;
          ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
        }
    }
  }

  function inside(x, y, pts) {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  }

  // ---------------- Personaje (héroe) ----------------
  const HERO_W = 56;
  const HERO_H = 60;
  const BUILD = [
    { sh: 5, wa: 3, arm: 2, leg: 2, neck: 2 }, // PALILLO
    { sh: 7, wa: 4, arm: 2, leg: 3, neck: 2 }, // FLACUCHO
    { sh: 9, wa: 5, arm: 3, leg: 4, neck: 3 }, // ATLETA
    { sh: 11, wa: 6, arm: 4, leg: 5, neck: 4 }, // MAZADO
    { sh: 13, wa: 7, arm: 5, leg: 6, neck: 5 }, // BESTIA
  ];

  // pose: 'idle' | 'flex' ; t en segundos
  function heroGrid(stage, t = 0, pose = 'idle') {
    stage = Math.max(0, Math.min(4, stage | 0));
    const b = BUILD[stage];
    const g = new Grid(HERO_W, HERO_H);
    const cx = 28;
    const breath = pose === 'idle' && Math.floor(t * 1.6) % 2 === 1 ? 1 : 0;
    const top = 4 + breath; // cabeza
    const shY = top + 11; // hombros
    const waist = 37;
    const legTop = 42;
    const feet = 57;

    // Piernas
    const lo = 1 + b.leg / 2 + 0.5;
    for (const s of [-1, 1]) {
      const x = cx + s * lo;
      g.line([x, legTop], [x, feet - 2], b.leg, 'skin');
      if (stage >= 2) g.line([x, legTop + 3], [x, legTop + 7], b.leg + 1, 'skin'); // cuádriceps
      g.rect(Math.round(x - b.leg / 2 - 1), feet - 2, b.leg + 2, 3, 'shoe');
    }
    // Pantalón corto
    g.poly(
      [
        [cx - b.wa - 1, waist - 1],
        [cx + b.wa + 1, waist - 1],
        [cx + lo + b.leg / 2 + 1, legTop + 4],
        [cx + 0.5, legTop + 4],
        [cx, legTop],
        [cx - 0.5, legTop + 4],
        [cx - lo - b.leg / 2 - 1, legTop + 4],
      ],
      'shorts',
    );

    // Torso
    g.rect(cx - Math.floor(b.neck / 2), top + 8, b.neck, 4, 'skin');
    g.poly(
      [
        [cx - b.sh, shY + 2],
        [cx - b.sh + 2, shY],
        [cx + b.sh - 2, shY],
        [cx + b.sh, shY + 2],
        [cx + b.wa, waist],
        [cx - b.wa, waist],
      ],
      'skin',
    );
    if (stage >= 1) {
      g.circle(cx - b.sh + 1, shY + 2, b.arm / 2 + 1, 'skin');
      g.circle(cx + b.sh - 1, shY + 2, b.arm / 2 + 1, 'skin');
    }

    // Brazos
    for (const s of [-1, 1]) {
      const sx = cx + s * (b.sh - 0.5 + b.arm / 2);
      if (pose === 'flex') {
        const elbow = [cx + s * (b.sh + 7 + stage), shY + 1];
        const fist = [elbow[0], shY - 7];
        g.line([sx, shY + 1], elbow, b.arm, 'skin');
        g.line(elbow, fist, b.arm, 'skin');
        if (stage >= 1) g.circle(cx + s * (b.sh + 3 + stage / 2), shY - 0.5, b.arm / 2 + stage * 0.6, 'skin');
        g.circle(fist[0], fist[1], b.arm / 2 + 0.8, 'skin');
      } else {
        const hand = [cx + s * (b.sh + 1 + stage * 0.4), waist - 2];
        const elbow = [cx + s * (b.sh + 0.6 + stage * 0.3), shY + 10];
        g.line([sx, shY + 1], elbow, b.arm, 'skin');
        g.line(elbow, hand, Math.max(2, b.arm - 1), 'skin');
        if (stage >= 2) g.circle(sx + s * 0.5, shY + 6, b.arm / 2 + 0.5, 'skin'); // bíceps
        g.circle(hand[0], hand[1], Math.max(1, b.arm / 2), 'skin');
      }
    }

    // Detalles del torso
    if (stage === 0) {
      for (const y of [shY + 5, shY + 7, shY + 9]) {
        g.set(cx - 2, y, 'skinD');
        g.set(cx + 2, y, 'skinD');
      }
    }
    if (stage >= 2) {
      g.line([cx - b.sh + 3, shY + 6], [cx - 1, shY + 7], 1, 'skinD');
      g.line([cx + 1, shY + 7], [cx + b.sh - 3, shY + 6], 1, 'skinD');
    }
    if (stage >= 3) {
      g.line([cx, shY + 3], [cx, waist - 2], 1, 'skinD');
      for (const y of [shY + 11, shY + 14, shY + 17]) g.line([cx - 3, y], [cx + 3, y], 1, 'skinD');
    }
    g.set(cx, waist - 3, 'skinD'); // ombligo

    // Cabeza
    g.poly(
      [
        [cx - 4, top + 1],
        [cx - 3, top],
        [cx + 3, top],
        [cx + 4, top + 1],
        [cx + 4, top + 8],
        [cx + 3, top + 9],
        [cx - 3, top + 9],
        [cx - 4, top + 8],
      ],
      'skin',
    );
    g.rect(cx - 4, top, 9, 3, 'hair');
    g.rect(cx - 4, top + 3, 1, 2, 'hair');
    g.rect(cx + 4, top + 3, 1, 2, 'hair');
    if (stage >= 3) g.rect(cx - 4, top + 3, 9, 1, 'band');

    g.shade();

    // Cara (después de la sombra)
    const blink = pose === 'idle' && t % 4 > 3.85;
    g.set(cx - 2, top + 5, blink ? 'skinD' : 'eye');
    g.set(cx + 2, top + 5, blink ? 'skinD' : 'eye');
    if (stage >= 3) {
      g.set(cx - 3, top + 4, 'hair');
      g.set(cx + 3, top + 4, 'hair');
    }
    if (pose === 'flex') g.rect(cx - 2, top + 7, 5, 1, 'white');
    else g.rect(cx - 1, top + 7, 3, 1, stage === 0 ? 'skinD' : 'eye');

    g.outline('K');
    if (stage === 4) g.aura('gold', Math.floor(t * 8) % 3);
    return g;
  }

  function drawHero(canvas, stage, t, pose) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const g = heroGrid(stage, t, pose);
    const scale = Math.floor(Math.min(canvas.width / HERO_W, canvas.height / HERO_H));
    g.draw(ctx, scale, Math.floor((canvas.width - HERO_W * scale) / 2), Math.floor(canvas.height - HERO_H * scale));
  }

  // ---------------- Animaciones de ejercicios ----------------
  const EX_W = 48;
  const EX_H = 36;
  const FLOOR = 34;

  function dumbbell(g, [x, y], vertical = false) {
    if (vertical) {
      g.line([x, y - 2], [x, y + 2], 1, 'metal');
      g.rect(Math.round(x) - 1, Math.round(y) - 3, 3, 2, 'plate');
      g.rect(Math.round(x) - 1, Math.round(y) + 2, 3, 2, 'plate');
    } else {
      g.line([x - 2, y], [x + 2, y], 1, 'metal');
      g.rect(Math.round(x) - 3, Math.round(y) - 1, 2, 3, 'plate');
      g.rect(Math.round(x) + 2, Math.round(y) - 1, 2, 3, 'plate');
    }
  }
  function plate(g, [x, y], r = 4) {
    g.circle(x, y, r, 'plate');
    g.circle(x, y, r - 2, 'metalD');
    g.set(x, y, 'metal');
  }
  function benchFlat(g, x0, x1, y) {
    g.rect(x0, y, x1 - x0 + 1, 2, 'bench');
    g.rect(x0 + 1, y + 2, 1, FLOOR - y - 2, 'machine');
    g.rect(x1 - 1, y + 2, 1, FLOOR - y - 2, 'machine');
  }
  function sideHead(g, [x, y], face) {
    g.circle(x, y, 2.6, 'skin');
    g.rect(Math.round(x) - 2, Math.round(y) - 3, 5, 2, 'hair');
    g.set(Math.round(x) - face * 2, Math.round(y) - 1, 'hair');
    g.set(Math.round(x) + face * 1, Math.round(y) - 0, 'eye');
  }
  function frontHead(g, [x, y]) {
    g.circle(x, y, 2.6, 'skin');
    g.rect(Math.round(x) - 2, Math.round(y) - 3, 5, 2, 'hair');
    g.set(Math.round(x) - 1, Math.round(y), 'eye');
    g.set(Math.round(x) + 1, Math.round(y), 'eye');
  }

  // Cuerpo visto de lado. P: puntos interpolados. face: -1 izquierda, 1 derecha
  function sideBody(g, P, face) {
    if (P.el2) {
      g.line(P.sh, P.el2, 2, 'skinD');
      g.line(P.el2, P.hd2, 2, 'skinD');
    }
    if (P.kn2) {
      g.line(P.hip, P.kn2, 3, 'shortsD');
      g.line(P.kn2, P.ft2, 2, 'skinD');
      shoe(g, P.ft2, P.toe2, face, true);
    }
    g.line(P.hip, P.kn, 3, 'shorts');
    g.circle(P.hip[0], P.hip[1], 1.6, 'shorts');
    g.line(P.kn, P.ft, 2, 'skin');
    shoe(g, P.ft, P.toe, face, false);
    g.line(P.sh, P.head, 2, 'skin');
    g.line(P.hip, P.sh, 4, 'shirt');
    sideHead(g, P.head, P.faceDir || face);
    g.line(P.sh, P.el, 2, 'skin');
    g.line(P.el, P.hd, 2, 'skin');
  }
  function shoe(g, ft, toe, face, far) {
    const c = far ? 'shoeD' : 'shoe';
    if (toe) g.line(ft, toe, 2, c);
    else g.line(ft, [ft[0] + face * 2, ft[1]], 2, c);
  }

  // Cuerpo de frente
  function frontBody(g, P) {
    for (const s of ['L', 'R']) {
      g.line(P['hip' + s], P['kn' + s], 3, 'shorts');
      g.line(P['kn' + s], P['ft' + s], 2, 'skin');
      g.rect(Math.round(P['ft' + s][0]) - 1, Math.round(P['ft' + s][1]), 3, 1, 'shoe');
    }
    g.poly([P.shL, P.shR, P.hipR, P.hipL], 'shirt');
    g.rect(Math.round(P.hipL[0]) - 1, Math.round(P.hipL[1]) - 1, Math.round(P.hipR[0] - P.hipL[0]) + 3, 3, 'shorts');
    g.line([(P.shL[0] + P.shR[0]) / 2, (P.shL[1] + P.shR[1]) / 2], P.head, 2, 'skin');
    frontHead(g, P.head);
    for (const s of ['L', 'R']) {
      g.line(P['sh' + s], P['el' + s], 2, 'skin');
      g.line(P['el' + s], P['hd' + s], 2, 'skin');
    }
  }

  const FRONT_STAND = {
    head: [24, 6],
    shL: [20, 10],
    shR: [28, 10],
    hipL: [21, 21],
    hipR: [27, 21],
    knL: [21, 27],
    knR: [27, 27],
    ftL: [21, 33],
    ftR: [27, 33],
  };

  const EXERCISES = {
    pullup: {
      label: 'Dominadas',
      view: 'side',
      face: 1,
      A: { hd: [24, 5], el: [24, 9], sh: [24, 13], head: [26, 11], hip: [23, 23], kn: [21, 28], ft: [23, 32], toe: [24, 33] },
      B: { hd: [24, 5], el: [20, 11], sh: [23, 8], head: [26, 4], hip: [23, 18], kn: [21, 23], ft: [23, 27], toe: [24, 28] },
      back(g) {
        g.rect(10, 0, 2, FLOOR, 'machine');
        g.rect(36, 0, 2, FLOOR, 'machine');
        g.rect(10, 4, 28, 1, 'metal');
      },
    },
    pulldown: {
      label: 'Jalón al pecho',
      view: 'side',
      face: 1,
      A: { hd: [27, 3], el: [26, 8], sh: [24, 13], head: [25, 9], hip: [24, 23], kn: [31, 23], ft: [31, 32], toe: [33, 33] },
      B: { hd: [27, 12], el: [21, 16], sh: [23, 13], head: [23, 9], hip: [24, 23], kn: [31, 23], ft: [31, 32], toe: [33, 33] },
      back(g, P) {
        g.rect(39, 1, 3, FLOOR - 1, 'machine');
        g.rect(28, 1, 12, 2, 'machine');
        g.circle(29, 3, 1.5, 'metal');
        g.line([29, 3], P.hd, 1, 'cable');
        g.rect(19, 24, 10, 2, 'bench');
        g.rect(23, 26, 2, FLOOR - 26, 'machine');
        g.rect(29, 20, 4, 2, 'bench');
      },
      front(g, P) {
        g.line([P.hd[0] - 3, P.hd[1]], [P.hd[0] + 3, P.hd[1]], 1, 'metal');
      },
    },
    cablerow: {
      label: 'Remo en polea',
      view: 'side',
      face: -1,
      A: { hd: [12, 22], el: [17, 21], sh: [22, 18], head: [20, 14], hip: [28, 28], kn: [19, 24], ft: [10, 28], toe: [9, 26] },
      B: { hd: [22, 22], el: [29, 21], sh: [27, 17], head: [26, 13], hip: [28, 28], kn: [19, 24], ft: [10, 28], toe: [9, 26] },
      back(g, P) {
        g.rect(2, 8, 3, FLOOR - 8, 'machine');
        g.circle(5, 22, 1.5, 'metal');
        g.line([5, 22], P.hd, 1, 'cable');
        g.rect(7, 25, 2, 8, 'machine');
        g.rect(24, 29, 14, 2, 'bench');
        g.rect(30, 31, 2, 3, 'machine');
      },
      front(g, P) {
        g.line([P.hd[0], P.hd[1] - 1], [P.hd[0], P.hd[1] + 1], 1, 'metal');
      },
    },
    dbrow: {
      label: 'Remo con mancuerna',
      view: 'side',
      face: -1,
      A: { head: [9, 14], sh: [14, 16], hip: [28, 17], el2: [13, 19], hd2: [13, 22], kn2: [23, 22], ft2: [30, 22], toe2: [32, 22], kn: [31, 25], ft: [31, 33], toe: [29, 33], el: [15, 22], hd: [15, 28] },
      B: { head: [9, 14], sh: [14, 16], hip: [28, 17], el2: [13, 19], hd2: [13, 22], kn2: [23, 22], ft2: [30, 22], toe2: [32, 22], kn: [31, 25], ft: [31, 33], toe: [29, 33], el: [21, 13], hd: [17, 20] },
      back(g) {
        benchFlat(g, 10, 29, 23);
      },
      front(g, P) {
        dumbbell(g, P.hd);
      },
    },
    pullover: {
      label: 'Pullover',
      view: 'side',
      face: -1,
      faceDir: 0,
      A: { head: [11, 19], sh: [15, 20], hip: [28, 20], kn: [35, 21], ft: [37, 33], toe: [39, 33], el: [8, 22], hd: [3, 24] },
      B: { head: [11, 19], sh: [15, 20], hip: [28, 20], kn: [35, 21], ft: [37, 33], toe: [39, 33], el: [16, 14], hd: [17, 8] },
      back(g) {
        benchFlat(g, 12, 30, 22);
      },
      front(g, P) {
        dumbbell(g, P.hd, true);
      },
    },
    reardelt: {
      label: 'Pájaros',
      view: 'front',
      A: { head: [24, 13], shL: [19, 15], shR: [29, 15], hipL: [21, 21], hipR: [27, 21], knL: [20, 27], knR: [28, 27], ftL: [19, 33], ftR: [29, 33], elL: [20, 21], hdL: [22, 26], elR: [28, 21], hdR: [26, 26] },
      B: { head: [24, 13], shL: [19, 15], shR: [29, 15], hipL: [21, 21], hipR: [27, 21], knL: [20, 27], knR: [28, 27], ftL: [19, 33], ftR: [29, 33], elL: [13, 15], hdL: [7, 17], elR: [35, 15], hdR: [41, 17] },
      front(g, P) {
        dumbbell(g, P.hdL, true);
        dumbbell(g, P.hdR, true);
      },
    },
    facepull: {
      label: 'Face pull',
      view: 'side',
      face: -1,
      A: { head: [28, 7], sh: [28, 11], hip: [28, 21], kn: [27, 27], ft: [27, 33], toe: [25, 33], kn2: [30, 27], ft2: [32, 33], toe2: [30, 33], el: [21, 11], hd: [15, 10] },
      B: { head: [28, 7], sh: [28, 11], hip: [28, 21], kn: [27, 27], ft: [27, 33], toe: [25, 33], kn2: [30, 27], ft2: [32, 33], toe2: [30, 33], el: [33, 9], hd: [25, 7] },
      back(g, P) {
        g.rect(2, 2, 3, FLOOR - 2, 'machine');
        g.circle(5, 9, 1.5, 'metal');
        g.line([5, 9], P.hd, 1, 'cable');
      },
    },
    squat: {
      label: 'Sentadilla',
      view: 'side',
      face: 1,
      A: { head: [25, 6], sh: [24, 10], hip: [24, 20], kn: [25, 26], ft: [24, 33], toe: [27, 33], el: [21, 13], hd: [23, 9] },
      B: { head: [27, 13], sh: [24, 17], hip: [16, 24], kn: [28, 25], ft: [24, 33], toe: [27, 33], el: [21, 20], hd: [23, 16] },
      back(g, P) {
        g.rect(34, 0, 2, FLOOR, 'machine');
        g.rect(12, 0, 2, FLOOR, 'machine');
      },
      front(g, P) {
        plate(g, [P.sh[0] - 1, P.sh[1] - 1], 3);
      },
    },
    rdl: {
      label: 'Peso muerto rumano',
      view: 'side',
      face: -1,
      A: { head: [25, 5], sh: [26, 10], hip: [26, 20], kn: [26, 26], ft: [26, 33], toe: [24, 33], el: [26, 15], hd: [25, 20] },
      B: { head: [15, 14], sh: [19, 16], hip: [32, 19], kn: [27, 26], ft: [26, 33], toe: [24, 33], el: [20, 22], hd: [21, 27] },
      front(g, P) {
        plate(g, P.hd, 4);
      },
    },
    inclinepress: {
      label: 'Press inclinado',
      view: 'side',
      face: 1,
      faceDir: 0,
      A: { head: [13, 10], sh: [16, 14], hip: [23, 26], kn: [31, 26], ft: [32, 33], toe: [34, 33], el: [12, 20], hd: [16, 15] },
      B: { head: [13, 10], sh: [16, 14], hip: [23, 26], kn: [31, 26], ft: [32, 33], toe: [34, 33], el: [19, 9], hd: [21, 4] },
      back(g) {
        g.line([24, 29], [13, 13], 3, 'bench');
        g.rect(21, 28, 10, 2, 'bench');
        g.rect(25, 30, 2, FLOOR - 30, 'machine');
      },
      front(g, P) {
        dumbbell(g, P.hd);
      },
    },
    lateral: {
      label: 'Elevaciones laterales',
      view: 'front',
      A: { ...FRONT_STAND, elL: [18, 15], hdL: [18, 21], elR: [30, 15], hdR: [30, 21] },
      B: { ...FRONT_STAND, elL: [14, 10], hdL: [9, 11], elR: [34, 10], hdR: [39, 11] },
      front(g, P) {
        dumbbell(g, P.hdL, true);
        dumbbell(g, P.hdR, true);
      },
    },
    curl: {
      label: 'Curl',
      view: 'front',
      A: { ...FRONT_STAND, elL: [19, 16], hdL: [19, 22], elR: [29, 16], hdR: [29, 22] },
      B: { ...FRONT_STAND, elL: [19, 16], hdL: [17, 11], elR: [29, 16], hdR: [31, 11] },
      front(g, P) {
        dumbbell(g, P.hdL);
        dumbbell(g, P.hdR);
      },
    },
    calf: {
      label: 'Gemelos',
      view: 'side',
      face: 1,
      A: { head: [24, 5], sh: [24, 9], hip: [24, 19], kn: [24, 25], ft: [22, 30], toe: [27, 30], el: [24, 14], hd: [24, 19] },
      B: { head: [24, 2], sh: [24, 6], hip: [24, 16], kn: [24, 22], ft: [23, 27], toe: [27, 30], el: [24, 11], hd: [24, 16] },
      back(g) {
        g.rect(24, 31, 12, 3, 'bench');
      },
      front(g, P) {
        dumbbell(g, P.hd, true);
      },
    },
    plank: {
      label: 'Plancha',
      view: 'side',
      face: -1,
      A: { head: [9, 25], sh: [12, 27], hip: [27, 28], kn: [35, 30], ft: [42, 32], toe: [42, 33], el: [12, 32], hd: [7, 32] },
      B: { head: [9, 25], sh: [12, 27], hip: [27, 27], kn: [35, 30], ft: [42, 32], toe: [42, 33], el: [12, 32], hd: [7, 32] },
      tempo: 1.2,
    },
    benchpress: {
      label: 'Press banca',
      view: 'side',
      face: 1,
      faceDir: 0,
      A: { head: [10, 19], sh: [14, 20], hip: [27, 20], kn: [34, 22], ft: [35, 33], toe: [37, 33], el: [12, 25], hd: [15, 20] },
      B: { head: [10, 19], sh: [14, 20], hip: [27, 20], kn: [34, 22], ft: [35, 33], toe: [37, 33], el: [14, 14], hd: [15, 8] },
      back(g) {
        benchFlat(g, 8, 30, 22);
      },
      front(g, P) {
        plate(g, P.hd, 3);
      },
    },
    lunge: {
      label: 'Zancadas',
      view: 'side',
      face: 1,
      A: { head: [24, 5], sh: [24, 9], hip: [24, 19], kn: [26, 26], ft: [26, 33], toe: [28, 33], kn2: [22, 26], ft2: [22, 33], toe2: [24, 33], el: [24, 14], hd: [24, 19] },
      B: { head: [24, 11], sh: [24, 15], hip: [24, 24], kn: [31, 25], ft: [31, 33], toe: [33, 33], kn2: [19, 32], ft2: [14, 33], toe2: [15, 33], el: [24, 20], hd: [24, 25] },
      front(g, P) {
        dumbbell(g, P.hd, true);
      },
    },
    pushup: {
      label: 'Flexiones',
      view: 'side',
      face: -1,
      A: { head: [9, 18], sh: [12, 21], hip: [27, 25], kn: [35, 28], ft: [42, 32], toe: [42, 33], el: [12, 27], hd: [12, 33] },
      B: { head: [9, 25], sh: [12, 28], hip: [27, 29], kn: [35, 31], ft: [42, 32], toe: [42, 33], el: [16, 28], hd: [12, 33] },
    },
    overhead: {
      label: 'Press militar',
      view: 'front',
      A: { ...FRONT_STAND, elL: [15, 13], hdL: [16, 8], elR: [33, 13], hdR: [32, 8] },
      B: { ...FRONT_STAND, elL: [17, 5], hdL: [19, 0], elR: [31, 5], hdR: [29, 0] },
      front(g, P) {
        dumbbell(g, P.hdL);
        dumbbell(g, P.hdR);
      },
    },
    crunch: {
      label: 'Abdominales',
      view: 'side',
      face: -1,
      faceDir: 0,
      A: { head: [8, 30], sh: [12, 31], hip: [26, 31], kn: [32, 25], ft: [38, 32], toe: [39, 33], el: [9, 27], hd: [8, 30] },
      B: { head: [14, 22], sh: [17, 25], hip: [26, 31], kn: [32, 25], ft: [38, 32], toe: [39, 33], el: [15, 21], hd: [14, 22] },
    },
  };

  // Palabras clave (inglés y español) -> animación
  const MATCHERS = [
    [/pull[- ]?up|chin[- ]?up|dominad/i, 'pullup'],
    [/pull[- ]?down|jal[oó]n/i, 'pulldown'],
    [/face[- ]?pull/i, 'facepull'],
    [/pullover/i, 'pullover'],
    [/(cable|seated|polea|sentado).*(row|remo)|(row|remo).*(cable|polea|seated|sentado)/i, 'cablerow'],
    [/row|remo/i, 'dbrow'],
    [/rear delt|reverse fly|p[aá]jaro|deltoides posterior|face away/i, 'reardelt'],
    [/romanian|rdl|deadlift|peso muerto|good morning/i, 'rdl'],
    [/squat|sentadilla|leg press|prensa|hack/i, 'squat'],
    [/lunge|zancada|split|step[- ]?up|bulgarian|b[uú]lgara/i, 'lunge'],
    [/calf|gemel|pantorrilla/i, 'calf'],
    [/plank|plancha/i, 'plank'],
    [/push[- ]?up|flexi[oó]n|flexiones/i, 'pushup'],
    [/crunch|sit[- ]?up|abdominal|encogimiento/i, 'crunch'],
    [/lateral|elevaci[oó]n/i, 'lateral'],
    [/incline|inclinad/i, 'inclinepress'],
    [/overhead|military|militar|shoulder press|press de hombro|arnold/i, 'overhead'],
    [/bench|banca|chest press|press|fly|aperturas|pec/i, 'benchpress'],
    [/curl|b[ií]ceps|biceps/i, 'curl'],
  ];

  function exerciseAnimKey(name) {
    for (const [re, k] of MATCHERS) if (re.test(name || '')) return k;
    return 'curl';
  }

  function lerp(a, b, p) {
    return [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p];
  }
  // Fases: subir (40%), pausa, bajar (40%), pausa
  function phase(t, tempo = 2.4) {
    const u = (t % tempo) / tempo;
    const ease = (x) => 0.5 - Math.cos(Math.PI * x) / 2;
    if (u < 0.4) return ease(u / 0.4);
    if (u < 0.5) return 1;
    if (u < 0.9) return 1 - ease((u - 0.5) / 0.4);
    return 0;
  }

  function exerciseGrid(key, t) {
    const def = EXERCISES[key] || EXERCISES.curl;
    const ts = Math.floor(t * 12) / 12; // 12 fps
    const p = phase(ts, def.tempo);
    const P = {};
    for (const k of Object.keys(def.A)) P[k] = lerp(def.A[k], def.B[k] || def.A[k], p);
    P.faceDir = def.faceDir;
    const g = new Grid(EX_W, EX_H);
    if (def.back) def.back(g, P, ts);
    if (def.view === 'front') frontBody(g, P);
    else sideBody(g, P, def.face || 1);
    if (def.front) def.front(g, P, ts);
    g.shade();
    g.outline('K');
    for (let x = 0; x < EX_W; x++) {
      g.set(x, FLOOR, (x >> 1) % 2 ? 'floor' : 'floorD');
      g.set(x, FLOOR + 1, 'floorD');
    }
    return g;
  }

  function drawExercise(canvas, name, t) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const g = exerciseGrid(exerciseAnimKey(name), t);
    const scale = Math.floor(Math.min(canvas.width / EX_W, canvas.height / EX_H));
    g.draw(ctx, scale, Math.floor((canvas.width - EX_W * scale) / 2), Math.floor((canvas.height - EX_H * scale) / 2));
  }

  const api = { PAL, Grid, heroGrid, drawHero, drawExercise, exerciseGrid, exerciseAnimKey, EXERCISES, HERO_W, HERO_H, EX_W, EX_H };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sprites = api;
})(typeof window !== 'undefined' ? window : globalThis);
