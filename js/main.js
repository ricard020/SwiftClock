
// Web Worker para mantener los intervalos activos en segundo plano
const workerCode = `
    let intervals = {};
    self.onmessage = function(e) {
        if (e.data.action === 'setInterval') {
            intervals[e.data.id] = setInterval(() => {
                self.postMessage({ id: e.data.id });
            }, e.data.delay);
        } else if (e.data.action === 'clearInterval') {
            clearInterval(intervals[e.data.id]);
            delete intervals[e.data.id];
        }
    };
`;
const workerBlob = new Blob([workerCode], { type: 'application/javascript' });
const workerUrl = URL.createObjectURL(workerBlob);
const intervalWorker = new Worker(workerUrl);

let workerIntervalIdCounter = 0;
const workerIntervalCallbacks = {};

intervalWorker.onmessage = function(e) {
    const callback = workerIntervalCallbacks[e.data.id];
    if (callback) callback();
};

function safeSetInterval(callback, delay) {
    const id = ++workerIntervalIdCounter;
    workerIntervalCallbacks[id] = callback;
    intervalWorker.postMessage({ action: 'setInterval', id, delay });
    return id;
}

function safeClearInterval(id) {
    intervalWorker.postMessage({ action: 'clearInterval', id });
    delete workerIntervalCallbacks[id];
}

const audio = document.getElementById('alarm-sound');

function switchTab(mode) {
    const views = ['view-timer', 'view-alarm', 'view-clock', 'view-calendar', 'view-stopwatch'];

    views.forEach(viewId => {
        const el = document.getElementById(viewId);
        if (!el) return;

        if (viewId === `view-${mode}`) {
            // Activate
            setTimeout(() => {
                el.classList.remove('view-hidden');
                el.classList.add('view-active');
                el.style.display = 'flex';
            }, 300);
        } else {
            // Hide
            if (el.classList.contains('view-active')) {
                el.classList.remove('view-active');
                el.classList.add('view-hidden');
                setTimeout(() => {
                    el.style.display = 'none';
                }, 300);
            } else {
                el.classList.add('view-hidden');
                el.style.display = 'none';
            }
        }
    });
}

function triggerModal(title, message) {
    const modal = document.getElementById('app-modal');
    const titleEl = document.getElementById('modal-title');
    const messageEl = document.getElementById('modal-message');

    if (titleEl) titleEl.textContent = title;
    if (messageEl) messageEl.textContent = message;

    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    if (audio) {
        audio.currentTime = 0;
        audio.play().catch(e => console.log("Audio play failed:", e));
    }
}

function dismissModalAndStopAudio() {
    const modal = document.getElementById('app-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
    if (audio) {
        audio.pause();
        audio.currentTime = 0;
    }
}

function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.classList.contains('dark');

    if (isDark) {
        html.classList.remove('dark');
        localStorage.setItem('theme', 'light');
    } else {
        html.classList.add('dark');
        localStorage.setItem('theme', 'dark');
    }

    updateThemeIcons(!isDark);
}

function updateThemeIcons(isDark) {
    const iconName = isDark ? 'light_mode' : 'dark_mode';
    const mobileIcon = document.getElementById('theme-icon-mobile');
    const desktopIcon = document.getElementById('theme-icon-desktop');

    if (mobileIcon) mobileIcon.textContent = iconName;
    if (desktopIcon) desktopIcon.textContent = iconName;
}

