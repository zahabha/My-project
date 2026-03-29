// ── ENER·F2 Intelligence Dashboard — Frontend ────────────────────────────────
'use strict';

// ── State ─────────────────────────────────────────────────────────────────────
let allBriefings = {};
let currentDate = 'latest';
let activeRegion = 'all';
let searchTerm = '';
let refreshPoller = null;

// ── Boot ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  renderHeaderDate();
  await populateDatePicker();
  await loadBriefings('latest');
});

// ── Date header ───────────────────────────────────────────────────────────────
function renderHeaderDate() {
  const el = document.getElementById('header-date');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

// ── Populate date picker ──────────────────────────────────────────────────────
async function populateDatePicker() {
  try {
    const res = await fetch('/api/dates');
    const { dates } = await res.json();
    const picker = document.getElementById('date-picker');
    picker.innerHTML = '<option value="latest">Today (latest)</option>';

    if (dates && dates.length > 0) {
      dates.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = formatDateLabel(d);
        picker.appendChild(opt);
      });
    }
  } catch (err) {
    console.warn('Could not load dates:', err);
  }
}

function formatDateLabel(dateStr) {
  const d = new Date(dateStr + 'T12:00:00Z');
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

// ── Load briefings ────────────────────────────────────────────────────────────
async function loadBriefings(date) {
  currentDate = date;
  showLoading(true);
  hideEmpty();
  clearGrid();

  try {
    const res = await fetch(`/api/briefings/${date}`);
    if (res.status === 404) {
      showEmpty();
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const { briefings, date: loadedDate } = await res.json();

    if (!briefings || Object.keys(briefings).length === 0) {
      showEmpty();
      return;
    }

    allBriefings = briefings;
    updateLastUpdated(loadedDate, briefings);
    renderGrid(briefings);
    updateStats(briefings);
    document.getElementById('stats-bar').style.display = 'block';
  } catch (err) {
    console.error('Failed to load briefings:', err);
    showEmpty();
    showToast('Failed to load briefings. Please try again.', 'error');
  } finally {
    showLoading(false);
  }
}

function updateLastUpdated(date, briefings) {
  const el = document.getElementById('header-updated');
  if (!el) return;

  // Find the most recent last_updated across all countries
  const timestamps = Object.values(briefings)
    .map(b => b.last_updated)
    .filter(Boolean)
    .map(t => new Date(t))
    .sort((a, b) => b - a);

  if (timestamps.length > 0) {
    el.textContent = `Updated ${timestamps[0].toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} on ${formatDateLabel(date)}`;
  } else {
    el.textContent = date ? `Briefing: ${formatDateLabel(date)}` : 'Data loaded';
  }
}

// ── Render grid ───────────────────────────────────────────────────────────────
function renderGrid(briefings) {
  const grid = document.getElementById('country-grid');
  grid.innerHTML = '';

  // Sort: high urgency first, then medium, then low; alpha within each group
  const urgencyOrder = { high: 0, medium: 1, low: 2 };
  const entries = Object.values(briefings).sort((a, b) => {
    const ua = urgencyOrder[a.urgency] ?? 2;
    const ub = urgencyOrder[b.urgency] ?? 2;
    if (ua !== ub) return ua - ub;
    return (a.country_name || '').localeCompare(b.country_name || '');
  });

  entries.forEach(briefing => {
    const card = buildCard(briefing);
    grid.appendChild(card);
  });

  applyFilters();
}

function buildCard(b) {
  const tpl = document.getElementById('card-template');
  const clone = tpl.content.cloneNode(true);
  const article = clone.querySelector('.country-card');

  article.dataset.code = b.country_code || '';
  article.dataset.region = b.region || '';
  article.dataset.urgency = b.urgency || 'low';
  article.dataset.name = (b.country_name || '').toLowerCase();

  if (b.error) article.classList.add('error-card');

  // Flag + name
  clone.querySelector('.card-flag').textContent = b.flag || '';
  clone.querySelector('.card-name').textContent = b.country_name || b.country_code || '';

  // Urgency badge
  const badge = clone.querySelector('.urgency-badge');
  badge.textContent = urgencyLabel(b.urgency);
  badge.classList.add(b.urgency || 'low');

  // Source count badge
  const scBadge = clone.querySelector('.source-count-badge');
  scBadge.textContent = b.source_count > 0 ? `${b.source_count} sources` : 'No sources';

  // Summary
  clone.querySelector('.card-summary').textContent = b.summary || 'No summary available.';

  // Sources
  const sourcesList = clone.querySelector('.sources-list');
  const sources = Array.isArray(b.key_sources) ? b.key_sources.slice(0, 3) : [];
  if (sources.length > 0) {
    sources.forEach(url => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = urlToLabel(url);
      li.appendChild(a);
      sourcesList.appendChild(li);
    });
  } else {
    clone.querySelector('.card-sources').style.display = 'none';
  }

  // Details
  const detailsList = clone.querySelector('.details-list');
  const details = Array.isArray(b.details) ? b.details : [];
  if (details.length > 0) {
    details.forEach(point => {
      const li = document.createElement('li');
      li.innerHTML = formatDetailBullet(point);
      detailsList.appendChild(li);
    });
  } else {
    clone.querySelector('.expand-btn').style.display = 'none';
  }

  // Timestamp
  const ts = clone.querySelector('.card-timestamp');
  if (b.last_updated) {
    ts.textContent = `Last updated: ${new Date(b.last_updated).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })}`;
  }

  return clone;
}

function urgencyLabel(urgency) {
  return { high: '⚠ High Priority', medium: '◉ Notable', low: '● Routine' }[urgency] || '● Routine';
}

function urlToLabel(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return url.length > 60 ? url.slice(0, 57) + '…' : url;
  }
}

