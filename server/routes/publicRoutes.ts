import { Express } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../../db.js';

export function registerPublicRoutes(app: Express) {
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

      const updateTransaction = db.prepare('UPDATE transactions SET is_rated = 1 WHERE id = ?');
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

  app.get('/api/settings', (_req, res) => {
    try {
      const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
      const settings = rows.reduce((acc, row) => ({ ...acc, [row.key]: row.value }), {});
      res.json(settings);
    } catch {
      res.status(500).json({ error: 'Failed to fetch settings' });
    }
  });
}
