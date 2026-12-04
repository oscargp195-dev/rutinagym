'use strict';
// Servidor HTTP sin dependencias: API JSON + ficheros estáticos.
const http = require('http');
const fs = require('fs');
const path = require('path');
const game = require('./game');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC = path.join(__dirname, '..', 'public');

// ---------- Persistencia (JSON con escritura atómica) ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
let db;
try {
  db = { ...game.defaultDb(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) };
  db.settings = { ...game.defaultDb().settings, ...db.settings };
  db.profile = { ...game.defaultDb().profile, ...db.profile };
} catch (e) {
  if (e.code !== 'ENOENT') {
    const bak = DB_FILE + '.corrupt-' + Date.now();
    fs.copyFileSync(DB_FILE, bak);
    console.error(`db.json ilegible, copia guardada en ${bak}`);
  }
  db = game.defaultDb();
  // Primera vez: carga la rutina de ejemplo
  try {
    db.routines = game.parseTable(fs.readFileSync(path.join(__dirname, 'seed.csv'), 'utf8'));
  } catch {}
}

function save() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

// Copia de seguridad diaria (se guardan las 14 últimas)
function dailyBackup() {
  if (!fs.existsSync(DB_FILE)) return;
  const dir = path.join(DATA_DIR, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `db-${game.safeToday()}.json`);
  if (!fs.existsSync(file)) fs.copyFileSync(DB_FILE, file);
  const old = fs.readdirSync(dir).filter((f) => f.startsWith('db-')).sort();
  while (old.length > 14) fs.unlinkSync(path.join(dir, old.shift()));
}
dailyBackup();
setInterval(dailyBackup, 6 * 3600 * 1000).unref();

// ---------- Estado público ----------
function publicState(today) {
  const notice = game.applyPenalty(db, today);
  if (notice) save();
  const lvl = game.levelInfo(db.profile.xp);
  const last = {};
  for (const s of db.sessions) {
    for (const e of s.entries) {
      const k = e.name.toLowerCase();
      if (!last[k]) last[k] = { date: s.date, sets: e.sets };
    }
  }
  return {
    settings: db.settings,
    profile: {
      xp: db.profile.xp,
      streak: db.profile.streak,
      bestStreak: db.profile.bestStreak,
      workouts: db.profile.workouts,
      lastWorkoutDate: db.profile.lastWorkoutDate,
      ...lvl,
      stageName: game.STAGES[lvl.stage],
    },
    notices: db.profile.notices,
    routines: db.routines.map((r) => ({
      ...r,
      exercises: r.exercises.map((e) => ({ ...e, kind: game.exerciseKind(e), bodyweight: game.isBodyweight(e) })),
    })),
    rotation: db.rotation,
    last,
    records: db.records,
    sessions: db.sessions.slice(0, 60),
    stages: game.STAGES,
    maxLevel: game.MAX_LEVEL,
    xpRules: game.XP,
  };
}

// ---------- Rutas API ----------
async function api(req, res, url) {
  const today = game.safeToday(url.searchParams.get('today'));
  const route = `${req.method} ${url.pathname}`;

  if (route === 'GET /api/state') return json(res, 200, publicState(today));

  if (route === 'POST /api/sessions') {
    const body = await readBody(req);
    const result = game.registerSession(db, { ...body, today: body.today || today });
    save();
    return json(res, 200, { result, state: publicState(today) });
  }

  if (route === 'POST /api/import') {
    const body = await readBody(req);
    const routines = game.parseTable(body.text);
    if (body.mode === 'append') db.routines.push(...routines);
    else {
      db.routines = routines;
      db.rotation.next = 0;
    }
    save();
    return json(res, 200, { imported: routines.length, state: publicState(today) });
  }

  if (route === 'POST /api/import/preview') {
    const body = await readBody(req);
    return json(res, 200, { routines: game.parseTable(body.text) });
  }

  if (route === 'PUT /api/routines') {
    const body = await readBody(req);
    db.routines = game.sanitizeRoutines(body.routines);
    db.rotation.next = Math.min(Math.max(0, Number(body.next) || 0), Math.max(0, db.routines.length - 1));
    save();
    return json(res, 200, publicState(today));
  }

  if (route === 'PUT /api/rotation') {
    const body = await readBody(req);
    const i = db.routines.findIndex((r) => r.id === body.routineId);
    if (i >= 0) db.rotation.next = i;
    save();
    return json(res, 200, publicState(today));
  }

  if (route === 'PUT /api/settings') {
    const body = await readBody(req);
    db.settings = game.sanitizeSettings(db.settings, body);
    save();
    return json(res, 200, publicState(today));
  }

  if (route === 'POST /api/notices/clear') {
    db.profile.notices = [];
    save();
    return json(res, 200, { ok: true });
  }

  if (route === 'GET /api/export') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="gymquest-${today}.json"`,
    });
    return res.end(JSON.stringify(db, null, 2));
  }

  if (route === 'POST /api/restore') {
    const body = await readBody(req, 20e6);
    if (!body || !Array.isArray(body.routines) || !body.profile || !body.settings) throw game.httpError(400, 'Copia de seguridad inválida');
    save(); // por si acaso
    fs.copyFileSync(DB_FILE, path.join(DATA_DIR, `db-before-restore-${Date.now()}.json`));
    const def = game.defaultDb();
    db = { ...def, ...body, settings: { ...def.settings, ...body.settings }, profile: { ...def.profile, ...body.profile } };
    save();
    return json(res, 200, publicState(today));
  }

  throw game.httpError(404, 'No encontrado');
}

// ---------- Estáticos ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return json(res, 403, { error: 'Prohibido' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('404');
    }
    const ext = path.extname(file);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.woff2' || ext === '.png' ? 'public, max-age=604800' : 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- Utilidades ----------
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(game.httpError(413, 'Demasiado grande'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(game.httpError(400, 'JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, url);
    else json(res, 405, { error: 'Método no permitido' });
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : 'Error interno' });
  }
});

server.listen(PORT, HOST, () => console.log(`GymQuest en http://${HOST}:${PORT}  (datos: ${DB_FILE})`));
