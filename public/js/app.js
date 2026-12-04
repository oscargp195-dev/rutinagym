// GymQuest — interfaz
(() => {
  'use strict';

  // ---------- Utilidades ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pad = (n) => String(n).padStart(2, '0');
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const dayNum = (d) => {
    const [y, m, dd] = d.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, dd) / 86400000);
  };
  const daysBetween = (a, b) => dayNum(b) - dayNum(a);
  const fmtDate = (d) => {
    const [y, m, dd] = d.split('-');
    return `${dd}/${m}/${y.slice(2)}`;
  };
  const key = (n) => String(n || '').trim().toLowerCase();
  const fmtNum = (n) => (Math.round(n * 10) / 10).toString().replace('.', ',');
  const letter = (i) => String.fromCharCode(65 + (i % 26));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---------- Iconos pixel (7x7) ----------
  const ICONS = {
    home: ['...1...', '..111..', '.11111.', '1111111', '.1...1.', '.1.1.1.', '.1.1.1.'],
    list: ['1.11111', '.......', '1.11111', '.......', '1.11111', '.......', '1.11111'],
    trophy: ['1111111', '1.111.1', '1.111.1', '.11111.', '..111..', '...1...', '.11111.'],
    gear: ['.1.1.1.', '1111111', '.11.11.', '111.111', '.11.11.', '1111111', '.1.1.1.'],
    play: ['.1.....', '.11....', '.111...', '.1111..', '.111...', '.11....', '.1.....'],
    check: ['......1', '.....11', '1...11.', '11.11..', '.111...', '..1....', '.......'],
    x: ['11...11', '.11.11.', '..111..', '..111..', '.11.11.', '11...11', '.......'],
    up: ['...1...', '..111..', '.11111.', '1111111', '..111..', '..111..', '..111..'],
    down: ['..111..', '..111..', '..111..', '1111111', '.11111.', '..111..', '...1...'],
    left: ['...1...', '..11...', '.111111', '1111111', '.111111', '..11...', '...1...'],
    right: ['...1...', '...11..', '111111.', '1111111', '111111.', '...11..', '...1...'],
    edit: ['....11.', '...1111', '..1111.', '.1111..', '1111...', '111....', '11.....'],
    trash: ['.11111.', '1111111', '.......', '.1.1.1.', '.1.1.1.', '.1.1.1.', '.11111.'],
    plus: ['...1...', '...1...', '...1...', '1111111', '...1...', '...1...', '...1...'],
    minus: ['.......', '.......', '.......', '1111111', '.......', '.......', '.......'],
    flame: ['...1...', '..11...', '..111.1', '.11111.', '1111111', '1111111', '.11111.'],
    clock: ['..111..', '.1...1.', '1..1..1', '1..11.1', '1.....1', '.1...1.', '..111..'],
    star: ['...1...', '...1...', '1111111', '.11111.', '..111..', '.11.11.', '.1...1.'],
  };
  function icon(name) {
    const rows = ICONS[name] || [];
    let r = '';
    rows.forEach((row, y) => [...row].forEach((c, x) => c === '1' && (r += `<rect x="${x}" y="${y}" width="1" height="1"/>`)));
    return `<span class="ico"><svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges">${r}</svg></span>`;
  }
  $$('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));

  // ---------- Sonido 8-bit ----------
  let actx;
  const SFX = {
    set: [[660, 0.07], [990, 0.1]],
    done: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.3]],
    level: [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.12], [0, 0.08], [784, 0.12], [1047, 0.45]],
    timer: [[880, 0.12], [0, 0.08], [880, 0.12], [0, 0.08], [1320, 0.3]],
    bad: [[300, 0.15], [200, 0.3]],
    click: [[440, 0.04]],
  };
  function sfx(name) {
    if (!S || !S.settings.sound) return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      let t = actx.currentTime + 0.01;
      for (const [f, d] of SFX[name]) {
        if (f) {
          const o = actx.createOscillator();
          const g = actx.createGain();
          o.type = 'square';
          o.frequency.value = f;
          g.gain.setValueAtTime(0.05, t);
          g.gain.exponentialRampToValueAtTime(0.0005, t + d);
          o.connect(g).connect(actx.destination);
          o.start(t);
          o.stop(t + d);
        }
        t += d;
      }
    } catch {}
  }

  // ---------- API ----------
  async function api(path, method = 'GET', body) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`api/${path}${sep}today=${today()}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }

  function toast(msg, err = false) {
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    if (err) sfx('bad');
    setTimeout(() => t.remove(), 2600);
  }

  // ---------- Modal ----------
  const modal = $('#modal');
  function openModal(html, cls = '') {
    modal.innerHTML = `<div class="box ${cls}">${html}</div>`;
    modal.hidden = false;
  }
  function closeModal() {
    modal.hidden = true;
    modal.innerHTML = '';
  }
  function confirmBox(msg, ok = 'SI', cancel = 'NO') {
    return new Promise((resolve) => {
      openModal(`<p>${msg}</p><div class="row end mt"><button class="btn-ghost" data-r="0">${cancel}</button><button class="btn-primary" data-r="1">${ok}</button></div>`);
      modal.onclick = (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        modal.onclick = null;
        closeModal();
        resolve(b.dataset.r === '1');
      };
    });
  }

  // ---------- Estado ----------
  let S = null;
  let view = 'home';
  let historyTab = 'sessions';
  let editing = null; // { idx, r }
  let imp = { text: '', mode: 'replace', preview: null };
  let lastResult = null;
  const WK_KEY = 'gymquest.workout';
  let wk = null;
  try {
    wk = JSON.parse(localStorage.getItem(WK_KEY));
  } catch {}
  const saveWk = () => (wk ? localStorage.setItem(WK_KEY, JSON.stringify(wk)) : localStorage.removeItem(WK_KEY));

  const routineById = (id) => S.routines.find((r) => r.id === id);

  // ---------- Router ----------
  function go(v) {
    if (location.hash !== '#' + v) location.hash = v;
    else route();
  }
  function route() {
    const h = location.hash.slice(1) || 'home';
    view = ['home', 'routines', 'history', 'settings', 'workout', 'result'].includes(h) ? h : 'home';
    if (view === 'workout' && !wk) view = 'home';
    if (view === 'result' && !lastResult) view = 'home';
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  function render() {
    if (!S) return;
    const el = $('#view');
    document.body.classList.toggle('in-workout', view === 'workout' || view === 'result');
    $$('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === view));
    el.innerHTML = { home: viewHome, routines: viewRoutines, history: viewHistory, settings: viewSettings, workout: viewWorkout, result: viewResult }[view]();
    if (view === 'history') drawSparks();
    drawFrame(true);
  }

  // ---------- Bucle de animación ----------
  const t0 = performance.now();
  let lastDraw = 0;
  function drawFrame(force) {
    const now = performance.now();
    if (!force && now - lastDraw < 80) return;
    lastDraw = now;
    const t = (now - t0) / 1000;
    for (const c of $$('canvas[data-hero]')) Sprites.drawHero(c, +c.dataset.hero, t, c.dataset.pose || 'idle');
    const vh = window.innerHeight;
    for (const c of $$('canvas[data-ex]')) {
      const r = c.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      Sprites.drawExercise(c, c.dataset.ex, t + (+c.dataset.off || 0));
    }
  }
  (function loop() {
    if (!document.hidden) drawFrame(false);
    requestAnimationFrame(loop);
  })();

  // ================= INICIO =================
  function viewHome() {
    const p = S.profile;
    const pct = p.max ? 100 : Math.round((p.into / p.need) * 100);
    const nextStage = p.stage < S.stages.length - 1 ? (p.stage + 1) * 10 : null;
    const ds = p.lastWorkoutDate ? daysBetween(p.lastWorkoutDate, today()) : null;
    const g = S.settings.graceDays;
    let alert = '';
    if (ds !== null && ds > g)
      alert = `<div class="box alert"><h3>${icon('flame')} ¡TE ESTAS DESINFLANDO!</h3><p>Llevas ${ds} días sin entrenar. Pierdes ${S.settings.penaltyPerDay} XP cada día. ¡Vuelve al gym!</p></div>`;
    else if (ds !== null && ds === g)
      alert = `<div class="box alert"><h3>¡ALERTA!</h3><p>Si mañana no entrenas empezarás a perder ${S.settings.penaltyPerDay} XP al día.</p></div>`;

    let quest;
    if (!S.routines.length) {
      quest = `<div class="box quest"><h2>SIN MISIONES</h2><p>Importa tu rutina para empezar la aventura.</p><a class="btn btn-primary full" href="#routines">IMPORTAR RUTINA</a></div>`;
    } else if (wk && routineById(wk.routineId)) {
      const r = routineById(wk.routineId);
      quest = `<div class="box quest gold"><h2>MISION EN CURSO</h2><div class="qname">${esc(r.name)}</div>
        <p class="muted">${countDone()} series hechas</p>
        <button class="btn-go" data-act="resume">${icon('play')} CONTINUAR</button>
        <button class="btn-ghost btn-sm full mt" data-act="abandon">ABANDONAR ENTRENO</button></div>`;
    } else {
      const next = S.routines[S.rotation.next] || S.routines[0];
      const sets = next.exercises.reduce((a, e) => a + e.sets, 0);
      quest = `<div class="box quest"><h2>SIGUIENTE MISION</h2>
        <div class="letters">${S.routines.map((r, i) => `<span class="${r.id === next.id ? 'on' : ''}">${letter(i)}</span>`).join('')}</div>
        <div class="qname">${esc(next.name)}</div>
        <p class="muted">${next.exercises.length} ejercicios · ${sets} series</p>
        <button class="btn-go" data-act="start" data-id="${next.id}">${icon('play')} EMPEZAR</button>
        ${
          S.routines.length > 1
            ? `<label class="mt">¿Hoy toca otra?<select data-act="pick">${S.routines
                .map((r, i) => `<option value="${r.id}" ${r.id === next.id ? 'selected' : ''}>${letter(i)} · ${esc(r.name)}</option>`)
                .join('')}</select></label>`
            : ''
        }</div>`;
    }

    return `
      <div class="box hero">
        <div class="top"><span class="name">${esc(S.settings.heroName)}</span><span class="lvl">NV ${p.level}</span></div>
        <canvas data-hero="${p.stage}" width="448" height="480"></canvas>
        <div class="stage-name">${esc(p.stageName)}</div>
        <div class="xpbar"><div style="width:${pct}%"></div></div>
        <div class="xptext"><span>${p.max ? 'NIVEL MAXIMO' : `XP ${p.into} / ${p.need}`}</span><span>${nextStage ? `EVOLUCION NV ${nextStage}` : '¡LEYENDA!'}</span></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${p.streak}</b><span>RACHA</span></div>
        <div class="stat"><b>${p.workouts}</b><span>ENTRENOS</span></div>
        <div class="stat"><b>${ds === null ? '-' : ds}</b><span>DIAS SIN IR</span></div>
      </div>
      ${alert}
      ${quest}`;
  }

  function countDone() {
    if (!wk) return 0;
    return Object.values(wk.sets).reduce((a, arr) => a + arr.filter((s) => s.done).length, 0);
  }

  // ================= ENTRENO =================
  function targetNum(reps) {
    const m = String(reps).match(/\d+/);
    return m ? Number(m[0]) : '';
  }
  function getSets(e) {
    if (!wk.sets[e.id]) {
      const last = S.last[key(e.name)];
      wk.sets[e.id] = Array.from({ length: e.sets }, (_, i) => {
        const ls = last && (last.sets[i] || last.sets[last.sets.length - 1]);
        return { w: ls && ls.w ? ls.w : '', r: ls ? ls.r : targetNum(e.reps), done: false };
      });
      saveWk();
    }
    return wk.sets[e.id];
  }

  function startWorkout(id) {
    const r = routineById(id);
    if (!r || !r.exercises.length) return toast('Esta rutina no tiene ejercicios', true);
    wk = { routineId: id, idx: 0, startedAt: Date.now(), sets: {} };
    saveWk();
    sfx('done');
    wakeLock();
    go('workout');
  }

  function viewWorkout() {
    const r = routineById(wk.routineId);
    if (!r) {
      wk = null;
      saveWk();
      return viewHome();
    }
    wk.idx = Math.max(0, Math.min(wk.idx, r.exercises.length - 1));
    const e = r.exercises[wk.idx];
    const sets = getSets(e);
    const time = e.kind === 'time';
    const rec = S.records[key(e.name)];
    const last = S.last[key(e.name)];
    const lastTxt = last
      ? last.sets.map((s) => (time ? `${s.r}s` : `${s.w ? fmtNum(s.w) : e.bodyweight ? 'PC' : '0'}×${s.r}`)).join(' · ')
      : 'PRIMERA VEZ: ¡MARCA TU BASE!';
    const recTxt = rec ? (rec.metric === 'time' ? `${fmtNum(rec.best)} S` : `1RM≈${fmtNum(rec.best)} KG`) : '---';
    const isLast = wk.idx === r.exercises.length - 1;
    const perSide = /(per side|por lado|cada lado|each)/i.test(e.reps);

    return `
      <div class="wk-head">
        <button class="btn-ghost btn-icon" data-act="wk-exit" aria-label="Salir">${icon('x')}</button>
        <h1>${esc(r.name)}</h1>
        <span class="tag">${wk.idx + 1}/${r.exercises.length}</span>
      </div>
      <div class="dots">${r.exercises
        .map((x, i) => {
          const s = wk.sets[x.id];
          const done = s && s.length && s.every((y) => y.done);
          return `<i class="${done ? 'done' : ''} ${i === wk.idx ? 'cur' : ''}" data-act="wk-jump" data-i="${i}"></i>`;
        })
        .join('')}</div>
      <div class="box">
        <div class="ex-name">${esc(e.name)}</div>
        <div class="ex-canvas"><canvas data-ex="${esc(e.name)}" width="384" height="288"></canvas></div>
        <div class="target">
          <span class="tag y">OBJETIVO ${e.sets} × ${esc(e.reps)}</span>
          <span class="tag c">${icon('trophy')} ${recTxt}</span>
        </div>
        <div class="last">ULTIMA VEZ${last ? ` (${fmtDate(last.date)})` : ''}: ${lastTxt}${perSide ? '<br>REPS POR CADA LADO' : ''}${e.bodyweight && !time ? '<br>KG = LASTRE EXTRA (0 = SOLO TU PESO)' : ''}</div>
        <table class="sets">
          <thead><tr><th>#</th>${time ? '' : `<th>${e.bodyweight ? '+KG' : 'KG'}</th>`}<th>${time ? 'SEGUNDOS' : 'REPS'}</th><th></th></tr></thead>
          <tbody>${sets
            .map(
              (s, i) => `<tr class="${s.done ? 'done' : ''}" data-row="${i}">
                <td>${i + 1}</td>
                ${time ? '' : `<td><input type="number" inputmode="decimal" step="0.5" min="0" value="${esc(s.w)}" data-f="w" data-i="${i}" placeholder="0"></td>`}
                <td><input type="number" inputmode="numeric" min="0" value="${esc(s.r)}" data-f="r" data-i="${i}" placeholder="${esc(targetNum(e.reps))}"></td>
                <td><button class="chk" data-act="set-done" data-i="${i}" aria-label="Serie hecha">${icon('check')}</button></td>
              </tr>`,
            )
            .join('')}</tbody>
        </table>
        <div class="row mt">
          <button class="btn-ghost btn-sm" data-act="set-add">${icon('plus')} SERIE</button>
          <button class="btn-ghost btn-sm" data-act="set-del" ${sets.length <= 1 ? 'disabled' : ''}>${icon('minus')} SERIE</button>
        </div>
      </div>
      <div class="wk-nav">
        <button class="btn-ghost" data-act="wk-prev" ${wk.idx === 0 ? 'disabled' : ''}>${icon('left')} ANT.</button>
        ${isLast ? `<button class="btn-primary" data-act="wk-finish">${icon('star')} TERMINAR</button>` : `<button class="btn-blue" data-act="wk-next">SIG. ${icon('right')}</button>`}
      </div>
      ${!isLast ? `<button class="btn-ghost btn-sm full" data-act="wk-finish">TERMINAR YA</button>` : ''}`;
  }

  function updateDots() {
    const r = routineById(wk.routineId);
    $$('.dots i').forEach((d, i) => {
      const s = wk.sets[r.exercises[i].id];
      d.classList.toggle('done', !!(s && s.length && s.every((y) => y.done)));
    });
  }

  async function finishWorkout() {
    const r = routineById(wk.routineId);
    const planned = r.exercises.reduce((a, e) => a + e.sets, 0);
    const done = countDone();
    if (!done) return toast('Marca al menos una serie como hecha', true);
    if (done < planned && !(await confirmBox(`Has completado ${done}/${planned} series. ¿Terminar la misión igualmente?`, 'TERMINAR', 'SEGUIR'))) return;
    const entries = r.exercises
      .map((e) => ({ name: e.name, sets: (wk.sets[e.id] || []).filter((s) => s.done && Number(s.r) > 0).map((s) => ({ w: Number(s.w) || 0, r: Number(s.r) })) }))
      .filter((e) => e.sets.length);
    if (!entries.length) return toast('Las series hechas necesitan reps', true);
    try {
      const res = await api('sessions', 'POST', { routineId: r.id, entries });
      S = res.state;
      lastResult = res.result;
      wk = null;
      saveWk();
      stopRest();
      releaseWake();
      sfx('done');
      go('result');
      if (lastResult.levelUp) setTimeout(() => showLevelUp(lastResult), 2200);
    } catch (e) {
      toast(e.message, true);
    }
  }

  // ---------- Descanso ----------
  let restEnd = 0;
  let restTimer = null;
  const restEl = $('#rest');
  function startRest() {
    restEnd = Date.now() + S.settings.restSeconds * 1000;
    restEl.hidden = false;
    document.body.classList.add('resting');
    clearInterval(restTimer);
    restTimer = setInterval(tickRest, 250);
    tickRest();
  }
  function tickRest() {
    const left = Math.ceil((restEnd - Date.now()) / 1000);
    if (left <= 0 && !restEl.classList.contains('over')) {
      restEl.classList.add('over');
      sfx('timer');
      navigator.vibrate && navigator.vibrate([200, 100, 200]);
    }
    if (left < -15) return stopRest();
    const v = Math.max(0, left);
    restEl.innerHTML = `<div class="t"><small>${left > 0 ? 'DESCANSO' : '¡A POR LA SIGUIENTE!'}</small>${pad(Math.floor(v / 60))}:${pad(v % 60)}</div>
      <button class="btn-ghost btn-sm" data-act="rest-add">+15</button><button class="btn-primary btn-sm" data-act="rest-skip">OK</button>`;
  }
  function stopRest() {
    clearInterval(restTimer);
    restEl.hidden = true;
    restEl.classList.remove('over');
    document.body.classList.remove('resting');
  }

  // ---------- Pantalla encendida ----------
  let wakeSentinel = null;
  async function wakeLock() {
    try {
      if ('wakeLock' in navigator && !wakeSentinel) {
        wakeSentinel = await navigator.wakeLock.request('screen');
        wakeSentinel.addEventListener('release', () => (wakeSentinel = null));
      }
    } catch {}
  }
  function releaseWake() {
    wakeSentinel && wakeSentinel.release();
    wakeSentinel = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && wk && view === 'workout') wakeLock();
    if (!document.hidden && restEl && !restEl.hidden) tickRest();
  });

  // ================= RESULTADO =================
  function viewResult() {
    const r = lastResult;
    const s = r.session;
    const lines = [
      [`COMPLETADO ${s.completion}%`, s.xp.completion],
      [`VOLUMEN ${fmtNum(s.volume / 1000)} T`, s.xp.volume],
      [`RECORDS ×${s.prs.length}`, s.xp.prs],
      [`RACHA ${S.profile.streak}`, s.xp.streak],
    ];
    return `
      <div class="box result">
        <h1>¡MISION COMPLETADA!</h1>
        <p class="center muted">${esc(s.routineName)}</p>
        ${lines.map(([l, v], i) => `<div class="xpline" style="animation-delay:${0.3 + i * 0.35}s"><span>${l}</span><b>+${v} XP</b></div>`).join('')}
        <div class="xpline total" style="animation-delay:${0.3 + lines.length * 0.35}s"><span>TOTAL</span><span>+${s.xp.total} XP</span></div>
        ${
          s.prs.length
            ? `<hr><h3>${icon('trophy')} NUEVOS RECORDS</h3>${s.prs
                .map((p) => `<div class="pr">${esc(p.name)}: ${fmtNum(p.old)} > ${fmtNum(p.now)}${p.metric === 'time' ? ' S' : ' KG'}</div>`)
                .join('')}`
            : ''
        }
      </div>
      <div class="box hero">
        <div class="top"><span class="name">${esc(S.settings.heroName)}</span><span class="lvl">NV ${S.profile.level}</span></div>
        <canvas data-hero="${S.profile.stage}" data-pose="flex" width="448" height="480"></canvas>
        <div class="xpbar"><div style="width:${S.profile.max ? 100 : Math.round((S.profile.into / S.profile.need) * 100)}%"></div></div>
      </div>
      <button class="btn-primary full" data-act="home">CONTINUAR</button>`;
  }

  function showLevelUp(r) {
    sfx('level');
    const stages = S.stages;
    openModal(
      `<div class="big">LEVEL UP!</div>
       <p>NV ${r.before.level} > NV ${r.after.level}</p>
       <canvas data-hero="${r.after.stage}" data-pose="flex" width="448" height="480"></canvas>
       ${r.stageUp ? `<h2>¡EVOLUCION!</h2><p>${stages[r.before.stage]} > ${stages[r.after.stage]}</p>` : `<p class="muted">Sigue así para evolucionar</p>`}
       <button class="btn-primary full mt" data-act="close-modal">¡VAMOS!</button>`,
      'levelup gold',
    );
  }

  function showNotices() {
    const n = (S.notices || []).filter((x) => x.type === 'penalty');
    if (!n.length) return;
    const lost = n.reduce((a, x) => a + x.lost, 0);
    const lvBefore = n[0].levelBefore;
    const lvAfter = n[n.length - 1].levelAfter;
    sfx('bad');
    openModal(
      `<h2 style="color:var(--orange)">¡TE HAS DESINFLADO!</h2>
       <canvas data-hero="${S.profile.stage}" width="448" height="480" style="width:168px;height:180px;margin:0 auto"></canvas>
       <p>Llevas ${n[n.length - 1].sinceWorkout} días sin entrenar.</p>
       <p>Has perdido <b style="color:var(--orange)">${lost} XP</b>.</p>
       ${lvAfter < lvBefore ? `<p>Has bajado de NV ${lvBefore} a NV ${lvAfter}.</p>` : ''}
       <button class="btn-primary full mt" data-act="clear-notices">VOLVERE MAS FUERTE</button>`,
      'danger',
    );
  }

  // ================= RUTINAS =================
  function exThumb(e, i) {
    return `<div class="rt-ex"><canvas data-ex="${esc(e.name)}" data-off="${i * 0.37}" width="96" height="72"></canvas>
      <div><div class="n">${esc(e.name)}</div><div class="s">${e.sets} × ${esc(e.reps)}</div></div></div>`;
  }

  function viewRoutines() {
    if (editing) return viewEditor();
    const list = S.routines
      .map(
        (r, i) => `<div class="box">
        <div class="rt">
          <div class="letter ${i === S.rotation.next ? 'next' : ''}">${letter(i)}</div>
          <div class="grow"><h2 style="margin:0 0 4px">${esc(r.name)}</h2>${i === S.rotation.next ? '<span class="badge">TOCA AHORA</span>' : `<button class="btn-ghost btn-sm" data-act="rt-next" data-i="${i}">HACERLA LA SIGUIENTE</button>`}</div>
        </div>
        <div class="mt">${r.exercises.map(exThumb).join('') || '<p class="muted">Sin ejercicios</p>'}</div>
        <div class="row end mt">
          <button class="btn-ghost btn-icon" data-act="rt-up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${icon('up')}</button>
          <button class="btn-ghost btn-icon" data-act="rt-down" data-i="${i}" ${i === S.routines.length - 1 ? 'disabled' : ''} aria-label="Bajar">${icon('down')}</button>
          <button class="btn-red btn-icon" data-act="rt-del" data-i="${i}" aria-label="Borrar">${icon('trash')}</button>
          <button class="btn-blue btn-sm" data-act="rt-edit" data-i="${i}">${icon('edit')} EDITAR</button>
        </div></div>`,
      )
      .join('');

    const prev = imp.preview
      ? `<div class="box dark"><h3>VISTA PREVIA</h3>${imp.preview
          .map((r) => `<div class="preview-rt"><b>${esc(r.name)}</b><br>${r.exercises.map((e) => `· ${esc(e.name)} (${e.sets}×${esc(e.reps)})`).join('<br>')}</div>`)
          .join('')}</div>`
      : '';

    return `
      <h1>RUTINAS</h1>
      <p class="muted">Se hacen en rotación: A > B > ... > A. La verde es la que toca.</p>
      ${list || '<div class="empty">Aún no tienes rutinas</div>'}
      <button class="btn-ghost full" data-act="rt-new">${icon('plus')} NUEVA RUTINA</button>
      <hr>
      <div class="box">
        <h2>IMPORTAR TABLA</h2>
        <p class="muted">Pega desde Excel / Google Sheets o un CSV con columnas: Workout, Exercise, Sets, Reps.</p>
        <textarea id="imp-text" placeholder="Workout,Exercise,Sets,Reps&#10;Back and Posture,Pull-Up,3,Max&#10;Back and Posture,Lat Pulldown,4,10-12">${esc(imp.text)}</textarea>
        <label class="mt">O sube un archivo (.csv, .tsv, .txt)<input type="file" id="imp-file" accept=".csv,.tsv,.txt,text/csv,text/plain"></label>
        <div class="radio">
          <label class="${imp.mode === 'replace' ? 'on' : ''}"><input type="radio" name="imp-mode" value="replace" ${imp.mode === 'replace' ? 'checked' : ''}>REEMPLAZAR</label>
          <label class="${imp.mode === 'append' ? 'on' : ''}"><input type="radio" name="imp-mode" value="append" ${imp.mode === 'append' ? 'checked' : ''}>AÑADIR</label>
        </div>
        <p class="muted" style="font-size:8px">Tus récords e historial se conservan siempre (van por nombre de ejercicio).</p>
        <div class="row">
          <button class="btn-ghost grow" data-act="imp-preview">VISTA PREVIA</button>
          <button class="btn-primary grow" data-act="imp-go">IMPORTAR</button>
        </div>
      </div>
      ${prev}`;
  }

  function viewEditor() {
    const r = editing.r;
    return `
      <h1>${editing.idx === -1 ? 'NUEVA RUTINA' : 'EDITAR RUTINA'}</h1>
      <div class="box">
        <label>NOMBRE<input data-ed="name" value="${esc(r.name)}"></label>
        ${r.exercises
          .map(
            (e, i) => `<div class="edit-ex">
            <input data-ed="ex-name" data-i="${i}" value="${esc(e.name)}" placeholder="Ejercicio">
            <div class="g">
              <input data-ed="ex-sets" data-i="${i}" type="number" inputmode="numeric" min="1" max="20" value="${e.sets}" aria-label="Series">
              <input data-ed="ex-reps" data-i="${i}" value="${esc(e.reps)}" placeholder="10-12" aria-label="Reps">
              <button class="btn-ghost btn-icon" data-act="ed-up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
              <button class="btn-ghost btn-icon" data-act="ed-down" data-i="${i}" ${i === r.exercises.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
              <button class="btn-red btn-icon" data-act="ed-del" data-i="${i}">${icon('trash')}</button>
            </div></div>`,
          )
          .join('')}
        <p class="muted" style="font-size:8px">Series | Reps (ej: 10-12, Max, 45 sec, 10 per side)</p>
        <button class="btn-ghost full" data-act="ed-add">${icon('plus')} AÑADIR EJERCICIO</button>
      </div>
      <div class="row">
        <button class="btn-ghost grow" data-act="ed-cancel">CANCELAR</button>
        <button class="btn-primary grow" data-act="ed-save">GUARDAR</button>
      </div>`;
  }

  async function saveRoutines(list, nextId) {
    const next = Math.max(0, list.findIndex((r) => r.id === nextId));
    S = await api('routines', 'PUT', { routines: list, next });
  }

  // ================= HISTORIAL =================
  function viewHistory() {
    const tabs = `<div class="tabs"><button class="${historyTab === 'sessions' ? 'on' : ''}" data-act="tab" data-t="sessions">SESIONES</button><button class="${historyTab === 'records' ? 'on' : ''}" data-act="tab" data-t="records">RECORDS</button></div>`;
    if (historyTab === 'records') {
      const recs = Object.values(S.records).sort((a, b) => a.name.localeCompare(b.name));
      return `<h1>HISTORIAL</h1>${tabs}${
        recs.length
          ? recs
              .map((r) => {
                const main = r.metric === 'time' ? `${fmtNum(r.best)} S` : `${fmtNum(r.best)} KG`;
                const sub = r.metric === 'time' ? 'MEJOR TIEMPO' : `1RM ESTIMADO · MAX ${fmtNum(r.bestWeight || 0)}KG · ${r.bestReps || 0} REPS`;
                return `<div class="box"><div class="rec"><div><h3 style="margin:0 0 4px">${esc(r.name)}</h3><small style="font-size:7px">${sub}<br>${fmtDate(r.date)}</small></div><div class="v">${main}</div>
                  <canvas data-spark="${esc(key(r.name))}" width="300" height="48"></canvas></div></div>`;
              })
              .join('')
          : '<div class="empty">Completa un entreno para ver tus récords</div>'
      }`;
    }
    return `<h1>HISTORIAL</h1>${tabs}${
      S.sessions.length
        ? S.sessions
            .map(
              (s) => `<details class="box sess"><summary>
                <div class="meta"><span>${fmtDate(s.date)}</span><span class="xp">+${s.xp.total} XP</span></div>
                <div style="margin-top:6px">${esc(s.routineName)}</div>
                <small style="font-size:8px">${fmtNum(s.volume / 1000)} T · ${s.completion}%${s.prs.length ? ` · ${s.prs.length} RECORD${s.prs.length > 1 ? 'S' : ''}` : ''}</small>
              </summary>
              <div class="det">${s.entries
                .map((e) => `<b>${esc(e.name)}</b><br>${e.sets.map((x) => (e.kind === 'time' ? `${x.r}s` : `${fmtNum(x.w)}×${x.r}`)).join(' · ')}`)
                .join('<br>')}</div></details>`,
            )
            .join('')
        : '<div class="empty">Todavía no hay entrenos. ¡A por el primero!</div>'
    }`;
  }

  function drawSparks() {
    for (const c of $$('canvas[data-spark]')) {
      const rec = S.records[c.dataset.spark];
      if (!rec) continue;
      const h = rec.history.slice(-30);
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      if (h.length < 2) {
        ctx.fillStyle = '#566c86';
        ctx.font = '8px "Press Start 2P"';
        ctx.fillText('ENTRENA MAS PARA VER LA GRAFICA', 0, 28);
        continue;
      }
      const vals = h.map((x) => x.best);
      const min = Math.min(...vals) * 0.9;
      const max = Math.max(...vals);
      const bw = Math.floor(c.width / 30);
      vals.forEach((v, i) => {
        const bh = Math.max(4, Math.round(((v - min) / (max - min || 1)) * (c.height - 4)) + 4);
        const y = Math.floor((c.height - bh) / 4) * 4;
        ctx.fillStyle = v >= max ? '#ffcd75' : '#38b764';
        ctx.fillRect(i * bw, y, bw - 2, c.height - y);
      });
    }
  }

  // ================= AJUSTES =================
  function viewSettings() {
    const s = S.settings;
    const x = S.xpRules;
    return `
      <h1>AJUSTES</h1>
      <div class="box">
        <label>NOMBRE DEL HEROE<input data-set="heroName" value="${esc(s.heroName)}" maxlength="16"></label>
        <label>TU PESO CORPORAL (KG)<input data-set="bodyweight" type="number" inputmode="decimal" value="${s.bodyweight}"></label>
        <label>DESCANSO ENTRE SERIES (S)<input data-set="restSeconds" type="number" inputmode="numeric" value="${s.restSeconds}"></label>
        <label>DIAS DE GRACIA SIN PENALIZAR<input data-set="graceDays" type="number" inputmode="numeric" value="${s.graceDays}"></label>
        <label>XP PERDIDA POR DIA EXTRA<input data-set="penaltyPerDay" type="number" inputmode="numeric" value="${s.penaltyPerDay}"></label>
        <label style="color:var(--line)"><input type="checkbox" data-set="sound" ${s.sound ? 'checked' : ''}>SONIDO</label>
        <button class="btn-primary full" data-act="set-save">GUARDAR</button>
      </div>
      <div class="box dark">
        <h2>COMO SE GANA XP</h2>
        <ul class="rules">
          <li><b>+${x.completion}</b> por completar todas las series (proporcional)</li>
          <li><b>+1</b> por cada ${x.volumeDivisor} kg de volumen (peso × reps)</li>
          <li><b>+1</b> por cada ${x.timeDivisor} s en ejercicios de tiempo</li>
          <li><b>+${x.pr}</b> por cada récord (1RM estimado o tiempo)</li>
          <li><b>+${x.streakStep}</b> por día de racha (máx ${x.streakCap})</li>
          <li><b style="color:var(--orange)">-${s.penaltyPerDay}</b> al día si pasas más de ${s.graceDays} días sin entrenar</li>
        </ul>
        <p class="muted mt" style="font-size:8px">Evolución cada 10 niveles: ${S.stages.join(' > ')}. Nivel máximo ${S.maxLevel}.</p>
      </div>
      <div class="box dark">
        <h2>COPIA DE SEGURIDAD</h2>
        <p class="muted">El servidor guarda copias diarias automáticamente.</p>
        <a class="btn btn-blue full" href="api/export" download>DESCARGAR DATOS</a>
        <label class="mt">RESTAURAR DESDE ARCHIVO<input type="file" id="restore-file" accept=".json,application/json"></label>
      </div>`;
  }

  // ================= EVENTOS =================
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT') return;
    const act = b.dataset.act;
    const i = Number(b.dataset.i);
    try {
      switch (act) {
        case 'home':
          lastResult = null;
          return go('home');
        case 'start':
          return startWorkout(b.dataset.id);
        case 'resume':
          wakeLock();
          return go('workout');
        case 'abandon':
          if (await confirmBox('¿Abandonar el entreno? Se perderán las series de hoy.')) {
            wk = null;
            saveWk();
            stopRest();
            render();
          }
          return;
        case 'close-modal':
          return closeModal();
        case 'clear-notices':
          closeModal();
          await api('notices/clear', 'POST');
          S.notices = [];
          return;

        // --- entreno ---
        case 'wk-exit':
          releaseWake();
          return go('home');
        case 'wk-prev':
        case 'wk-next':
        case 'wk-jump':
          wk.idx = act === 'wk-jump' ? i : wk.idx + (act === 'wk-next' ? 1 : -1);
          saveWk();
          sfx('click');
          render();
          return window.scrollTo(0, 0);
        case 'wk-finish':
          return finishWorkout();
        case 'set-done': {
          const r = routineById(wk.routineId);
          const sets = getSets(r.exercises[wk.idx]);
          const s = sets[i];
          if (!s.done && !(Number(s.r) > 0)) return toast('Pon cuántas reps has hecho', true);
          s.done = !s.done;
          saveWk();
          b.closest('tr').classList.toggle('done', s.done);
          updateDots();
          if (s.done) {
            sfx('set');
            navigator.vibrate && navigator.vibrate(30);
            // Propaga el peso a las series siguientes vacías
            for (let j = i + 1; j < sets.length; j++) if (!sets[j].done && (sets[j].w === '' || sets[j].w == null)) sets[j].w = s.w;
            saveWk();
            $$('input[data-f="w"]').forEach((inp) => (inp.value = sets[+inp.dataset.i].w ?? ''));
            startRest();
          }
          return;
        }
        case 'set-add': {
          const sets = getSets(routineById(wk.routineId).exercises[wk.idx]);
          const l = sets[sets.length - 1] || { w: '', r: '' };
          sets.push({ w: l.w, r: l.r, done: false });
          saveWk();
          return render();
        }
        case 'set-del': {
          const sets = getSets(routineById(wk.routineId).exercises[wk.idx]);
          if (sets.length > 1) sets.pop();
          saveWk();
          return render();
        }
        case 'rest-add':
          restEnd = Math.max(restEnd, Date.now()) + 15000;
          restEl.classList.remove('over');
          return tickRest();
        case 'rest-skip':
          return stopRest();

        // --- rutinas ---
        case 'rt-next': {
          S = await api('rotation', 'PUT', { routineId: S.routines[i].id });
          toast(`Siguiente: ${S.routines[i].name}`);
          return render();
        }
        case 'rt-up':
        case 'rt-down': {
          const list = clone(S.routines);
          const j = act === 'rt-up' ? i - 1 : i + 1;
          [list[i], list[j]] = [list[j], list[i]];
          await saveRoutines(list, S.routines[S.rotation.next]?.id);
          return render();
        }
        case 'rt-del': {
          const r = S.routines[i];
          if (!(await confirmBox(`¿Borrar la rutina "${esc(r.name)}"? Tus récords se conservan.`, 'BORRAR', 'NO'))) return;
          if (wk && wk.routineId === r.id) {
            wk = null;
            saveWk();
          }
          const nextId = S.routines[S.rotation.next]?.id;
          const list = S.routines.filter((x) => x.id !== r.id);
          await saveRoutines(list, nextId === r.id ? list[i % Math.max(1, list.length)]?.id : nextId);
          return render();
        }
        case 'rt-edit':
          editing = { idx: i, r: clone(S.routines[i]) };
          render();
          return window.scrollTo(0, 0);
        case 'rt-new':
          editing = { idx: -1, r: { name: `Rutina ${letter(S.routines.length)}`, exercises: [{ name: '', sets: 3, reps: '10' }] } };
          render();
          return window.scrollTo(0, 0);
        case 'ed-add':
          editing.r.exercises.push({ name: '', sets: 3, reps: '10' });
          return render();
        case 'ed-del':
          editing.r.exercises.splice(i, 1);
          return render();
        case 'ed-up':
        case 'ed-down': {
          const ex = editing.r.exercises;
          const j = act === 'ed-up' ? i - 1 : i + 1;
          [ex[i], ex[j]] = [ex[j], ex[i]];
          return render();
        }
        case 'ed-cancel':
          editing = null;
          return render();
        case 'ed-save': {
          const r = editing.r;
          r.exercises = r.exercises.filter((e) => e.name.trim());
          if (!r.name.trim()) return toast('Ponle nombre a la rutina', true);
          if (!r.exercises.length) return toast('Añade al menos un ejercicio', true);
          const list = clone(S.routines);
          if (editing.idx === -1) list.push(r);
          else list[editing.idx] = r;
          await saveRoutines(list, S.routines[S.rotation.next]?.id || list[0].id);
          editing = null;
          toast('Rutina guardada');
          return render();
        }
        case 'imp-preview': {
          imp.text = $('#imp-text').value;
          imp.preview = (await api('import/preview', 'POST', { text: imp.text })).routines;
          return render();
        }
        case 'imp-go': {
          imp.text = $('#imp-text').value;
          if (!imp.text.trim()) return toast('Pega tu tabla primero', true);
          if (imp.mode === 'replace' && S.routines.length && !(await confirmBox('Se reemplazarán tus rutinas actuales (los récords se conservan). ¿Seguir?'))) return;
          const res = await api('import', 'POST', { text: imp.text, mode: imp.mode });
          S = res.state;
          imp = { text: '', mode: 'replace', preview: null };
          sfx('done');
          toast(`${res.imported} rutina(s) importada(s)`);
          return render();
        }

        // --- historial / ajustes ---
        case 'tab':
          historyTab = b.dataset.t;
          return render();
        case 'set-save': {
          const body = {};
          $$('[data-set]').forEach((inp) => (body[inp.dataset.set] = inp.type === 'checkbox' ? inp.checked : inp.value));
          S = await api('settings', 'PUT', body);
          toast('Guardado');
          return render();
        }
      }
    } catch (e) {
      toast(e.message, true);
    }
  });

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.dataset.f && wk) {
      const e = routineById(wk.routineId).exercises[wk.idx];
      getSets(e)[+t.dataset.i][t.dataset.f] = t.value === '' ? '' : Number(t.value);
      saveWk();
    }
    if (t.dataset.ed && editing) {
      const r = editing.r;
      const k = t.dataset.ed;
      if (k === 'name') r.name = t.value;
      else if (k === 'ex-name') r.exercises[+t.dataset.i].name = t.value;
      else if (k === 'ex-sets') r.exercises[+t.dataset.i].sets = Number(t.value) || 1;
      else if (k === 'ex-reps') r.exercises[+t.dataset.i].reps = t.value;
    }
    if (t.id === 'imp-text') imp.text = t.value;
  });

  document.addEventListener('change', async (ev) => {
    const t = ev.target;
    try {
      if (t.dataset.act === 'pick') {
        S = await api('rotation', 'PUT', { routineId: t.value });
        return render();
      }
      if (t.name === 'imp-mode') {
        imp.mode = t.value;
        imp.text = $('#imp-text').value;
        return render();
      }
      if (t.id === 'imp-file' && t.files[0]) {
        imp.text = await t.files[0].text();
        imp.preview = (await api('import/preview', 'POST', { text: imp.text })).routines;
        return render();
      }
      if (t.id === 'restore-file' && t.files[0]) {
        const data = JSON.parse(await t.files[0].text());
        if (!(await confirmBox('¿Restaurar esta copia? Se sustituirán TODOS los datos actuales.', 'RESTAURAR', 'NO'))) return (t.value = '');
        S = await api('restore', 'POST', data);
        toast('Datos restaurados');
        return render();
      }
    } catch (e) {
      toast(e.message, true);
    }
  });

  // ---------- Arranque ----------
  async function boot() {
    try {
      S = await api('state');
    } catch (e) {
      $('#view').innerHTML = `<div class="box danger"><h2>SIN CONEXION</h2><p>No puedo contactar con el servidor.</p><p class="muted">${esc(e.message)}</p><button class="btn-primary" onclick="location.reload()">REINTENTAR</button></div>`;
      return;
    }
    route();
    showNotices();
  }
  // Al volver a la app tras un rato, refresca (por si hay penalización nueva)
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (S && Date.now() - hiddenAt > 30 * 60 * 1000 && view !== 'workout' && !editing) {
      try {
        S = await api('state');
        render();
        showNotices();
      } catch {}
    }
  });

  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  boot();
})();
