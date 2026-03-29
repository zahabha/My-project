require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const { scheduleDailyJob, runUpdate, getUpdateStatus } = require('./jobs/dailyUpdate');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Ensure data directory exists ──────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ── Helper: get today's date string ──────────────────────────────────────────
function todayString() {
  return new Date().toISOString().split('T')[0];
}

// ── Routes ────────────────────────────────────────────────────────────────────

// GET /api/dates — list all available briefing dates
app.get('/api/dates', (req, res) => {
  try {
    const files = fs.readdirSync(DATA_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => f.replace('.json', ''))
      .sort((a, b) => b.localeCompare(a)); // newest first
    res.json({ dates: files });
  } catch (err) {
    res.status(500).json({ error: 'Failed to list dates', detail: err.message });
  }
});

// GET /api/briefings/:date — retrieve briefings for a specific date
// :date format: YYYY-MM-DD  (or "latest" for the most recent)
app.get('/api/briefings/:date', (req, res) => {
  try {
    let date = req.params.date;

    if (date === 'latest') {
      const files = fs.readdirSync(DATA_DIR)
        .filter(f => f.endsWith('.json'))
        .sort((a, b) => b.localeCompare(a));
      if (files.length === 0) return res.json({ briefings: null, date: null });
      date = files[0].replace('.json', '');
    }

    const filePath = path.join(DATA_DIR, `${date}.json`);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: `No briefings found for ${date}` });
    }

    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    res.json({ date, briefings: data });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read briefings', detail: err.message });
  }
});

// GET /api/status — check whether an update is currently running
app.get('/api/status', (req, res) => {
  res.json(getUpdateStatus());
});

// POST /api/refresh — manually trigger the update job
app.post('/api/refresh', async (req, res) => {
  const status = getUpdateStatus();
  if (status.running) {
    return res.status(409).json({ error: 'An update is already in progress', status });
  }

  // Kick off in background; respond immediately
  res.json({ message: 'Update job started', startedAt: new Date().toISOString() });
  try {
    await runUpdate();
  } catch (err) {
    console.error('Manual refresh failed:', err.message);
  }
});

// GET / — serve frontend (catch-all for SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`ENER·F2 Intelligence Dashboard running on port ${PORT}`);
  scheduleDailyJob();
});
