const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const db = new Database('signer.db');

console.log('Checking database and admin user...\n');

// Check all users
const users = db.prepare('SELECT id, name, email, role FROM users ORDER BY id').all();
console.log('All users in database:');
console.table(users);

// Check specifically for admin user
const adminUser = db.prepare('SELECT * FROM users WHERE email = ?').get('admin@company.com');
if (adminUser) {
  console.log('\n✅ Admin user found:');
  console.log('ID:', adminUser.id);
  console.log('Name:', adminUser.name);
  console.log('Email:', adminUser.email);
  console.log('Role:', adminUser.role);
  
  // Test password
  const passwordCorrect = bcrypt.compareSync('admin123', adminUser.password_hash);
  console.log('Password check:', passwordCorrect ? '✅ Correct' : '❌ Incorrect');
} else {
  console.log('\n❌ Admin user NOT found');
  
  // Try to create admin user manually
  console.log('Attempting to create admin user...');
  try {
    const passwordHash = bcrypt.hashSync('admin123', 10);
    const insertUser = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');
    const result = insertUser.run('System Admin', 'admin@company.com', 'admin', passwordHash);
    console.log('✅ Admin user created with ID:', result.lastInsertRowid);
  } catch (error) {
    console.log('❌ Failed to create admin user:', error.message);
  }
}

db.close();
