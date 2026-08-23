// --- STATE MANAGEMENT ---
const API_URL = 'https://task0manager.pythonanywhere.com/api';
let currentUser = JSON.parse(localStorage.getItem('user')) || null;
let tasks = [];
let currentTaskId = null;
let statusChart = null;

// Pomodoro Timer State
let timerInterval = null;
let timeLeft = 25 * 60;
let isTimerRunning = false;

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    checkAuth();
    setupEventListeners();
});

// Global hodisalarni sozlash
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

// Auth Form Toggle (Login / Register)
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

// Auth Submit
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
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (data.success) {
                currentUser = data.user;
                localStorage.setItem('user', JSON.stringify(currentUser));
                checkAuth();
            } else {
                alert(data.message || 'Xatolik yuz berdi. Email yoki parol noto‘g‘ri.');
            }
        } catch (err) {
            alert('Server bilan bog‘lanishda xatolik!');
        }
    });
}

// Logout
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
        const res = await fetch(`${API_URL}/tasks/${currentUser.id}`);
        const data = await res.json();

        // Massiv ekanligini tekshirish
        if (Array.isArray(data)) {
            tasks = data;
        } else {
            tasks = [];
        }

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
    const search = searchInput ? searchInput.value.toLowerCase() : '';
    const filtered = tasks.filter(t => (t.title || '').toLowerCase().includes(search));

    const cols = {
        todo: document.getElementById('col-todo'),
        inprogress: document.getElementById('col-inprogress'),
        done: document.getElementById('col-done')
    };

    Object.values(cols).forEach(col => {
        if (col) col.innerHTML = '';
    });

    const counts = { todo: 0, inprogress: 0, done: 0 };

    filtered.forEach(task => {
        // Statuslarni to'g'ri moslash
        let status = (task.status || 'todo').toLowerCase();
        if (status === 'in_progress' || status === 'in-progress') status = 'inprogress';
        if (!cols[status]) status = 'todo';

        counts[status] = (counts[status] || 0) + 1;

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
            low: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
            medium: 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400',
            high: 'bg-orange-100 text-orange-600 dark:bg-orange-900/40 dark:text-orange-400',
            urgent: 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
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
                <span class="flex items-center gap-1"><i data-lucide="calendar" class="w-3.5 h-3.5"></i> ${task.deadline || 'Sana yo\'q'}</span>
                <div class="flex items-center gap-2">
                    <button class="openSubtaskBtn hover:text-brand-500 flex items-center gap-1" data-id="${task.id}">
                        <i data-lucide="check-square" class="w-3.5 h-3.5"></i> ${completedSubtasks}/${subtasksCount}
                    </button>
                    <button class="editTaskBtn hover:text-blue-500" data-id="${task.id}"><i data-lucide="edit-3" class="w-3.5 h-3.5"></i></button>
                    <button class="deleteTaskBtn hover:text-red-500" data-id="${task.id}"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </div>
            </div>
        `;

        if (cols[status]) cols[status].appendChild(card);
    });

    if (document.getElementById('count-todo')) document.getElementById('count-todo').textContent = counts.todo || 0;
    if (document.getElementById('count-inprogress')) document.getElementById('count-inprogress').textContent = counts.inprogress || 0;
    if (document.getElementById('count-done')) document.getElementById('count-done').textContent = counts.done || 0;

    if (window.lucide) lucide.createIcons();
    attachCardActionEvents();
}

// Drag & Drop zones setup
document.querySelectorAll('.kanban-dropzone').forEach(zone => {
    zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('bg-brand-50/50', 'dark:bg-brand-900/20');
    });

    zone.addEventListener('dragleave', () => {
        zone.classList.remove('bg-brand-50/50', 'dark:bg-brand-900/20');
    });

    zone.addEventListener('drop', async (e) => {
        e.preventDefault();
        zone.classList.remove('bg-brand-50/50', 'dark:bg-brand-900/20');
        const taskId = e.dataTransfer.getData('text/plain');
        const newStatus = zone.dataset.status;

        const task = tasks.find(t => t.id == taskId);
        if (task && task.status !== newStatus) {
            task.status = newStatus;
            renderKanban();
            renderListView();
            renderAnalytics();

            await fetch(`${API_URL}/tasks/${taskId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus })
            });
        }
    });
});

