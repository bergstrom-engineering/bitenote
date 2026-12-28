// BiteNote storage, sample data, CSV import & backup helpers
window.BiteNote = window.BiteNote || {};

// ---------- CONSTANTS ----------
const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Drink'];
const SOURCES = ['Home-cooked', 'Dining out', 'Takeout', 'Packaged/Snack'];
const BALANCE_TAGS = ['Veggies', 'Protein', 'Fruit', 'Sweet', 'Caffeine', 'Alcohol', 'Water'];

const SOURCE_STYLES = {
  'Home-cooked':    { bg: 'bg-sage-50 dark:bg-sage-800/50', text: 'text-sage-700 dark:text-sage-200', border: 'border-sage-200 dark:border-sage-700', color: '#3D6B5E' },
  'Dining out':     { bg: 'bg-terra-50 dark:bg-terra-600/20', text: 'text-terra-600 dark:text-terra-200', border: 'border-terra-200 dark:border-terra-500/40', color: '#C26A4A' },
  'Takeout':        { bg: 'bg-amber-50 dark:bg-amber-500/15', text: 'text-amber-700 dark:text-amber-200', border: 'border-amber-200 dark:border-amber-500/30', color: '#C48A3B' },
  'Packaged/Snack': { bg: 'bg-slatewarm-100 dark:bg-slatewarm-700/60', text: 'text-slatewarm-600 dark:text-slatewarm-200', border: 'border-slatewarm-200 dark:border-slatewarm-600', color: '#7D8B85' }
};

const TAG_EMOJI = { 'Veggies': '🥬', 'Protein': '🥚', 'Fruit': '🫐', 'Sweet': '🍪', 'Caffeine': '☕', 'Alcohol': '🍷', 'Water': '💧' };
const MEAL_ICON = { 'Breakfast': 'sun', 'Lunch': 'utensils', 'Dinner': 'moon-star', 'Snack': 'cookie', 'Drink': 'cup-soda' };

// ---------- APP STATE ----------
const state = {
  activeTab: 'today',
  viewMode: 'day',
  selectedDate: toLocalDateStr(new Date()),
  searchQuery: '',
  activeFilter: 'All',
  trendRange: 7,
  lateNightCutoff: 21,
  theme: 'light',
  sampleCleared: false,
  meals: [],
  activity: [],
  editingId: null,
  formMealType: 'Lunch',
  formSource: 'Home-cooked',
  formTags: [],
  formHunger: null,
  formFullness: null,
  formEnergy: null,
  formPhotoData: null
};
const charts = {};
let db = null;
let toastTimer = null;

