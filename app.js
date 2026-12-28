// BiteNote UI rendering, navigation, quick-log form & initialization
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}
function openConfirm(title, message, onConfirm) {
  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  modal.classList.remove('hidden');
  const btnOk = document.getElementById('confirm-ok');
  const btnCancel = document.getElementById('confirm-cancel');
  const cleanup = () => { modal.classList.add('hidden'); btnOk.replaceWith(btnOk.cloneNode(true)); btnCancel.replaceWith(btnCancel.cloneNode(true)); };
  document.getElementById('confirm-ok').addEventListener('click', () => { cleanup(); onConfirm(); });
  document.getElementById('confirm-cancel').addEventListener('click', cleanup);
}
function applyTheme(theme) {
  state.theme = theme;
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', isDark ? '#141917' : '#3D6B5E');
  const btn = document.getElementById('btn-theme-toggle');
  if (btn) btn.innerHTML = isDark
    ? '<svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>'
    : '<svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  if (window.lucide) lucide.createIcons();
  if (state.activeTab === 'trends') renderTrends();
  if (state.activeTab === 'activity') renderActivity();
}
function switchTab(tab, options = {}) {
  state.activeTab = tab;
  ['today', 'log', 'trends', 'activity', 'settings'].forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== tab);
  });
  document.querySelectorAll('.nav-btn').forEach(btn => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('text-sage-600', active);
    btn.classList.toggle('dark:text-sage-400', active);
    btn.classList.toggle('text-slatewarm-400', !active);
    btn.classList.toggle('dark:text-slatewarm-500', !active);
  });
  const subs = { today: 'Mindful eating log', log: state.editingId ? 'Edit check-in' : 'Quick check-in', trends: 'Patterns & consistency', activity: 'Movement & sleep sync', settings: 'Local-only privacy' };
  document.getElementById('header-subtitle').textContent = subs[tab] || 'Mindful eating log';
  if (tab === 'log' && !options.preserveForm) resetMealForm();
  if (tab === 'today') renderToday();
  if (tab === 'trends') renderTrends();
  if (tab === 'activity') renderActivity();
  if (tab === 'settings') renderSettings();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (window.lucide) lucide.createIcons();
}

function renderWeekStrip() {
  const wrap = document.getElementById('week-strip');
  const today = toLocalDateStr(new Date());
  const start = shiftDate(state.selectedDate, -3);
  const activeDates = new Set(state.meals.map(m => toLocalDateStr(new Date(m.timestamp))));
  let html = '';
  for (let i = 0; i < 7; i++) {
    const dStr = shiftDate(start, i);
    const d = parseLocalDate(dStr);
    const isSel = dStr === state.selectedDate, isToday = dStr === today, hasMeals = activeDates.has(dStr);
    html += `<button type="button" data-date="${dStr}" class="day-pill flex flex-col items-center py-1.5 rounded-xl tap-scale ${isSel ? 'bg-sage-600 text-white shadow-sm' : isToday ? 'bg-sage-50 dark:bg-sage-800/50 text-sage-700 dark:text-sage-300' : 'text-slatewarm-600 dark:text-slatewarm-300 hover:bg-slatewarm-100 dark:hover:bg-slatewarm-700/60'}"><span class="text-[10px] font-medium ${isSel ? 'text-sage-100' : 'text-slatewarm-400'}">${d.toLocaleDateString([], { weekday: 'narrow' })}</span><span class="text-sm font-semibold leading-tight mt-0.5">${d.getDate()}</span><span class="w-1.5 h-1.5 rounded-full mt-1 ${hasMeals ? (isSel ? 'bg-terra-200' : 'bg-sage-500') : 'bg-transparent'}"></span></button>`;
  }
  wrap.innerHTML = html;
  wrap.querySelectorAll('.day-pill').forEach(btn => btn.addEventListener('click', () => { state.selectedDate = btn.dataset.date; renderToday(); }));
  document.getElementById('selected-date-label').textContent = formatDateHeading(state.selectedDate);
}

