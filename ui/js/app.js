const { ipcRenderer } = require('electron');

const categories = ['Career', 'Social', 'Marketing', 'Psychology', 'General Knowledge', 'Others'];

const views = {
    dashboard: async () => {
        const data = await ipcRenderer.invoke('dashboard:summary');
        document.getElementById('view-title').innerText = 'Dashboard';
        document.getElementById('header-actions').innerHTML = `<button class="btn btn-primary" onclick="showAddSkillModal()">+ Add Skill</button>`;

        const levels = ['Low', 'Medium', 'High', 'Critical'];
        const riskCards = levels.map(level => `
            <div class="card">
                <h3>${level} Risk</h3>
                <div class="value">${data.riskCounts[level] || 0}</div>
            </div>
        `).join('');

        document.getElementById('main-content').innerHTML = `
            <div class="stats">${riskCards}</div>
            <div class="card">
                <h3>Priority Review List</h3>
                <div class="at-risk-list">
                    ${data.atRisk.map(s => `
                        <div style="display:flex; justify-content:space-between; align-items:center; padding:15px 0; border-bottom:1px solid #f1f5f9;">
                            <div>
                                <div style="font-weight:600; color:#1e293b;">${s.title}</div>
                                <div style="font-size:0.8rem; color:#64748b;">${s.category}</div>
                            </div>
                            <span class="badge badge-${s.risk.level}">${s.risk.level}</span>
                        </div>
                    `).join('') || '<p style="color:#64748b; padding:20px 0;">Great job! No skills are at high risk right now.</p>'}
                </div>
            </div>
        `;
    },
    skills: async () => {
        const skills = await ipcRenderer.invoke('skills:list');
        document.getElementById('view-title').innerText = 'Skills Library';
        document.getElementById('header-actions').innerHTML = `
            <input type="text" class="search-bar" placeholder="Search skills..." id="skill-search" oninput="filterSkills()">
            <button class="btn btn-primary" onclick="showAddSkillModal()">+ Add Skill</button>
        `;

        // Group skills by category
        const grouped = skills.reduce((acc, s) => {
            const cat = s.category || 'Uncategorized';
            if (!acc[cat]) acc[cat] = [];
            acc[cat].push(s);
            return acc;
        }, {});

        let html = '';
        for (const [cat, items] of Object.entries(grouped)) {
            html += `
                <div class="category-section">
                    <h2 class="category-title">${cat}</h2>
                    <div class="skill-grid">
                        ${items.map(s => renderSkillCard(s)).join('')}
                    </div>
                </div>
            `;
        }
        document.getElementById('main-content').innerHTML = html || '<p>No skills added yet.</p>';
    },
    topics: async () => {
        const topics = await ipcRenderer.invoke('topics:list');
        document.getElementById('view-title').innerText = 'Topics Studied';
        document.getElementById('header-actions').innerHTML = `<button class="btn btn-primary" onclick="showAddTopicModal()">+ Add Topic</button>`;

        document.getElementById('main-content').innerHTML = `
            <div class="topics-list">
                ${topics.map(t => `
                    <div class="topic-card">
                        <div class="topic-info">
                            <h4>${t.title}</h4>
                            <p>${t.subject} • ${t.status}</p>
                            <div style="font-size:0.8rem; color:#94a3b8; margin-top:5px;">Added on ${new Date(t.created_at).toLocaleDateString()}</div>
                        </div>
                        <div style="display:flex; gap:10px;">
                            <button class="btn btn-outline" style="padding:5px 12px; font-size:0.8rem;" onclick="showEditTopicModal(${t.id})">Edit</button>
                            <button class="btn btn-outline" style="padding:5px 12px; font-size:0.8rem; color:#ef4444;" onclick="deleteTopic(${t.id})">Delete</button>
                        </div>
                    </div>
                `).join('') || '<p style="color:#64748b;">Start adding topics you have studied to keep track of your learning journey.</p>'}
            </div>
        `;
    },
    alerts: async () => {
        const alerts = await ipcRenderer.invoke('alerts:list');
        document.getElementById('view-title').innerText = 'Active Alerts';
        document.getElementById('header-actions').innerHTML = `<button class="btn btn-outline" onclick="clearAllAlerts()">Clear All</button>`;
        document.getElementById('main-content').innerHTML = `
            <div class="alerts-list">
                ${alerts.map(a => `
                    <div class="card" style="margin-bottom:15px; border-left:4px solid #ef4444;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div>
                                <div style="font-weight:600;">${a.title}</div>
                                <div style="color:#64748b; font-size:0.9rem;">${a.message}</div>
                            </div>
                            <div style="color:#94a3b8; font-size:0.8rem;">${new Date(a.created_at).toLocaleDateString()}</div>
                        </div>
                    </div>
                `).join('') || '<p>All caught up! No active alerts.</p>'}
            </div>
        `;
    },
    settings: async () => {
        const s = await ipcRenderer.invoke('settings:get');
        document.getElementById('view-title').innerText = 'Settings';
        document.getElementById('header-actions').innerHTML = '';
        document.getElementById('main-content').innerHTML = `
            <div class="card" style="max-width: 600px;">
                <div class="form-group">
                    <label>Decay Mode</label>
                    <select id="set-mode">
                        <option value="smart" ${s.decay_mode === 'smart' ? 'selected' : ''}>Smart (Confidence-based Half-life)</option>
                        <option value="simple" ${s.decay_mode === 'simple' ? 'selected' : ''}>Simple (Date-based Tiers)</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Default Review Cadence (Days)</label>
                    <input type="number" id="set-freq" value="${s.default_frequency_days}">
                </div>
                <button class="btn btn-primary" onclick="saveSettings()">Apply Changes</button>
                <hr style="margin:30px 0; border:0; border-top:1px solid #e2e8f0;">
                <h3 style="margin-bottom:15px;">Data & Portability</h3>
                <div style="display:flex; gap:12px;">
                    <button class="btn btn-outline" onclick="ipcRenderer.invoke('backup:create')">Create Backup</button>
                    <button class="btn btn-outline" onclick="ipcRenderer.invoke('backup:restore')">Restore Backup</button>
                </div>
            </div>
        `;
    },
    certificates: async () => {
        const certs = await ipcRenderer.invoke('certificates:list');
        document.getElementById('view-title').innerText = 'My Certificates';
        document.getElementById('header-actions').innerHTML = `<button class="btn btn-primary" onclick="showAddCertificateModal()">+ Add Certificate</button>`;

        document.getElementById('main-content').innerHTML = `
            <div class="card">
                <table style="width:100%; border-collapse:collapse;">
                    <thead>
                        <tr style="text-align:left; border-bottom:2px solid #f1f5f9;">
                            <th style="padding:12px;">Date</th>
                            <th style="padding:12px;">Course Name</th>
                            <th style="padding:12px;">Institute</th>
                            <th style="padding:12px;">Category</th>
                            <th style="padding:12px;">Level</th>
                            <th style="padding:12px;">Certificate</th>
                            <th style="padding:12px;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${certs.map(c => `
                            <tr style="border-bottom:1px solid #f1f5f9;">
                                <td style="padding:12px;">${c.date_completed || '-'}</td>
                                <td style="padding:12px; font-weight:600;">${c.course_name}</td>
                                <td style="padding:12px;">${c.institute}</td>
                                <td style="padding:12px;"><span class="badge" style="background:#f1f5f9; color:#475569;">${c.category}</span></td>
                                <td style="padding:12px;">${c.skill_level}/10</td>
                                <td style="padding:12px;">
                                    ${c.file_path ? `<span style="color:#10b981; cursor:pointer; font-weight:600;" onclick="ipcRenderer.invoke('certificates:openFile', '${c.file_path.replace(/\\/g, '\\\\')}')">View Certificate</span>` : '<span style="color:#94a3b8;">None</span>'}
                                </td>
                                <td style="padding:12px;">
                                    <div style="display:flex; gap:8px;">
                                        <button class="btn btn-outline" style="padding:4px 8px; font-size:0.75rem;" onclick="showEditCertificateModal(${c.id})">Edit</button>
                                        ${c.file_path ? `<button class="btn btn-outline" style="padding:4px 8px; font-size:0.75rem; background:#f0fdf4; border-color:#bbf7d0;" onclick="ipcRenderer.invoke('certificates:downloadFile', '${c.file_path.replace(/\\/g, '\\\\')}')" title="Download to Desktop">Download</button>` : ''}
                                    </div>
                                </td>
                            </tr>
                        `).join('') || '<tr><td colspan="7" style="padding:20px; text-align:center; color:#64748b;">No certificates added yet.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
    }
};

async function showAddCertificateModal() {
    const cats = await ipcRenderer.invoke('certificates:getCategories');
    const insts = await ipcRenderer.invoke('certificates:getInstitutes');
    renderCertificateModal({ category: '', course_name: '', institute: '', date_completed: '', skill_level: 5, notes: '', file_path: null }, cats, insts);
}

async function showEditCertificateModal(id) {
    const cert = await ipcRenderer.invoke('certificates:getById', id);
    const cats = await ipcRenderer.invoke('certificates:getCategories');
    const insts = await ipcRenderer.invoke('certificates:getInstitutes');
    renderCertificateModal(cert, cats, insts);
}

function renderCertificateModal(cert, categoryList, instituteList) {
    const isEdit = !!cert.id;
    const catDatalist = `
        <datalist id="category-list">
            ${categoryList.map(cat => `<option value="${cat}">`).join('')}
        </datalist>
    `;
    const instDatalist = `
        <datalist id="institute-list">
            ${instituteList.map(i => `<option value="${i}">`).join('')}
        </datalist>
    `;

    showModal(`
        <h2>${isEdit ? 'Edit' : 'Add'} Certificate</h2>
        ${catDatalist}
        ${instDatalist}
        <div class="form-grid" style="display:grid; grid-template-columns:1fr 1fr; gap:15px;">
            <div class="form-group">
                <label>Date Completed</label>
                <input type="date" id="cert-date" value="${cert.date_completed || ''}">
            </div>
            <div class="form-group">
                <label>Category</label>
                <input type="text" id="cert-cat" list="category-list" value="${cert.category || ''}" placeholder="e.g. Marketing">
            </div>
        </div>
        <div class="form-group">
            <label>Course Name</label>
            <input type="text" id="cert-name" value="${cert.course_name || ''}" placeholder="e.g. Advanced SEO Strategies">
        </div>
        <div class="form-group">
            <label>Institute</label>
            <input type="text" id="cert-inst" list="institute-list" value="${cert.institute || ''}" placeholder="e.g. Coursera / Google">
        </div>
        <div class="form-group">
            <label>Certificate Image/PDF</label>
            <div style="display:flex; gap:10px; align-items:center;">
                <button class="btn btn-outline" style="font-size:0.8rem;" onclick="uploadCertFile()">Select File</button>
                <span id="cert-file-status" style="font-size:0.8rem; color:#64748b;">${cert.file_path ? '✓ File attached' : 'No file selected'}</span>
                <input type="hidden" id="cert-file-path" value="${cert.file_path || ''}">
            </div>
        </div>
        <div class="form-group">
            <label>Skill Level (1-10): <span id="level-val">${cert.skill_level}</span></label>
            <input type="range" id="cert-level" min="1" max="10" value="${cert.skill_level}" oninput="document.getElementById('level-val').innerText = this.value">
        </div>
        <div class="form-group">
            <label>Notes</label>
            <textarea id="cert-notes" rows="3" placeholder="What did you learn?">${cert.notes || ''}</textarea>
        </div>
        <div style="display:flex; gap:12px; margin-top:20px;">
            <button class="btn btn-primary" onclick="saveCertificate(${cert.id || 'null'})">Save Certificate</button>
            ${isEdit ? `<button class="btn btn-outline" style="color:#ef4444;" onclick="deleteCertificate(${cert.id})">Delete</button>` : ''}
            <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
        </div>
    `);
}

async function uploadCertFile() {
    const path = await ipcRenderer.invoke('certificates:uploadFile');
    if (path) {
        document.getElementById('cert-file-path').value = path;
        document.getElementById('cert-file-status').innerText = '✓ File attached';
        document.getElementById('cert-file-status').style.color = '#10b981';
    }
}

async function saveCertificate(id) {
    const cert = {
        category: document.getElementById('cert-cat').value,
        course_name: document.getElementById('cert-name').value,
        institute: document.getElementById('cert-inst').value,
        date_completed: document.getElementById('cert-date').value,
        skill_level: parseInt(document.getElementById('cert-level').value),
        notes: document.getElementById('cert-notes').value,
        file_path: document.getElementById('cert-file-path').value
    };

    if (!cert.course_name) return alert('Please enter the course name');

    if (id) {
        cert.id = id;
        await ipcRenderer.invoke('certificates:update', cert);
    } else {
        await ipcRenderer.invoke('certificates:create', cert);
    }

    closeModal();
    showView('certificates');
}

async function deleteCertificate(id) {
    if (confirm('Are you sure you want to delete this certificate?')) {
        await ipcRenderer.invoke('certificates:delete', id);
        closeModal();
        showView('certificates');
    }
}

function renderSkillCard(s) {
    return `
        <div class="skill-card risk-${s.risk.level}" onclick="showSkillDetail(${s.id})">
            <div style="display:flex; justify-content:space-between; margin-bottom:12px; align-items:center;">
                <span style="font-weight:700; color:#1e293b; font-size:1.1rem;">${s.title}</span>
                <span class="badge badge-${s.risk.level}">${s.risk.level}</span>
            </div>
            <div style="font-size:0.9rem; color:#64748b;">
                <div style="margin-bottom:4px;"><strong>Category:</strong> ${s.category}</div>
                <div><strong>Last used:</strong> ${s.last_used || 'Not logged'}</div>
            </div>
        </div>
    `;
}

async function showView(view) {
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));

    // Find nav item by text (hacky but works for this structure)
    const items = document.querySelectorAll('.nav-item');
    items.forEach(item => {
        if (item.innerText.toLowerCase().includes(view)) item.classList.add('active');
    });

    await views[view]();
}

function showModal(content) {
    document.getElementById('modal-container').innerHTML = content;
    document.getElementById('modal-overlay').style.display = 'flex';
}

function closeModal() {
    document.getElementById('modal-overlay').style.display = 'none';
}

function handleCategoryChange(val) {
    const customDiv = document.getElementById('custom-cat-group');
    if (val === 'Others') customDiv.style.display = 'block';
    else customDiv.style.display = 'none';
}

function showAddSkillModal() {
    const catOptions = categories.map(c => `<option value="${c}">${c}</option>`).join('');
    showModal(`
        <h2>Add New Skill</h2>
        <div class="form-group"><label>Skill Title</label><input type="text" id="sk-title" placeholder="e.g. Public Speaking"></div>
        <div class="form-group">
            <label>Category</label>
            <select id="sk-cat" onchange="handleCategoryChange(this.value)">${catOptions}</select>
        </div>
        <div class="form-group" id="custom-cat-group" style="display:none;">
            <label>Specify Category</label>
            <input type="text" id="sk-cat-custom" placeholder="Enter category name">
        </div>
        <div class="form-group"><label>Confidence Level (1-5)</label><input type="number" id="sk-conf" min="1" max="5" value="3"></div>
        <div class="form-group"><label>Learning Notes</label><textarea id="sk-notes" rows="4" placeholder="Briefly describe your current mastery..."></textarea></div>
        <div style="display:flex; gap:12px; margin-top:20px;">
            <button class="btn btn-primary" onclick="saveSkill()">Create Skill</button>
            <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
        </div>
    `);
}

async function saveSkill() {
    let category = document.getElementById('sk-cat').value;
    if (category === 'Others') category = document.getElementById('sk-cat-custom').value || 'Others';

    const skill = {
        title: document.getElementById('sk-title').value,
        category: category,
        confidence: parseInt(document.getElementById('sk-conf').value),
        notes: document.getElementById('sk-notes').value
    };
    if (!skill.title) return alert('Please enter a title');
    await ipcRenderer.invoke('skills:create', skill);
    closeModal();
    showView('skills');
}

async function showSkillDetail(id) {
    const s = await ipcRenderer.invoke('skills:getById', id);
    const logs = await ipcRenderer.invoke('usage:listBySkill', id);
    showModal(`
        <h2>${s.title}</h2>
        <div style="margin-bottom:20px; color:#475569;">
            <p><strong>Category:</strong> ${s.category}</p>
            <p style="margin-top:8px;"><strong>Risk Level:</strong> <span class="badge badge-${s.risk.level}">${s.risk.level}</span></p>
            <p style="margin-top:12px;"><strong>Notes:</strong><br>${s.notes || 'No notes available.'}</p>
        </div>
        <hr style="margin:20px 0; border:0; border-top:1px solid #e2e8f0;">
        <h3 style="margin-bottom:12px;">Update Last Usage</h3>
        <div class="form-group">
            <select id="use-freq">
                <option value="today">Used everyday</option>
                <option value="week">Once a week</option>
                <option value="month">A month ago</option>
                <option value="few_months">A few months ago</option>
                <option value="years">Years ago</option>
            </select>
        </div>
        <div style="display:flex; gap:12px;">
            <button class="btn btn-primary" onclick="logUsage(${s.id})">Update Usage</button>
            <button class="btn btn-outline" onclick="closeModal()">Close</button>
        </div>
        ${logs.length > 0 ? `
            <div style="margin-top:30px;">
                <h4 style="margin-bottom:10px; font-size:0.9rem; text-transform:uppercase; color:#94a3b8;">History</h4>
                <div style="max-height:150px; overflow-y:auto; background:#f8fafc; padding:15px; border-radius:10px; font-size:0.85rem;">
                    ${logs.map(l => `<div style="margin-bottom:6px; color:#475569;">• ${l.used_on}</div>`).join('')}
                </div>
            </div>
        ` : ''}
    `);
}

async function logUsage(id) {
    const freq = document.getElementById('use-freq').value;
    await ipcRenderer.invoke('usage:add', { skill_id: id, frequency: freq });
    closeModal();
    showView('skills');
}

// Topics Handlers
function showAddTopicModal() {
    showModal(`
        <h2>Add Topic Studied</h2>
        <div class="form-group"><label>Topic Title</label><input type="text" id="top-title" placeholder="e.g. Quantum Physics basics"></div>
        <div class="form-group"><label>Subject</label><input type="text" id="top-sub" placeholder="e.g. Science"></div>
        <div class="form-group">
            <label>Mastery Status</label>
            <select id="top-status">
                <option value="Studied">Studied</option>
                <option value="Reviewing">Reviewing</option>
                <option value="Mastered">Mastered</option>
            </select>
        </div>
        <div class="form-group"><label>Summary / Notes</label><textarea id="top-notes" rows="4"></textarea></div>
        <div style="display:flex; gap:12px; margin-top:20px;">
            <button class="btn btn-primary" onclick="saveTopic()">Add to List</button>
            <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
        </div>
    `);
}

async function saveTopic() {
    const t = {
        title: document.getElementById('top-title').value,
        subject: document.getElementById('top-sub').value,
        status: document.getElementById('top-status').value,
        notes: document.getElementById('top-notes').value
    };
    if (!t.title) return alert('Please enter a title');
    await ipcRenderer.invoke('topics:create', t);
    closeModal();
    showView('topics');
}

async function deleteTopic(id) {
    if (confirm('Are you sure you want to remove this topic?')) {
        await ipcRenderer.invoke('topics:delete', id);
        showView('topics');
    }
}

async function clearAllAlerts() {
    await ipcRenderer.invoke('alerts:clearAll');
    showView('alerts');
}

async function saveSettings() {
    const s = {
        decay_mode: document.getElementById('set-mode').value,
        default_frequency_days: parseInt(document.getElementById('set-freq').value),
        alert_threshold_days: 180
    };
    await ipcRenderer.invoke('settings:update', s);
    alert('Settings saved!');
    showView('settings');
}

// Init
showView('dashboard');
