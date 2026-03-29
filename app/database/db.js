const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, 'knowledge_decay.sqlite');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error('Database connection error:', err);
    else console.log('Connected to SQLite database at:', dbPath);
});

function initDb() {
    db.serialize(() => {
        // 1) skills
        db.run(`CREATE TABLE IF NOT EXISTS skills (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            category TEXT DEFAULT '',
            tags TEXT DEFAULT '',
            confidence INTEGER NOT NULL DEFAULT 3,
            last_used TEXT DEFAULT NULL,
            target_frequency_days INTEGER DEFAULT NULL,
            notes TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`);

        // 2) skill_usage_logs
        db.run(`CREATE TABLE IF NOT EXISTS skill_usage_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            skill_id INTEGER NOT NULL,
            used_on TEXT NOT NULL,
            minutes INTEGER DEFAULT 0,
            context TEXT DEFAULT '',
            note TEXT DEFAULT '',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (skill_id) REFERENCES skills (id) ON DELETE CASCADE
        )`);

        // 3) alerts
        db.run(`CREATE TABLE IF NOT EXISTS alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            skill_id INTEGER NOT NULL,
            alert_type TEXT NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (skill_id) REFERENCES skills (id) ON DELETE CASCADE
        )`);

        // 4) settings
        db.run(`CREATE TABLE IF NOT EXISTS settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            decay_mode TEXT DEFAULT 'smart',
            default_frequency_days INTEGER DEFAULT 30,
            alert_threshold_days INTEGER DEFAULT 180,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`);

        // 5) topics
        db.run(`CREATE TABLE IF NOT EXISTS topics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            subject TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            status TEXT DEFAULT 'Studied', -- Studied, Reviewing, Mastered
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`);

        // 6) certificates
        db.run(`CREATE TABLE IF NOT EXISTS certificates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT DEFAULT '',
            course_name TEXT NOT NULL,
            institute TEXT DEFAULT '',
            date_completed TEXT DEFAULT NULL,
            skill_level INTEGER DEFAULT 5,
            notes TEXT DEFAULT '',
            file_path TEXT DEFAULT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`);

        // Migration: ensure file_path exists if table was already created
        db.run("ALTER TABLE certificates ADD COLUMN file_path TEXT DEFAULT NULL", (err) => {
            // Ignore error if column already exists
        });

        // Initialize default settings if not exists
        db.get("SELECT count(*) as count FROM settings", (err, row) => {
            if (row && row.count === 0) {
                db.run("INSERT INTO settings (id, decay_mode, default_frequency_days, alert_threshold_days) VALUES (1, 'smart', 30, 180)");
            }
        });
    });
}

function run(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, changes: this.changes });
        });
    });
}

function get(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function all(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

module.exports = { initDb, run, get, all, dbPath };
