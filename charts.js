// BiteNote analytics & zero-dependency HiDPI Canvas 2D charts
function getDayMeals(dateStr) {
  return state.meals
    .filter(m => toLocalDateStr(new Date(m.timestamp)) === dateStr)
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
}
function computeStreak() {
  const activeDates = new Set(state.meals.map(m => toLocalDateStr(new Date(m.timestamp))));
  if (!activeDates.size) return 0;
  let streak = 0, cursor = toLocalDateStr(new Date());
  if (!activeDates.has(cursor)) cursor = shiftDate(cursor, -1);
  while (activeDates.has(cursor)) { streak++; cursor = shiftDate(cursor, -1); }
  return streak;
}
function computeEatingWindow(dayMeals) {
  if (!dayMeals.length) return null;
  const hrs = dayMeals.map(m => getDecimalHour(m.timestamp));
  const first = Math.min(...hrs), last = Math.max(...hrs);
  return { first, last, duration: Math.max(0, last - first), hasLate: last >= state.lateNightCutoff };
}
function getDatesInRange(days) {
  const today = toLocalDateStr(new Date()), arr = [];
  for (let i = days - 1; i >= 0; i--) arr.push(shiftDate(today, -i));
  return arr;
}
function updateDemoIndicators() {
  const hasSample = state.meals.some(m => m.isSample) || state.activity.some(a => a.source === 'sample');
  document.getElementById('demo-banner').classList.toggle('hidden', !hasSample);
  document.getElementById('btn-demo-pill').classList.toggle('hidden', !hasSample);
}
function getChartColors() {
  const isDark = state.theme === 'dark';
  return {
    text: isDark ? '#AEB8B3' : '#62706A',
    grid: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(30,37,35,0.08)',
    sage: isDark ? '#74B4A2' : '#3D6B5E',
    sageSoft: isDark ? 'rgba(116,180,162,0.28)' : 'rgba(61,107,94,0.22)',
    terra: isDark ? '#E29273' : '#C26A4A',
    amber: '#C48A3B',
    card: isDark ? '#1E2523' : '#FFFFFF'
  };
}
function prepCanvas(id) {
  const canvas = document.getElementById(id);
  if (!canvas) return null;
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(200, Math.round(rect.width || 300));
  const h = Math.max(120, Math.round(rect.height || 180));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
  return { ctx, w, h };
}
function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y); ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y); ctx.closePath();
}

function drawFloatingWindowChart(id, labels, winData, colors, cutoff, c) {
  const p = prepCanvas(id); if (!p) return;
  const { ctx, w, h } = p;
  const padL = 36, padR = 10, padT = 10, padB = 24;
  const pw = w - padL - padR, ph = h - padT - padB;
  const yMin = 5, yMax = 24;
  const yOf = v => padT + ((yMax - v) / (yMax - yMin)) * ph;

  ctx.strokeStyle = c.grid; ctx.fillStyle = c.text; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let hr = 6; hr <= 24; hr += 3) {
    const y = yOf(hr);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillText(formatHourDecimal(hr), padL - 5, y);
  }
  const cy = yOf(cutoff);
  ctx.save(); ctx.strokeStyle = c.terra; ctx.lineWidth = 1.25; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(padL, cy); ctx.lineTo(w - padR, cy); ctx.stroke(); ctx.restore();

  const step = pw / Math.max(1, labels.length);
  const bw = Math.min(20, step * 0.62);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const tickEvery = Math.max(1, Math.ceil(labels.length / 7));
  labels.forEach((lbl, i) => {
    const cx = padL + i * step + step / 2;
    const v = winData[i];
    if (v) {
      const y1 = yOf(v[1]), y0 = yOf(v[0]);
      ctx.fillStyle = colors[i];
      roundRectPath(ctx, cx - bw / 2, y1, bw, Math.max(5, y0 - y1), 5);
      ctx.fill();
    }
    if (i % tickEvery === 0 || i === labels.length - 1) {
      ctx.fillStyle = c.text; ctx.fillText(lbl, cx, h - padB + 6);
    }
  });
}

