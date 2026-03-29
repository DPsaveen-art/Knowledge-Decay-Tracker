const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('./database/db');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1200, height: 850,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });
    mainWindow.loadFile('ui/index.html');
}

app.whenReady().then(() => {
    db.initDb();
    createWindow();
});

// Decay Logic Helpers
const getHalfLife = (conf) => [0, 14, 30, 60, 120, 240][conf] || 60;
const computeRisk = (lastUsed, confidence, mode) => {
    if (!lastUsed) return { level: 'Critical', score: 2.0 };
    const daysSince = (new Date() - new Date(lastUsed)) / (1000 * 60 * 60 * 24);
    if (mode === 'simple') {
        if (daysSince <= 30) return { level: 'Low' };
        if (daysSince <= 90) return { level: 'Medium' };
        if (daysSince <= 180) return { level: 'High' };
        return { level: 'Critical' };
    }
    const score = daysSince / getHalfLife(confidence);
    if (score < 0.5) return { level: 'Low', score };
    if (score < 1.0) return { level: 'Medium', score };
    if (score < 2.0) return { level: 'High', score };
    return { level: 'Critical', score };
};

// Skills IPC
ipcMain.handle('skills:list', async () => {
    const skills = await db.all("SELECT * FROM skills ORDER BY title ASC");
    const settings = await db.get("SELECT * FROM settings WHERE id = 1");
    return skills.map(s => ({ ...s, risk: computeRisk(s.last_used, s.confidence, settings.decay_mode) }));
});

ipcMain.handle('skills:create', async (_, skill) => {
    const sql = `INSERT INTO skills (title, category, tags, confidence, target_frequency_days, notes) 
                 VALUES (?, ?, ?, ?, ?, ?)`;
    return await db.run(sql, [skill.title, skill.category, skill.tags, skill.confidence, skill.target_frequency_days, skill.notes]);
});

ipcMain.handle('skills:update', async (_, skill) => {
    const sql = `UPDATE skills SET title=?, category=?, tags=?, confidence=?, target_frequency_days=?, notes=?, updated_at=CURRENT_TIMESTAMP 
                 WHERE id=?`;
    return await db.run(sql, [skill.title, skill.category, skill.tags, skill.confidence, skill.target_frequency_days, skill.notes, skill.id]);
});

ipcMain.handle('skills:delete', async (_, id) => await db.run("DELETE FROM skills WHERE id=?", [id]));

ipcMain.handle('skills:getById', async (_, id) => {
    const skill = await db.get("SELECT * FROM skills WHERE id=?", [id]);
    const settings = await db.get("SELECT * FROM settings WHERE id = 1");
    return { ...skill, risk: computeRisk(skill.last_used, skill.confidence, settings.decay_mode) };
});

// Usage IPC
ipcMain.handle('usage:add', async (_, log) => {
    let usedDate = new Date();
    if (log.frequency === 'week') usedDate.setDate(usedDate.getDate() - 7);
    else if (log.frequency === 'month') usedDate.setDate(usedDate.getDate() - 30);
    else if (log.frequency === 'few_months') usedDate.setDate(usedDate.getDate() - 90);
    else if (log.frequency === 'years') usedDate.setDate(usedDate.getDate() - 365);

    const formattedDate = usedDate.toISOString().split('T')[0];

    await db.run("INSERT INTO skill_usage_logs (skill_id, used_on, minutes, context, note) VALUES (?, ?, ?, ?, ?)",
        [log.skill_id, formattedDate, log.minutes || 0, log.context || '', log.note || '']);
    return await db.run("UPDATE skills SET last_used=?, updated_at=CURRENT_TIMESTAMP WHERE id=?", [formattedDate, log.skill_id]);
});

ipcMain.handle('usage:listBySkill', async (_, skillId) =>
    await db.all("SELECT * FROM skill_usage_logs WHERE skill_id=? ORDER BY used_on DESC", [skillId]));

// Alerts IPC
ipcMain.handle('alerts:list', async () => await db.all("SELECT a.*, s.title FROM alerts a JOIN skills s ON a.skill_id = s.id ORDER BY a.created_at DESC"));
ipcMain.handle('alerts:markRead', async (_, id) => await db.run("UPDATE alerts SET is_read=1 WHERE id=?", [id]));
ipcMain.handle('alerts:clearAll', async () => await db.run("DELETE FROM alerts"));

// Settings IPC
ipcMain.handle('settings:get', async () => await db.get("SELECT * FROM settings WHERE id=1"));
ipcMain.handle('settings:update', async (_, s) =>
    await db.run("UPDATE settings SET decay_mode=?, default_frequency_days=?, alert_threshold_days=?, updated_at=CURRENT_TIMESTAMP WHERE id=1",
        [s.decay_mode, s.default_frequency_days, s.alert_threshold_days]));