// ---------- DATE / TIME HELPERS ----------
function toLocalDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function toDateTimeLocalStr(d) {
  return `${toLocalDateStr(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function shiftDate(dateStr, deltaDays) {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateStr(d);
}
function formatShortTime(iso) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function formatHourDecimal(hr) {
  if (hr === null || hr === undefined || isNaN(hr)) return '—';
  const h = Math.floor(hr) % 24;
  const m = Math.round((hr - Math.floor(hr)) * 60);
  const ampm = h >= 12 ? 'p' : 'a';
  const h12 = h % 12 || 12;
  return m === 0 ? `${h12}${ampm}` : `${h12}:${String(m).padStart(2, '0')}${ampm}`;
}
function formatCutoffLabel(hr) {
  const h = Math.floor(hr);
  const m = Math.round((hr - h) * 60);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
function getDecimalHour(iso) {
  const d = new Date(iso);
  return d.getHours() + d.getMinutes() / 60;
}
function formatDateHeading(dateStr) {
  const today = toLocalDateStr(new Date());
  const d = parseLocalDate(dateStr);
  if (dateStr === today) return `Today · ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  if (dateStr === shiftDate(today, -1)) return `Yesterday · ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[s]));
}

// ---------- STORAGE (IndexedDB + localStorage fallback) ----------
function openDB() {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => { if (!settled) { settled = true; resolve(val); } };
    setTimeout(() => finish(null), 2500);
    try {
      if (!('indexedDB' in window)) return finish(null);
      const req = indexedDB.open('bitenote_db', 1);
      req.onupgradeneeded = (e) => {
        const idb = e.target.result;
        if (!idb.objectStoreNames.contains('meals')) idb.createObjectStore('meals', { keyPath: 'id' });
        if (!idb.objectStoreNames.contains('activity')) idb.createObjectStore('activity', { keyPath: 'date' });
        if (!idb.objectStoreNames.contains('meta')) idb.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => finish(req.result);
      req.onerror = () => finish(null);
    } catch (_) { finish(null); }
  });
}
function idbGetAll(storeName) {
  return new Promise((resolve) => {
    if (!db) return resolve(null);
    try {
      const req = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve(null);
    } catch (_) { resolve(null); }
  });
}
function idbPut(storeName, item) {
  return new Promise((resolve) => {
    if (!db) return resolve(false);
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) { resolve(false); }
  });
}
function idbDelete(storeName, key) {
  return new Promise((resolve) => {
    if (!db) return resolve(false);
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) { resolve(false); }
  });
}
function idbClear(storeName) {
  return new Promise((resolve) => {
    if (!db) return resolve(false);
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) { resolve(false); }
  });
}
function saveFallbackLS() {
  try {
    localStorage.setItem('bitenote_meta', JSON.stringify({
      theme: state.theme, lateNightCutoff: state.lateNightCutoff,
      sampleCleared: state.sampleCleared === true, initialized: true
    }));
    if (!db) {
      localStorage.setItem('bitenote_meals', JSON.stringify(state.meals));
      localStorage.setItem('bitenote_activity', JSON.stringify(state.activity));
    }
  } catch (_) {}
}
async function persistMeal(meal) { await idbPut('meals', meal); saveFallbackLS(); }
async function removeMeal(id) { await idbDelete('meals', id); saveFallbackLS(); }
async function persistActivity(rec) { await idbPut('activity', rec); saveFallbackLS(); }
async function removeActivity(date) { await idbDelete('activity', date); saveFallbackLS(); }
async function persistMeta(key, value) { await idbPut('meta', { key, value }); saveFallbackLS(); }

// ---------- DEMO THUMBNAILS & SAMPLE DATA ----------
function makeDemoThumb(bgHex, accentHex, glyphType) {
  let icon = '';
  if (glyphType === 'bowl') icon = `<path d="M22 44h36c0 11-8 19-18 19S22 55 22 44z" fill="${accentHex}"/><circle cx="34" cy="40" r="5" fill="#F7F5F0" fill-opacity="0.85"/><circle cx="44" cy="39" r="6" fill="#E3B89C"/><rect x="20" y="42" width="40" height="4" rx="2" fill="#FFFFFF" fill-opacity="0.6"/>`;
  else if (glyphType === 'cup') icon = `<rect x="28" y="30" width="22" height="28" rx="5" fill="${accentHex}"/><path d="M50 35h4a5 5 0 010 10h-4" fill="none" stroke="${accentHex}" stroke-width="4" stroke-linecap="round"/>`;
  else if (glyphType === 'plate') icon = `<circle cx="40" cy="40" r="21" fill="#FFFFFF" fill-opacity="0.85"/><circle cx="40" cy="40" r="15" fill="${accentHex}" fill-opacity="0.28"/><circle cx="34" cy="36" r="5" fill="${accentHex}"/><circle cx="46" cy="42" r="6" fill="#5D8C7D"/>`;
  else icon = `<circle cx="40" cy="42" r="15" fill="${accentHex}"/><path d="M40 27c0-6 6-9 10-7-1 5-4 8-10 7z" fill="#3D6B5E"/>`;
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="16" fill="${bgHex}"/>${icon}</svg>`);
}

