const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');
const { body, validationResult } = require('express-validator');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const { ROLES, CATEGORIES } = require('./constants');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

if (!process.env.JWT_SECRET) {
  console.warn('WARNING: JWT_SECRET env var is not set. Using insecure default. Set it before deploying.');
}

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + unique + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files are allowed'), false);
  }
});

// Fix S4: restrict CORS to the configured client origin only
const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:3000';
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json());

// Fix S5: rate-limit the login endpoint (max 20 attempts per 15 min per IP)
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
});

// Fix S1 / S2: file download requires auth; Fix S3: validate filename stays inside uploads dir
app.get('/api/files/:filename', authenticateToken, (req, res) => {
  const filename = path.basename(req.params.filename); // strip any path components
  const filePath = path.join(uploadsDir, filename);
  // Ensure the resolved path is still inside uploadsDir
  if (!filePath.startsWith(uploadsDir + path.sep) && filePath !== uploadsDir) {
    return res.status(400).json({ error: 'Invalid filename' });
  }
  if (fs.existsSync(filePath)) res.sendFile(filePath);
  else res.status(404).json({ error: 'File not found' });
});

// Fix B7: use an absolute path so the DB is found regardless of CWD
const db = new Database(path.join(__dirname, 'signer.db'));

// Fix S6: enable foreign key enforcement (SQLite default is OFF)
db.pragma('foreign_keys = ON');

// Role mapping for migrating old data
const OLD_ROLE_MAP = {
  engineer: 'submitter',
  employee: 'submitter',
  manager: 'approver',
  director: 'approver',
  vp: 'approver',
  cfo: 'approver',
  admin: 'admin',
  submitter: 'submitter',
  approver: 'approver',
};

