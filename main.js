// --- STATE MANAGEMENT ---
const API_URL = 'https://task0manager.pythonanywhere.com/api';
// Siz bergan API KEY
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
// Har bir so'rovda API keyni yuborish uchun funksiya
function getHeaders() {
    return {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY, // Serveringiz ushbu sarlavhani tekshirishi kerak
        'Authorization': `Bearer ${API_KEY}` // Alternativ sifatida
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
                headers: getHeaders(),
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (data.success) {
                currentUser = data.user;
                localStorage.setItem('user', JSON.stringify(currentUser));
                checkAuth();
            } else {
                alert(data.message || 'Xatolik yuz berdi.');
            }
        } catch (err) {
            alert('Server bilan bog‘lanishda xatolik!');
        }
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
    const search = searchInput ? searchInput.value.toLowerCase() : '';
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

    document.getElementById('count-todo').textContent = counts.todo;
    document.getElementById('count-inprogress').textContent = counts.inprogress;
    document.getElementById('count-done').textContent = counts.done;

    if (window.lucide) lucide.createIcons();
    attachCardActionEvents();
}

// Drag & Drop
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

// Save/Edit Task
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

        try {
            const method = id ? 'PUT' : 'POST';
            const url = id ? `${API_URL}/tasks/${id}` : `${API_URL}/tasks`;
            
            const res = await fetch(url, {
                method: method,
                headers: getHeaders(),
                body: JSON.stringify(taskData)
            });

            if (res.ok) {
                document.getElementById('taskModal').classList.add('hidden');
                loadTasks();
            }
        } catch (error) {
            alert("Xatolik yuz berdi!");
        }
    });
}

// AI Split Task (Sizning API keyingizdan foydalanadi)
if (aiSplitBtn) {
    aiSplitBtn.addEventListener('click', async () => {
        const title = document.getElementById('taskTitleInput').value;
        if (!title) return alert('Avval vazifa sarlavhasini kiriting!');

        aiSplitBtn.textContent = "AI tahlil qilmoqda...";
        
        try {
            const res = await fetch(`${API_URL}/ai/split-task`, {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify({ 
                    title: title,
                    api_key: API_KEY // Ba'zi backendlar kalitni bodyda ham kutishi mumkin
                })
            });
            const data = await res.json();
            if (data.success) {
                alert("AI tavsiyasi:\n" + data.subtasks.join("\n"));
            }
        } catch (err) {
            alert("AI xizmati vaqtincha ishlamayapti.");
        } finally {
            aiSplitBtn.innerHTML = `<i data-lucide="sparkles" class="w-3.5 h-3.5"></i> AI Bo'lish`;
            if (window.lucide) lucide.createIcons();
        }
    });
}

// Delete Task
async function deleteTask(id) {
    if (confirm('O\'chirilsinmi?')) {
        await fetch(`${API_URL}/tasks/${id}`, { 
            method: 'DELETE',
            headers: getHeaders() 
        });
        loadTasks();
    }
}

// Boshqa barcha funksiyalar (Pomodoro, Chart, Subtasks) o'z joyida qoladi...
