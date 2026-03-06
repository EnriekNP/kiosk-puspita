import express from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import db from '../../db.js';
import { authenticate, requireAdmin, signSession } from '../auth.js';
import { loginLimiter, uploadLimiter } from '../rateLimiter.js';
import { upload } from '../upload.js';
import { SESSION_TTL_SECONDS } from '../config.js';
import { AuthenticatedRequest } from '../types.js';

export function createAdminRouter() {
  const adminRouter = express.Router();

  adminRouter.post('/login', loginLimiter, (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    try {
      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      const validPassword = bcrypt.compareSync(password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      const token = signSession({ id: user.id, username: user.username, role: user.role });

      res.json({
        success: true,
        token,
        expiresIn: SESSION_TTL_SECONDS,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          employeeId: user.employee_id
        }
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ success: false, message: 'Login error' });
    }
  });

  adminRouter.use(authenticate);

  adminRouter.post('/upload', uploadLimiter, upload.single('photo'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    return res.json({ success: true, url: fileUrl });
  });

  adminRouter.post('/change-password', (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const authUser = (req as AuthenticatedRequest).authUser;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current and new password are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
    }

    try {
      const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(authUser?.sub) as any;
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      const validCurrent = bcrypt.compareSync(currentPassword, user.password_hash);
      if (!validCurrent) {
        return res.status(401).json({ success: false, message: 'Current password is incorrect' });
      }

      const hashedPassword = bcrypt.hashSync(newPassword, 10);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashedPassword, authUser?.sub);

      return res.json({ success: true });
    } catch (error) {
      console.error('Change password error:', error);
      return res.status(500).json({ success: false, message: 'Failed to update password' });
    }
  });

  adminRouter.post('/users', requireAdmin, (req, res) => {
    const { username, password, role, employeeId } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password are required' });
    }

    const id = uuidv4();
    const hashedPassword = bcrypt.hashSync(password, 10);

    try {
      const stmt = db.prepare('INSERT INTO users (id, username, password_hash, role, employee_id) VALUES (?, ?, ?, ?, ?)');
      stmt.run(id, username, hashedPassword, role || 'user', employeeId || null);
      res.json({ success: true, id });
    } catch (error) {
      console.error('Create user error:', error);
      res.status(500).json({ success: false, message: 'Failed to create user' });
    }
  });

  adminRouter.get('/users', requireAdmin, (_req, res) => {
    try {
      const users = db.prepare('SELECT id, username, role, created_at FROM users').all();
      res.json(users);
    } catch {
      res.status(500).json({ success: false, message: 'Failed to fetch users' });
    }
  });

  adminRouter.delete('/employees/:id', (req, res) => {
    const { id } = req.params;
    try {
      const hasRatings = db.prepare('SELECT id FROM ratings WHERE employee_id = ?').get(id);
      if (hasRatings) {
        db.prepare('DELETE FROM ratings WHERE employee_id = ?').run(id);
        db.prepare('DELETE FROM transactions WHERE employee_id = ?').run(id);
      }

      db.prepare('DELETE FROM employees WHERE id = ?').run(id);
      res.json({ success: true });
    } catch (error) {
      console.error(error);
      res.status(500).json({ success: false, message: 'Failed to delete employee' });
    }
  });

  adminRouter.get('/stats', (req, res) => {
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
      res.status(500).json({ success: false, message: 'Failed to fetch stats' });
    }
  });

  adminRouter.get('/employees', (_req, res) => {
    const employees = db.prepare('SELECT * FROM employees ORDER BY name').all();
    res.json(employees);
  });

  adminRouter.post('/employees/bulk', (req, res) => {
    const { employees } = req.body;
    if (!Array.isArray(employees)) {
      return res.status(400).json({ success: false, message: 'Invalid data format' });
    }

    try {
      const stmt = db.prepare(`
        INSERT INTO employees (id, name, employee_id, job_title, photo_url, join_date, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const insertTransaction = db.transaction((emps: any[]) => {
        for (const emp of emps) {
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
      res.status(500).json({ success: false, message: 'Gagal mengunggah data karyawan secara massal' });
    }
  });

  adminRouter.post('/employees', (req, res) => {
    const { name, employee_id, job_title, photo_url, join_date } = req.body;
    const id = uuidv4();

    if (!name || !employee_id || !job_title) {
      return res.status(400).json({ success: false, message: 'name, employee_id, and job_title are required' });
    }

    try {
      const existing = db.prepare('SELECT id FROM employees WHERE employee_id = ?').get(employee_id) as { id: string } | undefined;
      if (existing) {
        return res.status(409).json({ success: false, message: 'employee_id already exists' });
      }

      const stmt = db.prepare(`
        INSERT INTO employees (id, name, employee_id, job_title, photo_url, join_date)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      stmt.run(id, name, employee_id, job_title, photo_url, join_date || null);
      res.json({ success: true, id });
    } catch (error) {
      // Fallback in case of race-condition between existence check and insert.
      if (error && typeof error === 'object' && 'code' in error && (error as any).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ success: false, message: 'employee_id already exists' });
      }
      res.status(500).json({ success: false, message: 'Failed to create employee' });
    }
  });

  adminRouter.put('/employees/:id', (req, res) => {
    const { id } = req.params;
    const { name, employee_id, job_title, photo_url, is_active, join_date } = req.body;

    if (!name || !employee_id || !job_title) {
      return res.status(400).json({ success: false, message: 'name, employee_id, and job_title are required' });
    }

    try {
      const duplicate = db
        .prepare('SELECT id FROM employees WHERE employee_id = ? AND id != ?')
        .get(employee_id, id) as { id: string } | undefined;
      if (duplicate) {
        return res.status(409).json({ success: false, message: 'employee_id already exists' });
      }

      const stmt = db.prepare(`
        UPDATE employees
        SET name = ?, employee_id = ?, job_title = ?, photo_url = ?, is_active = ?, join_date = ?
        WHERE id = ?
      `);
      stmt.run(name, employee_id, job_title, photo_url, is_active ? 1 : 0, join_date || null, id);
      res.json({ success: true });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && (error as any).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ success: false, message: 'employee_id already exists' });
      }
      res.status(500).json({ success: false, message: 'Failed to update employee' });
    }
  });

  adminRouter.get('/ratings', requireAdmin, (req, res) => {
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
      query += ' AND r.employee_id = ?';
      params.push(employeeId);
    }

    if (startDate) {
      query += ' AND r.rated_at >= ?';
      params.push(startDate);
    }

    if (endDate) {
      query += ' AND r.rated_at <= ?';
      params.push(endDate);
    }

    query += ' ORDER BY r.rated_at DESC';

    try {
      const ratings = db.prepare(query).all(...params);
      res.json(ratings);
    } catch {
      res.status(500).json({ success: false, message: 'Failed to fetch ratings' });
    }
  });

  adminRouter.post('/generate-token', (req, res) => {
    const { employeeId, invoiceNumber } = req.body;
    const id = uuidv4();

    const token = invoiceNumber ? String(invoiceNumber).trim() : 'QR-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const expiresIn = invoiceNumber ? 24 * 60 * 60 * 1000 : 10 * 60 * 1000;
    const expiresAt = new Date(Date.now() + expiresIn).toISOString();

    try {
      if (invoiceNumber) {
        const existing = db.prepare('SELECT id FROM transactions WHERE transaction_code = ?').get(invoiceNumber);
        if (existing) {
          return res.status(400).json({ success: false, message: 'Nomor Invoice sudah ada' });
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
      res.status(500).json({ success: false, message: 'Gagal membuat token' });
    }
  });

  adminRouter.put('/settings', requireAdmin, (req, res) => {
    const { settings } = req.body;
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid settings format' });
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
    } catch {
      res.status(500).json({ success: false, message: 'Failed to update settings' });
    }
  });

  return adminRouter;
}
