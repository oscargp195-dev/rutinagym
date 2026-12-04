'use strict';
// Lógica del juego: niveles, XP, récords, rachas y penalizaciones.

const MAX_LEVEL = 50;
const STAGES = ['PALILLO', 'FLACUCHO', 'ATLETA', 'MAZADO', 'BESTIA'];

const XP = {
  completion: 100, // por completar el 100% de las series planificadas
  volumeDivisor: 100, // 1 XP por cada 100 kg movidos
  timeDivisor: 5, // 1 XP por cada 5 s en ejercicios de tiempo
  pr: 50, // por cada récord batido
  streakStep: 10, // bonus por día de racha
  streakCap: 10, // racha máxima que cuenta para el bonus
};

// XP necesaria para pasar del nivel n al n+1
function xpToNext(level) {
  return 200 + 30 * level;
}

function levelInfo(xp) {
  let level = 1;
  let rest = Math.max(0, Math.floor(xp));
  while (level < MAX_LEVEL && rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  const need = level >= MAX_LEVEL ? 0 : xpToNext(level);
  return { level, into: level >= MAX_LEVEL ? 0 : rest, need, stage: stageOf(level), max: level >= MAX_LEVEL };
}

function stageOf(level) {
  return Math.min(STAGES.length - 1, Math.floor(level / 10));
}

// ---------- Fechas (YYYY-MM-DD, siempre en la zona horaria del móvil) ----------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function dayNum(d) {
  const [y, m, dd] = d.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, dd) / 86400000);
}
function daysBetween(a, b) {
  return dayNum(b) - dayNum(a);
}
function serverToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function safeToday(d) {
  return typeof d === 'string' && DATE_RE.test(d) ? d : serverToday();
}

// ---------- Tipos de ejercicio ----------
const BODYWEIGHT_RE = /(pull[- ]?up|chin[- ]?up|dominada|\bdips?\b|fondos|push[- ]?up|flexi[oó]n|plank|plancha)/i;
function exerciseKind(ex) {
  const reps = String(ex.reps || '').toLowerCase();
  if (/\d\s*(s|sec|secs|seg|segs|segundos|seconds|min|minutos)\b/.test(reps) || /\b(sec|seg|min)\b/.test(reps)) return 'time';
  return 'reps';
}
function isBodyweight(ex) {
  return BODYWEIGHT_RE.test(ex.name || '');
}
function perSide(ex) {
  return /(per side|por lado|cada lado|each)/i.test(String(ex.reps || ''));
}
function key(name) {
  return String(name || '').trim().toLowerCase();
}

