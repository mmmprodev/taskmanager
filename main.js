// --- 1. STATE MANAGEMENT ---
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

// --- 2. HEADERS (API KEY BILAN) ---
function getHeaders() {
    return {
        'Content-Type': 'application/json',
        'x-api-key': API_KEY
    };
}

// --- 3. INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    checkAuth();
    setupEventListeners();
});

function setupEventListeners() {
    // Qidiruv tizimi
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderKanban();
            renderListView();
        });
    }

    // Tablar (Navigatsiya)
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            switchTab(tab);
            
            // Aktiv tugma dizayni
            document.querySelectorAll('.nav-btn').forEach(b => {
                b.classList.remove('bg-brand-50', 'dark:bg-brand-900/30', 'text-brand-600', 'dark:text-brand-500');
                b.classList.add('text-gray-600', 'dark:text-gray-300');
            });
            btn.classList.add('bg-brand-50', 'dark:bg-brand-900/30', 'text-brand-600', 'dark:text-brand-500');
            btn.classList.remove('text-gray-600', 'dark:text-gray-300');
            
            document.getElementById('pageTitle').textContent = btn.innerText.trim();
        });
    });

    // Dark Mode
    const themeBtn = document.getElementById('themeToggleBtn');
    if (themeBtn) {
        themeBtn.onclick = () => {
            document.documentElement.classList.toggle('dark');
        };
    }
}

function switchTab(tabId) {
    document.querySelectorAll('.tab-view').forEach(view => view.classList.add('hidden'));
    const target = document.getElementById(`view-${tabId}`);
    if (target) target.classList.remove('hidden');
    
    if (tabId === 'analytics') renderAnalytics();
}

// --- 4. AUTH LOGIC ---
function checkAuth() {
    const authContainer = document.getElementById('authContainer');
    const appContainer = document.getElementById('appContainer');

    if (currentUser && currentUser.id) {
        authContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');
        
        document.getElementById('userName').textContent = currentUser.fullname || 'Foydalanuvchi';
        document.getElementById('userEmail').textContent = currentUser.email || '';
        document.getElementById('userAvatar').textContent = (currentUser.fullname || 'U')[0].toUpperCase();
        
        loadTasks();
    } else {
        authContainer.classList.remove('hidden');
        appContainer.classList.add('hidden');
    }
}

let isRegistering = false;
const toggleAuthBtn = document.getElementById('toggleAuthBtn');
if (toggleAuthBtn) {
    toggleAuthBtn.addEventListener('click', () => {
        isRegistering = !isRegistering;
        document.getElementById('fullnameField').classList.toggle('hidden', !isRegistering);
        document.getElementById('authSubtitle').textContent = isRegistering ? "Yangi hisob yaratish" : "Tizimga kirish";
        document.getElementById('authSubmitBtn').textContent = isRegistering ? "Ro'yxatdan o'tish" : "Kirish";
        toggleAuthBtn.textContent = isRegistering ? "Hisobingiz bormi? Kirish" : "Hisobingiz yo'qmi? Ro'yxatdan o'ting";
    });
}

document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('emailInput').value;
    const password = document.getElementById('passwordInput').value;
    const fullname = document.getElementById('fullnameInput').value;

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
            alert(data.message);
        }
    } catch (err) {
        alert('Ulanishda xatolik!');
    }
});

document.getElementById('logoutBtn').onclick = () => {
    localStorage.removeItem('user');
    currentUser = null;
    checkAuth();
};

// --- 5. TASKS API LOGIC ---
async function loadTasks() {
    if (!currentUser) return;
    try {
        const res = await fetch(`${API_URL}/tasks/${currentUser.id}`, { headers: getHeaders() });
        const data = await res.json();
        tasks = Array.isArray(data) ? data : [];
        renderKanban();
        renderListView();
    } catch (err) {
        console.error("Vazifalarni yuklashda xato:", err);
    }
}