function renderFilterChips() {
  const container = document.getElementById('filter-chips');
  const options = ['All', ...SOURCES, ...BALANCE_TAGS];
  container.innerHTML = options.map(opt => {
    const active = state.activeFilter === opt;
    return `<button type="button" data-filter="${escapeHtml(opt)}" class="filter-chip shrink-0 text-[11px] font-medium px-2.5 py-1.5 rounded-full border tap-scale ${active ? 'bg-sage-600 text-white border-sage-600' : 'bg-white dark:bg-slatewarm-800 text-slatewarm-600 dark:text-slatewarm-300 border-slatewarm-200 dark:border-slatewarm-700'}">${TAG_EMOJI[opt] ? TAG_EMOJI[opt] + ' ' : ''}${escapeHtml(opt)}</button>`;
  }).join('');
  container.querySelectorAll('.filter-chip').forEach(btn => btn.addEventListener('click', () => { state.activeFilter = btn.dataset.filter; renderToday(); }));
}

function renderMealCard(m) {
  const style = SOURCE_STYLES[m.source] || SOURCE_STYLES['Home-cooked'];
  const isLate = getDecimalHour(m.timestamp) >= state.lateNightCutoff;
  const thumbHtml = m.photoData
    ? `<button type="button" data-photo-id="${escapeHtml(m.id)}" class="photo-thumb shrink-0 w-16 h-16 rounded-xl overflow-hidden bg-slatewarm-100 dark:bg-slatewarm-700 border border-slatewarm-200/60 dark:border-slatewarm-600/50 tap-scale"><img src="${m.photoData}" alt="${escapeHtml(m.title)}" class="w-full h-full object-cover"></button>`
    : `<div class="shrink-0 w-16 h-16 rounded-xl bg-linen dark:bg-slatewarm-700/70 border border-slatewarm-200/70 dark:border-slatewarm-600/50 flex flex-col items-center justify-center text-sage-600 dark:text-sage-400"><span class="text-[10px] font-semibold">${escapeHtml(m.mealType.slice(0, 5))}</span></div>`;
  const tagPills = (m.tags || []).map(t => `<span class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slatewarm-100 dark:bg-slatewarm-700/80 text-slatewarm-600 dark:text-slatewarm-200">${TAG_EMOJI[t] || ''} ${escapeHtml(t)}</span>`).join('');
  const r = []; if (m.hunger) r.push(`H:${m.hunger}`); if (m.fullness) r.push(`F:${m.fullness}`); if (m.energy) r.push(`E:${m.energy}`);
  return `<article class="bg-white dark:bg-slatewarm-800 rounded-2xl p-3 border border-slatewarm-200/70 dark:border-slatewarm-700/70 shadow-sm flex gap-3">${thumbHtml}<div class="flex-1 min-w-0"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><div class="flex items-center gap-1.5 flex-wrap"><span class="text-[11px] font-semibold text-sage-700 dark:text-sage-300">${formatShortTime(m.timestamp)}</span><span class="text-[10px] text-slatewarm-400">• ${escapeHtml(m.mealType)}</span>${isLate ? '<span class="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-terra-50 dark:bg-terra-600/20 text-terra-600 dark:text-terra-200">Late</span>' : ''}${m.isSample ? '<span class="text-[9px] font-medium px-1.5 py-0.5 rounded bg-slatewarm-100 dark:bg-slatewarm-700 text-slatewarm-400">Demo</span>' : ''}</div><h4 class="text-sm font-semibold text-slatewarm-900 dark:text-white leading-snug mt-0.5 truncate">${escapeHtml(m.title || m.mealType)}</h4></div><button type="button" data-edit-id="${escapeHtml(m.id)}" aria-label="Edit entry" class="edit-btn w-7 h-7 rounded-lg flex items-center justify-center text-slatewarm-400 hover:text-sage-600 hover:bg-slatewarm-100 dark:hover:bg-slatewarm-700 shrink-0 tap-scale"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg></button></div><div class="flex items-center flex-wrap gap-1 mt-1.5"><span class="text-[10px] font-medium px-2 py-0.5 rounded-full border ${style.bg} ${style.text} ${style.border}">${escapeHtml(m.source)}</span>${tagPills}</div>${(r.length || m.note) ? `<div class="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 mt-1.5 text-[11px] text-slatewarm-500 dark:text-slatewarm-400">${r.length ? `<span class="font-medium text-slatewarm-600 dark:text-slatewarm-300">${r.join(' · ')}</span>` : ''}${m.note ? `<span class="truncate max-w-full italic">"${escapeHtml(m.note)}"</span>` : ''}</div>` : ''}</div></article>`;
}