// 1RM estimado (Epley)
function e1rm(weight, reps) {
  if (!(weight > 0) || !(reps > 0)) return 0;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

function num(v) {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// ---------- Penalización por inactividad ----------
// Se aplica al leer el estado: cada día que pasa por encima de graceDays sin
// entrenar resta penaltyPerDay XP (nunca baja de 0). Devuelve un aviso.
function applyPenalty(db, today) {
  const p = db.profile;
  const s = db.settings;
  if (!p.lastWorkoutDate) return null;
  const since = daysBetween(p.lastWorkoutDate, today);
  if (since <= s.graceDays) return null;

  const firstPenaltyDay = dayNum(p.lastWorkoutDate) + s.graceDays + 1;
  const alreadyUntil = p.lastPenaltyDate ? dayNum(p.lastPenaltyDate) : firstPenaltyDay - 1;
  const from = Math.max(firstPenaltyDay, alreadyUntil + 1);
  const days = dayNum(today) - from + 1;
  if (days <= 0) return null;

  const before = levelInfo(p.xp);
  const lost = Math.min(p.xp, days * s.penaltyPerDay);
  p.xp -= lost;
  p.streak = 0;
  p.lastPenaltyDate = today;
  if (!lost) return null;
  const after = levelInfo(p.xp);
  const notice = {
    type: 'penalty',
    days,
    lost,
    sinceWorkout: since,
    levelBefore: before.level,
    levelAfter: after.level,
    date: today,
  };
  p.notices.push(notice);
  return notice;
}

// ---------- Registrar entreno ----------
// payload: { routineId, today, entries: [{ name, sets: [{ w, r }] }] }
function registerSession(db, payload) {
  const today = safeToday(payload.today);
  const routine = db.routines.find((r) => r.id === payload.routineId);
  if (!routine) throw httpError(400, 'Rutina no encontrada');
  const entriesIn = Array.isArray(payload.entries) ? payload.entries : [];

  applyPenalty(db, today);

  const p = db.profile;
  const bw = num(db.settings.bodyweight);
  const before = levelInfo(p.xp);

  let plannedSets = 0;
  let doneSets = 0;
  let volume = 0;
  let timeXp = 0;
  const prs = [];
  const entries = [];

  for (const ex of routine.exercises) {
    plannedSets += Math.max(1, num(ex.sets));
    const input = entriesIn.find((e) => key(e.name) === key(ex.name));
    if (!input || !Array.isArray(input.sets)) continue;

    const kind = exerciseKind(ex);
    const bodyw = isBodyweight(ex);
    const mult = perSide(ex) ? 2 : 1;
    const sets = input.sets
      .map((s) => ({ w: num(s.w), r: num(s.r) }))
      .filter((s) => s.r > 0)
      .slice(0, 20);
    if (!sets.length) continue;
    doneSets += Math.min(sets.length, Math.max(1, num(ex.sets)));

    let best = 0;
    let bestWeight = 0;
    let bestReps = 0;
    for (const s of sets) {
      if (kind === 'time') {
        timeXp += s.r / XP.timeDivisor;
        best = Math.max(best, s.r);
      } else {
        const load = s.w + (bodyw ? bw : 0);
        volume += load * s.r * mult;
        best = Math.max(best, load > 0 ? e1rm(load, s.r) : s.r);
        bestWeight = Math.max(bestWeight, s.w);
        bestReps = Math.max(bestReps, s.r);
      }
    }

    const k = key(ex.name);
    const rec = db.records[k];
    const metric = kind === 'time' ? 'time' : 'e1rm';
    if (!rec) {
      db.records[k] = { name: ex.name, kind, metric, best, bestWeight, bestReps, date: today, history: [] };
    } else if (best > rec.best + 1e-9) {
      prs.push({ name: ex.name, metric, old: round1(rec.best), now: round1(best) });
      rec.best = best;
      rec.date = today;
    }
    const r = db.records[k];
    r.name = ex.name;
    r.kind = kind;
    r.metric = metric;
    r.bestWeight = Math.max(r.bestWeight || 0, bestWeight);
    r.bestReps = Math.max(r.bestReps || 0, bestReps);
    r.history.push({ date: today, best: round1(best) });
    if (r.history.length > 200) r.history.shift();

    entries.push({ name: ex.name, kind, sets });
  }

  if (!entries.length) throw httpError(400, 'No has registrado ninguna serie');

  // Racha
  if (!p.lastWorkoutDate) p.streak = 1;
  else {
    const gap = daysBetween(p.lastWorkoutDate, today);
    if (gap === 0) p.streak = Math.max(1, p.streak);
    else if (gap <= db.settings.graceDays) p.streak += 1;
    else p.streak = 1;
  }
  const sameDay = p.lastWorkoutDate === today;
  p.lastWorkoutDate = today;
  p.lastPenaltyDate = null;
  p.bestStreak = Math.max(p.bestStreak || 0, p.streak);

  const completion = Math.min(1, doneSets / Math.max(1, plannedSets));
  const xp = {
    completion: Math.round(XP.completion * completion),
    volume: Math.round(volume / XP.volumeDivisor + timeXp),
    prs: prs.length * XP.pr,
    streak: sameDay ? 0 : Math.min(p.streak, XP.streakCap) * XP.streakStep,
  };
  xp.total = xp.completion + xp.volume + xp.prs + xp.streak;
  p.xp += xp.total;
  p.workouts = (p.workouts || 0) + 1;

  // Rotación: el siguiente es el que va después del que acabas de hacer
  const idx = db.routines.findIndex((r) => r.id === routine.id);
  db.rotation.next = (idx + 1) % db.routines.length;

  const session = {
    id: uid(),
    date: today,
    routineId: routine.id,
    routineName: routine.name,
    entries,
    volume: Math.round(volume),
    completion: Math.round(completion * 100),
    xp,
    prs,
  };
  db.sessions.unshift(session);
  if (db.sessions.length > 1000) db.sessions.length = 1000;

  const after = levelInfo(p.xp);
  return { session, before, after, levelUp: after.level > before.level, stageUp: after.stage > before.stage };
}

// ---------- Importar rutina desde tabla (CSV / TSV / ;) ----------
const HEADERS = {
  workout: ['workout', 'rutina', 'dia', 'día', 'day', 'routine'],
  exercise: ['exercise', 'ejercicio', 'nombre', 'name'],
  sets: ['sets', 'series'],
  reps: ['reps', 'repeticiones', 'repetitions', 'rep'],
};

function parseTable(text) {
  const lines = String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) throw httpError(400, 'La tabla está vacía');

  const delim = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const split = (line) => {
    const out = [];
    let cur = '';
    let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === delim && !q) {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };

  const head = split(lines[0]).map((h) => h.toLowerCase());
  const col = {};
  for (const [k, names] of Object.entries(HEADERS)) col[k] = head.findIndex((h) => names.includes(h));
  let rows = lines.slice(1);
  if (col.exercise < 0) {
    // Sin cabecera: asumimos Workout,Exercise,Sets,Reps
    Object.assign(col, { workout: 0, exercise: 1, sets: 2, reps: 3 });
    rows = lines;
  }

  const routines = [];
  for (const line of rows) {
    const c = split(line);
    const name = c[col.exercise];
    if (!name) continue;
    const wname = (col.workout >= 0 && c[col.workout]) || 'Rutina';
    let r = routines.find((x) => x.name === wname);
    if (!r) routines.push((r = { id: uid(), name: wname, exercises: [] }));
    r.exercises.push({
      id: uid(),
      name: name.slice(0, 80),
      sets: Math.max(1, Math.min(20, parseInt(c[col.sets], 10) || 3)),
      reps: String((col.reps >= 0 && c[col.reps]) || '10').slice(0, 30),
    });
  }
  if (!routines.length) throw httpError(400, 'No he encontrado ejercicios en la tabla');
  return routines;
}

function sanitizeRoutines(list) {
  if (!Array.isArray(list)) throw httpError(400, 'Formato inválido');
  return list.slice(0, 30).map((r) => ({
    id: typeof r.id === 'string' && r.id ? r.id : uid(),
    name: String(r.name || 'Rutina').slice(0, 60),
    exercises: (Array.isArray(r.exercises) ? r.exercises : []).slice(0, 40).map((e) => ({
      id: typeof e.id === 'string' && e.id ? e.id : uid(),
      name: String(e.name || 'Ejercicio').slice(0, 80),
      sets: Math.max(1, Math.min(20, parseInt(e.sets, 10) || 3)),
      reps: String(e.reps || '10').slice(0, 30),
    })),
  }));
}

function sanitizeSettings(cur, input) {
  const out = { ...cur };
  const clamp = (v, lo, hi, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  if ('bodyweight' in input) out.bodyweight = clamp(input.bodyweight, 20, 300, cur.bodyweight);
  if ('graceDays' in input) out.graceDays = Math.round(clamp(input.graceDays, 1, 14, cur.graceDays));
  if ('penaltyPerDay' in input) out.penaltyPerDay = Math.round(clamp(input.penaltyPerDay, 0, 500, cur.penaltyPerDay));
  if ('restSeconds' in input) out.restSeconds = Math.round(clamp(input.restSeconds, 10, 600, cur.restSeconds));
  if ('sound' in input) out.sound = !!input.sound;
  if ('heroName' in input) out.heroName = String(input.heroName || 'HEROE').slice(0, 16);
  return out;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}
function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function defaultDb() {
  return {
    version: 1,
    settings: { bodyweight: 70, graceDays: 3, penaltyPerDay: 30, restSeconds: 90, sound: true, heroName: 'HEROE' },
    profile: { xp: 0, streak: 0, bestStreak: 0, workouts: 0, lastWorkoutDate: null, lastPenaltyDate: null, notices: [] },
    routines: [],
    rotation: { next: 0 },
    sessions: [],
    records: {},
  };
}

module.exports = {
  STAGES,
  MAX_LEVEL,
  XP,
  xpToNext,
  levelInfo,
  applyPenalty,
  registerSession,
  parseTable,
  sanitizeRoutines,
  sanitizeSettings,
  safeToday,
  defaultDb,
  httpError,
  exerciseKind,
  isBodyweight,
};