function buildSampleData() {
  const today = toLocalDateStr(new Date());
  const makeIso = (daysAgo, hh, mm) => {
    const d = parseLocalDate(shiftDate(today, -daysAgo));
    d.setHours(hh, mm, 0, 0);
    return d.toISOString();
  };
  const meals = [];
  const add = (daysAgo, hh, mm, mealType, title, source, tags, hunger, fullness, energy, note, thumb) => {
    meals.push({ id: `sample_${daysAgo}_${hh}_${mm}`, mealType, title, timestamp: makeIso(daysAgo, hh, mm), source, tags, hunger, fullness, energy, note, photoData: thumb || null, isSample: true });
  };
  const tBowl = makeDemoThumb('#E6EFEA', '#3D6B5E', 'bowl');
  const tCup = makeDemoThumb('#F2E9E2', '#8B624C', 'cup');
  const tPlate = makeDemoThumb('#F5E6DE', '#C26A4A', 'plate');
  const tSnack = makeDemoThumb('#EDEFE8', '#7FA07A', 'snack');

  add(0, 8, 10, 'Breakfast', 'Sourdough toast, eggs & avocado', 'Home-cooked', ['Protein', 'Veggies', 'Caffeine', 'Water'], 4, 4, 4, 'Calm morning start at home.', tPlate);
  add(0, 12, 40, 'Lunch', 'Leftover lemon herb chicken bowl', 'Home-cooked', ['Protein', 'Veggies', 'Water'], 4, 4, 4, 'Sustained afternoon energy.', tBowl);
  add(0, 15, 25, 'Snack', 'Apple slices & peanut butter', 'Home-cooked', ['Fruit', 'Protein'], 3, 3, 4, '', tSnack);
  add(0, 18, 55, 'Dinner', 'Salmon, roasted broccoli & wild rice', 'Home-cooked', ['Protein', 'Veggies', 'Water'], 4, 4, 4, 'Felt really good afterwards.', tPlate);
  add(1, 7, 50, 'Breakfast', 'Coffee & oat milk latte', 'Home-cooked', ['Caffeine'], 2, 2, 3, 'Busy morning, light start.', tCup);
  add(1, 13, 10, 'Lunch', 'Mediterranean wrap & side salad', 'Dining out', ['Veggies', 'Protein', 'Water'], 5, 4, 4, 'Lunch with a friend.', tPlate);
  add(1, 19, 30, 'Dinner', 'Thai green curry & jasmine rice', 'Takeout', ['Veggies', 'Protein'], 4, 5, 3, 'Delicious, slightly too full.', tBowl);
  add(1, 21, 50, 'Snack', 'Dark chocolate squares & tea', 'Packaged/Snack', ['Sweet'], 2, 3, 2, 'Watching a movie late.', tSnack);
  add(2, 8, 25, 'Breakfast', 'Greek yogurt, berries & walnuts', 'Home-cooked', ['Protein', 'Fruit', 'Caffeine'], 3, 4, 4, 'Quick and balanced.', tBowl);
  add(2, 12, 30, 'Lunch', 'Turkey & greens sandwich', 'Home-cooked', ['Protein', 'Veggies', 'Water'], 4, 4, 4, '', tPlate);
  add(2, 18, 40, 'Dinner', 'Homemade chili & cornbread', 'Home-cooked', ['Protein', 'Veggies'], 4, 4, 4, 'Cozy evening meal.', tBowl);
  add(3, 9, 0, 'Breakfast', 'Veggie scramble & drip coffee', 'Home-cooked', ['Protein', 'Veggies', 'Caffeine'], 3, 4, 4, '', tPlate);
  add(3, 13, 45, 'Lunch', 'Bistro soup & half panini', 'Dining out', ['Veggies', 'Water'], 4, 4, 3, '', tBowl);
  add(3, 20, 15, 'Dinner', 'Wood-fired pizza & arugula salad', 'Dining out', ['Veggies', 'Alcohol'], 4, 5, 3, 'Fun night out.', tPlate);
  add(3, 22, 10, 'Snack', 'Handful of sea salt chips', 'Packaged/Snack', ['Sweet'], 2, 4, 2, 'Late snack.', tSnack);
  add(4, 8, 0, 'Breakfast', 'Oatmeal with banana & cinnamon', 'Home-cooked', ['Fruit', 'Caffeine', 'Water'], 3, 4, 4, '', tBowl);
  add(4, 12, 20, 'Lunch', 'Quinoa & sweet potato salad', 'Home-cooked', ['Veggies', 'Protein', 'Water'], 4, 4, 5, 'Great afternoon focus!', tBowl);
  add(4, 16, 0, 'Snack', 'Cottage cheese & pineapple', 'Home-cooked', ['Protein', 'Fruit'], 3, 3, 4, '', tSnack);
  add(4, 18, 45, 'Dinner', 'Stir-fry tofu, snap peas & rice', 'Home-cooked', ['Protein', 'Veggies'], 4, 4, 4, '', tPlate);
  add(5, 8, 30, 'Breakfast', 'Iced coffee & croissant', 'Dining out', ['Caffeine', 'Sweet'], 3, 3, 3, 'Weekend cafe treat.', tCup);
  add(5, 13, 0, 'Lunch', 'Fish tacos & slaw', 'Dining out', ['Protein', 'Veggies'], 4, 4, 4, '', tPlate);
  add(5, 19, 10, 'Dinner', 'Pasta puttanesca & green salad', 'Home-cooked', ['Veggies', 'Water'], 4, 4, 4, '', tBowl);
  add(6, 7, 45, 'Breakfast', 'Spinach berry protein smoothie', 'Home-cooked', ['Veggies', 'Fruit', 'Protein', 'Water'], 3, 4, 5, '', tCup);
  add(6, 12, 50, 'Lunch', 'Leftover veggie grain bowl', 'Home-cooked', ['Veggies', 'Protein'], 4, 4, 4, '', tBowl);
  add(6, 19, 0, 'Dinner', 'Grilled chicken & asparagus', 'Home-cooked', ['Protein', 'Veggies'], 4, 4, 4, '', tPlate);
  add(7, 8, 15, 'Breakfast', 'Eggs on rye & matcha latte', 'Home-cooked', ['Protein', 'Caffeine'], 4, 4, 4, '', tPlate);
  add(7, 13, 15, 'Lunch', 'Sushi lunch box & miso soup', 'Takeout', ['Protein', 'Water'], 4, 4, 4, '', tBowl);
  add(7, 19, 45, 'Dinner', 'Burgers & sweet potato fries', 'Dining out', ['Protein', 'Alcohol'], 4, 5, 3, 'Dinner out.', tPlate);
  add(7, 21, 35, 'Snack', 'Scoop of vanilla ice cream', 'Packaged/Snack', ['Sweet'], 2, 4, 2, '', tSnack);
  add(8, 8, 5, 'Breakfast', 'Yogurt parfait & black coffee', 'Home-cooked', ['Protein', 'Fruit', 'Caffeine'], 3, 4, 4, '', tBowl);
  add(8, 12, 35, 'Lunch', 'Lentil soup & sourdough', 'Home-cooked', ['Veggies', 'Protein', 'Water'], 4, 4, 4, '', tBowl);
  add(8, 18, 30, 'Dinner', 'Sheet-pan sausage & peppers', 'Home-cooked', ['Protein', 'Veggies'], 4, 4, 4, '', tPlate);
  add(9, 8, 20, 'Breakfast', 'Overnight oats & blueberries', 'Home-cooked', ['Fruit', 'Caffeine', 'Water'], 3, 4, 4, '', tBowl);
  add(9, 13, 0, 'Lunch', 'Caesar salad with grilled shrimp', 'Home-cooked', ['Protein', 'Veggies'], 4, 4, 4, '', tPlate);
  add(9, 19, 20, 'Dinner', 'Ramen takeout', 'Takeout', ['Protein'], 5, 5, 3, 'Warm & comforting.', tBowl);

  const activity = [
    [0, 8450, 46, 2140, 7.6], [1, 6120, 28, 1960, 6.4], [2, 9680, 58, 2290, 7.8],
    [3, 5340, 22, 1890, 6.2], [4, 10240, 64, 2340, 8.1], [5, 7890, 41, 2100, 7.4],
    [6, 9120, 52, 2220, 7.9], [7, 6480, 31, 1990, 6.5], [8, 8760, 49, 2180, 7.7],
    [9, 7150, 35, 2040, 7.1]
  ].map(([daysAgo, steps, activeMinutes, caloriesBurned, sleepHours]) => ({
    date: shiftDate(today, -daysAgo), steps, activeMinutes, caloriesBurned, sleepHours, weightLbs: null, source: 'sample'
  }));
  return { meals, activity };
}