// --- RENDER LIST VIEW ---
function renderListView() {
    const tbody = document.getElementById('listViewTable');
    if (!tbody) return;
    tbody.innerHTML = '';

    tasks.forEach(task => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-gray-50 dark:hover:bg-darkbg/50';
        tr.innerHTML = `
            <td class="p-4 font-medium">${task.title || ''}</td>
            <td class="p-4"><span class="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-darkborder">${task.status || 'todo'}</span></td>
            <td class="p-4 text-xs font-semibold uppercase">${task.priority || 'medium'}</td>
            <td class="p-4 text-xs">${task.category || 'General'}</td>
            <td class="p-4 text-xs">${task.deadline || '-'}</td>
            <td class="p-4 text-right">
                <button class="deleteTaskBtn text-red-500 hover:text-red-700" data-id="${task.id}"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    if (window.lucide) lucide.createIcons();
}

// --- TASK ACTIONS (CREATE / EDIT / DELETE) ---
function attachCardActionEvents() {
    document.querySelectorAll('.deleteTaskBtn').forEach(btn => {
        btn.onclick = async () => {
            const id = btn.dataset.id;
            if (confirm('Vazifani o\'chirmoqchimisiz?')) {
                tasks = tasks.filter(t => t.id != id);
                renderKanban();
                renderListView();
                renderAnalytics();
                await fetch(`${API_URL}/tasks/${id}`, { method: 'DELETE' });
            }
        };
    });

    document.querySelectorAll('.editTaskBtn').forEach(btn => {
        btn.onclick = () => {
            const id = btn.dataset.id;
            const task = tasks.find(t => t.id == id);
            if (task) {
                document.getElementById('taskIdInput').value = task.id;
                document.getElementById('taskTitleInput').value = task.title || '';
                document.getElementById('taskDescInput').value = task.description || '';
                document.getElementById('taskPriorityInput').value = task.priority || 'medium';
                document.getElementById('taskCategoryInput').value = task.category || 'General';
                document.getElementById('taskDeadlineInput').value = task.deadline || '';
                document.getElementById('taskModalTitle').textContent = "Vazifani Tahrirlash";
                document.getElementById('taskModal').classList.remove('hidden');
            }
        };
    });

    document.querySelectorAll('.openSubtaskBtn').forEach(btn => {
        btn.onclick = () => openSubtasksModal(btn.dataset.id);
    });
}

const openAddTaskBtn = document.getElementById('openAddTaskModalBtn');
if (openAddTaskBtn) {
    openAddTaskBtn.addEventListener('click', () => {
        document.getElementById('taskForm').reset();
        document.getElementById('taskIdInput').value = '';
        document.getElementById('taskModalTitle').textContent = "Yangi Vazifa Yaratish";
        document.getElementById('taskModal').classList.remove('hidden');
    });
}

// Save Task Submit
// Save Task Submit (TUZATILGAN QISM)
const taskForm = document.getElementById('taskForm');
if (taskForm) {
    taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!currentUser || !currentUser.id) {
            alert("Siz tizimga kirmagansiz!");
            return;
        }

        const id = document.getElementById('taskIdInput').value;
        
        // Backend 'userId' va 'user_id' ikkalasini ham qabul qilishi uchun xavfsiz obyekt
        const taskData = {
            userId: currentUser.id,
            user_id: currentUser.id, 
            title: document.getElementById('taskTitleInput').value,
            description: document.getElementById('taskDescInput').value,
            priority: document.getElementById('taskPriorityInput').value,
            category: document.getElementById('taskCategoryInput').value,
            deadline: document.getElementById('taskDeadlineInput').value
        };

        try {
            let res;
            if (id) {
                // Tahrirlash (PUT)
                res = await fetch(`${API_URL}/tasks/${id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(taskData)
                });
            } else {
                // Yangi yaratish (POST)
                res = await fetch(`${API_URL}/tasks`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(taskData)
                });
            }

            const result = await res.json();

            // Agar server xatolik qaytarsa
            if (!res.ok || result.success === false) {
                alert("Xatolik yuz berdi: " + (result.message || "Server vazifani saqlay olmadi."));
                return;
            }

            // Muvaffaqiyatli saqlangach:
            document.getElementById('taskModal').classList.add('hidden');
            document.getElementById('taskForm').reset();
            
            // Vazifalarni serverdan qayta yuklaymiz
            await loadTasks();

        } catch (error) {
            console.error("Vazifa saqlashda xatolik:", error);
            alert("Server bilan bog'lanishda xatolik yuz berdi!");
        }
    });
}

