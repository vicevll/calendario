const API = '/api';
let token = localStorage.getItem('token');
let currentUser = null;
let currentYear, currentMonth, currentWeekStart;
let currentView = 'month';
let events = [];
let activeFilter = 'all';
let animating = false;

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const DAYS_SHORT = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

const CATEGORIES = {
  trabajo:  { name: 'Trabajo',  bg: 'rgba(10, 132, 255, 0.18)',  dot: '#0a84ff', text: '#0a84ff', border: 'rgba(10, 132, 255, 0.35)', week: 'rgba(10, 132, 255, 0.22)' },
  personal: { name: 'Personal', bg: 'rgba(52, 199, 89, 0.18)',   dot: '#34c759', text: '#34c759', border: 'rgba(52, 199, 89, 0.35)',  week: 'rgba(52, 199, 89, 0.22)' },
  salud:    { name: 'Salud',    bg: 'rgba(255, 69, 58, 0.18)',   dot: '#ff453a', text: '#ff453a', border: 'rgba(255, 69, 58, 0.35)',  week: 'rgba(255, 69, 58, 0.22)' },
  estudio:  { name: 'Estudio',  bg: 'rgba(94, 92, 230, 0.18)',   dot: '#5e5ce6', text: '#5e5ce6', border: 'rgba(94, 92, 230, 0.35)',  week: 'rgba(94, 92, 230, 0.22)' },
  social:   { name: 'Social',   bg: 'rgba(255, 159, 10, 0.18)',  dot: '#ff9f0a', text: '#ff9f0a', border: 'rgba(255, 159, 10, 0.35)', week: 'rgba(255, 159, 10, 0.22)' },
  finanzas: { name: 'Finanzas', bg: 'rgba(255, 214, 10, 0.18)',  dot: '#ffd60a', text: '#d4b200', border: 'rgba(255, 214, 10, 0.35)', week: 'rgba(255, 214, 10, 0.22)' },
  viaje:    { name: 'Viaje',    bg: 'rgba(100, 210, 255, 0.18)', dot: '#5ac8fa', text: '#5ac8fa', border: 'rgba(100, 210, 255, 0.35)', week: 'rgba(100, 210, 255, 0.22)' },
  otro:     { name: 'Otro',     bg: 'rgba(142, 142, 147, 0.18)', dot: '#8e8e93', text: '#8e8e93', border: 'rgba(142, 142, 147, 0.35)', week: 'rgba(142, 142, 147, 0.22)' },
};

function $(sel) { return document.querySelector(sel); }
function $$(sel) { return document.querySelectorAll(sel); }

/* Custom native dialog (no popups) */
function showDialog(message, type = 'alert') {
  return new Promise((resolve) => {
    $('#dialog-message').textContent = message;
    $('#dialog-confirm-actions').classList.toggle('hidden', type !== 'confirm');
    $('#dialog-alert-actions').classList.toggle('hidden', type !== 'alert');
    $('#dialog-modal').classList.remove('hidden');

    function close(val) {
      $('#dialog-modal').classList.add('hidden');
      cleanup();
      resolve(val);
    }

    function onOk() { close(true); }
    function onCancel() { close(false); }
    function onClose() { close(type === 'alert' ? true : false); }

    $('#dialog-ok').addEventListener('click', onOk);
    $('#dialog-cancel').addEventListener('click', onCancel);
    $('#dialog-close').addEventListener('click', onClose);
    $('#dialog-modal .modal-backdrop').addEventListener('click', onClose);

    function cleanup() {
      $('#dialog-ok').removeEventListener('click', onOk);
      $('#dialog-cancel').removeEventListener('click', onCancel);
      $('#dialog-close').removeEventListener('click', onClose);
      $('#dialog-modal .modal-backdrop').removeEventListener('click', onClose);
    }

    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { close(type === 'alert' ? true : false); }
    }, { once: true });
  });
}

window._alert = (msg) => showDialog(msg, 'alert');
window._confirm = (msg) => showDialog(msg, 'confirm');

/* Theme */
function getTheme() { return localStorage.getItem('theme') || 'dark'; }
function setTheme(theme) {
  localStorage.setItem('theme', theme);
  document.documentElement.className = theme;
  $('#theme-icon').textContent = theme === 'dark' ? '\u2600' : '\u263E';
  $('#theme-label').textContent = theme === 'dark' ? 'Modo claro' : 'Modo oscuro';
}

