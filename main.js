// --- STATE MANAGEMENT ---
const API_URL = 'https://task0manager.pythonanywhere.com/api';
const API_KEY = 'AQ.Ab8RN6In8xNe_-c46tO68hgMaG4J1bFFHxfLQrea7_fYuQ0oJQ'; 

let currentUser = JSON.parse(localStorage.getItem('user')) || null;
let tasks = [];
let currentTaskId = null;
let statusChart = null;

// Pomodoro Timer State
let timerInterval = null;
let timeLeft = 25 * 60;
let isTimerRunning = false;

// --- HELPER: HEADERS ---
function getHeaders() {
    return {
        'Content-Type': 'application/json',
        'x-api-key': API_KEY
    };
}

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    checkAuth();
    setupEventListeners();
});

function setupEventListeners() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', () => renderKanban());
    }
}

// --- AUTH LOGIC ---
function checkAuth() {
    const authContainer = document.getElementById('authContainer');
    const appContainer = document.getElementById('appContainer');

    if (currentUser && currentUser.id) {
        if (authContainer) authContainer.classList.add('hidden');
        if (appContainer) appContainer.classList.remove('hidden');
        
        const uName = document.getElementById('userName');
        const uEmail = document.getElementById('userEmail');
        const uAvatar = document.getElementById('userAvatar');

        if (uName) uName.textContent = currentUser.fullname || 'Foydalanuvchi';
        if (uEmail) uEmail.textContent = currentUser.email || '';
        if (uAvatar) uAvatar.textContent = (currentUser.fullname || 'U')[0].toUpperCase();
        
        loadTasks();
    } else {
        if (authContainer) authContainer.classList.remove('hidden');
        if (appContainer) appContainer.classList.add('hidden');
    }
}

// Auth Form Toggle
let isRegistering = false;
const toggleBtn = document.getElementById('toggleAuthBtn');
if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
        isRegistering = !isRegistering;
        document.getElementById('fullnameField')?.classList.toggle('hidden', !isRegistering);
        document.getElementById('authSubtitle').textContent = isRegistering ? "Yangi hisob yaratish" : "Tizimga kirish";
        document.getElementById('authSubmitBtn').textContent = isRegistering ? "Ro'yxatdan o'tish" : "Kirish";
        toggleBtn.textContent = isRegistering ? "Hisobingiz bormi? Kirish" : "Hisobingiz yo'qmi? Ro'yxatdan o'ting";
    });
}

const authForm = document.getElementById('authForm');
if (authForm) {
    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('emailInput').value;
        const password = document.getElementById('passwordInput').value;
        const fullname = document.getElementById('fullnameInput')?.value || '';

        const endpoint = isRegistering ? '/register' : '/login';
        const payload = isRegistering ? { fullname, email, password } : { email, password };

        try {
            const res = await fetch(`${API_URL}${endpoint}`, {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (data.success) {
                currentUser = data.user;
                localStorage.setItem('user', JSON.stringify(currentUser));
                checkAuth();
            } else {
                alert(data.message || 'Xatolik!');
            }
        } catch (err) {
            alert('Server bilan bog‘lanishda xatolik!');
        }
    });
}

const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('user');
        currentUser = null;
        checkAuth();
    });
}

// --- API TASKS LOGIC ---
async function loadTasks() {
    if (!currentUser || !currentUser.id) return;
    try {
        const res = await fetch(`${API_URL}/tasks/${currentUser.id}`, {
            headers: getHeaders()
        });
        const data = await res.json();
        tasks = Array.isArray(data) ? data : [];
        renderKanban();
        renderListView();
        renderAnalytics();
    } catch (err) {
        console.error('Vazifalarni yuklashda xatolik:', err);
    }
}

