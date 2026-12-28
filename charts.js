// BiteNote analytics, Trends & Activity correlation charts
function getDayMeals(dateStr) {
  return state.meals
    .filter(m => toLocalDateStr(new Date(m.timestamp)) === dateStr)
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
}
function computeStreak() {
  const activeDates = new Set(state.meals.map(m => toLocalDateStr(new Date(m.timestamp))));
  if (activeDates.size === 0) return 0;
  let streak = 0;
  let cursor = toLocalDateStr(new Date());
  if (!activeDates.has(cursor)) cursor = shiftDate(cursor, -1);
  while (activeDates.has(cursor)) { streak++; cursor = shiftDate(cursor, -1); }
  return streak;
}
function computeEatingWindow(dayMeals) {
  if (!dayMeals.length) return null;
  const hrs = dayMeals.map(m => getDecimalHour(m.timestamp));
  const first = Math.min(...hrs);
  const last = Math.max(...hrs);
  return { first, last, duration: Math.max(0, last - first), hasLate: last >= state.lateNightCutoff };
}
function getDatesInRange(days) {
  const today = toLocalDateStr(new Date());
  const arr = [];
  for (let i = days - 1; i >= 0; i--) arr.push(shiftDate(today, -i));
  return arr;
}
function updateDemoIndicators() {
  const hasSample = state.meals.some(m => m.isSample) || state.activity.some(a => a.source === 'sample');
  document.getElementById('demo-banner').classList.toggle('hidden', !hasSample);
  document.getElementById('btn-demo-pill').classList.toggle('hidden', !hasSample);
}
function destroyChart(key) {
  if (charts[key]) { charts[key].destroy(); charts[key] = null; }
}
function getChartColors() {
  const isDark = state.theme === 'dark';
  return {
    text: isDark ? '#AEB8B3' : '#62706A',
    grid: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(30,37,35,0.07)',
    sage: isDark ? '#74B4A2' : '#3D6B5E',
    sageSoft: isDark ? 'rgba(116,180,162,0.28)' : 'rgba(61,107,94,0.22)',
    terra: isDark ? '#E29273' : '#C26A4A',
    amber: '#C48A3B',
    slate: isDark ? '#82908A' : '#7D8B85'
  };
}