$('#theme-toggle').addEventListener('click', () => {
  setTheme(getTheme() === 'dark' ? 'light' : 'dark');
  renderView();
  renderFilters();
});

/* Profile Picture Editor */
let tempProfileImage = null;

function loadProfilePicture() {
  const saved = localStorage.getItem('profile_picture');
  const avatar = $('#user-avatar');
  if (saved) {
    avatar.style.backgroundImage = `url(${saved})`;
    avatar.classList.add('has-photo');
    avatar.textContent = '';
  }
}

function openProfileEditor() {
  const saved = localStorage.getItem('profile_picture');
  const preview = $('#profile-preview');
  const previewText = $('#profile-preview-text');
  tempProfileImage = saved || null;

  if (tempProfileImage) {
    preview.style.backgroundImage = `url(${tempProfileImage})`;
    previewText.textContent = '';
  } else {
    preview.style.backgroundImage = '';
    previewText.textContent = currentUser.username.slice(0, 2).toUpperCase();
  }

  $('#profile-modal').classList.remove('hidden');
}

function closeProfileEditor() {
  $('#profile-modal').classList.add('hidden');
  tempProfileImage = null;
}

$('#user-avatar').addEventListener('click', openProfileEditor);
$('#profile-modal .modal-backdrop').addEventListener('click', closeProfileEditor);
$$('#profile-modal .modal-close-btn').forEach(btn => btn.addEventListener('click', closeProfileEditor));

$('#profile-file-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    showDialog('La imagen no debe superar 5 MB', 'alert');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    tempProfileImage = reader.result;
    $('#profile-preview').style.backgroundImage = `url(${tempProfileImage})`;
    $('#profile-preview-text').textContent = '';
  };
  reader.readAsDataURL(file);
});

$('#profile-remove-btn').addEventListener('click', () => {
  tempProfileImage = null;
  $('#profile-preview').style.backgroundImage = '';
  $('#profile-preview-text').textContent = currentUser.username.slice(0, 2).toUpperCase();
});

$('#profile-save-btn').addEventListener('click', () => {
  const avatar = $('#user-avatar');
  if (tempProfileImage) {
    localStorage.setItem('profile_picture', tempProfileImage);
    avatar.style.backgroundImage = `url(${tempProfileImage})`;
    avatar.classList.add('has-photo');
    avatar.textContent = '';
  } else {
    localStorage.removeItem('profile_picture');
    avatar.style.backgroundImage = '';
    avatar.classList.remove('has-photo');
    avatar.textContent = currentUser.username.slice(0, 2).toUpperCase();
  }
  closeProfileEditor();
});

/* Auth API */
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  if (res.status === 401) { logout(); throw new Error('Sesión expirada'); }
  return res;
}

function showAuth() {
  $('#auth-screen').classList.remove('hidden');
  $('#app').classList.add('hidden');
  $$('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'login'));
  $('#login-form').classList.add('active');
  $('#register-form').classList.remove('active');
}

function showApp() { $('#auth-screen').classList.add('hidden'); $('#app').classList.remove('hidden'); }

function logout() { token = null; currentUser = null; localStorage.removeItem('token'); window.location.reload(); }

/* Auth Events */
$$('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const form = tab.dataset.tab;
    $$('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === form));
    $$('.auth-form').forEach(f => f.classList.toggle('active', f.id === `${form}-form`));
    $('#login-error').textContent = '';
    $('#register-error').textContent = '';
  });
});

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#login-error').textContent = '';
  const btn = $('#login-form .btn-primary');
  btn.textContent = 'Entrando...'; btn.disabled = true;
  try {
    const res = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: $('#login-email').value, password: $('#login-password').value }),
    });
    if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
    const data = await res.json();
    token = data.token; currentUser = data.user;
    localStorage.setItem('token', token);
    initApp();
  } catch (err) { $('#login-error').textContent = err.message; }
  finally { btn.textContent = 'Entrar'; btn.disabled = false; }
});

