const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const { ALL_ROLES } = require('./constants');
const fs = require('fs');

// Delete existing database
if (fs.existsSync('signer.db')) {
  fs.unlinkSync('signer.db');
  console.log('Deleted existing database');
}

// Create new database
const db = new Database('signer.db');

console.log('Creating fresh database with admin role support...\n');

// Create users table with admin role support
const rolesConstraint = ALL_ROLES.map(r => `'${r}'`).join(', ');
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

// Create requests table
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

// Create approvals table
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

console.log('Database tables created successfully');

// Create default users including admin
const defaultUsers = [
  { name: 'John Employee', email: 'employee@company.com', role: 'employee', password: 'password123' },
  { name: 'Jane Manager', email: 'manager@company.com', role: 'manager', password: 'password123' },
  { name: 'Bob Director', email: 'director@company.com', role: 'director', password: 'password123' },
  { name: 'Alice VP', email: 'vp@company.com', role: 'vp', password: 'password123' },
  { name: 'Charlie CFO', email: 'cfo@company.com', role: 'cfo', password: 'password123' },
  { name: 'System Admin', email: 'admin@company.com', role: 'admin', password: 'admin123' }
];

const insertUser = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');

console.log('\nCreating default users:');
for (const user of defaultUsers) {
  const passwordHash = bcrypt.hashSync(user.password, 10);
  try {
    const result = insertUser.run(user.name, user.email, user.role, passwordHash);
    console.log(`✅ Created: ${user.name} (${user.email}) - Role: ${user.role}`);
  } catch (error) {
    console.log(`❌ Failed to create ${user.email}:`, error.message);
  }
}

// Verify admin user
const adminUser = db.prepare('SELECT * FROM users WHERE email = ?').get('admin@company.com');
if (adminUser) {
  console.log('\n✅ Admin user verification:');
  console.log('ID:', adminUser.id);
  console.log('Name:', adminUser.name);
  console.log('Email:', adminUser.email);
  console.log('Role:', adminUser.role);
  
  const passwordCorrect = bcrypt.compareSync('admin123', adminUser.password_hash);
  console.log('Password test:', passwordCorrect ? '✅ Correct' : '❌ Incorrect');
} else {
  console.log('\n❌ Admin user was not created properly');
}

// Show all users
console.log('\nAll users in database:');
const users = db.prepare('SELECT id, name, email, role FROM users ORDER BY id').all();
console.table(users);

db.close();
console.log('\n🎉 Database reset complete! You can now start the server.');
