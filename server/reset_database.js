const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const { ROLES } = require('./constants');
const fs = require('fs');

if (fs.existsSync('signer.db')) {
  fs.unlinkSync('signer.db');
  console.log('Deleted existing database');
}

const db = new Database('signer.db');
const rolesConstraint = ROLES.map(r => `'${r}'`).join(', ');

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

db.exec(`
  CREATE TABLE requests (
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
  CREATE TABLE approvals (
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
  CREATE TABLE notifications (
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

console.log('Tables created.');

const users = [
  { name: 'Alice Submitter', email: 'alice@company.com', role: 'submitter', password: 'password123' },
  { name: 'Bob Submitter',   email: 'bob@company.com',   role: 'submitter', password: 'password123' },
  { name: 'Carol Approver',  email: 'carol@company.com', role: 'approver',  password: 'password123' },
  { name: 'David Approver',  email: 'david@company.com', role: 'approver',  password: 'password123' },
  { name: 'System Admin',    email: 'admin@company.com', role: 'admin',     password: 'admin123'    },
];

const ins = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');
for (const u of users) {
  ins.run(u.name, u.email, u.role, bcrypt.hashSync(u.password, 10));
  console.log(`Created: ${u.name} (${u.role})`);
}

console.log('\nAll users:');
console.table(db.prepare('SELECT id, name, email, role FROM users ORDER BY id').all());

db.close();
console.log('\nDatabase reset complete.');