$('#register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#register-error').textContent = '';
  const btn = $('#register-form .btn-primary');
  btn.textContent = 'Creando...'; btn.disabled = true;
  try {
    const res = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: $('#reg-username').value, email: $('#reg-email').value, password: $('#reg-password').value }),
    });
    if (!res.ok) { const d = await res.json(); throw new Error(d.error); }
    const data = await res.json();
    token = data.token; currentUser = data.user;
    localStorage.setItem('token', token);
    initApp();
  } catch (err) { $('#register-error').textContent = err.message; }
  finally { btn.textContent = 'Crear cuenta'; btn.disabled = false; }
});

$('#logout-btn').addEventListener('click', logout);

/* Load Events */
async function loadEvents() {
  try {
    const res = await api(`/events?month=${currentMonth + 1}&year=${currentYear}`);
    events = await res.json();
    renderView();
    renderMiniCal();
    renderFilters();
  } catch {}
}

function filteredEvents() {
  if (activeFilter === 'all') return events;
  return events.filter(e => e.category === activeFilter);
}

function getCat(ev) { return CATEGORIES[ev.category] || CATEGORIES.otro; }

/* View Switching */
function setView(view) {
  if (animating || currentView === view) return;
  animating = true;
  currentView = view;
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach(v => v.classList.remove('active'));
  const target = $(`#view-${view}`);
  if (target) target.classList.add('active');
  updateTitle();
  if (view === 'week') {
    const m = new Date(currentYear, currentMonth, 1);
    currentWeekStart = new Date(m);
    currentWeekStart.setDate(currentWeekStart.getDate() - currentWeekStart.getDay());
  }
  renderView();
  setTimeout(() => { animating = false; }, 350);
}

$$('.nav-btn').forEach(btn => btn.addEventListener('click', () => setView(btn.dataset.view)));