function openInfoModal() {
    const modal = document.getElementById('info-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeInfoModal() {
    const modal = document.getElementById('info-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function initUI() {
    // Initialize Theme
    const storedTheme = localStorage.getItem('theme');
    if (storedTheme === 'dark' || (!storedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        document.documentElement.classList.add('dark');
        updateThemeIcons(true);
    } else {
        document.documentElement.classList.remove('dark');
        updateThemeIcons(false);
    }

    // Event Listeners for generic UI elements
    // Tab switching is handled via change events on radio inputs in main.js

    // Modal Outside Click
    window.addEventListener('click', (event) => {
        const infoModal = document.getElementById('info-modal');
        const appModal = document.getElementById('app-modal');

        if (event.target === infoModal) {
            closeInfoModal();
        }
        if (event.target === appModal) {
            // For app modal we might want to trigger dismiss logic
            dismissModalAndStopAudio();
            // Dispatch event so Timer/Alarm can reset if needed
            document.dispatchEvent(new CustomEvent('modal-dismissed'));
        }
    });

    // Keys
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeInfoModal();
            dismissModalAndStopAudio();
            document.dispatchEvent(new CustomEvent('modal-dismissed'));
        }
    });

    // Explicit Close Buttons
    document.getElementById('info-modal-close-btn')?.addEventListener('click', closeInfoModal);
    document.getElementById('modal-close-icon-btn')?.addEventListener('click', dismissModalAndStopAudio);
    document.getElementById('modal-dismiss-btn')?.addEventListener('click', () => {
        dismissModalAndStopAudio();
        document.dispatchEvent(new CustomEvent('modal-dismissed'));
    });
}



let timerInterval = null;
let isTimerPaused = false;
let currentTimerEndTime = 0;
let remainingTimeWhenPaused = 0;
let originalTotalSeconds = 0;
let timerState = { h: 0, m: 30 };

function initTimer() {
    renderTimerInputs();
    setupTimerListeners();

    // Listen for modal dismiss to reset timer if it was running
    document.addEventListener('modal-dismissed', () => {
        const runningView = document.getElementById('timer-running');
        if (runningView && !runningView.classList.contains('hidden')) {
            resetTimer();
        }
    });
}

function setupTimerListeners() {
    // Inputs (Buttons)
    document.getElementById('timer-h-up')?.addEventListener('click', () => adjustTimer('h', 1));
    document.getElementById('timer-h-down')?.addEventListener('click', () => adjustTimer('h', -1));
    document.getElementById('timer-m-up')?.addEventListener('click', () => adjustTimer('m', 1));
    document.getElementById('timer-m-down')?.addEventListener('click', () => adjustTimer('m', -1));

    // Controls
    document.getElementById('timer-start-btn')?.addEventListener('click', startTimer);
    document.getElementById('timer-restart-btn')?.addEventListener('click', startTimer); // Restart is same as start from scratch usually, or re-use old values
    document.getElementById('timer-pause-btn')?.addEventListener('click', toggleTimerPause);
    document.getElementById('timer-cancel-btn')?.addEventListener('click', resetTimer);
}

function adjustTimer(unit, change) {
    if (unit === 'h') {
        let newH = timerState.h + change;
        if (newH < 0) newH = 99;
        if (newH > 99) newH = 0;
        timerState.h = newH;
    } else {
        let newM = timerState.m + change;
        if (newM < 0) newM = 59;
        if (newM > 59) newM = 0;
        timerState.m = newM;
    }
    renderTimerInputs();
}

function renderTimerInputs() {
    const timerH = document.getElementById('timer-h');
    const timerM = document.getElementById('timer-m');
    if (timerH) timerH.value = timerState.h.toString().padStart(2, '0');
    if (timerM) timerM.value = timerState.m.toString().padStart(2, '0');
}

function startTimer() {
    const hours = timerState.h;
    const minutes = timerState.m;
    let totalSeconds = (hours * 3600) + (minutes * 60);
    const labelInput = document.getElementById('timer-label-input');
    const label = labelInput ? labelInput.value : "Temporizador";

    if (totalSeconds <= 0) return;

    // Desbloquear audio en navegadores estrictos
    if (audio) {
        audio.play().then(() => {
            audio.pause();
            audio.currentTime = 0;
        }).catch(() => {});
    }

    originalTotalSeconds = totalSeconds;
    currentTimerEndTime = Date.now() + (totalSeconds * 1000);
    isTimerPaused = false;

    // UI Updates
    const pauseIcon = document.querySelector('#timer-pause-btn span');
    if (pauseIcon) pauseIcon.textContent = 'pause';

    document.getElementById('timer-setup').classList.add('hidden');
    const runningView = document.getElementById('timer-running');
    runningView.classList.remove('hidden');
    runningView.classList.add('flex');

    // Label Display
    const labelDisplayContainer = document.getElementById('timer-label-display-container');
    const labelDisplay = document.getElementById('timer-label-display');

    if (labelInput && labelInput.value) {
        if (labelDisplay) labelDisplay.textContent = label;
        if (labelDisplayContainer) {
            labelDisplayContainer.classList.remove('hidden');
            labelDisplayContainer.classList.add('flex');
        }
    } else {
        if (labelDisplayContainer) {
            labelDisplayContainer.classList.add('hidden');
            labelDisplayContainer.classList.remove('flex');
        }
    }

    updateTimerDisplay(totalSeconds, originalTotalSeconds);

    if (timerInterval) safeClearInterval(timerInterval);
    runTimerInterval();
}