// ---------- CSV PARSER FOR GOOGLE FIT / HEALTH CONNECT ----------
function parseCsvLine(line) {
  const res = []; let cur = ''; let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } else inQuotes = !inQuotes; }
    else if (ch === ',' && !inQuotes) { res.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  res.push(cur.trim()); return res;
}

async function handleActivityFileImport(file) {
  try {
    const text = await file.text();
    let importedCount = 0;
    if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
      const parsed = JSON.parse(text);
      const rows = Array.isArray(parsed) ? parsed : (parsed.activity || parsed.records || parsed.data || []);
      for (const r of rows) {
        const rawDate = r.date || r.Date || r.day || (r.startTime ? String(r.startTime).slice(0, 10) : null);
        if (!rawDate || !/^\d{4}-\d{2}-\d{2}/.test(rawDate)) continue;
        const date = rawDate.slice(0, 10);
        const rec = {
          date,
          steps: r.steps ?? r.stepCount ?? r['Step count'] ?? null,
          activeMinutes: r.activeMinutes ?? r.moveMinutes ?? r['Move Minutes count'] ?? null,
          caloriesBurned: r.caloriesBurned ?? r.calories ?? r['Calories (kcal)'] ?? null,
          sleepHours: r.sleepHours ?? (r.sleepMinutes ? Number((r.sleepMinutes / 60).toFixed(1)) : null),
          weightLbs: r.weightLbs ?? r.weight ?? null,
          source: 'health_connect'
        };
        const idx = state.activity.findIndex(x => x.date === date);
        if (idx >= 0) state.activity[idx] = { ...state.activity[idx], ...rec }; else state.activity.push(rec);
        await persistActivity(rec); importedCount++;
      }
    } else {
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) throw new Error('CSV appears empty.');
      const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
      const findCol = (kw) => headers.findIndex(h => kw.some(k => h.includes(k)));
      const dateIdx = findCol(['date', 'day', 'start time']);
      const stepsIdx = findCol(['step count', 'steps']);
      const minIdx = findCol(['move minutes', 'active minutes', 'active duration']);
      const calIdx = findCol(['calories', 'energy']);
      const sleepIdx = findCol(['sleep', 'asleep']);
      const weightIdx = findCol(['weight']);
      if (dateIdx < 0) throw new Error('No Date column found.');
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const dMatch = (cols[dateIdx] || '').match(/(\d{4})-(\d{2})-(\d{2})/);
        if (!dMatch) continue;
        const date = `${dMatch[1]}-${dMatch[2]}-${dMatch[3]}`;
        const toNum = (idx) => { if (idx < 0 || !cols[idx]) return null; const n = parseFloat(cols[idx]); return isNaN(n) ? null : n; };
        let sleepHours = toNum(sleepIdx);
        if (sleepHours !== null && sleepHours > 24) sleepHours = sleepHours > 10000 ? Number((sleepHours / 3600000).toFixed(1)) : Number((sleepHours / 60).toFixed(1));
        const rec = {
          date,
          steps: toNum(stepsIdx) !== null ? Math.round(toNum(stepsIdx)) : null,
          activeMinutes: toNum(minIdx) !== null ? Math.round(toNum(minIdx)) : null,
          caloriesBurned: toNum(calIdx) !== null ? Math.round(toNum(calIdx)) : null,
          sleepHours, weightLbs: toNum(weightIdx), source: 'google_fit'
        };
        const idx = state.activity.findIndex(x => x.date === date);
        if (idx >= 0) {
          state.activity[idx] = { ...state.activity[idx], ...Object.fromEntries(Object.entries(rec).filter(([, v]) => v !== null)) };
          await persistActivity(state.activity[idx]);
        } else { state.activity.push(rec); await persistActivity(rec); }
        importedCount++;
      }
    }
    showToast(importedCount > 0 ? `Imported ${importedCount} activity days` : 'No matching rows found');
    if (importedCount > 0) renderActivity();
  } catch (err) {
    showToast('Import failed: ' + (err.message || 'invalid file'));
  }
}