/* Title */
function updateTitle() {
  if (currentView === 'month') {
    $('#view-title').textContent = `${MONTHS[currentMonth]} ${currentYear}`;
  } else {
    const start = currentWeekStart || getWeekStart();
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    if (end.getMonth() === start.getMonth()) {
      $('#view-title').textContent = `${MONTHS[start.getMonth()]} ${start.getFullYear()}`;
    } else {
      $('#view-title').textContent = `${MONTHS[start.getMonth()]} \u2013 ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
    }
  }
}

/* Render filters */
function renderFilters() {
  const container = $('#category-filters');
  const allCats = new Set(events.map(e => e.category));

  let html = `<button class="filter-chip${activeFilter === 'all' ? ' active' : ''}" data-cat="all">Todo</button>`;
  Object.entries(CATEGORIES).forEach(([key, cat]) => {
    if (activeFilter === 'all' || activeFilter === key || allCats.has(key)) {
      const active = activeFilter === key;
      html += `<button class="filter-chip${active ? ' active' : ''}" data-cat="${key}">
        <span class="dot" style="background:${cat.dot}"></span>${cat.name}
      </button>`;
    }
  });
  container.innerHTML = html;

  container.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      activeFilter = chip.dataset.cat;
      renderView();
      renderFilters();
    });
  });
}

/* Render View */
function renderView() {
  if (currentView === 'month') renderMonthView();
  else renderWeekView();
  updateTitle();
}

/* === MONTH VIEW === */
function eventDuration(start, end) {
  if (!start) return 60;
  const s = timeToPos(start);
  const e = end ? timeToPos(end) : s + 60;
  return Math.max(e - s, 30);
}

function layoutMonthEvents(dayEvents) {
  if (dayEvents.length <= 1) return dayEvents;
  const sorted = [...dayEvents].sort((a, b) => timeToPos(a.event_time || '00:00') - timeToPos(b.event_time || '00:00'));
  let columns = [];
  for (let ev of sorted) {
    const start = timeToPos(ev.event_time || '00:00');
    let placed = false;
    for (let i = 0; i < columns.length; i++) {
      if (columns[i] <= start) {
        columns[i] = timeToPos(ev.end_time || '23:59');
        ev._col = i; placed = true; break;
      }
    }
    if (!placed) { ev._col = columns.length; columns.push(timeToPos(ev.end_time || '23:59')); }
  }
  const total = Math.max(columns.length, 1);
  sorted.forEach(ev => { ev._totalCols = total; });
  return sorted;
}

function renderMonthView() {
  const grid = $('#calendar-grid');
  grid.innerHTML = '';
  const fevents = filteredEvents();

  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const daysInPrev = new Date(currentYear, currentMonth, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === currentYear && today.getMonth() === currentMonth;
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement('div');
    cell.className = 'calendar-day';

    let day, dateObj, dateStr, isOtherMonth = false;
    if (i < firstDay) {
      day = daysInPrev - firstDay + i + 1;
      dateObj = new Date(currentYear, currentMonth - 1, day);
      isOtherMonth = true;
    } else if (i >= firstDay + daysInMonth) {
      day = i - firstDay - daysInMonth + 1;
      dateObj = new Date(currentYear, currentMonth + 1, day);
      isOtherMonth = true;
    } else {
      day = i - firstDay + 1;
      dateObj = new Date(currentYear, currentMonth, day);
    }

    dateStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth()+1).padStart(2,'0')}-${String(dateObj.getDate()).padStart(2,'0')}`;
    if (isOtherMonth) cell.classList.add('other-month');
    if (isCurrentMonth && day === today.getDate() && !isOtherMonth) cell.classList.add('today');

    const numDiv = document.createElement('div');
    numDiv.className = 'day-number';
    numDiv.textContent = day;
    cell.appendChild(numDiv);

    const eventsDiv = document.createElement('div');
    eventsDiv.className = 'day-events';
    const dayEvents = layoutMonthEvents(fevents.filter(e => e.event_date === dateStr));
    const maxShow = 6;

    dayEvents.slice(0, maxShow).forEach(ev => {
      const cat = getCat(ev);
      const el = document.createElement('div');
      el.className = 'day-event';
      if (ev._totalCols > 1) el.classList.add('overlap');
      const dur = eventDuration(ev.event_time, ev.end_time);
      const h = Math.min(Math.max(Math.round(dur / 30) * 16, 18), 52);
      el.style.height = `${h}px`;
      el.style.lineHeight = `${h - 8}px`;
      el.style.background = cat.bg;
      el.style.color = cat.text;
      el.style.borderLeft = `3px solid ${cat.dot}`;
      el.textContent = ev.event_time ? `${ev.event_time.slice(0,5)} ${ev.title}` : ev.title;
      el.title = `${ev.title} \u00b7 ${cat.name}${ev.event_time ? ' \u00b7 ' + ev.event_time.slice(0,5) : ''}${ev.end_time ? '-' + ev.end_time.slice(0,5) : ''}${ev.description ? '\n' + ev.description : ''}`;
      el.addEventListener('click', (e) => { e.stopPropagation(); openEventModal(ev); });
      eventsDiv.appendChild(el);
    });

    if (dayEvents.length > maxShow) {
      const more = document.createElement('div');
      more.className = 'day-more';
      more.textContent = `+${dayEvents.length - maxShow} más`;
      more.addEventListener('click', (e) => { e.stopPropagation(); openEventModal(null, dateStr); });
      eventsDiv.appendChild(more);
    }

    cell.appendChild(eventsDiv);
    cell.addEventListener('click', () => openEventModal(null, dateStr));
    grid.appendChild(cell);
  }
}

/* === WEEK VIEW === */
function getWeekStart() {
  const d = new Date(currentYear, currentMonth, 1);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function layoutOverlapping(dayEvents) {
  if (dayEvents.length === 0) return [];
  const sorted = [...dayEvents].sort((a, b) => {
    const d = timeToPos(a.event_time || '00:00') - timeToPos(b.event_time || '00:00');
    if (d !== 0) return d;
    return timeToPos(b.end_time || '23:59') - timeToPos(a.end_time || '23:59');
  });

  let groups = [], cur = [], groupEnd = 0;
  for (let ev of sorted) {
    const s = timeToPos(ev.event_time || '00:00');
    const e = timeToPos(ev.end_time) || s + 60;
    if (cur.length > 0 && s >= groupEnd) { groups.push(cur); cur = []; }
    cur.push(ev);
    groupEnd = Math.max(s, cur.length === 1 ? e : Math.max(groupEnd, e));
  }
  if (cur.length) groups.push(cur);

  for (let group of groups) {
    let cols = [];
    for (let ev of group) {
      const s = timeToPos(ev.event_time || '00:00');
      let placed = false;
      for (let i = 0; i < cols.length; i++) {
        if (cols[i] <= s) { cols[i] = timeToPos(ev.end_time) || s + 60; ev._col = i; placed = true; break; }
      }
      if (!placed) { ev._col = cols.length; cols.push(timeToPos(ev.end_time) || s + 60); }
    }
    const total = Math.max(cols.length, 1);
    group.forEach(ev => { ev._totalCols = total; });
  }
}

function renderWeekView() {
  const fevents = filteredEvents();
  if (!currentWeekStart) currentWeekStart = getWeekStart();
  const start = new Date(currentWeekStart);
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;

  let headerHtml = '<div></div>';
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const dStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const isToday = dStr === todayStr;
    headerHtml += `<div class="week-day-header${isToday ? ' today' : ''}">
      <div class="week-day-name">${DAYS_SHORT[d.getDay()]}</div>
      <div class="week-day-num">${d.getDate()}</div>
    </div>`;
  }
  $('#week-days-header').innerHTML = headerHtml;

  let timeHtml = '';
  for (let h = 0; h < 24; h++) {
    timeHtml += `<div class="time-slot">${String(h).padStart(2,'0')}:00</div>`;
  }
  $('#week-time-column').innerHTML = timeHtml;

  let eventsHtml = '';
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const dStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const isToday = dStr === todayStr;
    eventsHtml += `<div class="week-day-col${isToday ? ' today' : ''}" data-date="${dStr}">`;
    const dayEvents = fevents.filter(e => e.event_date === dStr);
    layoutOverlapping(dayEvents);
    dayEvents.forEach(ev => {
      const cat = getCat(ev);
      const top = timeToPos(ev.event_time || '00:00');
      const end = timeToPos(ev.end_time) || top + 60;
      const height = Math.max(end - top, 20);
      const totalCols = ev._totalCols || 1;
      const col = ev._col || 0;
      const pct = totalCols > 1 ? Math.floor(100 / totalCols) : 96;
      const leftOff = totalCols > 1 ? (col * pct) : 2;
      eventsHtml += `<div class="week-event" style="top:${top}px;height:${height}px;left:${leftOff}%;width:${pct}%;background:${cat.week};color:${cat.text};border-left:3px solid ${cat.dot}" data-id="${ev.id}" title="${ev.title}\n${ev.event_time || ''}${ev.end_time ? '-' + ev.end_time : ''}\n${cat.name}${ev.description ? '\n' + ev.description : ''}">${ev.title}</div>`;
    });
    eventsHtml += '</div>';
  }
  const colsDiv = $('#week-events-column');
  colsDiv.innerHTML = eventsHtml;

  colsDiv.querySelectorAll('.week-day-col').forEach(col => {
    col.addEventListener('click', (e) => {
      if (e.target.classList.contains('week-event')) return;
      const rect = col.getBoundingClientRect();
      const clickY = e.clientY - rect.top + col.scrollTop;
      const hours = Math.floor(clickY / 60);
      const mins = Math.round((clickY % 60) / 15) * 15;
      const time = `${String(hours).padStart(2,'0')}:${String(mins).padStart(2,'0')}`;
      openEventModal(null, col.dataset.date, time);
    });
    col.querySelectorAll('.week-event').forEach(ev => {
      ev.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = fevents.find(evt => evt.id == ev.dataset.id);
        if (found) openEventModal(found);
      });
    });
  });

  renderNowLine();
}

