const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');
const { body, validationResult } = require('express-validator');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { ROLE_HIERARCHY, ALL_ROLES } = require('./constants');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // Increased to 10MB limit for edited PDFs
  },
  fileFilter: function (req, file, cb) {
    console.log('Multer file filter - file:', file.fieldname, file.mimetype, file.originalname);
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      console.log('Rejecting non-PDF file:', file.mimetype);
      cb(new Error('Only PDF files are allowed'), false);
    }
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadsDir));

// Serve files endpoint
app.get('/api/files/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(uploadsDir, filename);
  
  // Check if file exists
  if (fs.existsSync(filePath)) {
    res.sendFile(filePath);
  } else {
    res.status(404).json({ error: 'File not found' });
  }
});

// Database setup
const db = new Database('signer.db');

// Initialize database tables
function initializeDatabase() {
  // Users table
  const rolesConstraint = ALL_ROLES.map(r => `'${r}'`).join(', ');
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

  // Requests table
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

  // Approvals table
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

  // Notifications table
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

  // Migration: Add attachment_path column if it doesn't exist
  try {
    db.exec('ALTER TABLE requests ADD COLUMN attachment_path TEXT');
    console.log('Added attachment_path column to requests table');
  } catch (error) {
    // Column already exists, ignore the error
    console.log('attachment_path column already exists');
  }

  // Migration: Update users table to support admin role
  try {
    // First, try to create an admin user to test if the constraint allows it
    const passwordHash = bcrypt.hashSync('test123', 10);
    const testInsert = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');
    testInsert.run('Test Admin', 'test@test.com', 'admin', passwordHash);
    
    // If we get here, admin role is supported, so delete the test user
    db.prepare('DELETE FROM users WHERE email = ?').run('test@test.com');
    console.log('Admin role is already supported');
  } catch (error) {
    if (error.message.includes('CHECK constraint failed')) {
      console.log('Admin role not supported, recreating users table...');
      
      try {
        // Backup existing users
        const existingUsers = db.prepare('SELECT * FROM users').all();
        
        // Drop and recreate users table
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
        
        // Restore existing users
        const insertUser = db.prepare('INSERT INTO users (name, email, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)');
        for (const user of existingUsers) {
          insertUser.run(user.name, user.email, user.role, user.password_hash, user.created_at);
        }
        
        console.log('Users table recreated successfully with admin role support');
      } catch (recreateError) {
        console.error('Failed to recreate users table:', recreateError.message);
      }
    } else {
      console.log('Other error during admin test:', error.message);
    }
  }

  // Insert default users if they don't exist
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count === 0) {
    console.log('Creating default users...');
    const defaultUsers = [
      { name: 'John Employee', email: 'employee@company.com', role: 'employee', password: 'password123' },
      { name: 'Jane Engineer', email: 'engineer@company.com', role: 'engineer', password: 'password123' },
      { name: 'Jane Manager', email: 'manager@company.com', role: 'manager', password: 'password123' },
      { name: 'Bob Director', email: 'director@company.com', role: 'director', password: 'password123' },
      { name: 'Alice VP', email: 'vp@company.com', role: 'vp', password: 'password123' },
      { name: 'Charlie CFO', email: 'cfo@company.com', role: 'cfo', password: 'password123' },
      { name: 'System Admin', email: 'admin@company.com', role: 'admin', password: 'admin123' }
    ];

    const insertUser = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');
    
    for (const user of defaultUsers) {
      const passwordHash = bcrypt.hashSync(user.password, 10);
      try {
        insertUser.run(user.name, user.email, user.role, passwordHash);
        console.log(`Created user: ${user.name} (${user.email})`);
      } catch (error) {
        console.error(`Error creating user ${user.email}:`, error.message);
      }
    }
  }

  // Always ensure admin user exists (in case it was deleted or database was modified)
  const adminUser = db.prepare('SELECT * FROM users WHERE email = ?').get('admin@company.com');
  if (!adminUser) {
    console.log('Admin user not found, creating...');
    const passwordHash = bcrypt.hashSync('admin123', 10);
    const insertUser = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');
    try {
      insertUser.run('System Admin', 'admin@company.com', 'admin', passwordHash);
      console.log('Admin user created successfully!');
    } catch (error) {
      console.error('Error creating admin user:', error.message);
    }
  } else {
    console.log('Admin user already exists');
  }

  // Display all users for verification
  const allUsers = db.prepare('SELECT id, name, email, role FROM users ORDER BY id').all();
  console.log('Current users in database:');
  console.table(allUsers);
}