function renderToday() {
  updateDemoIndicators();
  const isDay = state.viewMode === 'day';
  document.getElementById('week-strip-wrap').classList.toggle('hidden', !isDay);
  document.getElementById('eating-window-card').classList.toggle('hidden', !isDay);
  document.getElementById('btn-mode-day').className = `text-xs font-medium px-3 py-1.5 rounded-[10px] tap-scale ${isDay ? 'bg-white dark:bg-slatewarm-700 text-slatewarm-900 dark:text-white shadow-sm' : 'text-slatewarm-600 dark:text-slatewarm-300'}`;
  document.getElementById('btn-mode-history').className = `text-xs font-medium px-3 py-1.5 rounded-[10px] tap-scale ${!isDay ? 'bg-white dark:bg-slatewarm-700 text-slatewarm-900 dark:text-white shadow-sm' : 'text-slatewarm-600 dark:text-slatewarm-300'}`;
  renderWeekStrip(); renderFilterChips();

  const dayMeals = getDayMeals(state.selectedDate);
  const win = computeEatingWindow(dayMeals);
  const durEl = document.getElementById('window-duration'), rangeEl = document.getElementById('window-range'), badgeEl = document.getElementById('window-badge');
  const barEl = document.getElementById('window-active-bar'), dotsEl = document.getElementById('window-dots');
  document.getElementById('window-late-zone').style.width = `${Math.max(0, 100 - (state.lateNightCutoff / 24) * 100)}%`;

  if (win) {
    const hrs = Math.floor(win.duration), mins = Math.round((win.duration - hrs) * 60);
    durEl.textContent = dayMeals.length === 1 ? '1 bite' : `${hrs}h ${mins}m`;
    rangeEl.textContent = dayMeals.length === 1 ? `at ${formatHourDecimal(win.first)}` : `${formatHourDecimal(win.first)} → ${formatHourDecimal(win.last)}`;
    barEl.style.left = `${(win.first / 24) * 100}%`;
    barEl.style.width = `${Math.max(2, ((win.last - win.first) / 24) * 100)}%`;
    barEl.className = `absolute top-0 bottom-0 rounded-full transition-all duration-300 ${win.hasLate ? 'bg-terra-500' : 'bg-sage-600 dark:bg-sage-400'}`;
    badgeEl.classList.remove('hidden');
    badgeEl.className = `text-[11px] font-medium px-2.5 py-1 rounded-full ${win.hasLate ? 'bg-terra-50 dark:bg-terra-600/20 text-terra-600 dark:text-terra-200' : 'bg-sage-50 dark:bg-sage-800/60 text-sage-700 dark:text-sage-200'}`;
    badgeEl.textContent = win.hasLate ? 'Late-night bite' : 'Balanced window';
    dotsEl.innerHTML = dayMeals.map(m => {
      const p = (getDecimalHour(m.timestamp) / 24) * 100;
      const late = getDecimalHour(m.timestamp) >= state.lateNightCutoff;
      return `<span style="left:calc(${p}% - 4px)" class="absolute top-0.5 w-2 h-2 rounded-full border border-white ${late ? 'bg-terra-600' : 'bg-sage-800 dark:bg-white'}"></span>`;
    }).join('');
  } else {
    durEl.textContent = '—'; rangeEl.textContent = 'No bites logged yet'; barEl.style.width = '0%'; dotsEl.innerHTML = ''; badgeEl.classList.add('hidden');
  }
  document.getElementById('stat-day-count').textContent = dayMeals.length;
  document.getElementById('stat-day-home').textContent = dayMeals.filter(m => m.source === 'Home-cooked').length;
  document.getElementById('stat-streak').textContent = `${computeStreak()}d`;

  const q = state.searchQuery.trim().toLowerCase();
  const baseList = isDay ? dayMeals : [...state.meals].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const filtered = baseList.filter(m => {
    if (state.activeFilter !== 'All' && m.source !== state.activeFilter && !(m.tags || []).includes(state.activeFilter)) return false;
    if (q && !`${m.title} ${m.note} ${m.source} ${m.mealType} ${(m.tags || []).join(' ')}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const listEl = document.getElementById('timeline-list');
  if (!filtered.length) {
    listEl.innerHTML = `<div class="bg-white dark:bg-slatewarm-800 rounded-2xl p-8 border border-slatewarm-200/70 dark:border-slatewarm-700/70 text-center space-y-2"><p class="text-sm font-semibold text-slatewarm-800 dark:text-white">No entries found</p><p class="text-xs text-slatewarm-500 dark:text-slatewarm-400">Tap <strong>+</strong> below to log a meal or clear your filters.</p></div>`;
  } else if (isDay) {
    listEl.innerHTML = filtered.map(renderMealCard).join('');
  } else {
    const groups = {};
    filtered.forEach(m => { const ds = toLocalDateStr(new Date(m.timestamp)); (groups[ds] = groups[ds] || []).push(m); });
    listEl.innerHTML = Object.keys(groups).sort().reverse().map(ds => {
      const items = groups[ds].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      const dw = computeEatingWindow(items);
      const wt = dw && items.length > 1 ? ` · ${formatHourDecimal(dw.first)} → ${formatHourDecimal(dw.last)}` : '';
      return `<div class="space-y-2"><div class="flex items-center justify-between px-1 pt-1"><span class="text-xs font-semibold text-slatewarm-700 dark:text-slatewarm-200">${formatDateHeading(ds)}</span><span class="text-[11px] text-slatewarm-400">${items.length} logged${wt}</span></div>${items.map(renderMealCard).join('')}</div>`;
    }).join('');
  }
  listEl.querySelectorAll('.edit-btn').forEach(btn => btn.addEventListener('click', () => startEditMeal(btn.dataset.editId)));
  listEl.querySelectorAll('.photo-thumb').forEach(btn => btn.addEventListener('click', () => {
    const m = state.meals.find(x => x.id === btn.dataset.photoId);
    if (!m || !m.photoData) return;
    document.getElementById('photo-modal-img').src = m.photoData;
    document.getElementById('photo-modal-caption').textContent = `${m.title || m.mealType} · ${formatShortTime(m.timestamp)}`;
    document.getElementById('photo-modal').classList.remove('hidden');
  }));
}

function renderFormPickers() {
  const mkBtns = (id, list, current, onPick, fmt) => {
    const el = document.getElementById(id);
    el.innerHTML = list.map(v => {
      const active = Array.isArray(current) ? current.includes(v) : current === v;
      return `<button type="button" data-val="${escapeHtml(v)}" class="${id.includes('tag') ? 'px-2.5 py-1.5 rounded-full' : id.includes('rating') ? 'w-9 h-9 rounded-xl font-semibold' : 'px-3 py-1.5 rounded-xl'} text-xs font-medium border tap-scale ${active ? 'bg-sage-600 text-white border-sage-600' : 'bg-slatewarm-50 dark:bg-slatewarm-900/60 text-slatewarm-600 dark:text-slatewarm-300 border-slatewarm-200 dark:border-slatewarm-700'}">${fmt ? fmt(v) : v}</button>`;
    }).join('');
    el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { onPick(b.dataset.val); renderFormPickers(); }));
  };
  mkBtns('meal-type-group', MEAL_TYPES, state.formMealType, v => state.formMealType = v);
  mkBtns('source-group', SOURCES, state.formSource, v => state.formSource = v);
  mkBtns('balance-tags-group', BALANCE_TAGS, state.formTags, v => state.formTags = state.formTags.includes(v) ? state.formTags.filter(x => x !== v) : [...state.formTags, v], t => `${TAG_EMOJI[t]} ${t}`);
  mkBtns('rating-hunger', [1,2,3,4,5], state.formHunger, v => { const n = Number(v); state.formHunger = state.formHunger === n ? null : n; });
  mkBtns('rating-fullness', [1,2,3,4,5], state.formFullness, v => { const n = Number(v); state.formFullness = state.formFullness === n ? null : n; });
  mkBtns('rating-energy', [1,2,3,4,5], state.formEnergy, v => { const n = Number(v); state.formEnergy = state.formEnergy === n ? null : n; });
}

function updatePhotoPreview(dataUrl, kbLabel) {
  state.formPhotoData = dataUrl;
  const wrap = document.getElementById('photo-preview-wrap'), img = document.getElementById('photo-preview'), meta = document.getElementById('photo-meta');
  if (dataUrl) { img.src = dataUrl; wrap.classList.remove('hidden'); if (kbLabel) { meta.textContent = kbLabel; meta.classList.remove('hidden'); } else meta.classList.add('hidden'); }
  else { img.src = ''; wrap.classList.add('hidden'); meta.classList.add('hidden'); }
}

function guessDefaultMealType(h) { return h < 10.5 ? 'Breakfast' : h < 14.5 ? 'Lunch' : h < 17 ? 'Snack' : h < 21 ? 'Dinner' : 'Snack'; }

function resetMealForm() {
  state.editingId = null;
  const now = new Date();
  const dt = state.selectedDate === toLocalDateStr(now) ? now : (() => { const d = parseLocalDate(state.selectedDate); d.setHours(now.getHours(), now.getMinutes(), 0, 0); return d; })();
  document.getElementById('meal-id').value = '';
  document.getElementById('meal-title').value = '';
  document.getElementById('meal-note').value = '';
  document.getElementById('meal-timestamp').value = toDateTimeLocalStr(dt);
  document.getElementById('log-heading').textContent = 'Quick Check-In';
  document.getElementById('btn-save-meal').innerHTML = '<span>Save Entry</span>';
  document.getElementById('btn-cancel-edit').classList.add('hidden');
  document.getElementById('btn-delete-entry').classList.add('hidden');
  state.formMealType = guessDefaultMealType(dt.getHours() + dt.getMinutes() / 60);
  state.formSource = 'Home-cooked'; state.formTags = [];
  state.formHunger = state.formFullness = state.formEnergy = null;
  updatePhotoPreview(null); renderFormPickers();
}

function startEditMeal(id) {
  const m = state.meals.find(x => x.id === id); if (!m) return;
  state.editingId = m.id;
  document.getElementById('meal-id').value = m.id;
  document.getElementById('meal-title').value = m.title || '';
  document.getElementById('meal-note').value = m.note || '';
  document.getElementById('meal-timestamp').value = toDateTimeLocalStr(new Date(m.timestamp));
  document.getElementById('log-heading').textContent = 'Edit Entry';
  document.getElementById('btn-save-meal').innerHTML = '<span>Update Entry</span>';
  document.getElementById('btn-cancel-edit').classList.remove('hidden');
  document.getElementById('btn-delete-entry').classList.remove('hidden');
  state.formMealType = m.mealType; state.formSource = m.source; state.formTags = [...(m.tags || [])];
  state.formHunger = m.hunger ?? null; state.formFullness = m.fullness ?? null; state.formEnergy = m.energy ?? null;
  updatePhotoPreview(m.photoData || null, m.photoData ? 'Saved photo' : '');
  renderFormPickers(); switchTab('log', { preserveForm: true });
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const MAX_W = 800;
        let { width, height } = img;
        if (width > MAX_W) { height = Math.round(height * (MAX_W / width)); width = MAX_W; }
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve({ dataUrl, approxKb: Math.max(1, Math.round((dataUrl.length * 0.75) / 1024)) });
      };
      img.onerror = reject; img.src = e.target.result;
    };
    reader.onerror = reject; reader.readAsDataURL(file);
  });
}

function renderSettings() {
  const photos = state.meals.filter(m => m.photoData).length;
  const demo = state.meals.filter(m => m.isSample).length;
  document.getElementById('settings-storage-stats').textContent = `${state.meals.length} meals (${demo} demo, ${photos} photos) · ${state.activity.length} activity days`;
  document.getElementById('select-cutoff').value = String(state.lateNightCutoff);
  document.getElementById('btn-settings-theme').textContent = state.theme === 'dark' ? 'Use Light' : 'Use Dark';
}

function bindEvents() {
  document.querySelectorAll('.nav-btn, #fab-log').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  const toggleTheme = async () => { const next = state.theme === 'dark' ? 'light' : 'dark'; applyTheme(next); await persistMeta('theme', next); renderSettings(); };
  document.getElementById('btn-theme-toggle').addEventListener('click', toggleTheme);
  document.getElementById('btn-settings-theme').addEventListener('click', toggleTheme);
  document.getElementById('btn-mode-day').addEventListener('click', () => { state.viewMode = 'day'; renderToday(); });
  document.getElementById('btn-mode-history').addEventListener('click', () => { state.viewMode = 'history'; renderToday(); });
  document.getElementById('btn-prev-day').addEventListener('click', () => { state.selectedDate = shiftDate(state.selectedDate, -1); renderToday(); });
  document.getElementById('btn-next-day').addEventListener('click', () => { state.selectedDate = shiftDate(state.selectedDate, 1); renderToday(); });
  document.getElementById('btn-jump-today').addEventListener('click', () => { state.selectedDate = toLocalDateStr(new Date()); state.viewMode = 'day'; renderToday(); });
  document.getElementById('search-input').addEventListener('input', (e) => { state.searchQuery = e.target.value; renderToday(); });
  document.getElementById('photo-modal-close').addEventListener('click', () => document.getElementById('photo-modal').classList.add('hidden'));
  document.getElementById('photo-modal').addEventListener('click', (e) => { if (e.target.id === 'photo-modal') document.getElementById('photo-modal').classList.add('hidden'); });

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    try { const { dataUrl, approxKb } = await compressImageFile(file); updatePhotoPreview(dataUrl, `Compressed • ~${approxKb} KB`); showToast('Photo attached'); }
    catch (_) { showToast('Could not read photo'); }
    e.target.value = '';
  };
  document.getElementById('input-camera').addEventListener('change', handlePhoto);
  document.getElementById('input-gallery').addEventListener('change', handlePhoto);
  document.getElementById('btn-remove-photo').addEventListener('click', () => updatePhotoPreview(null));
  document.getElementById('btn-cancel-edit').addEventListener('click', () => { resetMealForm(); switchTab('today'); });
  document.getElementById('btn-delete-entry').addEventListener('click', () => {
    const id = state.editingId; if (!id) return;
    openConfirm('Delete this entry?', 'This meal log and its photo will be removed.', async () => {
      state.meals = state.meals.filter(m => m.id !== id); await removeMeal(id); resetMealForm(); switchTab('today'); showToast('Entry deleted');
    });
  });

  document.getElementById('meal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('meal-title').value.trim();
    if (!title && !state.formPhotoData) { showToast('Add a quick note or photo'); return; }
    const tsVal = document.getElementById('meal-timestamp').value;
    const dt = tsVal ? new Date(tsVal) : new Date();
    const meal = {
      id: state.editingId || `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title || state.formMealType, mealType: state.formMealType, timestamp: dt.toISOString(),
      source: state.formSource, tags: [...state.formTags], hunger: state.formHunger,
      fullness: state.formFullness, energy: state.formEnergy, note: document.getElementById('meal-note').value.trim(),
      photoData: state.formPhotoData, isSample: false
    };
    const idx = state.meals.findIndex(x => x.id === meal.id);
    if (idx >= 0) state.meals[idx] = meal; else state.meals.push(meal);
    await persistMeal(meal); state.selectedDate = toLocalDateStr(dt);
    const wasEdit = !!state.editingId; resetMealForm(); switchTab('today');
    showToast(wasEdit ? 'Entry updated' : 'Logged mindfully');
  });

  document.querySelectorAll('.range-btn').forEach(btn => btn.addEventListener('click', () => { state.trendRange = Number(btn.dataset.range); renderTrends(); }));
  document.getElementById('input-activity-file').addEventListener('change', async (e) => { const f = e.target.files?.[0]; if (f) await handleActivityFileImport(f); e.target.value = ''; });
  document.getElementById('activity-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const date = document.getElementById('act-date').value; if (!date) { showToast('Pick a date'); return; }
    const n = (id) => { const v = document.getElementById(id).value; return v === '' ? null : Number(v); };
    const rec = { date, steps: n('act-steps'), activeMinutes: n('act-minutes'), sleepHours: n('act-sleep'), caloriesBurned: n('act-calories'), weightLbs: n('act-weight'), source: 'manual' };
    if (rec.steps === null && rec.activeMinutes === null && rec.sleepHours === null && rec.caloriesBurned === null && rec.weightLbs === null) { showToast('Enter at least one metric'); return; }
    const idx = state.activity.findIndex(x => x.date === date);
    if (idx >= 0) state.activity[idx] = rec; else state.activity.push(rec);
    await persistActivity(rec); e.target.reset(); document.getElementById('act-date').value = toLocalDateStr(new Date()); renderActivity(); showToast('Daily activity saved');
  });
  document.getElementById('select-cutoff').addEventListener('change', async (e) => {
    state.lateNightCutoff = Number(e.target.value); await persistMeta('lateNightCutoff', state.lateNightCutoff);
    showToast(`Late-night cutoff set to ${formatCutoffLabel(state.lateNightCutoff)}`);
  });

  const clearSampleFlow = () => openConfirm('Clear sample data?', 'Only demo entries will be removed. Your own logs stay untouched.', async () => {
    const rmM = state.meals.filter(m => m.isSample), rmA = state.activity.filter(a => a.source === 'sample');
    state.meals = state.meals.filter(m => !m.isSample); state.activity = state.activity.filter(a => a.source !== 'sample');
    for (const m of rmM) await removeMeal(m.id); for (const a of rmA) await removeActivity(a.date);
    state.sampleCleared = true; await persistMeta('sampleCleared', true);
    renderToday(); renderTrends(); renderActivity(); renderSettings(); showToast('Sample data cleared');
  });
  document.getElementById('btn-clear-sample').addEventListener('click', clearSampleFlow);
  document.getElementById('btn-clear-sample-banner').addEventListener('click', clearSampleFlow);
  document.getElementById('btn-demo-pill').addEventListener('click', () => switchTab('settings'));
  document.getElementById('btn-load-sample').addEventListener('click', async () => {
    const sample = buildSampleData();
    const oldM = state.meals.filter(m => m.isSample), oldA = state.activity.filter(a => a.source === 'sample');
    state.meals = state.meals.filter(m => !m.isSample); state.activity = state.activity.filter(a => a.source !== 'sample');
    for (const m of oldM) await removeMeal(m.id); for (const a of oldA) await removeActivity(a.date);
    state.meals.push(...sample.meals); for (const m of sample.meals) await persistMeal(m);
    for (const a of sample.activity) if (!state.activity.some(x => x.date === a.date)) { state.activity.push(a); await persistActivity(a); }
    state.sampleCleared = false; await persistMeta('sampleCleared', false);
    renderToday(); renderSettings(); updateDemoIndicators(); showToast('Loaded 10-day demo week');
  });

  document.getElementById('btn-export-meals-csv').addEventListener('click', exportMealsCsv);
  document.getElementById('btn-export-activity-csv').addEventListener('click', exportActivityCsv);
  document.getElementById('btn-export-json').addEventListener('click', exportFullJson);
  document.getElementById('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (Array.isArray(data.meals)) for (const m of data.meals) { if (!m.id || !m.timestamp) continue; const i = state.meals.findIndex(x => x.id === m.id); if (i >= 0) state.meals[i] = m; else state.meals.push(m); await persistMeal(m); }
      if (Array.isArray(data.activity)) for (const a of data.activity) { if (!a.date) continue; const i = state.activity.findIndex(x => x.date === a.date); if (i >= 0) state.activity[i] = a; else state.activity.push(a); await persistActivity(a); }
      if (data.settings?.lateNightCutoff) { state.lateNightCutoff = Number(data.settings.lateNightCutoff); await persistMeta('lateNightCutoff', state.lateNightCutoff); }
      if (data.settings?.theme) { applyTheme(data.settings.theme); await persistMeta('theme', data.settings.theme); }
      if (state.meals.some(m => !m.isSample) || state.activity.some(a => a.source !== 'sample')) { state.sampleCleared = true; await persistMeta('sampleCleared', true); }
      renderToday(); renderSettings(); updateDemoIndicators(); showToast(`Backup imported (${state.meals.length} meals)`);
    } catch (_) { showToast('Could not import backup JSON'); }
    e.target.value = '';
  });
  document.getElementById('btn-reset-all').addEventListener('click', () => openConfirm('Reset all data?', 'Erases all meals, photos, and activity logs from this device.', async () => {
    state.meals = []; state.activity = []; await idbClear('meals'); await idbClear('activity');
    state.sampleCleared = true; await persistMeta('sampleCleared', true); saveFallbackLS(); renderSettings(); renderToday(); showToast('All data erased');
  }));
}