function runTimerInterval() {
    timerInterval = safeSetInterval(() => {
        if (isTimerPaused) return;

        const now = Date.now();
        const secondsLeft = Math.ceil((currentTimerEndTime - now) / 1000);

        if (secondsLeft <= 0) {
            updateTimerDisplay(0, originalTotalSeconds);
            safeClearInterval(timerInterval);

            const labelInput = document.getElementById('timer-label-input');
            const label = labelInput ? (labelInput.value || "Temporizador") : "Temporizador";

            // Format duration string for message
            const h = timerState.h;
            const m = timerState.m;
            let durationStr = "";
            if (h > 0) durationStr += `${h}h `;
            durationStr += `${m}m`;

            triggerModal(label, `Tu temporizador de ${durationStr} ha terminado.`);
        } else {
            updateTimerDisplay(secondsLeft, originalTotalSeconds);
        }
    }, 200);
}

function toggleTimerPause() {
    const pauseIcon = document.querySelector('#timer-pause-btn span');

    if (isTimerPaused) {
        // Resume
        isTimerPaused = false;
        currentTimerEndTime = Date.now() + (remainingTimeWhenPaused * 1000);
        if (pauseIcon) pauseIcon.textContent = 'pause';
    } else {
        // Pause
        isTimerPaused = true;
        const now = Date.now();
        remainingTimeWhenPaused = Math.ceil((currentTimerEndTime - now) / 1000);
        if (pauseIcon) pauseIcon.textContent = 'play_arrow';
    }
}

function updateTimerDisplay(secondsLeft, totalSeconds) {
    const h = Math.floor(secondsLeft / 3600);
    const m = Math.floor((secondsLeft % 3600) / 60);
    const s = secondsLeft % 60;

    let displayString = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    if (h > 0) {
        displayString = `${h}:${displayString}`;
    }

    const displayEl = document.getElementById('timer-display');
    if (displayEl) displayEl.textContent = displayString;

    // Update Circle
    const circle = document.getElementById('timer-progress');
    if (circle) {
        const circumference = 283;
        const offset = circumference - (secondsLeft / totalSeconds) * circumference;
        circle.style.strokeDashoffset = offset;
    }
}

function resetTimer() {
    safeClearInterval(timerInterval);
    isTimerPaused = false;

    const runningView = document.getElementById('timer-running');
    if (runningView) {
        runningView.classList.add('hidden');
        runningView.classList.remove('flex');
    }

    const setupView = document.getElementById('timer-setup');
    if (setupView) setupView.classList.remove('hidden');
}



let alarmInterval = null;
let alarmTargetTime = null;
let alarmState = { h: 8, m: 0 };

function initAlarm() {
    renderAlarmInputs();
    setupAlarmListeners();
}

function setupAlarmListeners() {
    document.getElementById('alarm-h-up')?.addEventListener('click', () => adjustAlarm('h', 1));
    document.getElementById('alarm-h-down')?.addEventListener('click', () => adjustAlarm('h', -1));
    document.getElementById('alarm-m-up')?.addEventListener('click', () => adjustAlarm('m', 1));
    document.getElementById('alarm-m-down')?.addEventListener('click', () => adjustAlarm('m', -1));
    document.getElementById('alarm-ampm-up')?.addEventListener('click', toggleAlarmAmpm);
    document.getElementById('alarm-ampm-down')?.addEventListener('click', toggleAlarmAmpm);

    document.getElementById('alarm-set-btn')?.addEventListener('click', setAlarm);
    document.getElementById('alarm-cancel-btn')?.addEventListener('click', cancelAlarm);
}