// --- RENDER KANBAN BOARD ---
function renderKanban() {
    const searchInput = document.getElementById('searchInput');
    const search = (searchInput?.value || '').toLowerCase();
    const filtered = tasks.filter(t => (t.title || '').toLowerCase().includes(search));

    const cols = {
        todo: document.getElementById('col-todo'),
        inprogress: document.getElementById('col-inprogress'),
        done: document.getElementById('col-done')
    };

    Object.values(cols).forEach(col => { if (col) col.innerHTML = ''; });
    const counts = { todo: 0, inprogress: 0, done: 0 };

    filtered.forEach(task => {
        let status = (task.status || 'todo').toLowerCase();
        if (status === 'in_progress' || status === 'in-progress') status = 'inprogress';
        if (!cols[status]) status = 'todo';
        counts[status]++;

        const card = document.createElement('div');
        card.className = 'bg-white dark:bg-darkcard p-4 rounded-xl border border-gray-200 dark:border-darkborder shadow-sm cursor-grab hover:shadow-md transition';
        card.draggable = true;
        card.dataset.id = task.id;

        card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', task.id);
            card.classList.add('opacity-50');
        });
        card.addEventListener('dragend', () => card.classList.remove('opacity-50'));

        const priorityColors = {
            low: 'bg-gray-100 text-gray-600',
            medium: 'bg-blue-100 text-blue-600',
            high: 'bg-orange-100 text-orange-600',
            urgent: 'bg-red-100 text-red-600'
        };

        const subtasksCount = task.subtasks ? task.subtasks.length : 0;
        const completedSubtasks = task.subtasks ? task.subtasks.filter(s => s.is_completed).length : 0;
        const priorityKey = (task.priority || 'medium').toLowerCase();

        card.innerHTML = `
            <div class="flex justify-between items-start mb-2">
                <span class="px-2 py-0.5 rounded text-xs font-semibold ${priorityColors[priorityKey] || priorityColors.medium}">${priorityKey.toUpperCase()}</span>
                <span class="text-xs text-gray-400">${task.category || 'General'}</span>
            </div>
            <h4 class="font-bold text-sm mb-1">${task.title || ''}</h4>
            <p class="text-xs text-gray-500 dark:text-gray-400 mb-3 line-clamp-2">${task.description || ''}</p>
            <div class="flex items-center justify-between text-xs text-gray-400 pt-2 border-t border-gray-100 dark:border-darkborder">
                <span class="flex items-center gap-1"><i data-lucide="calendar" class="w-3.5 h-3.5"></i> ${task.deadline || '-'}</span>
                <div class="flex items-center gap-2">
                    <button class="openSubtaskBtn hover:text-brand-500" data-id="${task.id}"><i data-lucide="check-square" class="w-3.5 h-3.5"></i> ${completedSubtasks}/${subtasksCount}</button>
                    <button class="editTaskBtn hover:text-blue-500" data-id="${task.id}"><i data-lucide="edit-3" class="w-3.5 h-3.5"></i></button>
                    <button class="deleteTaskBtn hover:text-red-500" data-id="${task.id}"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </div>
            </div>
        `;
        if (cols[status]) cols[status].appendChild(card);
    });

    document.getElementById('count-todo').textContent = counts.todo;
    document.getElementById('count-inprogress').textContent = counts.inprogress;
    document.getElementById('count-done').textContent = counts.done;

    if (window.lucide) lucide.createIcons();
    attachCardActionEvents();
}

// --- DRAG & DROP LOGIC ---
document.querySelectorAll('.kanban-dropzone').forEach(zone => {
    zone.addEventListener('dragover', (e) => e.preventDefault());
    zone.addEventListener('drop', async (e) => {
        e.preventDefault();
        const taskId = e.dataTransfer.getData('text/plain');
        const newStatus = zone.dataset.status;
        const task = tasks.find(t => t.id == taskId);
        if (task && task.status !== newStatus) {
            task.status = newStatus;
            renderKanban();
            await fetch(`${API_URL}/tasks/${taskId}`, {
                method: 'PUT',
                headers: getHeaders(),
                body: JSON.stringify({ status: newStatus })
            });
        }
    });
});

// --- HELPER: ATTACH EVENTS ---
function attachCardActionEvents() {
    document.querySelectorAll('.deleteTaskBtn').forEach(btn => {
        btn.onclick = async () => {
            if (confirm('O\'chirilsinmi?')) {
                const id = btn.dataset.id;
                await fetch(`${API_URL}/tasks/${id}`, { method: 'DELETE', headers: getHeaders() });
                loadTasks();
            }
        };
    });

    document.querySelectorAll('.editTaskBtn').forEach(btn => {
        btn.onclick = () => {
            const task = tasks.find(t => t.id == btn.dataset.id);
            if (task) {
                document.getElementById('taskIdInput').value = task.id;
                document.getElementById('taskTitleInput').value = task.title || '';
                document.getElementById('taskDescInput').value = task.description || '';
                document.getElementById('taskPriorityInput').value = task.priority || 'medium';
                document.getElementById('taskCategoryInput').value = task.category || 'General';
                document.getElementById('taskDeadlineInput').value = task.deadline || '';
                document.getElementById('taskModalTitle').textContent = "Tahrirlash";
                document.getElementById('taskModal').classList.remove('hidden');
            }
        };
    });

    document.querySelectorAll('.openSubtaskBtn').forEach(btn => {
        btn.onclick = () => openSubtasksModal(btn.dataset.id);
    });
}

// --- SAVE TASK ---
const taskForm = document.getElementById('taskForm');
if (taskForm) {
    taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('taskIdInput').value;
        const taskData = {
            user_id: currentUser.id,
            title: document.getElementById('taskTitleInput').value,
            description: document.getElementById('taskDescInput').value,
            priority: document.getElementById('taskPriorityInput').value,
            category: document.getElementById('taskCategoryInput').value,
            deadline: document.getElementById('taskDeadlineInput').value
        };

        const method = id ? 'PUT' : 'POST';
        const url = id ? `${API_URL}/tasks/${id}` : `${API_URL}/tasks`;

        await fetch(url, { method, headers: getHeaders(), body: JSON.stringify(taskData) });
        document.getElementById('taskModal').classList.add('hidden');
        loadTasks();
    });
}