// AI Split Task Button
const aiSplitBtn = document.getElementById('aiSplitBtn');
if (aiSplitBtn) {
    aiSplitBtn.addEventListener('click', async () => {
        const title = document.getElementById('taskTitleInput').value;
        if (!title) return alert('Avval vazifa sarlavhasini kiriting!');

        aiSplitBtn.textContent = "AI Ishlamoqda...";
        
        try {
            const res = await fetch(`${API_URL}/ai/split-task`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title })
            });
            const data = await res.json();
            if (data.success) {
                alert("AI tavsiya qilgan subtasklar:\n\n" + data.subtasks.join("\n"));
            }
        } catch (err) {
            alert("AI bilan bog'lanishda xatolik!");
        } finally {
            aiSplitBtn.innerHTML = `<i data-lucide="sparkles" class="w-3.5 h-3.5"></i> AI Bo'lish`;
            if (window.lucide) lucide.createIcons();
        }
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
    if (!container) return;
    container.innerHTML = '';
    
    (task.subtasks || []).forEach(sub => {
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between p-2 rounded bg-gray-50 dark:bg-darkbg text-sm';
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
            const subId = chk.dataset.id;
            const isCompleted = chk.checked ? 1 : 0;
            const sub = task.subtasks.find(s => s.id == subId);
            if (sub) sub.is_completed = isCompleted;

            renderKanban();
            await fetch(`${API_URL}/subtasks/${subId}/toggle`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_completed: isCompleted })
            });
        };
    });
}

const addSubtaskForm = document.getElementById('addSubtaskForm');
if (addSubtaskForm) {
    addSubtaskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('newSubtaskInput');
        const title = input.value;
        if (!title || !currentTaskId) return;

        const res = await fetch(`${API_URL}/subtasks`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ taskId: currentTaskId, title })
        });
        const data = await res.json();

        const task = tasks.find(t => t.id == currentTaskId);
        if (task) {
            if (!task.subtasks) task.subtasks = [];
            task.subtasks.push({ id: data.id, title, is_completed: 0 });
            renderSubtasksList(task);
            renderKanban();
        }
        input.value = '';
    });
}

// Modal close triggers
document.querySelectorAll('.closeModalBtn').forEach(btn => {
    btn.onclick = () => document.getElementById('taskModal')?.classList.add('hidden');
});
document.querySelectorAll('.closeSubtaskModalBtn').forEach(btn => {
    btn.onclick = () => document.getElementById('subtaskModal')?.classList.add('hidden');
});

// --- NAVIGATION & TABS ---
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('bg-brand-50', 'dark:bg-brand-900/30', 'text-brand-600', 'dark:text-brand-500'));
        btn.classList.add('bg-brand-50', 'dark:bg-brand-900/30', 'text-brand-600', 'dark:text-brand-500');

        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-view').forEach(view => view.classList.add('hidden'));
        const targetView = document.getElementById(`view-${tab}`);
        if (targetView) targetView.classList.remove('hidden');
        
        const pageTitle = document.getElementById('pageTitle');
        if (pageTitle) pageTitle.textContent = btn.innerText.trim();
    });
});

// Dark Mode Toggle
const themeToggleBtn = document.getElementById('themeToggleBtn');
if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
        document.documentElement.classList.toggle('dark');
    });
}

// --- POMODORO TIMER LOGIC ---
const startTimerBtn = document.getElementById('startTimerBtn');
if (startTimerBtn) {
    startTimerBtn.addEventListener('click', () => {
        if (isTimerRunning) {
            clearInterval(timerInterval);
            startTimerBtn.textContent = "Davom ettirish";
            isTimerRunning = false;
        } else {
            isTimerRunning = true;
            startTimerBtn.textContent = "Tanaffus qilaylik";
            timerInterval = setInterval(() => {
                timeLeft--;
                updateTimerDisplay();
                if (timeLeft <= 0) {
                    clearInterval(timerInterval);
                    alert("Vaqt tugadi! Tanaffus qiling.");
                    timeLeft = 25 * 60;
                    updateTimerDisplay();
                }
            }, 1000);
        }
    });
}

const resetTimerBtn = document.getElementById('resetTimerBtn');
if (resetTimerBtn) {
    resetTimerBtn.addEventListener('click', () => {
        clearInterval(timerInterval);
        isTimerRunning = false;
        timeLeft = 25 * 60;
        updateTimerDisplay();
        if (startTimerBtn) startTimerBtn.textContent = "Boshlash";
    });
}

function updateTimerDisplay() {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;
    const display = document.getElementById('timerDisplay');
    if (display) {
        display.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
}

// --- ANALYTICS CHART.JS ---
function renderAnalytics() {
    const canvas = document.getElementById('statusChart');
    if (!canvas || !window.Chart) return;
    const ctx = canvas.getContext('2d');
    
    const counts = { todo: 0, inprogress: 0, done: 0 };
    tasks.forEach(t => {
        let st = (t.status || 'todo').toLowerCase();
        if (st === 'in_progress' || st === 'in-progress') st = 'inprogress';
        if (counts[st] !== undefined) counts[st]++;
        else counts.todo++;
    });

    if (statusChart) statusChart.destroy();

    statusChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['To Do', 'In Progress', 'Done'],
            datasets: [{
                data: [counts.todo, counts.inprogress, counts.done],
                backgroundColor: ['#f59e0b', '#3b82f6', '#10b981']
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
}