async function init() {
  let lsMeta = {}; try { lsMeta = JSON.parse(localStorage.getItem('bitenote_meta') || '{}'); } catch (_) {}
  state.theme = lsMeta.theme || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  state.lateNightCutoff = Number(lsMeta.lateNightCutoff || 21);
  state.sampleCleared = lsMeta.sampleCleared === true;
  if (!state.sampleCleared) { const s = buildSampleData(); state.meals = s.meals; state.activity = s.activity; }
  applyTheme(state.theme); bindEvents(); resetMealForm(); renderToday();
  if (window.lucide) lucide.createIcons();

  db = await openDB();
  let storedMeals = await idbGetAll('meals'), storedAct = await idbGetAll('activity'), storedMeta = await idbGetAll('meta');
  if (!storedMeals) try { storedMeals = JSON.parse(localStorage.getItem('bitenote_meals') || '[]'); } catch (_) { storedMeals = []; }
  if (!storedAct) try { storedAct = JSON.parse(localStorage.getItem('bitenote_activity') || '[]'); } catch (_) { storedAct = []; }
  const metaMap = new Map((storedMeta || []).map(x => [x.key, x.value]));
  state.theme = metaMap.get('theme') || state.theme;
  state.lateNightCutoff = Number(metaMap.get('lateNightCutoff') || state.lateNightCutoff);
  state.sampleCleared = (metaMap.get('sampleCleared') === true) || (lsMeta.sampleCleared === true);
  if (storedMeals.length === 0 && storedAct.length === 0 && !state.sampleCleared) {
    const s = buildSampleData(); state.meals = s.meals; state.activity = s.activity;
    for (const m of state.meals) await persistMeal(m);
    for (const a of state.activity) await persistActivity(a);
  } else { state.meals = storedMeals; state.activity = storedAct; }
  applyTheme(state.theme); resetMealForm(); renderToday();
  if (window.lucide) lucide.createIcons();
}

document.addEventListener('DOMContentLoaded', init);
