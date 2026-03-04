import express from 'express';
import { createServer as createViteServer } from 'vite';
import db, { initDb } from './db.js'; // Note the .js extension for ES modules
import { v4 as uuidv4 } from 'uuid';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Database
initDb();

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// Configure Multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|gif|webp/;
    const mimetype = filetypes.test(file.mimetype);
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Only images are allowed'));
  }
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  
  // Serve uploaded files statically
  app.use('/uploads', express.static(uploadDir));

  // --- API ROUTES ---

  // Upload Endpoint
  app.post('/api/upload', upload.single('photo'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    // Return the URL path to the file
    const fileUrl = `/uploads/${req.file.filename}`;
    res.json({ success: true, url: fileUrl });
  });

  // 1. Validate Token
  app.post('/api/validate-token', (req, res) => {
    const { token } = req.body;
    
    if (!token) {
      return res.status(400).json({ valid: false, message: 'Token is required' });
    }

    try {
      const stmt = db.prepare(`
        SELECT t.*, e.name, e.employee_id as emp_code, e.job_title, e.photo_url 
        FROM transactions t
        JOIN employees e ON t.employee_id = e.id
        WHERE t.transaction_code = ?
      `);
      
      const transaction = stmt.get(token) as any;

      if (!transaction) {
        return res.status(404).json({ valid: false, message: 'Kode tidak valid' });
      }

      if (transaction.is_rated) {
        return res.status(400).json({ valid: false, message: 'Kode sudah digunakan' });
      }

      const now = new Date();
      const expiresAt = new Date(transaction.expires_at);

      if (now > expiresAt) {
        return res.status(400).json({ valid: false, message: 'Kode kadaluarsa' });
      }

      res.json({
        valid: true,
        transactionId: transaction.id,
        employee: {
          id: transaction.employee_id,
          name: transaction.name,
          employeeId: transaction.emp_code,
          jobTitle: transaction.job_title,
          photoUrl: transaction.photo_url
        }
      });
    } catch (error) {
      console.error('Validation error:', error);
      res.status(500).json({ valid: false, message: 'Internal server error' });
    }
  });

  // 2. Submit Rating
  app.post('/api/rate', (req, res) => {
    const { transactionId, employeeId, rating, comment, whatsapp, deviceId } = req.body;

    if (!transactionId || !employeeId || !rating) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    try {
      const checkStmt = db.prepare('SELECT is_rated FROM transactions WHERE id = ?');
      const transaction = checkStmt.get(transactionId) as any;

      if (!transaction || transaction.is_rated) {
        return res.status(400).json({ success: false, message: 'Invalid transaction or already rated' });
      }

      const insertRating = db.prepare(`
        INSERT INTO ratings (id, employee_id, transaction_id, rating_value, comment, whatsapp, device_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const updateTransaction = db.prepare(`
        UPDATE transactions SET is_rated = 1 WHERE id = ?
      `);

      const ratingId = uuidv4();

      const runTransaction = db.transaction(() => {
        insertRating.run(ratingId, employeeId, transactionId, rating, comment || null, whatsapp || null, deviceId || 'unknown');
        updateTransaction.run(transactionId);
      });

      runTransaction();

      res.json({ success: true });
    } catch (error) {
      console.error('Rating error:', error);
      res.status(500).json({ success: false, message: 'Failed to submit rating' });
    }
  });

  // --- ADMIN ROUTES ---

  // Login
  app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    
    try {
      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
      
      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      const validPassword = bcrypt.compareSync(password, user.password_hash);
      
      if (!validPassword) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      // In a real app, sign a JWT here. For now, we return the user info and a mock token
      res.json({ 
        success: true, 
        token: 'mock-admin-token', // Replace with JWT in production
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          employeeId: user.employee_id
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, message: 'Login error' });
    }
  });

  // Change Password
  app.post('/api/admin/change-password', (req, res) => {
    const { userId, newPassword } = req.body;
    // In real app, verify current password or token first
    
    try {
      const hashedPassword = bcrypt.hashSync(newPassword, 10);
      const stmt = db.prepare('UPDATE users SET password_hash = ? WHERE id = ?');
      stmt.run(hashedPassword, userId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update password' });
    }
  });

  // User Management (Add User)
  app.post('/api/admin/users', (req, res) => {
    const { username, password, role, employeeId } = req.body;
    const id = uuidv4();
    const hashedPassword = bcrypt.hashSync(password, 10);

    try {
      const stmt = db.prepare('INSERT INTO users (id, username, password_hash, role, employee_id) VALUES (?, ?, ?, ?, ?)');
      stmt.run(id, username, hashedPassword, role || 'user', employeeId || null);
      res.json({ success: true, id });
    } catch (error) {
      console.error('Create user error:', error);
      res.status(500).json({ error: 'Failed to create user' });
    }
  });

  // Get Users
  app.get('/api/admin/users', (req, res) => {
    try {
      const users = db.prepare('SELECT id, username, role, created_at FROM users').all();
      res.json(users);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch users' });
    }
  });

  // Delete Employee
  app.delete('/api/admin/employees/:id', (req, res) => {
    const { id } = req.params;
    try {
      // Soft delete or hard delete? Let's do hard delete for now but check constraints
      // Actually, better to soft delete by setting is_active = 0, but user asked to "remove"
      // If we hard delete, we might break foreign keys in ratings/transactions.
      // Let's try hard delete and catch error, or just soft delete.
      // Given the prompt "remove employee", usually implies deletion.
      // But for data integrity, let's check if they have ratings.
      
      const hasRatings = db.prepare('SELECT id FROM ratings WHERE employee_id = ?').get(id);
      if (hasRatings) {
        // If they have history, maybe just deactivate? Or user explicitly wants to remove?
        // Let's allow delete but we need to handle FK. 
        // SQLite FKs are ON. So it will fail if we don't cascade.
        // For this simple app, let's just delete ratings/transactions first or use soft delete.
        // SAFEST: Soft delete (Deactivate) is already there. 
        // If user insists on "Remove", we can delete.
        
        // Let's implement DELETE.
        db.prepare('DELETE FROM ratings WHERE employee_id = ?').run(id);
        db.prepare('DELETE FROM transactions WHERE employee_id = ?').run(id);
        db.prepare('DELETE FROM employees WHERE id = ?').run(id);
      } else {
        db.prepare('DELETE FROM employees WHERE id = ?').run(id);
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to delete employee' });
    }
  });

  // Dashboard Stats (Updated for filtering)
  app.get('/api/admin/stats', (req, res) => {
    const { employeeId } = req.query;
    try {
      let totalRatingsQuery = 'SELECT COUNT(*) as count FROM ratings';
      let avgRatingQuery = 'SELECT AVG(rating_value) as avg FROM ratings';
      let distributionQuery = `
        SELECT rating_value, COUNT(*) as count 
        FROM ratings 
        GROUP BY rating_value 
        ORDER BY rating_value DESC
      `;
      let employeeStatsQuery = `
        SELECT e.name, COUNT(r.id) as count, AVG(r.rating_value) as avg
        FROM employees e
        LEFT JOIN ratings r ON e.id = r.employee_id
        GROUP BY e.id
      `;

      const params: any[] = [];
      if (employeeId) {
        totalRatingsQuery += ' WHERE employee_id = ?';
        avgRatingQuery += ' WHERE employee_id = ?';
        distributionQuery = `
          SELECT rating_value, COUNT(*) as count 
          FROM ratings 
          WHERE employee_id = ?
          GROUP BY rating_value 
          ORDER BY rating_value DESC
        `;
        employeeStatsQuery = `
          SELECT e.name, COUNT(r.id) as count, AVG(r.rating_value) as avg
          FROM employees e
          LEFT JOIN ratings r ON e.id = r.employee_id
          WHERE e.id = ?
          GROUP BY e.id
        `;
        params.push(employeeId);
      }

      const totalRatings = db.prepare(totalRatingsQuery).get(...params) as any;
      const avgRating = db.prepare(avgRatingQuery).get(...params) as any;
      const distribution = db.prepare(distributionQuery).all(...params);
      const employeeStats = db.prepare(employeeStatsQuery).all(...params);

      res.json({
        totalRatings: totalRatings.count,
        averageRating: avgRating.avg || 0,
        distribution,
        employeeStats
      });
    } catch (error) {
      console.error('Stats error:', error);
      res.status(500).json({ error: 'Failed to fetch stats' });
    }
  });

  // Employees CRUD
  app.get('/api/admin/employees', (req, res) => {
    const employees = db.prepare('SELECT * FROM employees ORDER BY name').all();
    res.json(employees);
  });

  app.post('/api/admin/employees/bulk', (req, res) => {
    const { employees } = req.body;
    if (!Array.isArray(employees)) {
      return res.status(400).json({ error: 'Invalid data format' });
    }

    try {
      const stmt = db.prepare(`
        INSERT INTO employees (id, name, employee_id, job_title, photo_url, join_date, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      const insertTransaction = db.transaction((emps) => {
        for (const emp of emps) {
          // Check if employee_id already exists to avoid unique constraint error
          const existing = db.prepare('SELECT id FROM employees WHERE employee_id = ?').get(emp.employee_id);
          if (existing) continue;

          stmt.run(
            uuidv4(), 
            emp.name, 
            emp.employee_id, 
            emp.job_title || 'Salesperson', 
            emp.photo_url || 'https://i.pravatar.cc/150?u=' + emp.employee_id,
            emp.join_date || null,
            1
          );
        }
      });

      insertTransaction(employees);
      res.json({ success: true, count: employees.length });
    } catch (error) {
      console.error('Bulk upload error:', error);
      res.status(500).json({ error: 'Gagal mengunggah data karyawan secara massal' });
    }
  });

  app.post('/api/admin/employees', (req, res) => {
    const { name, employee_id, job_title, photo_url, join_date } = req.body;
    const id = uuidv4();
    try {
      const stmt = db.prepare(`
        INSERT INTO employees (id, name, employee_id, job_title, photo_url, join_date)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      stmt.run(id, name, employee_id, job_title, photo_url, join_date || null);
      res.json({ success: true, id });
    } catch (error) {
      res.status(500).json({ error: 'Failed to create employee' });
    }
  });

  app.put('/api/admin/employees/:id', (req, res) => {
    const { id } = req.params;
    const { name, employee_id, job_title, photo_url, is_active, join_date } = req.body;
    
    try {
      const stmt = db.prepare(`
        UPDATE employees 
        SET name = ?, employee_id = ?, job_title = ?, photo_url = ?, is_active = ?, join_date = ?
        WHERE id = ?
      `);
      stmt.run(name, employee_id, job_title, photo_url, is_active ? 1 : 0, join_date || null, id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update employee' });
    }
  });

  // Ratings Logs
  app.get('/api/admin/ratings', (req, res) => {
    const { employeeId, startDate, endDate } = req.query;
    
    let query = `
      SELECT r.*, e.name as employee_name, t.transaction_code
      FROM ratings r
      JOIN employees e ON r.employee_id = e.id
      JOIN transactions t ON r.transaction_id = t.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (employeeId) {
      query += ` AND r.employee_id = ?`;
      params.push(employeeId);
    }

    if (startDate) {
      query += ` AND r.rated_at >= ?`;
      params.push(startDate);
    }

    if (endDate) {
      query += ` AND r.rated_at <= ?`;
      params.push(endDate);
    }

    query += ` ORDER BY r.rated_at DESC`;

    try {
      const ratings = db.prepare(query).all(...params);
      res.json(ratings);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch ratings' });
    }
  });

  // Generate Token (For testing kiosk)
  app.post('/api/admin/generate-token', (req, res) => {
    const { employeeId, invoiceNumber } = req.body;
    const id = uuidv4();
    
    // Use provided invoice number or generate a random one if not provided
    const token = invoiceNumber ? invoiceNumber.trim() : 'QR-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    
    // Set expiration (e.g., 24 hours for invoice-based tokens, 10 mins for quick tests)
    const expiresIn = invoiceNumber ? 24 * 60 * 60 * 1000 : 10 * 60 * 1000;
    const expiresAt = new Date(Date.now() + expiresIn).toISOString();

    try {
      // Check if invoice number already exists
      if (invoiceNumber) {
        const existing = db.prepare('SELECT id FROM transactions WHERE transaction_code = ?').get(invoiceNumber);
        if (existing) {
          return res.status(400).json({ error: 'Nomor Invoice sudah ada' });
        }
      }

      const stmt = db.prepare(`
        INSERT INTO transactions (id, employee_id, transaction_code, expires_at)
        VALUES (?, ?, ?, ?)
      `);
      stmt.run(id, employeeId, token, expiresAt);
      res.json({ success: true, token, expiresAt });
    } catch (error) {
      console.error('Generate token error:', error);
      res.status(500).json({ error: 'Gagal membuat token' });
    }
  });

  // --- SETTINGS ROUTES ---
  app.get('/api/settings', (req, res) => {
    try {
      const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string, value: string }[];
      const settings = rows.reduce((acc, row) => ({ ...acc, [row.key]: row.value }), {});
      res.json(settings);
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch settings' });
    }
  });

  app.put('/api/admin/settings', (req, res) => {
    const { settings } = req.body; // Expecting { key: value }
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ error: 'Invalid settings format' });
    }

    try {
      const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)');
      const updateTransaction = db.transaction(() => {
        for (const [key, value] of Object.entries(settings)) {
          stmt.run(key, String(value));
        }
      });
      updateTransaction();
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update settings' });
    }
  });

  // --- VITE MIDDLEWARE ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