function drawDoughnutChart(id, values, colors, c) {
  const p = prepCanvas(id); if (!p) return;
  const { ctx, w, h } = p;
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.42;
  const total = values.reduce((a, b) => a + b, 0);
  let start = -Math.PI / 2;
  if (!total) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = c.grid; ctx.lineWidth = r * 0.34; ctx.stroke();
    return;
  }
  values.forEach((v, i) => {
    if (!v) return;
    const slice = (v / total) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, start + slice); ctx.closePath();
    ctx.fillStyle = colors[i]; ctx.fill();
    start += slice;
  });
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = c.card; ctx.fill();
}

function drawHorizBarChart(id, labels, values, colors, c) {
  const p = prepCanvas(id); if (!p) return;
  const { ctx, w, h } = p;
  const padL = 74, padR = 26, padT = 8, padB = 10;
  const pw = w - padL - padR, ph = h - padT - padB;
  const maxV = Math.max(1, ...values);
  const step = ph / Math.max(1, labels.length);
  const bh = Math.min(18, step * 0.62);
  ctx.textBaseline = 'middle';
  labels.forEach((lbl, i) => {
    const cy = padT + i * step + step / 2;
    ctx.fillStyle = c.text; ctx.textAlign = 'right';
    ctx.fillText(lbl, padL - 6, cy);
    const bw = Math.max(2, (values[i] / maxV) * pw);
    ctx.fillStyle = colors[i];
    roundRectPath(ctx, padL, cy - bh / 2, bw, bh, 5);
    ctx.fill();
    ctx.fillStyle = c.text; ctx.textAlign = 'left';
    ctx.fillText(String(values[i]), padL + bw + 5, cy);
  });
}