function initializeDatabase() {
  const rolesConstraint = ROLES.map(r => `'${r}'`).join(', ');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL CHECK (role IN (${rolesConstraint})),
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      attachment_path TEXT,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      user_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      approver_id INTEGER NOT NULL,
      status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      comments TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (request_id) REFERENCES requests (id),
      FOREIGN KEY (approver_id) REFERENCES users (id)
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      request_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('rejection', 'approval', 'info')),
      read_status INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (request_id) REFERENCES requests (id)
    )
  `);

  // Clean up any stale probe user from earlier migration attempts
  try {
    db.exec('PRAGMA foreign_keys = OFF');
    db.prepare("DELETE FROM users WHERE email = '__probe__@__probe__'").run();
    db.exec('PRAGMA foreign_keys = ON');
  } catch (_) {}

  // Migrate users table if it still uses old roles
  const userSchema = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  const needsMigration = userSchema && !userSchema.sql.includes("'submitter'");
  if (needsMigration) {
    console.log('Migrating users table to new roles…');
    const existing = db.prepare('SELECT * FROM users').all();
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('DROP TABLE IF EXISTS users');
    db.exec(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        role TEXT NOT NULL CHECK (role IN (${rolesConstraint})),
        password_hash TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const ins = db.prepare('INSERT INTO users (name, email, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)');
    for (const u of existing) {
      const newRole = OLD_ROLE_MAP[u.role] || 'submitter';
      try {
        ins.run(u.name, u.email, newRole, u.password_hash, u.created_at);
      } catch (err) {
        // Fix Q6: log migration failures instead of silently swallowing them
        console.warn(`Skipped user ${u.email} during migration: ${err.message}`);
      }
    }
    db.exec('PRAGMA foreign_keys = ON');
    console.log('Users table migrated.');
  }

  // Seed default users if table is empty
  const count = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (count === 0) {
    const defaultUsers = [
      { name: 'Alice Submitter', email: 'alice@company.com', role: 'submitter', password: 'password123' },
      { name: 'Bob Submitter',   email: 'bob@company.com',   role: 'submitter', password: 'password123' },
      { name: 'Carol Approver',  email: 'carol@company.com', role: 'approver',  password: 'password123' },
      { name: 'David Approver',  email: 'david@company.com', role: 'approver',  password: 'password123' },
      { name: 'System Admin',    email: 'admin@company.com', role: 'admin',     password: 'admin123'    },
    ];
    const ins = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');
    for (const u of defaultUsers) {
      try { ins.run(u.name, u.email, u.role, bcrypt.hashSync(u.password, 10)); } catch (_) {}
    }
    console.log('Default users seeded.');
  }

  // Always ensure an admin account exists
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin'").get();
  if (!admin) {
    try {
      db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)').run(
        'System Admin', 'admin@company.com', 'admin', bcrypt.hashSync('admin123', 10)
      );
    } catch (_) {}
  }

  // Fix D4: removed console.table dump of all users on every startup
  console.log('Database initialized.');
}

function authenticateToken(req, res, next) {
  const token = (req.headers['authorization'] || '').split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token required' });
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
}

// ─── Auth ────────────────────────────────────────────────────────────────────

// Fix S5: apply rate limiter to login
app.post('/api/auth/login', loginLimiter, [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 1 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ error: 'Invalid credentials' });

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET, { expiresIn: '24h' }
  );
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(req.user.id);
  // Fix B4: guard against deleted users whose tokens are still valid
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// ─── Requests ────────────────────────────────────────────────────────────────

app.post('/api/requests', authenticateToken, upload.single('attachment'), [
  body('title').isLength({ min: 1, max: 200 }),
  body('description').optional().isLength({ max: 1000 }),
  body('amount').isFloat({ min: 0.01 }),
  // Fix B6: validate category against the allowed list
  body('category').isIn(CATEGORIES),
  body('approverId').isInt({ min: 1 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  if (req.user.role !== 'submitter')
    return res.status(403).json({ error: 'Only submitters can create requests' });

  const { title, description, amount, category, approverId } = req.body;

  const approver = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'approver'").get(approverId);
  if (!approver) return res.status(400).json({ error: 'Invalid approver selected' });

  const attachmentPath = req.file ? req.file.filename : null;
  const result = db.prepare(
    'INSERT INTO requests (title, description, amount, category, attachment_path, user_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(title, description || null, parseFloat(amount), category, attachmentPath, req.user.id);

  db.prepare('INSERT INTO approvals (request_id, approver_id) VALUES (?, ?)').run(result.lastInsertRowid, approverId);

  res.status(201).json({
    id: result.lastInsertRowid, title, amount, category, status: 'pending', approver: approver.name
  });
});

app.get('/api/requests/my', authenticateToken, (req, res) => {
  const requests = db.prepare(`
    SELECT r.*,
           u.name as approver_name,
           a.status as approval_status
    FROM requests r
    LEFT JOIN approvals a ON r.id = a.request_id
    LEFT JOIN users u ON a.approver_id = u.id
    WHERE r.user_id = ?
    ORDER BY r.created_at DESC
  `).all(req.user.id);
  res.json(requests);
});

app.get('/api/requests/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const request = db.prepare(`
    SELECT r.*, u.name as requester_name
    FROM requests r JOIN users u ON r.user_id = u.id
    WHERE r.id = ?
  `).get(id);

  if (!request) return res.status(404).json({ error: 'Request not found' });

  const isOwner = req.user.id === request.user_id;
  const isAdmin = req.user.role === 'admin';
  const isApprover = !!db.prepare(
    'SELECT id FROM approvals WHERE request_id = ? AND approver_id = ?'
  ).get(id, req.user.id);

  if (!isOwner && !isAdmin && !isApprover)
    return res.status(403).json({ error: 'Forbidden' });

  const approvals = db.prepare(`
    SELECT a.id, a.status, a.comments, a.created_at, a.updated_at, u.name as approver_name
    FROM approvals a JOIN users u ON a.approver_id = u.id
    WHERE a.request_id = ?
    ORDER BY a.created_at ASC
  `).all(id);

  const timeline = [
    { action: 'submitted', user_name: request.requester_name, time: request.created_at, comments: null }
  ];

  for (const a of approvals) {
    if (a.status === 'pending') {
      timeline.push({ action: 'pending', user_name: a.approver_name, time: a.created_at, comments: null });
    } else {
      timeline.push({ action: a.status, user_name: a.approver_name, time: a.updated_at, comments: a.comments });
    }
  }

  res.json({ ...request, approvals, timeline });
});

// ─── Approvals ───────────────────────────────────────────────────────────────

app.get('/api/approvals/pending', authenticateToken, (req, res) => {
  const approvals = db.prepare(`
    SELECT a.*, r.title, r.description, r.amount, r.category, r.attachment_path, r.created_at,
           u.name as requester_name
    FROM approvals a
    JOIN requests r ON a.request_id = r.id
    JOIN users u ON r.user_id = u.id
    WHERE a.approver_id = ? AND a.status = 'pending'
    ORDER BY r.created_at ASC
  `).all(req.user.id);
  res.json(approvals);
});

app.get('/api/approvals/completed', authenticateToken, (req, res) => {
  const approvals = db.prepare(`
    SELECT a.*, r.title, r.description, r.amount, r.category, r.attachment_path,
           r.status as request_status, u.name as requester_name,
           a.updated_at as approval_date
    FROM approvals a
    JOIN requests r ON a.request_id = r.id
    JOIN users u ON r.user_id = u.id
    WHERE a.approver_id = ? AND a.status IN ('approved', 'rejected')
    ORDER BY a.updated_at DESC
  `).all(req.user.id);
  res.json(approvals);
});

app.put('/api/approvals/:id', authenticateToken, [
  body('status').isIn(['approved', 'rejected']),
  body('comments').optional().isLength({ max: 500 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { id } = req.params;
  const { status, comments } = req.body;

  const approval = db.prepare('SELECT * FROM approvals WHERE id = ? AND approver_id = ?').get(id, req.user.id);
  if (!approval) return res.status(404).json({ error: 'Approval not found' });
  if (approval.status !== 'pending') return res.status(400).json({ error: 'Already decided' });

  db.prepare('UPDATE approvals SET status = ?, comments = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(status, comments || null, id);

  db.prepare('UPDATE requests SET status = ? WHERE id = ?').run(status, approval.request_id);

  const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(approval.request_id);

  const notifTitle = status === 'approved'
    ? `"${request.title}" Approved`
    : `"${request.title}" Rejected`;
  const notifMessage = status === 'approved'
    ? `Your request has been approved by ${req.user.name}.`
    : `Your request was rejected by ${req.user.name}. Reason: ${comments || 'No reason provided.'}`;

  db.prepare('INSERT INTO notifications (user_id, request_id, title, message, type) VALUES (?, ?, ?, ?, ?)')
    .run(request.user_id, request.id, notifTitle, notifMessage, status === 'approved' ? 'approval' : 'rejection');

  res.json({ success: true, requestStatus: status });
});

// ─── Users ───────────────────────────────────────────────────────────────────

app.get('/api/users/approvers', authenticateToken, (req, res) => {
  const approvers = db.prepare("SELECT id, name, email FROM users WHERE role = 'approver' ORDER BY name").all();
  res.json(approvers);
});

app.get('/api/users', authenticateToken, requireAdmin, (req, res) => {
  const users = db.prepare('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC').all();
  res.json(users);
});

// ─── Notifications ───────────────────────────────────────────────────────────

app.get('/api/notifications', authenticateToken, (req, res) => {
  const notifs = db.prepare(`
    SELECT n.*, r.title as request_title
    FROM notifications n JOIN requests r ON n.request_id = r.id
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC
    LIMIT 50
  `).all(req.user.id);
  res.json(notifs);
});

app.put('/api/notifications/:id/read', authenticateToken, (req, res) => {
  const notif = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!notif) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

app.post('/api/notifications/read-all', authenticateToken, (req, res) => {
  db.prepare('UPDATE notifications SET read_status = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ success: true });
});

// ─── Admin ───────────────────────────────────────────────────────────────────

app.get('/api/admin/stats', authenticateToken, requireAdmin, (req, res) => {
  const stats = {
    totalUsers:       db.prepare('SELECT COUNT(*) as c FROM users').get().c,
    totalRequests:    db.prepare('SELECT COUNT(*) as c FROM requests').get().c,
    pendingRequests:  db.prepare("SELECT COUNT(*) as c FROM requests WHERE status='pending'").get().c,
    approvedRequests: db.prepare("SELECT COUNT(*) as c FROM requests WHERE status='approved'").get().c,
    rejectedRequests: db.prepare("SELECT COUNT(*) as c FROM requests WHERE status='rejected'").get().c,
    usersByRole: db.prepare('SELECT role, COUNT(*) as count FROM users GROUP BY role ORDER BY role').all()
  };
  res.json(stats);
});

app.post('/api/admin/users', authenticateToken, requireAdmin, [
  body('name').isLength({ min: 1, max: 100 }),
  body('email').isEmail().normalizeEmail(),
  body('role').isIn(ROLES),
  body('password').isLength({ min: 6 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, email, role, password } = req.body;
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email))
    return res.status(400).json({ error: 'Email already exists' });

  const result = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)')
    .run(name, email, role, bcrypt.hashSync(password, 10));

  res.status(201).json({ id: result.lastInsertRowid, name, email, role, created_at: new Date().toISOString() });
});

app.put('/api/admin/users/:id', authenticateToken, requireAdmin, [
  body('name').optional().isLength({ min: 1, max: 100 }),
  body('email').optional().isEmail().normalizeEmail(),
  body('role').optional().isIn(ROLES)
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { id } = req.params;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (parseInt(id) === req.user.id && req.body.role && req.body.role !== 'admin')
    return res.status(400).json({ error: 'Cannot change your own admin role' });

  const fields = [], vals = [];
  if (req.body.name)  { fields.push('name = ?');  vals.push(req.body.name); }
  if (req.body.email) {
    if (db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(req.body.email, id))
      return res.status(400).json({ error: 'Email already exists' });
    fields.push('email = ?'); vals.push(req.body.email);
  }
  if (req.body.role)  { fields.push('role = ?');  vals.push(req.body.role); }
  if (!fields.length) return res.status(400).json({ error: 'Nothing to update' });

  vals.push(id);
  db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...vals);
  res.json(db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(id));
});

app.delete('/api/admin/users/:id', authenticateToken, requireAdmin, (req, res) => {
  const { id } = req.params;
  if (parseInt(id) === req.user.id) return res.status(400).json({ error: 'Cannot delete your own account' });
  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(id))
    return res.status(404).json({ error: 'User not found' });
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ success: true });
});

app.post('/api/admin/users/:id/reset-password', authenticateToken, requireAdmin, [
  body('password').isLength({ min: 6 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id))
    return res.status(404).json({ error: 'User not found' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(bcrypt.hashSync(req.body.password, 10), req.params.id);
  res.json({ success: true });
});

// ─── Boot ─────────────────────────────────────────────────────────────────────

initializeDatabase();
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