// Dashboard IPC
ipcMain.handle('dashboard:summary', async () => {
    const skills = await db.all("SELECT * FROM skills");
    const settings = await db.get("SELECT * FROM settings WHERE id = 1");
    const processed = skills.map(s => ({ ...s, risk: computeRisk(s.last_used, s.confidence, settings.decay_mode) }));

    return {
        total: processed.length,
        riskCounts: processed.reduce((acc, s) => { acc[s.risk.level] = (acc[s.risk.level] || 0) + 1; return acc; }, {}),
        atRisk: processed.filter(s => ['High', 'Critical'].includes(s.risk.level))
            .sort((a, b) => (b.risk.score || 0) - (a.risk.score || 0)).slice(0, 10)
    };
});

// Backup/Restore
ipcMain.handle('backup:create', async () => {
    const { filePath } = await dialog.showSaveDialog({ defaultPath: 'knowledge_decay_backup.sqlite' });
    if (filePath) fs.copyFileSync(db.dbPath, filePath);
    return !!filePath;
});

ipcMain.handle('backup:restore', async () => {
    const { filePaths } = await dialog.showOpenDialog({ properties: ['openFile'] });
    if (filePaths && filePaths[0]) {
        fs.copyFileSync(filePaths[0], db.dbPath);
        mainWindow.reload();
    }
    return !!filePaths;
});

// Topics IPC
ipcMain.handle('topics:list', async () => await db.all("SELECT * FROM topics ORDER BY updated_at DESC"));
ipcMain.handle('topics:create', async (_, topic) => {
    const sql = `INSERT INTO topics (title, subject, notes, status) VALUES (?, ?, ?, ?)`;
    return await db.run(sql, [topic.title, topic.subject, topic.notes, topic.status]);
});
ipcMain.handle('topics:update', async (_, topic) => {
    const sql = `UPDATE topics SET title=?, subject=?, notes=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`;
    return await db.run(sql, [topic.title, topic.subject, topic.notes, topic.status, topic.id]);
});
ipcMain.handle('topics:delete', async (_, id) => await db.run("DELETE FROM topics WHERE id=?", [id]));
ipcMain.handle('topics:getById', async (_, id) => await db.get("SELECT * FROM topics WHERE id=?", [id]));

// Certificates IPC
ipcMain.handle('certificates:list', async () => await db.all("SELECT * FROM certificates ORDER BY date_completed DESC"));
ipcMain.handle('certificates:create', async (_, cert) => {
    const sql = `INSERT INTO certificates (category, course_name, institute, date_completed, skill_level, notes, file_path) 
                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
    return await db.run(sql, [cert.category, cert.course_name, cert.institute, cert.date_completed, cert.skill_level, cert.notes, cert.file_path]);
});
ipcMain.handle('certificates:update', async (_, cert) => {
    const sql = `UPDATE certificates SET category=?, course_name=?, institute=?, date_completed=?, skill_level=?, notes=?, file_path=?, updated_at=CURRENT_TIMESTAMP 
                 WHERE id=?`;
    return await db.run(sql, [cert.category, cert.course_name, cert.institute, cert.date_completed, cert.skill_level, cert.notes, cert.file_path, cert.id]);
});
ipcMain.handle('certificates:delete', async (_, id) => await db.run("DELETE FROM certificates WHERE id=?", [id]));
ipcMain.handle('certificates:getById', async (_, id) => await db.get("SELECT * FROM certificates WHERE id=?", [id]));
ipcMain.handle('certificates:getCategories', async () => {
    const rows = await db.all("SELECT DISTINCT category FROM certificates WHERE category != '' ORDER BY category ASC");
    return rows.map(r => r.category);
});

ipcMain.handle('certificates:getInstitutes', async () => {
    const rows = await db.all("SELECT DISTINCT institute FROM certificates WHERE institute != '' ORDER BY institute ASC");
    return rows.map(r => r.institute);
});

ipcMain.handle('certificates:uploadFile', async () => {
    const { filePaths } = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Images/PDF', extensions: ['jpg', 'png', 'pdf', 'jpeg'] }]
    });

    if (filePaths && filePaths[0]) {
        const uploadDir = path.join(app.getPath('userData'), 'certificate_uploads');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

        const fileName = Date.now() + path.extname(filePaths[0]);
        const destPath = path.join(uploadDir, fileName);
        fs.copyFileSync(filePaths[0], destPath);
        return destPath;
    }
    return null;
});

ipcMain.handle('certificates:downloadFile', async (_, filePath) => {
    if (!filePath || !fs.existsSync(filePath)) return false;
    const { filePath: savePath } = await dialog.showSaveDialog({
        defaultPath: path.basename(filePath)
    });
    if (savePath) {
        fs.copyFileSync(filePath, savePath);
        return true;
    }
    return false;
});

ipcMain.handle('certificates:openFile', async (_, filePath) => {
    if (filePath && fs.existsSync(filePath)) {
        await shell.openPath(filePath);
        return true;
    }
    return false;
});