function timeToPos(time) {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + (m || 0);
}

function renderNowLine() {
  const existing = $('.week-now-line');
  if (existing) existing.remove();
  const now = new Date();
  const start = new Date(currentWeekStart);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  if (now < start || now > end) return;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const line = document.createElement('div');
  line.className = 'week-now-line';
  line.style.top = `${minutes}px`;
  $('#week-events-column').appendChild(line);
}

/* Navigation */
function navigate(dir) {
  if (currentView === 'month') {
    currentMonth += dir;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    currentWeekStart = null;
  } else {
    const start = new Date(currentWeekStart);
    start.setDate(start.getDate() + dir * 7);
    currentWeekStart = start;
    currentYear = start.getFullYear();
    currentMonth = start.getMonth();
  }
  updateTitle();
  loadEvents();
  renderFilters();
}

$('#prev-btn').addEventListener('click', () => navigate(-1));
$('#next-btn').addEventListener('click', () => navigate(1));

$('#today-btn').addEventListener('click', () => {
  const now = new Date();
  currentYear = now.getFullYear();
  currentMonth = now.getMonth();
  if (currentView === 'week') {
    const start = new Date(now);
    start.setDate(start.getDate() - start.getDay());
    currentWeekStart = start;
  }
  updateTitle();
  loadEvents();
});