function drawLineChart(id, labels, seriesList, yMin, yMax, c, rightAxisFmt) {
  const p = prepCanvas(id); if (!p) return;
  const { ctx, w, h } = p;
  const padL = 34, padR = rightAxisFmt ? 34 : 10, padT = 22, padB = 24;
  const pw = w - padL - padR, ph = h - padT - padB;
  const xOf = i => padL + (labels.length <= 1 ? pw / 2 : (i / (labels.length - 1)) * pw);

  let lx = padL;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  seriesList.forEach(s => {
    ctx.fillStyle = s.color; ctx.fillRect(lx, 7, 10, 3);
    ctx.fillStyle = c.text; ctx.fillText(s.label, lx + 14, 9);
    lx += ctx.measureText(s.label).width + 28;
  });

  ctx.strokeStyle = c.grid; ctx.textAlign = 'right';
  const ticks = 4;
  for (let t = 0; t <= ticks; t++) {
    const val = yMin + ((yMax - yMin) * t) / ticks;
    const y = padT + ph - (t / ticks) * ph;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillStyle = c.text; ctx.fillText(Number.isInteger(val) ? String(val) : val.toFixed(1), padL - 5, y);
    if (rightAxisFmt) {
      ctx.textAlign = 'left'; ctx.fillStyle = c.terra;
      ctx.fillText(rightAxisFmt(t / ticks), w - padR + 5, y);
      ctx.textAlign = 'right';
    }
  }

  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = c.text;
  const tickEvery = Math.max(1, Math.ceil(labels.length / 7));
  labels.forEach((lbl, i) => {
    if (i % tickEvery === 0 || i === labels.length - 1) ctx.fillText(lbl, xOf(i), h - padB + 6);
  });

  seriesList.forEach(s => {
    const sMin = s.min ?? yMin, sMax = s.max ?? yMax;
    const yOf = v => padT + ph - ((v - sMin) / (sMax - sMin)) * ph;
    ctx.save(); ctx.strokeStyle = s.color; ctx.lineWidth = 2;
    if (s.dashed) ctx.setLineDash([4, 3]);
    ctx.beginPath(); let started = false;
    s.data.forEach((v, i) => {
      if (v === null || v === undefined) return;
      const x = xOf(i), y = yOf(v);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.restore();
    s.data.forEach((v, i) => {
      if (v === null || v === undefined) return;
      ctx.beginPath(); ctx.arc(xOf(i), yOf(v), 3, 0, Math.PI * 2);
      ctx.fillStyle = s.color; ctx.fill();
    });
  });
}

function drawBarLineChart(id, labels, barData, lineData, c) {
  const p = prepCanvas(id); if (!p) return;
  const { ctx, w, h } = p;
  const padL = 34, padR = 34, padT = 22, padB = 24;
  const pw = w - padL - padR, ph = h - padT - padB;
  const maxBar = Math.max(1000, ...barData.filter(Boolean)) * 1.1;
  const step = pw / Math.max(1, labels.length);
  const bw = Math.min(20, step * 0.58);

  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = c.sage; ctx.fillRect(padL, 6, 10, 6);
  ctx.fillStyle = c.text; ctx.fillText('Steps', padL + 14, 9);
  ctx.fillStyle = c.terra; ctx.fillRect(padL + 60, 8, 10, 3);
  ctx.fillStyle = c.text; ctx.fillText('Home-cooked %', padL + 74, 9);

  ctx.strokeStyle = c.grid;
  for (let t = 0; t <= 4; t++) {
    const y = padT + ph - (t / 4) * ph;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillStyle = c.text; ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(((maxBar * t) / 4) / 1000)}k`, padL - 4, y);
    ctx.fillStyle = c.terra; ctx.textAlign = 'left';
    ctx.fillText(`${t * 25}%`, w - padR + 4, y);
  }

  const tickEvery = Math.max(1, Math.ceil(labels.length / 7));
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  labels.forEach((lbl, i) => {
    const cx = padL + i * step + step / 2;
    const bv = barData[i];
    if (bv) {
      const bh = (bv / maxBar) * ph;
      ctx.fillStyle = c.sageSoft;
      roundRectPath(ctx, cx - bw / 2, padT + ph - bh, bw, bh, 4);
      ctx.fill();
      ctx.strokeStyle = c.sage; ctx.lineWidth = 1; ctx.stroke();
    }
    if (i % tickEvery === 0 || i === labels.length - 1) {
      ctx.fillStyle = c.text; ctx.fillText(lbl, cx, h - padB + 6);
    }
  });

  ctx.strokeStyle = c.terra; ctx.lineWidth = 2; ctx.beginPath();
  let started = false;
  lineData.forEach((v, i) => {
    if (v === null || v === undefined) return;
    const cx = padL + i * step + step / 2;
    const y = padT + ph - (v / 100) * ph;
    if (!started) { ctx.moveTo(cx, y); started = true; } else ctx.lineTo(cx, y);
  });
  ctx.stroke();
  lineData.forEach((v, i) => {
    if (v === null || v === undefined) return;
    const cx = padL + i * step + step / 2;
    const y = padT + ph - (v / 100) * ph;
    ctx.beginPath(); ctx.arc(cx, y, 3, 0, Math.PI * 2); ctx.fillStyle = c.terra; ctx.fill();
  });
}

function renderTrends() {
  const dates = getDatesInRange(state.trendRange);
  const dateSet = new Set(dates);
  const rangeMeals = state.meals.filter(m => dateSet.has(toLocalDateStr(new Date(m.timestamp))));
  const c = getChartColors();

  document.querySelectorAll('.range-btn').forEach(b => {
    b.className = `range-btn${Number(b.dataset.range) === state.trendRange ? ' active' : ''}`;
  });
  document.getElementById('chart-cutoff-label').textContent = `${formatHourDecimal(state.lateNightCutoff)} cutoff`;

  const streak = computeStreak();
  const activeDays = dates.filter(d => getDayMeals(d).length > 0).length;
  const windows = dates.map(d => computeEatingWindow(getDayMeals(d))).filter(Boolean);
  const avgWin = windows.length ? windows.reduce((s, w) => s + w.duration, 0) / windows.length : null;
  const lateDays = windows.filter(w => w.hasLate).length;
  const homeCount = rangeMeals.filter(m => m.source === 'Home-cooked').length;
  const homePct = rangeMeals.length ? Math.round((homeCount / rangeMeals.length) * 100) : null;
  const eVals = rangeMeals.map(m => m.energy).filter(v => v != null);
  const fVals = rangeMeals.map(m => m.fullness).filter(v => v != null);

  document.getElementById('kpi-streak').textContent = `${streak}d`;
  document.getElementById('kpi-days-active').textContent = `${activeDays}/${state.trendRange} days logged`;
  document.getElementById('kpi-window').textContent = avgWin !== null ? `${avgWin.toFixed(1)}h` : '—';
  document.getElementById('kpi-late-nights').textContent = lateDays === 1 ? '1 late-night day' : `${lateDays} late-night days`;
  document.getElementById('kpi-home-pct').textContent = homePct !== null ? `${homePct}%` : '—';
  document.getElementById('kpi-home-sub').textContent = `${homeCount} of ${rangeMeals.length} entries`;
  document.getElementById('kpi-energy').textContent = eVals.length ? `${(eVals.reduce((a, b) => a + b, 0) / eVals.length).toFixed(1)}/5` : '—';
  document.getElementById('kpi-fullness').textContent = fVals.length ? `Fullness avg ${(fVals.reduce((a, b) => a + b, 0) / fVals.length).toFixed(1)}` : 'No ratings yet';

  const shortLabels = dates.map(d => parseLocalDate(d).toLocaleDateString([], { month: 'numeric', day: 'numeric' }));
  const winData = dates.map(d => { const w = computeEatingWindow(getDayMeals(d)); return w ? [w.first, Math.max(w.first + 0.4, w.last)] : null; });
  const winColors = dates.map(d => { const w = computeEatingWindow(getDayMeals(d)); return w && w.hasLate ? c.terra : c.sage; });
  drawFloatingWindowChart('chart-window', shortLabels, winData, winColors, state.lateNightCutoff, c);

  const sourceCounts = SOURCES.map(s => rangeMeals.filter(m => m.source === s).length);
  const srcColors = SOURCES.map(s => SOURCE_STYLES[s].color);
  drawDoughnutChart('chart-source', sourceCounts, srcColors, c);
  document.getElementById('source-legend').innerHTML = SOURCES.map((s, i) => {
    const pct = rangeMeals.length ? Math.round((sourceCounts[i] / rangeMeals.length) * 100) : 0;
    return `<div class="row" style="font-size:11px"><span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${srcColors[i]};display:inline-block"></span>${s}</span><strong>${pct}%</strong></div>`;
  }).join('');

  const tagCounts = BALANCE_TAGS.map(t => rangeMeals.filter(m => (m.tags || []).includes(t)).length);
  drawHorizBarChart('chart-tags', BALANCE_TAGS.map(t => `${TAG_EMOJI[t]} ${t}`), tagCounts, BALANCE_TAGS.map(t => (t === 'Sweet' || t === 'Alcohol') ? c.terra : c.sage), c);

  const energySeries = dates.map(d => { const vals = getDayMeals(d).map(m => m.energy).filter(Boolean); return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; });
  const fullSeries = dates.map(d => { const vals = getDayMeals(d).map(m => m.fullness).filter(Boolean); return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; });
  drawLineChart('chart-mood', shortLabels, [
    { label: 'Energy', data: energySeries, color: c.sage },
    { label: 'Fullness', data: fullSeries, color: c.terra, dashed: true }
  ], 1, 5, c);
}