function adjustAlarm(unit, change) {
    if (unit === 'h') {
        let newH = alarmState.h + change;
        if (newH < 0) newH = 23;
        if (newH > 23) newH = 0;
        alarmState.h = newH;
    } else {
        let newM = alarmState.m + change;
        if (newM < 0) newM = 59;
        if (newM > 59) newM = 0;
        alarmState.m = newM;
    }
    renderAlarmInputs();
}

function toggleAlarmAmpm() {
    if (alarmState.h < 12) {
        alarmState.h += 12;
    } else {
        alarmState.h -= 12;
    }
    renderAlarmInputs();
}

function renderAlarmInputs() {
    const alarmH = document.getElementById('alarm-h');
    const alarmM = document.getElementById('alarm-m');
    const alarmAmpm = document.getElementById('alarm-ampm');

    let h = alarmState.h;
    let ampm = h >= 12 ? 'PM' : 'AM';
    let h12 = h % 12;
    if (h12 === 0) h12 = 12;

    if (alarmH) alarmH.value = h12.toString().padStart(2, '0');
    if (alarmM) alarmM.value = alarmState.m.toString().padStart(2, '0');
    if (alarmAmpm) alarmAmpm.value = ampm;
}

function setAlarm() {
    const labelInput = document.getElementById('alarm-label-input');
    const label = labelInput ? (labelInput.value || "Alarma") : "Alarma";

    const targetH = alarmState.h.toString().padStart(2, '0');
    const targetM = alarmState.m.toString().padStart(2, '0');

    alarmTargetTime = `${targetH}:${targetM}`;

    // Desbloquear audio en navegadores estrictos
    if (audio) {
        audio.play().then(() => {
            audio.pause();
            audio.currentTime = 0;
        }).catch(() => {});
    }

    // Show Active State
    document.getElementById('alarm-setup').classList.add('hidden');
    const activeView = document.getElementById('alarm-active-view');
    activeView.classList.remove('hidden');
    activeView.classList.add('flex');

    // Display
    const hourInt = parseInt(targetH);
    const ampm = hourInt >= 12 ? 'PM' : 'AM';
    const displayHour = hourInt % 12 || 12;

    const targetDisplay = document.getElementById('alarm-target-display');
    if (targetDisplay) {
        targetDisplay.innerHTML = `${displayHour}:${targetM} <span class="text-2xl text-slate-400 dark:text-white/50">${ampm}</span>`;
    }

    const labelDisplay = document.getElementById('alarm-label-display');
    if (labelDisplay) labelDisplay.textContent = label;

    // Monitor
    if (alarmInterval) safeClearInterval(alarmInterval);
    alarmInterval = safeSetInterval(() => {
        const now = new Date();
        const currentH = now.getHours().toString().padStart(2, '0');
        const currentM = now.getMinutes().toString().padStart(2, '0');
        const currentTime = `${currentH}:${currentM}`;
        const currentS = now.getSeconds();

        if (currentTime === alarmTargetTime && currentS === 0) {
            triggerModal(label, `Son las ${displayHour}:${targetM} ${ampm}`);
            // cancelAlarm(); // Keep ringing until user stops?
            // The modal handling stops audio, so we can cancel alarm state logic.
            cancelAlarm();
        }
    }, 1000);
}

function cancelAlarm() {
    safeClearInterval(alarmInterval);
    alarmTargetTime = null;

    const activeView = document.getElementById('alarm-active-view');
    if (activeView) {
        activeView.classList.add('hidden');
        activeView.classList.remove('flex');
    }

    document.getElementById('alarm-setup').classList.remove('hidden');
}



function initClock() {
    updateWorldClocks();
    safeSetInterval(updateWorldClocks, 1000);
}