// ---------- EXPORT HELPERS ----------
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function exportMealsCsv() {
  const headers = ['Date', 'Time', 'Meal Type', 'Title', 'Source', 'Balance Tags', 'Hunger', 'Fullness', 'Energy', 'Note', 'Demo'];
  const rows = [...state.meals].sort((a, b) => a.timestamp.localeCompare(b.timestamp)).map(m => {
    const d = new Date(m.timestamp);
    return [toLocalDateStr(d), d.toTimeString().slice(0, 5), m.mealType, m.title, m.source, (m.tags || []).join('; '), m.hunger ?? '', m.fullness ?? '', m.energy ?? '', m.note || '', m.isSample ? 'yes' : 'no'].map(csvCell).join(',');
  });
  downloadFile(`bitenote-meals-${toLocalDateStr(new Date())}.csv`, [headers.join(','), ...rows].join('\n'), 'text/csv');
  showToast('Exported meals CSV');
}
function exportActivityCsv() {
  const headers = ['Date', 'Steps', 'Active Minutes', 'Calories Burned', 'Sleep Hours', 'Weight lbs', 'Source'];
  const rows = [...state.activity].sort((a, b) => a.date.localeCompare(b.date)).map(a =>
    [a.date, a.steps ?? '', a.activeMinutes ?? '', a.caloriesBurned ?? '', a.sleepHours ?? '', a.weightLbs ?? '', a.source || ''].map(csvCell).join(',')
  );
  downloadFile(`bitenote-activity-${toLocalDateStr(new Date())}.csv`, [headers.join(','), ...rows].join('\n'), 'text/csv');
  showToast('Exported activity CSV');
}
function exportFullJson() {
  const payload = { app: 'BiteNote', exportedAt: new Date().toISOString(), settings: { lateNightCutoff: state.lateNightCutoff, theme: state.theme }, meals: state.meals, activity: state.activity };
  downloadFile(`bitenote-backup-${toLocalDateStr(new Date())}.json`, JSON.stringify(payload, null, 2), 'application/json');
  showToast('Downloaded JSON backup');
}