function renderTrends() {
  const dates = getDatesInRange(state.trendRange);
  const dateSet = new Set(dates);
  const rangeMeals = state.meals.filter(m => dateSet.has(toLocalDateStr(new Date(m.timestamp))));
  const c = getChartColors();

  document.querySelectorAll('.range-btn').forEach(b => {
    const active = Number(b.dataset.range) === state.trendRange;
    b.className = `range-btn text-xs font-medium px-2.5 py-1.5 rounded-[10px] tap-scale ${active ? 'bg-white dark:bg-slatewarm-700 text-slatewarm-900 dark:text-white shadow-sm' : 'text-slatewarm-600 dark:text-slatewarm-300'}`;
  });
  document.getElementById('chart-cutoff-label').textContent = `${formatHourDecimal(state.lateNightCutoff)} cutoff`;

  const streak = computeStreak();
  const activeDays = dates.filter(d => getDayMeals(d).length > 0).length;
  const windows = dates.map(d => computeEatingWindow(getDayMeals(d))).filter(Boolean);
  const avgWin = windows.length ? windows.reduce((s, w) => s + w.duration, 0) / windows.length : null;
  const lateDays = windows.filter(w => w.hasLate).length;
  const homeCount = rangeMeals.filter(m => m.source === 'Home-cooked').length;
  const homePct = rangeMeals.length ? Math.round((homeCount / rangeMeals.length) * 100) : null;
  const energyVals = rangeMeals.map(m => m.energy).filter(v => v !== null && v !== undefined);
  const fullVals = rangeMeals.map(m => m.fullness).filter(v => v !== null && v !== undefined);
  const avgEnergy = energyVals.length ? (energyVals.reduce((a, b) => a + b, 0) / energyVals.length).toFixed(1) : null;
  const avgFull = fullVals.length ? (fullVals.reduce((a, b) => a + b, 0) / fullVals.length).toFixed(1) : null;

  document.getElementById('kpi-streak').textContent = `${streak}d`;
  document.getElementById('kpi-days-active').textContent = `${activeDays}/${state.trendRange} days logged`;
  document.getElementById('kpi-window').textContent = avgWin !== null ? `${avgWin.toFixed(1)}h` : '—';
  document.getElementById('kpi-late-nights').textContent = lateDays === 1 ? '1 late-night day' : `${lateDays} late-night days`;
  document.getElementById('kpi-home-pct').textContent = homePct !== null ? `${homePct}%` : '—';
  document.getElementById('kpi-home-sub').textContent = `${homeCount} of ${rangeMeals.length} entries`;
  document.getElementById('kpi-energy').textContent = avgEnergy !== null ? `${avgEnergy}/5` : '—';
  document.getElementById('kpi-fullness').textContent = avgFull !== null ? `Fullness avg ${avgFull}` : 'No ratings yet';

  const shortLabels = dates.map(d => parseLocalDate(d).toLocaleDateString([], { month: 'numeric', day: 'numeric' }));

  destroyChart('window');
  const winData = dates.map(d => {
    const w = computeEatingWindow(getDayMeals(d));
    return w ? [Number(w.first.toFixed(2)), Number(Math.max(w.first + 0.35, w.last).toFixed(2))] : null;
  });
  const winColors = dates.map(d => {
    const w = computeEatingWindow(getDayMeals(d));
    return w && w.hasLate ? c.terra : c.sage;
  });
  const cutoffPlugin = {
    id: 'cutoffLine',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: { left, right }, scales: { y } } = chart;
      const yPos = y.getPixelForValue(state.lateNightCutoff);
      ctx.save(); ctx.strokeStyle = c.terra; ctx.lineWidth = 1.25; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(left, yPos); ctx.lineTo(right, yPos); ctx.stroke(); ctx.restore();
    }
  };
  charts.window = new Chart(document.getElementById('chart-window'), {
    type: 'bar',
    data: { labels: shortLabels, datasets: [{ label: 'Eating Window', data: winData, backgroundColor: winColors, borderRadius: 6, borderSkipped: false, barPercentage: 0.65 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ctx.raw ? `${formatHourDecimal(ctx.raw[0])} → ${formatHourDecimal(ctx.raw[1])} (${(ctx.raw[1] - ctx.raw[0]).toFixed(1)}h)` : 'No logs' } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: c.text, font: { size: 10 }, maxTicksLimit: 8 } },
        y: { min: 5, max: 24, grid: { color: c.grid }, ticks: { color: c.text, font: { size: 10 }, stepSize: 3, callback: v => formatHourDecimal(v) } }
      }
    },
    plugins: [cutoffPlugin]
  });

  destroyChart('source');
  const sourceCounts = SOURCES.map(s => rangeMeals.filter(m => m.source === s).length);
  const srcColors = SOURCES.map(s => SOURCE_STYLES[s].color);
  charts.source = new Chart(document.getElementById('chart-source'), {
    type: 'doughnut',
    data: { labels: SOURCES, datasets: [{ data: sourceCounts.some(x => x > 0) ? sourceCounts : [1], backgroundColor: sourceCounts.some(x => x > 0) ? srcColors : [c.grid], borderWidth: 0, cutout: '66%' }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: rangeMeals.length > 0 } } }
  });
  document.getElementById('source-legend').innerHTML = SOURCES.map((s, i) => {
    const pct = rangeMeals.length ? Math.round((sourceCounts[i] / rangeMeals.length) * 100) : 0;
    return `<div class="flex items-center justify-between gap-1.5"><div class="flex items-center gap-1.5 min-w-0"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${srcColors[i]}"></span><span class="truncate text-slatewarm-600 dark:text-slatewarm-300 text-[11px]">${s}</span></div><span class="font-semibold text-slatewarm-800 dark:text-white text-[11px]">${pct}%</span></div>`;
  }).join('');

  destroyChart('tags');
  const tagCounts = BALANCE_TAGS.map(t => rangeMeals.filter(m => (m.tags || []).includes(t)).length);
  charts.tags = new Chart(document.getElementById('chart-tags'), {
    type: 'bar',
    data: { labels: BALANCE_TAGS.map(t => `${TAG_EMOJI[t]} ${t}`), datasets: [{ data: tagCounts, backgroundColor: BALANCE_TAGS.map(t => (t === 'Sweet' || t === 'Alcohol') ? c.terra : c.sage), borderRadius: 6, barPercentage: 0.65 }] },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, grid: { color: c.grid }, ticks: { color: c.text, font: { size: 10 }, precision: 0 } },
        y: { grid: { display: false }, ticks: { color: c.text, font: { size: 11 } } }
      }
    }
  });

  destroyChart('mood');
  const energySeries = dates.map(d => { const vals = getDayMeals(d).map(m => m.energy).filter(Boolean); return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null; });
  const fullSeries = dates.map(d => { const vals = getDayMeals(d).map(m => m.fullness).filter(Boolean); return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null; });
  charts.mood = new Chart(document.getElementById('chart-mood'), {
    type: 'line',
    data: {
      labels: shortLabels,
      datasets: [
        { label: 'Energy / Mood', data: energySeries, borderColor: c.sage, backgroundColor: c.sageSoft, spanGaps: true, tension: 0.35, pointRadius: 3.5, fill: true },
        { label: 'Fullness', data: fullSeries, borderColor: c.terra, backgroundColor: 'transparent', spanGaps: true, tension: 0.35, pointRadius: 3.5, borderDash: [4, 3] }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: c.text, font: { size: 11 }, boxWidth: 12 } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: c.text, font: { size: 10 }, maxTicksLimit: 8 } },
        y: { min: 1, max: 5, grid: { color: c.grid }, ticks: { color: c.text, font: { size: 10 }, stepSize: 1 } }
      }
    }
  });
}