function updateWorldClocks() {
    const now = new Date();

    const optionsTime = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true };
    const optionsDate = { weekday: 'long', month: 'long', day: 'numeric' };

    // Helper to safe update
    const update = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };

    // Venezuela (UTC-4)
    try {
        const timeVE = new Intl.DateTimeFormat('en-US', { ...optionsTime, timeZone: 'America/Caracas' }).format(now);
        const dateVE = new Intl.DateTimeFormat('es-VE', { ...optionsDate, timeZone: 'America/Caracas' }).format(now);
        update('clock-ve', timeVE);
        update('date-ve', dateVE);
    } catch (e) {
        console.error("Error updating VE clock", e);
    }

    // USA (New York)
    try {
        const timeUS = new Intl.DateTimeFormat('en-US', { ...optionsTime, timeZone: 'America/New_York' }).format(now);
        const dateUS = new Intl.DateTimeFormat('en-US', { ...optionsDate, timeZone: 'America/New_York' }).format(now);
        update('clock-us', timeUS);
        update('date-us', dateUS);
    } catch (e) {
        console.error("Error updating US clock", e);
    }

    // Spain (Madrid)
    try {
        const timeES = new Intl.DateTimeFormat('en-US', { ...optionsTime, timeZone: 'Europe/Madrid' }).format(now);
        const dateES = new Intl.DateTimeFormat('es-ES', { ...optionsDate, timeZone: 'Europe/Madrid' }).format(now);
        update('clock-es', timeES);
        update('date-es', dateES);
    } catch (e) {
        console.error("Error updating ES clock", e);
    }
}



let currentCalendarDate = new Date();

function initCalendar() {
    renderCalendar();

    document.getElementById('calendar-prev')?.addEventListener('click', () => changeMonth(-1));
    document.getElementById('calendar-next')?.addEventListener('click', () => changeMonth(1));
}

function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    const header = document.getElementById('calendar-month-year');

    if (!grid || !header) return;

    grid.innerHTML = ''; // Clear existing

    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth(); // 0-indexed

    // Header text
    const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(currentCalendarDate);
    header.textContent = `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`;

    // Logic to determine days
    const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    // Previous month padding
    for (let i = 0; i < firstDayOfMonth; i++) {
        const cell = document.createElement('div');
        cell.className = 'h-16 w-full flex items-center justify-center text-slate-300 dark:text-white/10 rounded-xl text-lg transition-colors';
        cell.textContent = daysInPrevMonth - firstDayOfMonth + i + 1;
        grid.appendChild(cell);
    }

    // Current Month Days
    const today = new Date();
    const isCurrentMonth = today.getMonth() === month && today.getFullYear() === year;

    for (let day = 1; day <= daysInMonth; day++) {
        const cell = document.createElement('div');

        let classes = 'h-16 w-full flex items-center justify-center rounded-xl text-lg font-medium transition-colors cursor-default ';
        if (isCurrentMonth && day === today.getDate()) {
            classes += 'bg-purple-600 text-white font-bold shadow-lg shadow-purple-600/30 scale-105';
        } else {
            classes += 'text-slate-700 dark:text-white hover:bg-black/5 dark:hover:bg-white/10';
        }

        cell.className = classes;
        cell.textContent = day;
        grid.appendChild(cell);
    }

    // Remaining slots
    const totalCells = firstDayOfMonth + daysInMonth;
    const remaining = 7 - (totalCells % 7);
    if (remaining < 7) {
        for (let i = 1; i <= remaining; i++) {
            const cell = document.createElement('div');
            cell.className = 'h-16 w-full flex items-center justify-center text-slate-300 dark:text-white/10 rounded-xl text-lg transition-colors';
            cell.textContent = i;
            grid.appendChild(cell);
        }
    }
}

function changeMonth(delta) {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() + delta);
    renderCalendar();
}


// =========================================================
// Stopwatch Module
// =========================================================

let swInterval = null;
let swStartTime = 0;
let swElapsed = 0;
let swIsRunning = false;

function initStopwatch() {
    setupStopwatchListeners();
}

function setupStopwatchListeners() {
    document.getElementById('sw-start-btn')?.addEventListener('click', startStopwatch);
    document.getElementById('sw-pause-btn')?.addEventListener('click', pauseStopwatch);
    document.getElementById('sw-reset-btn')?.addEventListener('click', resetStopwatch);
}