// --- 6. RENDER KANBAN ---
function renderKanban() {
    const search = document.getElementById('searchInput').value.toLowerCase();
    const filtered = tasks.filter(t => (t.title || '').toLowerCase().includes(search));

    const cols = {
        todo: document.getElementById('col-todo'),
        inprogress: document.getElementById('col-inprogress'),
        done: document.getElementById('col-done')
    };

    Object.values(cols).forEach(c => c.innerHTML = '');
    const counts = { todo: 0, inprogress: 0, done: 0 };

    filtered.forEach(task => {
        let status = (task.status || 'todo').toLowerCase();
        if (status.includes('progress')) status = 'inprogress';
        if (!cols[status]) status = 'todo';
        counts[status]++;

        const card = document.createElement('div');
        card.className = 'bg-white dark:bg-darkcard p-4 rounded-xl border border-gray-200 dark:border-darkborder shadow-sm cursor-grab hover:shadow-md transition';
        card.draggable = true;
        card.dataset.id = task.id;

        const priorityColors = {
            low: 'bg-gray-100 text-gray-600',
            medium: 'bg-blue-100 text-blue-600',
            high: 'bg-orange-100 text-orange-600',
            urgent: 'bg-red-100 text-red-600'
        };

        const completed = task.subtasks ? task.subtasks.filter(s => s.is_completed).length : 0;
        const total = task.subtasks ? task.subtasks.length : 0;

        card.innerHTML = `
            <div class="flex justify-between mb-2">
                <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${priorityColors[task.priority] || priorityColors.medium}">${task.priority}</span>
                <span class="text-[10px] text-gray-400">${task.category || 'General'}</span>
            </div>
            <h4 class="font-bold text-sm mb-1">${task.title}</h4>
            <p class="text-xs text-gray-500 line-clamp-2 mb-3">${task.description || ''}</p>
            <div class="flex items-center justify-between text-[10px] text-gray-400 pt-2 border-t border-gray-100 dark:border-darkborder">
                <span class="flex items-center gap-1"><i data-lucide="calendar" class="w-3 h-3"></i> ${task.deadline || '-'}</span>
                <div class="flex items-center gap-2">
                    <button class="openSubtaskBtn hover:text-brand-500" data-id="${task.id}">${completed}/${total}</button>
                    <button class="editTaskBtn hover:text-blue-500" data-id="${task.id}"><i data-lucide="edit-3" class="w-3 h-3"></i></button>
                    <button class="deleteTaskBtn hover:text-red-500" data-id="${task.id}"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
                </div>
            </div>
        `;

        card.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', task.id));
        cols[status].appendChild(card);
    });

    document.getElementById('count-todo').textContent = counts.todo;
    document.getElementById('count-inprogress').textContent = counts.inprogress;
    document.getElementById('count-done').textContent = counts.done;
    
    if (window.lucide) lucide.createIcons();
    attachCardEvents();
}

// Drag & Drop
document.querySelectorAll('.kanban-dropzone').forEach(zone => {
    zone.addEventListener('dragover', (e) => e.preventDefault());
    zone.addEventListener('drop', async (e) => {
        e.preventDefault();
        const id = e.dataTransfer.getData('text/plain');
        const newStatus = zone.dataset.status;
        const task = tasks.find(t => t.id == id);
        if (task && task.status !== newStatus) {
            task.status = newStatus;
            renderKanban();
            await fetch(`${API_URL}/tasks/${id}`, {
                method: 'PUT',
                headers: getHeaders(),
                body: JSON.stringify({ status: newStatus })
            });
        }
    });
});

// --- 7. TASK ACTIONS (ADD/EDIT/DELETE) ---
function attachCardEvents() {
    document.querySelectorAll('.deleteTaskBtn').forEach(btn => {
        btn.onclick = async () => {
            if (confirm('Vazifani o\'chirasizmi?')) {
                await fetch(`${API_URL}/tasks/${btn.dataset.id}`, { method: 'DELETE', headers: getHeaders() });
                loadTasks();
            }
        };
    });

    document.querySelectorAll('.editTaskBtn').forEach(btn => {
        btn.onclick = () => {
            const task = tasks.find(t => t.id == btn.dataset.id);
            if (!task) return;
            document.getElementById('taskIdInput').value = task.id;
            document.getElementById('taskTitleInput').value = task.title;
            document.getElementById('taskDescInput').value = task.description;
            document.getElementById('taskPriorityInput').value = task.priority;
            document.getElementById('taskCategoryInput').value = task.category;
            document.getElementById('taskDeadlineInput').value = task.deadline;
            document.getElementById('taskModalTitle').textContent = "Vazifani Tahrirlash";
            document.getElementById('taskModal').classList.remove('hidden');
        };
    });

    document.querySelectorAll('.openSubtaskBtn').forEach(btn => {
        btn.onclick = () => openSubtasksModal(btn.dataset.id);
    });
}

document.getElementById('openAddTaskModalBtn').onclick = () => {
    document.getElementById('taskForm').reset();
    document.getElementById('taskIdInput').value = '';
    document.getElementById('taskModalTitle').textContent = "Yangi Vazifa";
    document.getElementById('taskModal').classList.remove('hidden');
};

document.getElementById('taskForm').addEventListener('submit', async (e) => {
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

    const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify(taskData)
    });

    if (res.ok) {
        document.getElementById('taskModal').classList.add('hidden');
        loadTasks();
    }
});

// AI Split Funksiyasi
document.getElementById('aiSplitBtn').onclick = async () => {
    const title = document.getElementById('taskTitleInput').value;
    if (!title) return alert("Avval sarlavha yozing");
    
    const btn = document.getElementById('aiSplitBtn');
    btn.innerHTML = "O'ylanmoqda...";
    
    try {
        const res = await fetch(`${API_URL}/ai/split-task`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({ title })
        });
        const data = await res.json();
        if (data.success) {
            alert("AI Tavsiyasi:\n\n" + data.subtasks.join("\n"));
        }
    } catch (e) {
        alert("AI bilan bog'lanib bo'lmadi");
    } finally {
        btn.innerHTML = `<i data-lucide="sparkles" class="w-3.5 h-3.5"></i> AI Bo'lish`;
        lucide.createIcons();
    }
};