// --- SUBTASKS LOGIC ---
function openSubtasksModal(taskId) {
    currentTaskId = taskId;
    const task = tasks.find(t => t.id == taskId);
    if (!task) return;
    document.getElementById('subtaskModalTitle').textContent = `Subtasklar: ${task.title}`;
    renderSubtasksList(task);
    document.getElementById('subtaskModal').classList.remove('hidden');
}

function renderSubtasksList(task) {
    const container = document.getElementById('subtaskList');
    container.innerHTML = '';
    (task.subtasks || []).forEach(sub => {
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between p-2 rounded bg-gray-50 dark:bg-darkbg text-sm mb-1';
        div.innerHTML = `
            <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" ${sub.is_completed ? 'checked' : ''} class="toggleSubtask" data-id="${sub.id}">
                <span class="${sub.is_completed ? 'line-through text-gray-400' : ''}">${sub.title}</span>
            </label>
        `;
        container.appendChild(div);
    });

    document.querySelectorAll('.toggleSubtask').forEach(chk => {
        chk.onchange = async () => {
            const is_completed = chk.checked ? 1 : 0;
            await fetch(`${API_URL}/subtasks/${chk.dataset.id}/toggle`, {
                method: 'PUT',
                headers: getHeaders(),
                body: JSON.stringify({ is_completed })
            });
            loadTasks();
        };
    });
}

const addSubtaskForm = document.getElementById('addSubtaskForm');
if (addSubtaskForm) {
    addSubtaskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('newSubtaskInput');
        if (!input.value || !currentTaskId) return;
        await fetch(`${API_URL}/subtasks`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ task_id: currentTaskId, title: input.value })
        });
        input.value = '';
        loadTasks();
    });
}

// --- AI SPLIT ---
const aiSplitBtn = document.getElementById('aiSplitBtn');
if (aiSplitBtn) {
    aiSplitBtn.addEventListener('click', async () => {
        const title = document.getElementById('taskTitleInput').value;
        if (!title) return alert('Sarlavha kiriting!');
        aiSplitBtn.textContent = "...";
        const res = await fetch(`${API_URL}/ai/split-task`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ title })
        });
        const data = await res.json();
        if (data.success) alert("Tavsiya:\n" + data.subtasks.join("\n"));
        aiSplitBtn.innerHTML = `<i data-lucide="sparkles" class="w-3.5 h-3.5"></i> AI Bo'lish`;
        if (window.lucide) lucide.createIcons();
    });
}

// --- MODALS CLOSE ---
document.querySelectorAll('.closeModalBtn').forEach(btn => {
    btn.onclick = () => document.getElementById('taskModal').classList.add('hidden');
});
document.querySelectorAll('.closeSubtaskModalBtn').forEach(btn => {
    btn.onclick = () => document.getElementById('subtaskModal').classList.add('hidden');
});

// --- LIST VIEW ---
function renderListView() {
    const tbody = document.getElementById('listViewTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    tasks.forEach(task => {
        const tr = document.createElement('tr');
        tr.className = 'border-b dark:border-darkborder text-sm hover:bg-gray-50 dark:hover:bg-darkbg';
        tr.innerHTML = `
            <td class="p-3">${task.title}</td>
            <td class="p-3">${task.status}</td>
            <td class="p-3">${task.priority}</td>
            <td class="p-3">${task.deadline || '-'}</td>
        `;
        tbody.appendChild(tr);
    });
}

// --- ANALYTICS ---
function renderAnalytics() {
    const canvas = document.getElementById('statusChart');
    if (!canvas || !window.Chart) return;
    const counts = { todo: 0, inprogress: 0, done: 0 };
    tasks.forEach(t => {
        let st = (t.status || 'todo').toLowerCase();
        if (st.includes('progress')) st = 'inprogress';
        if (counts[st] !== undefined) counts[st]++;
    });
    if (statusChart) statusChart.destroy();
    statusChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: ['To Do', 'In Progress', 'Done'],
            datasets: [{ data: [counts.todo, counts.inprogress, counts.done], backgroundColor: ['#f59e0b', '#3b82f6', '#10b981'] }]
        }
    });
}

// --- TABS & THEME ---
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.tab-view').forEach(v => v.classList.add('hidden'));
        document.getElementById(`view-${btn.dataset.tab}`).classList.remove('hidden');
    };
});

document.getElementById('themeToggleBtn').onclick = () => document.documentElement.classList.toggle('dark');

// --- POMODORO ---
const timerDisplay = document.getElementById('timerDisplay');
document.getElementById('startTimerBtn').onclick = () => {
    if (isTimerRunning) {
        clearInterval(timerInterval);
        isTimerRunning = false;
    } else {
        isTimerRunning = true;
        timerInterval = setInterval(() => {
            timeLeft--;
            const m = Math.floor(timeLeft / 60);
            const s = timeLeft % 60;
            timerDisplay.textContent = `${m}:${s < 10 ? '0' : ''}${s}`;
            if (timeLeft <= 0) clearInterval(timerInterval);
        }, 1000);
    }
};
document.getElementById('resetTimerBtn').onclick = () => {
    clearInterval(timerInterval);
    timeLeft = 25 * 60;
    timerDisplay.textContent = "25:00";
    isTimerRunning = false;
};
