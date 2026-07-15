const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'calendar-secret-key-2024';
const DB_PATH = path.join(__dirname, 'calendar.db');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db;

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = []) {
  db.run(sql, params);
  const lastId = db.exec("SELECT last_insert_rowid() as id");
  const changes = db.exec("SELECT changes() as changes");
  const id = lastId.length > 0 ? lastId[0].values[0][0] : null;
  const changeCount = changes.length > 0 ? changes[0].values[0][0] : 0;
  return { lastInsertRowid: id, changes: changeCount };
}

function saveDb() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buffer);
}

async function initDb() {
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      event_date TEXT NOT NULL,
      event_time TEXT DEFAULT '',
      end_time TEXT DEFAULT '',
      category TEXT DEFAULT 'otro',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  try { db.run(`ALTER TABLE events ADD COLUMN category TEXT DEFAULT 'otro'`); } catch {}
  try { db.run(`ALTER TABLE events ADD COLUMN end_time TEXT DEFAULT ''`); } catch {}
  try { db.run(`UPDATE events SET category = 'otro' WHERE category IS NULL`); } catch {}

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_events_user_date ON events(user_id, event_date)
  `);

  saveDb();
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' });
  }
  try {
    const decoded = jwt.verify(header.split(' ')[1], JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido' });
  }
}

app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Todos los campos son obligatorios' });
    }
    const existing = queryOne('SELECT id FROM users WHERE email = ? OR username = ?', [email, username]);
    if (existing) {
      return res.status(409).json({ error: 'El usuario o email ya existe' });
    }
    const hash = await bcrypt.hash(password, 10);
    const result = run('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)', [username, email, hash]);
    saveDb();
    const token = jwt.sign({ id: result.lastInsertRowid, username, email }, JWT_SECRET, { expiresIn: '7d' });
    res.status(201).json({ token, user: { id: result.lastInsertRowid, username, email } });
  } catch (err) {
    res.status(500).json({ error: 'Error al registrar' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = queryOne('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }
    const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  } catch {
    res.status(500).json({ error: 'Error al iniciar sesión' });
  }
});

app.get('/api/me', authMiddleware, (req, res) => {
  const user = queryOne('SELECT id, username, email FROM users WHERE id = ?', [req.user.id]);
  res.json(user);
});

app.get('/api/events', authMiddleware, (req, res) => {
  const { month, year } = req.query;
  let rows;
  if (month && year) {
    const m = String(month).padStart(2, '0');
    rows = queryAll('SELECT * FROM events WHERE user_id = ? AND event_date LIKE ? ORDER BY event_date, event_time', [req.user.id, `${year}-${m}%`]);
  } else {
    rows = queryAll('SELECT * FROM events WHERE user_id = ? ORDER BY event_date, event_time', [req.user.id]);
  }
  res.json(rows);
});

app.get('/api/events/:id', authMiddleware, (req, res) => {
  const event = queryOne('SELECT * FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!event) return res.status(404).json({ error: 'Evento no encontrado' });
  res.json(event);
});

app.post('/api/events', authMiddleware, (req, res) => {
  const { title, description, event_date, event_time, end_time, category } = req.body;
  if (!title || !event_date) {
    return res.status(400).json({ error: 'Título y fecha son obligatorios' });
  }
  const result = run(
    'INSERT INTO events (user_id, title, description, event_date, event_time, end_time, category) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [req.user.id, title, description || '', event_date, event_time || '', end_time || '', category || 'otro']
  );
  saveDb();
  const event = queryOne('SELECT * FROM events WHERE id = ?', [result.lastInsertRowid]);
  res.status(201).json(event);
});

app.put('/api/events/:id', authMiddleware, (req, res) => {
  const existing = queryOne('SELECT * FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!existing) return res.status(404).json({ error: 'Evento no encontrado' });

  const { title, description, event_date, event_time, end_time, category } = req.body;
  run(
    'UPDATE events SET title = ?, description = ?, event_date = ?, event_time = ?, end_time = ?, category = ? WHERE id = ? AND user_id = ?',
    [
      title ?? existing.title,
      description ?? existing.description,
      event_date ?? existing.event_date,
      event_time ?? existing.event_time,
      end_time ?? existing.end_time,
      category ?? existing.category,
      req.params.id, req.user.id
    ]
  );
  saveDb();
  const updated = queryOne('SELECT * FROM events WHERE id = ?', [req.params.id]);
  res.json(updated);
});

app.delete('/api/events/:id', authMiddleware, (req, res) => {
  const existing = queryOne('SELECT * FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!existing) return res.status(404).json({ error: 'Evento no encontrado' });
  run('DELETE FROM events WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  saveDb();
  res.json({ message: 'Evento eliminado' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
  });
});