function renderActivity() {
  const c = getChartColors();
  const actDateInput = document.getElementById('act-date');
  if (!actDateInput.value) actDateInput.value = toLocalDateStr(new Date());
  const actMap = new Map(state.activity.map(a => [a.date, a]));
  const dates = getDatesInRange(14).filter(d => actMap.has(d) || getDayMeals(d).length > 0);
  const labels = dates.map(d => parseLocalDate(d).toLocaleDateString([], { month: 'numeric', day: 'numeric' }));

  const lateNextSleep = [], earlyNextSleep = [], homeSteps = [], outSteps = [];
  dates.forEach(d => {
    const dm = getDayMeals(d);
    const win = computeEatingWindow(dm);
    const nextAct = actMap.get(shiftDate(d, 1));
    if (win && nextAct?.sleepHours) {
      if (win.hasLate) lateNextSleep.push(nextAct.sleepHours);
      else earlyNextSleep.push(nextAct.sleepHours);
    }
    const todayAct = actMap.get(d);
    if (todayAct?.steps && dm.length) {
      if (dm.some(m => m.source === 'Dining out' || m.source === 'Takeout')) outSteps.push(todayAct.steps);
      else homeSteps.push(todayAct.steps);
    }
  });
  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  const insights = [];
  const eSleep = avg(earlyNextSleep), lSleep = avg(lateNextSleep);
  if (eSleep !== null && lSleep !== null) {
    const diff = (eSleep - lSleep).toFixed(1);
    insights.push(`After earlier dinners (before ${formatHourDecimal(state.lateNightCutoff)}), next-night sleep averaged <strong>${eSleep.toFixed(1)}h</strong> vs. <strong>${lSleep.toFixed(1)}h</strong> after late-night bites (${diff >= 0 ? '+' : ''}${diff}h).`);
  }
  const hSt = avg(homeSteps), oSt = avg(outSteps);
  if (hSt !== null && oSt !== null) {
    insights.push(`Days with all home-cooked meals averaged <strong>${Math.round(hSt).toLocaleString()} steps</strong> vs. <strong>${Math.round(oSt).toLocaleString()} steps</strong> on dining out / takeout days.`);
  }
  document.getElementById('correlation-insights').innerHTML = insights.map(txt =>
    `<div class="rounded-2xl bg-white dark:bg-slatewarm-800 border border-sage-200/70 dark:border-sage-700/60 p-3 flex items-start gap-2.5 shadow-sm"><p class="text-xs text-slatewarm-700 dark:text-slatewarm-200 leading-relaxed">${txt}</p></div>`
  ).join('');

  destroyChart('corrTiming');
  const lastBiteSeries = dates.map(d => { const w = computeEatingWindow(getDayMeals(d)); return w ? Number(w.last.toFixed(2)) : null; });
  const nextSleepSeries = dates.map(d => actMap.get(shiftDate(d, 1))?.sleepHours ?? null);
  const energySeries = dates.map(d => { const vals = getDayMeals(d).map(m => m.energy).filter(Boolean); return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null; });
  charts.corrTiming = new Chart(document.getElementById('chart-corr-timing'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'Last bite (hr)', data: lastBiteSeries, borderColor: c.terra, backgroundColor: 'transparent', yAxisID: 'yTime', tension: 0.3, spanGaps: true, pointRadius: 3 },
        { label: 'Next sleep (h)', data: nextSleepSeries, borderColor: c.sage, backgroundColor: c.sageSoft, yAxisID: 'ySleep', tension: 0.3, spanGaps: true, pointRadius: 3, fill: true },
        { label: 'Energy (1-5)', data: energySeries, borderColor: c.amber, backgroundColor: 'transparent', borderDash: [4, 3], yAxisID: 'ySleep', tension: 0.3, spanGaps: true, pointRadius: 2.5 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: c.text, font: { size: 10 }, boxWidth: 10 } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: c.text, font: { size: 10 }, maxTicksLimit: 7 } },
        yTime: { position: 'left', min: 17, max: 24, grid: { color: c.grid }, ticks: { color: c.terra, font: { size: 10 }, callback: v => formatHourDecimal(v) } },
        ySleep: { position: 'right', min: 0, max: 10, grid: { display: false }, ticks: { color: c.sage, font: { size: 10 } } }
      }
    }
  });

  destroyChart('corrSteps');
  const stepSeries = dates.map(d => actMap.get(d)?.steps ?? null);
  const homeDayPct = dates.map(d => { const dm = getDayMeals(d); return dm.length ? Math.round((dm.filter(m => m.source === 'Home-cooked').length / dm.length) * 100) : null; });
  charts.corrSteps = new Chart(document.getElementById('chart-corr-steps'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Steps', data: stepSeries, backgroundColor: c.sageSoft, borderColor: c.sage, borderWidth: 1, borderRadius: 6, yAxisID: 'ySteps' },
        { label: 'Home-cooked %', type: 'line', data: homeDayPct, borderColor: c.terra, backgroundColor: 'transparent', tension: 0.3, spanGaps: true, pointRadius: 3, yAxisID: 'yPct' }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: c.text, font: { size: 10 }, boxWidth: 10 } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: c.text, font: { size: 10 }, maxTicksLimit: 7 } },
        ySteps: { position: 'left', beginAtZero: true, grid: { color: c.grid }, ticks: { color: c.text, font: { size: 10 }, callback: v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v } },
        yPct: { position: 'right', min: 0, max: 100, grid: { display: false }, ticks: { color: c.terra, font: { size: 10 }, callback: v => `${v}%` } }
      }
    }
  });

  const wrap = document.getElementById('activity-table-wrap');
  const sortedAct = [...state.activity].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  if (!sortedAct.length) {
    wrap.innerHTML = `<p class="text-xs text-slatewarm-400 text-center py-4">No activity records yet. Import a CSV or log manually above.</p>`;
  } else {
    wrap.innerHTML = `<table class="w-full text-xs text-left"><thead><tr class="text-[10px] uppercase tracking-wider text-slatewarm-400 border-b border-slatewarm-100 dark:border-slatewarm-700"><th class="py-2 pr-2">Date</th><th class="py-2 px-2 text-right">Steps</th><th class="py-2 px-2 text-right">Min</th><th class="py-2 px-2 text-right">Sleep</th><th class="py-2 pl-2 text-right"></th></tr></thead><tbody class="divide-y divide-slatewarm-100 dark:divide-slatewarm-700/60">${sortedAct.map(a => `<tr><td class="py-2 pr-2 font-medium text-slatewarm-800 dark:text-slatewarm-100 whitespace-nowrap">${a.date.slice(5)} ${a.source === 'sample' ? '<span class="text-[9px] text-slatewarm-400 ml-1">demo</span>' : ''}</td><td class="py-2 px-2 text-right text-slatewarm-600 dark:text-slatewarm-300">${a.steps != null ? Number(a.steps).toLocaleString() : '—'}</td><td class="py-2 px-2 text-right text-slatewarm-600 dark:text-slatewarm-300">${a.activeMinutes != null ? a.activeMinutes : '—'}</td><td class="py-2 px-2 text-right text-slatewarm-600 dark:text-slatewarm-300">${a.sleepHours != null ? a.sleepHours + 'h' : '—'}</td><td class="py-2 pl-2 text-right"><button type="button" data-del-act="${a.date}" aria-label="Delete activity row" class="del-act text-slatewarm-400 hover:text-terra-500 p-1">✕</button></td></tr>`).join('')}</tbody></table>`;
    wrap.querySelectorAll('.del-act').forEach(btn => {
      btn.addEventListener('click', async () => {
        const d = btn.dataset.delAct;
        state.activity = state.activity.filter(x => x.date !== d);
        await removeActivity(d);
        renderActivity();
        showToast('Activity entry deleted');
      });
    });
  }
  if (window.lucide) lucide.createIcons();
}