function startStopwatch() {
    if (swIsRunning) return;

    swIsRunning = true;
    swStartTime = Date.now() - swElapsed;

    // Show running state
    document.getElementById('sw-idle-view')?.classList.add('hidden');
    document.getElementById('sw-running-view')?.classList.remove('hidden');
    document.getElementById('sw-running-view')?.classList.add('flex');

    updateStopwatchButtons('running');

    swInterval = safeSetInterval(() => {
        swElapsed = Date.now() - swStartTime;
        renderStopwatchDisplay(swElapsed);
    }, 30);
}

function pauseStopwatch() {
    if (!swIsRunning) {
        // Resume
        startStopwatch();
        return;
    }

    swIsRunning = false;
    safeClearInterval(swInterval);
    swElapsed = Date.now() - swStartTime;

    updateStopwatchButtons('paused');
}

function resetStopwatch() {
    swIsRunning = false;
    safeClearInterval(swInterval);
    swElapsed = 0;

    // Show idle state
    document.getElementById('sw-running-view')?.classList.add('hidden');
    document.getElementById('sw-running-view')?.classList.remove('flex');
    document.getElementById('sw-idle-view')?.classList.remove('hidden');

    // Reset display
    renderStopwatchDisplay(0);
    updateStopwatchButtons('idle');
}

function renderStopwatchDisplay(ms) {
    const centiseconds = Math.floor((ms % 1000) / 10);
    const totalSeconds = Math.floor(ms / 1000);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60) % 60;
    const hours = Math.floor(totalSeconds / 3600);

    const mainDisplay = document.getElementById('sw-display-main');
    const msDisplay = document.getElementById('sw-display-ms');

    if (mainDisplay) {
        if (hours > 0) {
            mainDisplay.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        } else {
            mainDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
    }
    if (msDisplay) {
        msDisplay.textContent = `.${centiseconds.toString().padStart(2, '0')}`;
    }
}

function updateStopwatchButtons(state) {
    const startBtn = document.getElementById('sw-start-btn');
    const pauseBtn = document.getElementById('sw-pause-btn');
    const resetBtn = document.getElementById('sw-reset-btn');

    if (state === 'running') {
        startBtn?.classList.add('hidden');
        pauseBtn?.classList.remove('hidden');
        resetBtn?.classList.remove('hidden');
        const pauseIcon = document.querySelector('#sw-pause-btn span');
        if (pauseIcon) pauseIcon.textContent = 'pause';
    } else if (state === 'paused') {
        startBtn?.classList.add('hidden');
        pauseBtn?.classList.remove('hidden');
        resetBtn?.classList.remove('hidden');
        const pauseIcon = document.querySelector('#sw-pause-btn span');
        if (pauseIcon) pauseIcon.textContent = 'play_arrow';
    } else {
        // idle
        startBtn?.classList.remove('hidden');
        pauseBtn?.classList.add('hidden');
        resetBtn?.classList.add('hidden');
    }
}








document.addEventListener('DOMContentLoaded', () => {
    // Initialize Modules
    initUI();
    initTimer();
    initAlarm();
    initClock();
    initCalendar();
    initStopwatch();

    // Event Listeners for Global Interactions (replacing inline onclicks)

    // Theme Toggles
    const themeParams = ['theme-toggle-mobile', 'theme-toggle-desktop'];
    themeParams.forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.addEventListener('click', toggleTheme);
    });

    // Info Modal
    const infoParams = ['info-btn-mobile', 'info-btn-desktop'];
    infoParams.forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.addEventListener('click', openInfoModal);
    });

    // Tab Switching
    document.querySelectorAll('input[name="app-mode"]').forEach(input => {
        input.addEventListener('change', (e) => {
            if (e.target.checked) {
                switchTab(e.target.value);
            }
        });
    });

    // Initial Tab State (ensure UI matches)
    const checked = document.querySelector('input[name="app-mode"]:checked');
    if (checked) {
        switchTab(checked.value);
    }
});