/* Mini Calendar */
function renderMiniCal() {
  const mini = $('#mini-cal');
  if (!mini) return;

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const firstDay = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const daysInPrev = new Date(currentYear, currentMonth, 0).getDate();

  let html = `<div class="mini-month-header">
    <span class="mini-month-title">${MONTHS[currentMonth]} ${currentYear}</span>
    <div>
      <button class="mini-nav-btn" id="mini-prev">&lt;</button>
      <button class="mini-nav-btn" id="mini-next">&gt;</button>
    </div>
  </div>`;
  html += '<div class="mini-grid">';
  DAYS_SHORT.forEach(d => { html += `<div class="mini-day-name">${d[0]}</div>`; });

  const total = Math.ceil((firstDay + daysInMonth) / 7) * 7;
  for (let i = 0; i < total; i++) {
    let day, dateObj, dateStr, isOther = false;
    if (i < firstDay) {
      day = daysInPrev - firstDay + i + 1;
      dateObj = new Date(currentYear, currentMonth - 1, day);
      isOther = true;
    } else if (i >= firstDay + daysInMonth) {
      day = i - firstDay - daysInMonth + 1;
      dateObj = new Date(currentYear, currentMonth + 1, day);
      isOther = true;
    } else {
      day = i - firstDay + 1;
      dateObj = new Date(currentYear, currentMonth, day);
    }
    dateStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth()+1).padStart(2,'0')}-${String(dateObj.getDate()).padStart(2,'0')}`;

    let cls = 'mini-day';
    if (isOther) cls += ' other-month';
    if (dateStr === todayStr) cls += ' today';
    if (events.some(e => e.event_date === dateStr)) cls += ' has-events';

    html += `<div class="${cls}" data-date="${dateStr}">${day}</div>`;
  }
  html += '</div>';
  mini.innerHTML = html;

  mini.querySelector('#mini-prev').addEventListener('click', (e) => {
    e.stopPropagation();
    currentMonth--; if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    currentWeekStart = null;
    loadEvents();
  });
  mini.querySelector('#mini-next').addEventListener('click', (e) => {
    e.stopPropagation();
    currentMonth++; if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    currentWeekStart = null;
    loadEvents();
  });
  mini.querySelectorAll('.mini-day').forEach(d => {
    d.addEventListener('click', () => {
      const [y, m, day] = d.dataset.date.split('-');
      currentYear = parseInt(y); currentMonth = parseInt(m) - 1;
      currentWeekStart = null;
      if (currentView === 'week') {
        const start = new Date(currentYear, currentMonth, parseInt(day));
        start.setDate(start.getDate() - start.getDay());
        currentWeekStart = start;
      }
      loadEvents();
    });
  });
}

/* Event Modal */
function openEventModal(event = null, dateStr = null, timeStr = null) {
  const modal = $('#event-modal');
  const form = $('#event-form');
  form.reset();
  $('#event-id').value = '';
  $('#delete-event-btn').classList.add('hidden');
  buildCategoryChips();

  if (event) {
    $('#event-modal-title').textContent = 'Editar evento';
    $('#event-id').value = event.id;
    $('#event-title').value = event.title;
    $('#event-date').value = event.event_date;
    $('#event-time').value = event.event_time || '';
    $('#event-end-time').value = event.end_time || '';
    $('#event-description').value = event.description || '';
    selectCategory(event.category || 'otro');
    $('#delete-event-btn').classList.remove('hidden');
  } else {
    $('#event-modal-title').textContent = 'Nuevo evento';
    if (dateStr) $('#event-date').value = dateStr;
    else {
      const now = new Date();
      $('#event-date').value = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    }
    if (timeStr) $('#event-time').value = timeStr;
    selectCategory('otro');
  }

  modal.classList.remove('hidden');
  $('#event-title').focus();
}

function closeEventModal() { $('#event-modal').classList.add('hidden'); }

function buildCategoryChips() {
  const container = $('#category-chips');
  let html = '';
  Object.entries(CATEGORIES).forEach(([key, cat]) => {
    html += `<button type="button" class="cat-chip" data-cat="${key}" style="--dot:${cat.dot}">
      <span style="width:10px;height:10px;border-radius:50%;background:${cat.dot};display:inline-block;flex-shrink:0"></span>
      ${cat.name}
    </button>`;
  });
  container.innerHTML = html;
  container.querySelectorAll('.cat-chip').forEach(chip => {
    chip.addEventListener('click', () => selectCategory(chip.dataset.cat));
  });
}

function selectCategory(catKey) {
  const cat = CATEGORIES[catKey] || CATEGORIES.otro;
  $('#modal-color-bar').style.background = cat.dot;
  $$('#category-chips .cat-chip').forEach(c => c.classList.toggle('selected', c.dataset.cat === catKey));
}

$$('.modal-close-btn').forEach(btn => btn.addEventListener('click', closeEventModal));
$('#event-modal .modal-backdrop').addEventListener('click', closeEventModal);

$('#event-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const selected = $('#category-chips .cat-chip.selected');
  const category = selected ? selected.dataset.cat : 'otro';
  const id = $('#event-id').value;
  const body = {
    title: $('#event-title').value,
    event_date: $('#event-date').value,
    event_time: $('#event-time').value || '',
    end_time: $('#event-end-time').value || '',
    description: $('#event-description').value,
    category: category,
  };
  const btn = $('#save-event-btn');
  btn.textContent = 'Guardando...'; btn.disabled = true;
  try {
    let res;
    if (id) { res = await api(`/events/${id}`, { method: 'PUT', body: JSON.stringify(body) }); }
    else { res = await api('/events', { method: 'POST', body: JSON.stringify(body) }); }
    if (!res.ok) throw new Error('Error al guardar');
    closeEventModal();
    loadEvents();
  } catch (err) { showDialog(err.message, 'alert'); }
  finally { btn.textContent = 'Guardar'; btn.disabled = false; }
});

$('#delete-event-btn').addEventListener('click', async () => {
  const id = $('#event-id').value;
  if (!id) return;
  const ok = await showDialog('¿Eliminar este evento?', 'confirm');
  if (!ok) return;
  await api(`/events/${id}`, { method: 'DELETE' });
  closeEventModal();
  loadEvents();
});

/* Keyboard */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#dialog-modal').classList.contains('hidden')) { $('#dialog-modal').classList.add('hidden'); return; }
    if (!$('#profile-modal').classList.contains('hidden')) { closeProfileEditor(); return; }
    if (!$('#event-modal').classList.contains('hidden')) { closeEventModal(); return; }
  }
  if ($('#app').classList.contains('hidden')) return;
  if (e.key === 'ArrowLeft' && !e.ctrlKey && !e.metaKey) navigate(-1);
  if (e.key === 'ArrowRight' && !e.ctrlKey && !e.metaKey) navigate(1);
  if (e.key === 't' && !e.ctrlKey && !e.metaKey) $('#today-btn').click();
  if (e.key === 'm' && !e.ctrlKey && !e.metaKey) setView('month');
  if (e.key === 'w' && !e.ctrlKey && !e.metaKey) setView('week');
});

/* Init */
async function initApp() {
  const initials = currentUser.username.slice(0, 2).toUpperCase();
  $('#user-avatar').textContent = initials;
  $('#sidebar-username').textContent = currentUser.username;
  showApp();

  loadProfilePicture();

  const now = new Date();
  currentYear = now.getFullYear();
  currentMonth = now.getMonth();
  currentWeekStart = new Date(now);
  currentWeekStart.setDate(currentWeekStart.getDate() - currentWeekStart.getDay());

  setTheme(getTheme());
  setView('month');
  setTimeout(() => { animating = false; }, 400);
  await loadEvents();
  renderMiniCal();

  setInterval(renderNowLine, 60000);
}

async function checkAuth() {
  if (token) {
    try {
      const res = await api('/me');
      if (res.ok) { currentUser = await res.json(); initApp(); return; }
    } catch {}
  }
  showAuth();
}

checkAuth();