// --- 8. SUBTASKS LOGIC ---
function openSubtasksModal(taskId) {
    currentTaskId = taskId;
    const task = tasks.find(t => t.id == taskId);
    document.getElementById('subtaskModalTitle').textContent = task.title;
    renderSubtasksList(task);
    document.getElementById('subtaskModal').classList.remove('hidden');
}

function renderSubtasksList(task) {
    const list = document.getElementById('subtaskList');
    list.innerHTML = '';
    (task.subtasks || []).forEach(sub => {
        const item = document.createElement('div');
        item.className = "flex items-center justify-between bg-gray-50 dark:bg-darkbg p-2 rounded mb-1";
        item.innerHTML = `
            <label class="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" ${sub.is_completed ? 'checked' : ''} class="subCheck" data-id="${sub.id}">
                <span class="${sub.is_completed ? 'line-through text-gray-400' : ''}">${sub.title}</span>
            </label>
        `;
        list.appendChild(item);
    });

    document.querySelectorAll('.subCheck').forEach(ch => {
        ch.onchange = async () => {
            await fetch(`${API_URL}/subtasks/${ch.dataset.id}/toggle`, {
                method: 'PUT',
                headers: getHeaders(),
                body: JSON.stringify({ is_completed: ch.checked ? 1 : 0 })
            });
            loadTasks();
        };
    });
}

document.getElementById('addSubtaskForm').onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById('newSubtaskInput');
    await fetch(`${API_URL}/subtasks`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ task_id: currentTaskId, title: input.value })
    });
    input.value = '';
    loadTasks();
    // Modalni yangilash uchun biroz kutamiz
    setTimeout(() => {
        const task = tasks.find(t => t.id == currentTaskId);
        renderSubtasksList(task);
    }, 300);
};

// --- 9. POMODORO TIMER ---
const timerDisplay = document.getElementById('timerDisplay');
const startBtn = document.getElementById('startTimerBtn');

startBtn.onclick = () => {
    if (isTimerRunning) {
        clearInterval(timerInterval);
        startBtn.textContent = "Davom etish";
        isTimerRunning = false;
    } else {
        isTimerRunning = true;
        startBtn.textContent = "To'xtatish";
        timerInterval = setInterval(() => {
            timeLeft--;
            const m = Math.floor(timeLeft / 60);
            const s = timeLeft % 60;
            timerDisplay.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
            if (timeLeft <= 0) {
                clearInterval(timerInterval);
                alert("Vaqt tugadi!");
                resetTimer();
            }
        }, 1000);
    }
};

document.getElementById('resetTimerBtn').onclick = resetTimer;

function resetTimer() {
    clearInterval(timerInterval);
    timeLeft = 25 * 60;
    timerDisplay.textContent = "25:00";
    startBtn.textContent = "Boshlash";
    isTimerRunning = false;
}

// --- 10. LIST VIEW & ANALYTICS ---
function renderListView() {
    const tbody = document.getElementById('listViewTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    tasks.forEach(task => {
        const tr = document.createElement('tr');
        tr.className = "border-b dark:border-darkborder hover:bg-gray-50 dark:hover:bg-darkcard/30";
        tr.innerHTML = `
            <td class="p-4 font-medium">${task.title}</td>
            <td class="p-4 text-xs">${task.status}</td>
            <td class="p-4 text-xs">${task.priority}</td>
            <td class="p-4 text-xs">${task.category}</td>
            <td class="p-4 text-xs">${task.deadline || '-'}</td>
            <td class="p-4 text-right">
                 <button onclick="deleteTaskDirect(${task.id})" class="text-red-500"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    lucide.createIcons();
}

async function deleteTaskDirect(id) {
    if (confirm('O\'chirilsinmi?')) {
        await fetch(`${API_URL}/tasks/${id}`, { method: 'DELETE', headers: getHeaders() });
        loadTasks();
    }
}

function renderAnalytics() {
    const ctx = document.getElementById('statusChart').getContext('2d');
    const counts = { todo: 0, inprogress: 0, done: 0 };
    tasks.forEach(t => {
        let s = (t.status || 'todo').toLowerCase();
        if (s.includes('progress')) s = 'inprogress';
        if (counts[s] !== undefined) counts[s]++;
    });

    if (statusChart) statusChart.destroy();
    statusChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Kutilmoqda', 'Bajarilmoqda', 'Bajarildi'],
            datasets: [{
                data: [counts.todo, counts.inprogress, counts.done],
                backgroundColor: ['#f59e0b', '#3b82f6', '#10b981']
            }]
        },
        options: { plugins: { legend: { position: 'bottom' } } }
    });
}

// Modal yopish tugmalari
document.querySelectorAll('.closeModalBtn').forEach(b => b.onclick = () => document.getElementById('taskModal').classList.add('hidden'));
document.querySelectorAll('.closeSubtaskModalBtn').forEach(b => b.onclick = () => document.getElementById('subtaskModal').classList.add('hidden'));