// Authentication middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
}

// Helper function to determine required approvers based on amount
function getRequiredApprovers(amount) {
  if (amount <= 1000) return 1;
  if (amount <= 5000) return 2;
  if (amount <= 10000) return 3;
  if (amount <= 25000) return 4;
  return 5;
}

// Helper function to get approvers by role
function getApproversByCount(count) {
  const roles = ['manager', 'director', 'vp', 'cfo'];
  const approvers = [];
  
  for (let i = 0; i < count && i < roles.length; i++) {
    const users = db.prepare('SELECT id, name, role FROM users WHERE role = ?').all(roles[i]);
    if (users.length > 0) {
      approvers.push(users[0]);
    }
  }
  
  return approvers;
}

// Routes

// Login
app.post('/api/auth/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 1 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { email, password } = req.body;
  
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  });
});

// Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(req.user.id);
  res.json(user);
});

// Create request (engineers only)
app.post('/api/requests', authenticateToken, upload.single('attachment'), [
  body('title').isLength({ min: 1, max: 200 }),
  body('description').optional().isLength({ max: 1000 }),
  body('amount').isFloat({ min: 0.01 }),
  body('category').isLength({ min: 1, max: 100 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  // Restrict request creation to engineers only
  if (req.user.role !== 'engineer') {
    return res.status(403).json({ error: 'Only engineers can create approval requests' });
  }

  const { title, description, amount, category } = req.body;
  const attachmentPath = req.file ? req.file.filename : null;
  
  // Insert request
  const insertRequest = db.prepare('INSERT INTO requests (title, description, amount, category, attachment_path, user_id) VALUES (?, ?, ?, ?, ?, ?)');
  const result = insertRequest.run(title, description, amount, category, attachmentPath, req.user.id);
  
  const requestId = result.lastInsertRowid;
  
  // Determine required approvers
  const requiredApprovers = getRequiredApprovers(amount);
  const approvers = getApproversByCount(requiredApprovers);
  
  // Create approval records
  const insertApproval = db.prepare('INSERT INTO approvals (request_id, approver_id) VALUES (?, ?)');
  for (const approver of approvers) {
    insertApproval.run(requestId, approver.id);
  }
  
  res.status(201).json({
    id: requestId,
    title,
    description,
    amount,
    category,
    attachmentPath,
    status: 'pending',
    requiredApprovers: approvers.length
  });
});

// Get user's requests
app.get('/api/requests/my', authenticateToken, (req, res) => {
  const requests = db.prepare(`
    SELECT r.*, 
           COUNT(a.id) as total_approvals,
           COUNT(CASE WHEN a.status = 'approved' THEN 1 END) as approved_count,
           COUNT(CASE WHEN a.status = 'rejected' THEN 1 END) as rejected_count
    FROM requests r
    LEFT JOIN approvals a ON r.id = a.request_id
    WHERE r.user_id = ?
    GROUP BY r.id
    ORDER BY r.created_at DESC
  `).all(req.user.id);
  
  res.json(requests);
});

// Get pending approvals for user
app.get('/api/approvals/pending', authenticateToken, (req, res) => {
  const approvals = db.prepare(`
    SELECT a.*, r.title, r.description, r.amount, r.category, r.attachment_path, u.name as requester_name
    FROM approvals a
    JOIN requests r ON a.request_id = r.id
    JOIN users u ON r.user_id = u.id
    WHERE a.approver_id = ? AND a.status = 'pending'
    ORDER BY r.created_at ASC
  `).all(req.user.id);
  
  res.json(approvals);
});

// Get completed approvals for user (approved/rejected by this user)
app.get('/api/approvals/completed', authenticateToken, (req, res) => {
  const approvals = db.prepare(`
    SELECT a.*, r.title, r.description, r.amount, r.category, r.attachment_path, r.status as request_status,
           u.name as requester_name, a.updated_at as approval_date
    FROM approvals a
    JOIN requests r ON a.request_id = r.id
    JOIN users u ON r.user_id = u.id
    WHERE a.approver_id = ? AND a.status IN ('approved', 'rejected')
    ORDER BY a.updated_at DESC
  `).all(req.user.id);
  
  res.json(approvals);
});

// Approve/reject request
app.put('/api/approvals/:id', authenticateToken, (req, res) => {
  // Handle file upload with custom error handling
  upload.single('editedPdf')(req, res, (err) => {
    if (err) {
      console.error('Multer error:', err);
      return res.status(400).json({ error: 'File upload error: ' + err.message });
    }
    
    // Validate request body AFTER multer has processed it
    const { status, comments, nextApproverId } = req.body;
    
    // Manual validation since express-validator doesn't work well with multipart/form-data
    if (!status || !['approved', 'rejected'].includes(status)) {
      console.error('Invalid status:', status);
      return res.status(400).json({ error: 'Status must be either "approved" or "rejected"' });
    }
    
    if (comments && comments.length > 500) {
      console.error('Comments too long:', comments.length);
      return res.status(400).json({ error: 'Comments must be 500 characters or less' });
    }
    
    if (nextApproverId && (isNaN(parseInt(nextApproverId)) || parseInt(nextApproverId) <= 0)) {
      console.error('Invalid nextApproverId:', nextApproverId);
      return res.status(400).json({ error: 'Next approver ID must be a valid positive integer' });
    }
    
    handleApprovalUpdate(req, res);
  });
});

function handleApprovalUpdate(req, res) {
  try {
    const { id } = req.params;
    const { status, comments, nextApproverId } = req.body;
    const editedPdfPath = req.file ? req.file.filename : null;
    
    console.log('Approval update - ID:', id);
    console.log('Status:', status);
    console.log('File received:', !!req.file);
    console.log('Edited PDF path:', editedPdfPath);
    if (req.file) {
      console.log('File details:', {
        originalname: req.file.originalname,
        filename: req.file.filename,
        size: req.file.size,
        mimetype: req.file.mimetype
      });
    }
  
    // Check if user is the approver
    const approval = db.prepare('SELECT * FROM approvals WHERE id = ? AND approver_id = ?').get(id, req.user.id);
    if (!approval) {
      return res.status(404).json({ error: 'Approval not found' });
    }
    
    console.log('Approval found for request ID:', approval.request_id);
  
    // If there's an edited PDF, update the request with the new attachment
    // This ensures the next approver sees the edited version
    if (editedPdfPath) {
      const filePath = path.join(uploadsDir, editedPdfPath);
      const fileExists = fs.existsSync(filePath);
      console.log('Editing PDF file exists:', fileExists, 'at path:', filePath);
      
      if (fileExists) {
        console.log('Updating request attachment_path from', approval.request_id, 'to', editedPdfPath);
        const updateResult = db.prepare('UPDATE requests SET attachment_path = ? WHERE id = ?').run(editedPdfPath, approval.request_id);
        console.log('Update result:', updateResult);
      } else {
        console.error('ERROR: Edited PDF file does not exist on disk:', filePath);
      }
    } else {
      console.log('No edited PDF received, keeping original attachment');
    }
  
    // Update approval
    db.prepare('UPDATE approvals SET status = ?, comments = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, comments, id);
    
    // Handle rejection - notify original submitter
    if (status === 'rejected') {
      // Get request details and original submitter
      const request = db.prepare(`
        SELECT r.*, u.name as submitter_name, u.email as submitter_email 
        FROM requests r 
        JOIN users u ON r.user_id = u.id 
        WHERE r.id = ?
      `).get(approval.request_id);
      
      // Update request status to rejected immediately
      db.prepare('UPDATE requests SET status = ? WHERE id = ?').run('rejected', approval.request_id);
      
      // Create notification for the original submitter
      const notificationTitle = `Request "${request.title}" Rejected`;
      const notificationMessage = `Your request has been rejected by ${req.user.name}. Reason: ${comments || 'No specific reason provided.'}`;
      
      db.prepare(`
        INSERT INTO notifications (user_id, request_id, title, message, type) 
        VALUES (?, ?, ?, ?, ?)
      `).run(request.user_id, request.id, notificationTitle, notificationMessage, 'rejection');
      
      console.log(`Request ${request.title} rejected by ${req.user.name}. Notification sent to ${request.submitter_name}`);
    }
    
    // If approved and nextApproverId is provided, create new approval for next approver
    if (status === 'approved' && nextApproverId) {
      // Verify the next approver exists and has a higher role
      const nextApprover = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(nextApproverId);
      if (nextApprover) {
        const roleHierarchy = ROLE_HIERARCHY;
        const currentRoleIndex = roleHierarchy.indexOf(req.user.role);
        const nextApproverRoleIndex = roleHierarchy.indexOf(nextApprover.role);
        
        if (nextApproverRoleIndex > currentRoleIndex) {
          // Check if an approval for this approver already exists
          const existingApproval = db.prepare('SELECT id FROM approvals WHERE request_id = ? AND approver_id = ?').get(approval.request_id, nextApproverId);
          
          if (!existingApproval) {
            // Create new approval record
            db.prepare('INSERT INTO approvals (request_id, approver_id, status) VALUES (?, ?, ?)').run(approval.request_id, nextApproverId, 'pending');
          }
        }
      }
    }
    
    // Check if all approvals are complete (only count non-pending approvals)
    const requestApprovals = db.prepare('SELECT status FROM approvals WHERE request_id = ?').all(approval.request_id);
    const pendingApprovals = requestApprovals.filter(a => a.status === 'pending');
    const anyRejected = requestApprovals.some(a => a.status === 'rejected');
    
    let requestStatus = 'pending';
    if (anyRejected) {
      requestStatus = 'rejected';
    } else if (pendingApprovals.length === 0) {
      // All approvals are either approved or rejected, and we know none are rejected from above
      requestStatus = 'approved';
    }
    
    // Update request status if needed
    if (requestStatus !== 'pending') {
      db.prepare('UPDATE requests SET status = ? WHERE id = ?').run(requestStatus, approval.request_id);
    }
    
    console.log('Approval processed successfully');
    console.log('Final request status:', requestStatus);
    console.log('Edited PDF saved as:', editedPdfPath || 'none');
    
    res.json({ 
      success: true, 
      requestStatus,
      editedPdfPath: editedPdfPath || null,
      nextApproverAdded: status === 'approved' && nextApproverId ? true : false,
      message: editedPdfPath ? 'Approval processed with edited PDF saved' : 'Approval processed'
    });
  } catch (error) {
    console.error('Error in handleApprovalUpdate:', error);
    res.status(500).json({ error: 'Failed to update approval: ' + error.message });
  }
}

// Admin middleware - restrict to admin users (allow CFO as backup)
function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin' && req.user.role !== 'cfo') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

// Get all users (for admin)
app.get('/api/users', authenticateToken, requireAdmin, (req, res) => {
  const users = db.prepare('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC').all();
  res.json(users);
});

// Get available higher-up approvers for next approval
app.get('/api/users/approvers', authenticateToken, (req, res) => {
  const currentUser = req.user;
  const roleHierarchy = ROLE_HIERARCHY;
  const currentRoleIndex = roleHierarchy.indexOf(currentUser.role);
  
  // Get users with higher roles than current user
  const higherRoles = roleHierarchy.slice(currentRoleIndex + 1);
  const approvers = [];
  
  for (const role of higherRoles) {
    const users = db.prepare('SELECT id, name, email, role FROM users WHERE role = ? ORDER BY name').all(role);
    approvers.push(...users);
  }
  
  res.json(approvers);
});

// Get notifications for current user
app.get('/api/notifications', authenticateToken, (req, res) => {
  const notifications = db.prepare(`
    SELECT n.*, r.title as request_title 
    FROM notifications n 
    JOIN requests r ON n.request_id = r.id 
    WHERE n.user_id = ? 
    ORDER BY n.created_at DESC 
    LIMIT 50
  `).all(req.user.id);
  
  res.json(notifications);
});

// Mark notification as read
app.put('/api/notifications/:id/read', authenticateToken, (req, res) => {
  const { id } = req.params;
  
  // Verify notification belongs to current user
  const notification = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!notification) {
    return res.status(404).json({ error: 'Notification not found' });
  }
  
  db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ?').run(id);
  res.json({ success: true });
});

// Create new user (admin only)
app.post('/api/admin/users', authenticateToken, requireAdmin, [
  body('name').isLength({ min: 1, max: 100 }),
  body('email').isEmail().normalizeEmail(),
  body('role').isIn(ALL_ROLES),
  body('password').isLength({ min: 6 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { name, email, role, password } = req.body;
  
  try {
    // Check if email already exists
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existingUser) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const insertUser = db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)');
    const result = insertUser.run(name, email, role, passwordHash);
    
    res.status(201).json({
      id: result.lastInsertRowid,
      name,
      email,
      role,
      created_at: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Update user role/details (admin only)
app.put('/api/admin/users/:id', authenticateToken, requireAdmin, [
  body('name').optional().isLength({ min: 1, max: 100 }),
  body('email').optional().isEmail().normalizeEmail(),
  body('role').optional().isIn(ALL_ROLES),
  body('status').optional().isIn(['active', 'inactive'])
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { id } = req.params;
  const updates = req.body;
  
  try {
    // Get current user
    const currentUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Prevent admin from downgrading themselves
    if (parseInt(id) === req.user.id && updates.role && updates.role !== 'admin') {
      return res.status(400).json({ error: 'Cannot change your own admin role' });
    }

    // Build update query dynamically
    const updateFields = [];
    const updateValues = [];
    
    if (updates.name) {
      updateFields.push('name = ?');
      updateValues.push(updates.name);
    }
    if (updates.email) {
      // Check email uniqueness
      const emailExists = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(updates.email, id);
      if (emailExists) {
        return res.status(400).json({ error: 'Email already exists' });
      }
      updateFields.push('email = ?');
      updateValues.push(updates.email);
    }
    if (updates.role) {
      updateFields.push('role = ?');
      updateValues.push(updates.role);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updateValues.push(id);
    const updateQuery = `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`;
    db.prepare(updateQuery).run(...updateValues);

    // Return updated user
    const updatedUser = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?').get(id);
    res.json(updatedUser);
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// Deactivate/delete user (admin only)
app.delete('/api/admin/users/:id', authenticateToken, requireAdmin, (req, res) => {
  const { id } = req.params;
  
  try {
    // Prevent admin from deleting themselves
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    // Check if user exists
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Delete user (this will also cascade to their requests and approvals)
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    
    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

// Reset user password (admin only)
app.post('/api/admin/users/:id/reset-password', authenticateToken, requireAdmin, [
  body('password').isLength({ min: 6 })
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { id } = req.params;
  const { password } = req.body;
  
  try {
    // Check if user exists
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id);
    
    res.json({ success: true, message: 'Password reset successfully' });
  } catch (error) {
    console.error('Error resetting password:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// Get admin statistics
app.get('/api/admin/stats', authenticateToken, requireAdmin, (req, res) => {
  try {
    console.log('Fetching admin statistics...');
    
    // Check if requests table exists
    const tablesQuery = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    console.log('Available tables:', tablesQuery.map(t => t.name));
    
    const stats = {
      totalUsers: db.prepare('SELECT COUNT(*) as count FROM users').get().count,
      totalRequests: 0,
      pendingRequests: 0,
      approvedRequests: 0,
      rejectedRequests: 0,
      usersByRole: (() => {
        // Create dynamic ORDER BY clause based on role hierarchy
        const orderClauses = [...ROLE_HIERARCHY].reverse().map((role, index) => 
          `WHEN '${role}' THEN ${index + 2}`
        ).join(' ');
        
        return db.prepare(`
          SELECT role, COUNT(*) as count 
          FROM users 
          GROUP BY role 
          ORDER BY CASE role 
            WHEN 'admin' THEN 1 
            ${orderClauses}
          END
        `).all();
      })()
    };
    
    // Only query requests table if it exists
    try {
      const requestsExist = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='requests'").get();
      if (requestsExist) {
        console.log('Requests table exists, querying...');
        stats.totalRequests = db.prepare('SELECT COUNT(*) as count FROM requests').get().count;
        stats.pendingRequests = db.prepare('SELECT COUNT(*) as count FROM requests WHERE status = "pending"').get().count;
        stats.approvedRequests = db.prepare('SELECT COUNT(*) as count FROM requests WHERE status = "approved"').get().count;
        stats.rejectedRequests = db.prepare('SELECT COUNT(*) as count FROM requests WHERE status = "rejected"').get().count;
      } else {
        console.log('Requests table does not exist');
      }
    } catch (requestError) {
      console.log('Error querying requests table:', requestError.message);
    }
    
    console.log('Stats prepared:', stats);
    res.json(stats);
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

// Get all requests (admin view)
app.get('/api/admin/requests', authenticateToken, requireAdmin, (req, res) => {
  try {
    console.log('Fetching admin requests...');
    
    // Check if requests and approvals tables exist
    const requestsExist = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='requests'").get();
    const approvalsExist = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='approvals'").get();
    
    if (!requestsExist) {
      console.log('Requests table does not exist, returning empty array');
      return res.json([]);
    }
    
    if (!approvalsExist) {
      console.log('Approvals table does not exist, querying requests only');
      const requests = db.prepare(`
        SELECT r.*, u.name as requester_name, u.email as requester_email
        FROM requests r
        JOIN users u ON r.user_id = u.id
        ORDER BY r.created_at DESC
      `).all();
      return res.json(requests);
    }
    
    const requests = db.prepare(`
      SELECT r.*, u.name as requester_name, u.email as requester_email,
             COUNT(a.id) as total_approvals,
             COUNT(CASE WHEN a.status = 'approved' THEN 1 END) as approved_count,
             COUNT(CASE WHEN a.status = 'rejected' THEN 1 END) as rejected_count
      FROM requests r
      JOIN users u ON r.user_id = u.id
      LEFT JOIN approvals a ON r.id = a.request_id
      GROUP BY r.id
      ORDER BY r.created_at DESC
    `).all();
    
    console.log('Found', requests.length, 'requests');
    res.json(requests);
  } catch (error) {
    console.error('Error fetching requests:', error);
    res.status(500).json({ error: 'Failed to fetch requests' });
  }
});

// Add endpoint to serve uploaded files
app.get('/api/files/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(uploadsDir, filename);
  
  if (fs.existsSync(filePath)) {
    res.sendFile(filePath);
  } else {
    res.status(404).json({ error: 'File not found' });
  }
});

// Initialize database and start server
initializeDatabase();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
}); 