function formatDetailBullet(text) {
  // Convert [TAG] prefixes into styled spans
  return text.replace(
    /^\[([A-Z]+)\]/,
    (_, tag) => `<span class="tag tag-${tag}">${tag}</span>`
  );
}

// ── Stats ─────────────────────────────────────────────────────────────────────
function updateStats(briefings) {
  const all = Object.values(briefings);
  document.getElementById('stat-high').textContent   = all.filter(b => b.urgency === 'high').length;
  document.getElementById('stat-medium').textContent = all.filter(b => b.urgency === 'medium').length;
  document.getElementById('stat-low').textContent    = all.filter(b => b.urgency === 'low').length;
  document.getElementById('stat-total').textContent  = all.length;
}

// ── Filters ───────────────────────────────────────────────────────────────────
function filterCountries() {
  searchTerm = document.getElementById('search-input').value.toLowerCase().trim();
  applyFilters();
}

function setRegion(btn) {
  activeRegion = btn.dataset.region;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  applyFilters();
}

function applyFilters() {
  const cards = document.querySelectorAll('.country-card');
  let visibleCount = 0;

  cards.forEach(card => {
    const matchRegion = activeRegion === 'all' || card.dataset.region === activeRegion
      || (activeRegion === 'Baltics' && ['EE','LV','LT'].includes(card.dataset.code));
    const matchSearch = !searchTerm || card.dataset.name.includes(searchTerm)
      || card.dataset.code.toLowerCase().includes(searchTerm);

    if (matchRegion && matchSearch) {
      card.classList.remove('hidden');
      visibleCount++;
    } else {
      card.classList.add('hidden');
    }
  });

  const noResults = document.getElementById('no-results');
  noResults.style.display = (visibleCount === 0 && cards.length > 0) ? 'block' : 'none';
}

// ── Card expand/collapse ──────────────────────────────────────────────────────
function toggleCard(btn) {
  const details = btn.nextElementSibling;
  const isOpen = btn.classList.contains('open');

  if (isOpen) {
    details.style.display = 'none';
    btn.classList.remove('open');
  } else {
    details.style.display = 'block';
    btn.classList.add('open');
  }
}

// ── Refresh ───────────────────────────────────────────────────────────────────
async function triggerRefresh() {
  const btn = document.getElementById('refresh-btn');
  btn.disabled = true;
  btn.querySelector('.btn-label').textContent = 'Updating…';

  try {
    const res = await fetch('/api/refresh', { method: 'POST' });
    const body = await res.json();

    if (res.status === 409) {
      showToast('An update is already in progress.', 'info');
      startPollingProgress();
      return;
    }

    if (!res.ok) throw new Error(body.error || 'Unknown error');

    showToast('Update started — monitoring 27 EU Member States…', 'info');
    startPollingProgress();
  } catch (err) {
    showToast(`Failed to start update: ${err.message}`, 'error');
    resetRefreshBtn();
  }
}

function startPollingProgress() {
  if (refreshPoller) clearInterval(refreshPoller);
  showProgress(true);

  refreshPoller = setInterval(async () => {
    try {
      const res = await fetch('/api/status');
      const status = await res.json();

      updateProgressBar(status);

      if (!status.running) {
        clearInterval(refreshPoller);
        refreshPoller = null;
        showProgress(false);
        resetRefreshBtn();

        // Reload briefings
        await populateDatePicker();
        await loadBriefings('latest');

        const msg = status.lastError
          ? `Update complete (some errors). Last error: ${status.lastError}`
          : `Update complete — all 27 countries refreshed.`;
        showToast(msg, status.lastError ? 'info' : 'success');
      }
    } catch (err) {
      console.error('Polling error:', err);
    }
  }, 2500);
}

function updateProgressBar(status) {
  const wrap = document.getElementById('progress-wrap');
  const bar = document.getElementById('progress-bar');
  const label = document.getElementById('progress-label');

  if (!status.running && status.progress === status.total) {
    bar.style.width = '100%';
    label.textContent = 'Complete';
    return;
  }

  const pct = status.total > 0 ? Math.round((status.progress / status.total) * 100) : 0;
  bar.style.width = pct + '%';
  label.textContent = status.currentCountry
    ? `Processing ${status.currentCountry}… (${status.progress}/${status.total})`
    : `Preparing update…`;
}

function showProgress(visible) {
  document.getElementById('progress-wrap').style.display = visible ? 'flex' : 'none';
}

function resetRefreshBtn() {
  const btn = document.getElementById('refresh-btn');
  btn.disabled = false;
  btn.querySelector('.btn-label').textContent = 'Refresh Now';
}

// ── UI helpers ────────────────────────────────────────────────────────────────
function showLoading(show) {
  document.getElementById('loading-state').style.display = show ? 'block' : 'none';
}

function showEmpty() {
  document.getElementById('empty-state').style.display = 'block';
  document.getElementById('stats-bar').style.display = 'none';
}

function hideEmpty() {
  document.getElementById('empty-state').style.display = 'none';
}

function clearGrid() {
  document.getElementById('country-grid').innerHTML = '';
  document.getElementById('no-results').style.display = 'none';
}

// ── Toast notifications ───────────────────────────────────────────────────────
let toastTimer = null;

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast ${type} show`;

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 5000);
}
