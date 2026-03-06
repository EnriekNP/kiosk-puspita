import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const legacyDbPath = path.join(__dirname, 'database.sqlite');
const configuredDbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(process.cwd(), 'data', 'database.sqlite');

const dbPath = fs.existsSync(configuredDbPath) || !fs.existsSync(legacyDbPath)
  ? configuredDbPath
  : legacyDbPath;

const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

export function initDb() {
  // Employees Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      employee_id TEXT UNIQUE NOT NULL,
      job_title TEXT NOT NULL,
      photo_url TEXT,
      branch_id TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Transactions Table (QR Codes)
  db.exec(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      transaction_code TEXT UNIQUE NOT NULL,
      expires_at DATETIME NOT NULL,
      is_rated INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employee_id) REFERENCES employees(id)
    )
  `);

  // Ratings Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS ratings (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      transaction_id TEXT NOT NULL,
      rating_value INTEGER NOT NULL,
      comment TEXT,
      whatsapp TEXT,
      rated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      device_id TEXT,
      FOREIGN KEY (employee_id) REFERENCES employees(id),
      FOREIGN KEY (transaction_id) REFERENCES transactions(id)
    )
  `);

  // Settings Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Users Table (Dashboard Access)
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user', -- 'admin' or 'user'
      employee_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employee_id) REFERENCES employees(id)
    )
  `);

  // Migration: Add whatsapp column to ratings if it doesn't exist
  try {
    const tableInfo = db.prepare('PRAGMA table_info(ratings)').all() as any[];
    const hasWhatsapp = tableInfo.some((col) => col.name === 'whatsapp');
    if (!hasWhatsapp) {
      db.exec('ALTER TABLE ratings ADD COLUMN whatsapp TEXT');
      console.log('Migration: Added whatsapp column to ratings table');
    }
  } catch (error) {
    console.error('Migration error (ratings):', error);
  }

  // Migration: Add employee_id column to users if it doesn't exist
  try {
    const tableInfo = db.prepare('PRAGMA table_info(users)').all() as any[];
    const hasEmployeeId = tableInfo.some((col) => col.name === 'employee_id');
    if (!hasEmployeeId) {
      db.exec('ALTER TABLE users ADD COLUMN employee_id TEXT REFERENCES employees(id)');
      console.log('Migration: Added employee_id column to users table');
    }
  } catch (error) {
    console.error('Migration error (users):', error);
  }

  // Migration: Add join_date column to employees if it doesn't exist
  try {
    const tableInfo = db.prepare('PRAGMA table_info(employees)').all() as any[];
    const hasJoinDate = tableInfo.some((col) => col.name === 'join_date');
    if (!hasJoinDate) {
      db.exec('ALTER TABLE employees ADD COLUMN join_date TEXT');
      console.log('Migration: Added join_date column to employees table');
    }
  } catch (error) {
    console.error('Migration error (employees join_date):', error);
  }

  const employeeCount = db.prepare('SELECT count(*) as count FROM employees').get() as { count: number };

  // Bootstrap admin from environment variables only when users table is empty
  const userCount = db.prepare('SELECT count(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    const bootstrapUsername = process.env.BOOTSTRAP_ADMIN_USERNAME;
    const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;

    if (bootstrapUsername && bootstrapPassword) {
      const hashedPassword = bcrypt.hashSync(bootstrapPassword, 10);
      const insertUser = db.prepare('INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?)');
      insertUser.run(uuidv4(), bootstrapUsername, hashedPassword, 'admin');
      console.log(`Bootstrap admin user created: ${bootstrapUsername}`);
    } else {
      console.warn('Users table is empty. Set BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD to create initial admin.');
    }
  }

  if (employeeCount.count === 0) {
    console.log('Seeding database...');

    // Seed Settings
    const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    insertSetting.run('app_logo_url', 'https://i.postimg.cc/hvbdrptH/Logo-Puspita.png');
    insertSetting.run('app_name', 'Toko Mas Puspita');
    insertSetting.run('kiosk_welcome_text', 'Pindai Struk Anda untuk Memberikan Penilaian');
    insertSetting.run('kiosk_instruction_text', 'Posisikan kode QR struk Anda di dalam kotak');

    const insertEmployee = db.prepare(`
      INSERT INTO employees (id, name, employee_id, job_title, photo_url, is_active)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertEmployee.run(
      'emp_1',
      'Budi Santoso',
      'SP-8821',
      'Jewelry Specialist',
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAU48ikcuVkUog9UK7trWINlN6hEI7eoE-055kdRyL9_kf7gfa49B4fDNGswAsaX3Y0lpHxzdkfcqQXaO6fT6o9m9Sx-13M911LQewxHCCuGaekteyR_o-qFf4rgHPE8vnpoJ8rIVCeXJ_SLvd3LMaLyhL5nn-mPc_00F9CIyX5SJOz7nA9MvRvEEC5deplAqaKMMA4-_tPMzYS0n6MFjYe8-KEN0BWGAs6gaJkWhByJRIdMGrwe2INnMYY2NzpXREo199TNQ188vE',
      1
    );

    insertEmployee.run(
      'emp_2',
      'Siti Aminah',
      'SP-8822',
      'Senior Consultant',
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=688&q=80',
      1
    );

    const insertTransaction = db.prepare(`
      INSERT INTO transactions (id, employee_id, transaction_code, expires_at, is_rated)
      VALUES (?, ?, ?, ?, ?)
    `);

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    insertTransaction.run('trans_1', 'emp_1', 'TEST-TOKEN-123', tomorrow.toISOString(), 0);

    console.log('Database seeded. Use QR code "TEST-TOKEN-123" to test.');
  }
}

export default db;