function renderActivity() {
  const c = getChartColors();
  const actDateInput = document.getElementById('act-date');
  if (!actDateInput.value) actDateInput.value = toLocalDateStr(new Date());
  const actMap = new Map(state.activity.map(a => [a.date, a]));
  const dates = getDatesInRange(14).filter(d => actMap.has(d) || getDayMeals(d).length > 0);
  const labels = dates.map(d => parseLocalDate(d).toLocaleDateString([], { month: 'numeric', day: 'numeric' }));

  const lateSleep = [], earlySleep = [], homeSteps = [], outSteps = [];
  dates.forEach(d => {
    const dm = getDayMeals(d), win = computeEatingWindow(dm), nextAct = actMap.get(shiftDate(d, 1));
    if (win && nextAct?.sleepHours) (win.hasLate ? lateSleep : earlySleep).push(nextAct.sleepHours);
    const todayAct = actMap.get(d);
    if (todayAct?.steps && dm.length) (dm.some(m => m.source === 'Dining out' || m.source === 'Takeout') ? outSteps : homeSteps).push(todayAct.steps);
  });
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const insights = [];
  const eS = avg(earlySleep), lS = avg(lateSleep);
  if (eS !== null && lS !== null) insights.push(`After earlier dinners (before ${formatHourDecimal(state.lateNightCutoff)}), next-night sleep averaged <strong>${eS.toFixed(1)}h</strong> vs. <strong>${lS.toFixed(1)}h</strong> after late-night bites (${(eS - lS >= 0 ? '+' : '')}${(eS - lS).toFixed(1)}h).`);
  const hSt = avg(homeSteps), oSt = avg(outSteps);
  if (hSt !== null && oSt !== null) insights.push(`All home-cooked days averaged <strong>${Math.round(hSt).toLocaleString()} steps</strong> vs. <strong>${Math.round(oSt).toLocaleString()} steps</strong> on dining out / takeout days.`);
  document.getElementById('correlation-insights').innerHTML = insights.map(t => `<div class="card" style="font-size:12px;line-height:1.45">${t}</div>`).join('');

  drawLineChart('chart-corr-timing', labels, [
    { label: 'Sleep (h)', data: dates.map(d => actMap.get(shiftDate(d, 1))?.sleepHours ?? null), color: c.sage, min: 0, max: 10 },
    { label: 'Energy', data: dates.map(d => { const v = getDayMeals(d).map(m => m.energy).filter(Boolean); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }), color: c.amber, min: 0, max: 10, dashed: true },
    { label: 'Last bite', data: dates.map(d => { const w = computeEatingWindow(getDayMeals(d)); return w ? w.last : null; }), color: c.terra, min: 17, max: 24 }
  ], 0, 10, c, f => formatHourDecimal(17 + f * 7));

  drawBarLineChart('chart-corr-steps', labels,
    dates.map(d => actMap.get(d)?.steps ?? null),
    dates.map(d => { const dm = getDayMeals(d); return dm.length ? Math.round((dm.filter(m => m.source === 'Home-cooked').length / dm.length) * 100) : null; }),
    c
  );

  const wrap = document.getElementById('activity-table-wrap');
  const sorted = [...state.activity].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  if (!sorted.length) wrap.innerHTML = `<p style="font-size:12px;color:var(--text-faint);text-align:center;padding:12px 0">No activity records yet.</p>`;
  else {
    wrap.innerHTML = `<table><thead><tr><th>Date</th><th class="text-right">Steps</th><th class="text-right">Min</th><th class="text-right">Sleep</th><th></th></tr></thead><tbody>${sorted.map(a => `<tr><td>${a.date.slice(5)} ${a.source === 'sample' ? '<span style="font-size:9px;color:var(--text-faint)">demo</span>' : ''}</td><td class="text-right">${a.steps != null ? Number(a.steps).toLocaleString() : '—'}</td><td class="text-right">${a.activeMinutes != null ? a.activeMinutes : '—'}</td><td class="text-right">${a.sleepHours != null ? a.sleepHours + 'h' : '—'}</td><td class="text-right"><button type="button" data-del-act="${a.date}" class="del-act" style="border:0;background:transparent;color:var(--text-faint);cursor:pointer">✕</button></td></tr>`).join('')}</tbody></table>`;
    wrap.querySelectorAll('.del-act').forEach(btn => btn.addEventListener('click', async () => {
      const d = btn.dataset.delAct; state.activity = state.activity.filter(x => x.date !== d);
      await removeActivity(d); renderActivity(); showToast('Activity entry deleted');
    }));
  }
}
