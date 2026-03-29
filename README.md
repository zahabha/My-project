# ENER·F2 Intelligence Dashboard

**Daily EU Energy Policy Monitor — European Commission · DG ENER · Unit F2**

---

## Quick Start — One Command, Done

Run this single command in your terminal to install, configure, and deploy everything:

**Mac / Linux:**
```bash
chmod +x setup.sh && ./setup.sh
```

**Windows:** Double-click `setup.bat`, or in Command Prompt:
```
setup.bat
```

The script will:
1. Ask for your 3 free API keys (with direct links to each sign-up page)
2. Deploy the dashboard to Render.com
3. Trigger the first intelligence refresh across all 27 EU Member States
4. Open your live dashboard in the browser and print the URL

**Total setup time: ~5 minutes.**
**Total running cost: €0 — everything is on free tiers.**

---

## What You Need First

Before running the setup script, sign up for these 3 free services:

| Service | What it does | Sign up |
|---------|-------------|---------|
| **Groq** | AI model (LLaMA 3.3 70B) for summarising news into briefings | https://console.groq.com |
| **Serper** | Google Search API — 2,500 free searches/month | https://serper.dev |
| **Render** | Free cloud hosting for the Node.js app | https://dashboard.render.com |

The setup script will ask you to paste each key in turn — it includes exact instructions for where to find each one.

---

## What It Does

Every day at **06:30 Brussels time**, the dashboard automatically:

1. Runs **54 Google searches** via Serper — 2 per country (English + local language) across all 27 EU Member States
2. Sends results to **Groq** (LLaMA 3.3 70B) with a DG ENER–specific prompt to produce structured intelligence briefings
3. Saves the briefings as a daily JSON file
4. Makes everything available in the dashboard

**Topics covered per country:**
- Energy policy and legislation (national & EU-level)
- Renewable energy (solar, wind, hydrogen, nuclear)
- Energy prices and affordability measures
- Energy security and supply (Russia, Middle East, geopolitical context)
- Ministerial/government changes relevant to energy
- Transposition of EU energy directives
- Grid infrastructure, interconnectors, storage

**Source coverage:** Both international outlets (Reuters, Politico Europe, Bloomberg, FT) AND country-specific outlets in local languages (Handelsblatt, Le Monde, Gazeta Wyborcza, Corriere della Sera, etc.)

---

## Estimated Daily Cost

| Service | Usage | Cost |
|---------|-------|------|
| Serper API | 54 searches/day | **Free** (2,500/month included) |
| Groq API | 27 LLM calls/day | **Free** (generous free tier) |
| Render hosting | 1 Node.js web service | **Free** (free tier) |
| **Total** | | **€0/day** |

> **Note on Render free tier:** Render's free tier "sleeps" services after 15 minutes of inactivity. The first request after sleep takes ~30 seconds to wake up. For always-on hosting, upgrade to Render Starter (~$7/month).

---

## Dashboard Features

- **27 country cards** sorted by urgency (high → medium → routine)
- **Colour-coded urgency indicators** (red / amber / green)
- **Expandable briefings** with bullet-point details tagged by category (`[POLICY]`, `[RENEWABLES]`, `[PRICES]`, `[SECURITY]`, etc.)
- **Source links** — top 3 URLs per country
- **Region filter** — All / North / South / East / West / Baltics / Balkans
- **Search bar** — filter by country name
- **Date picker** — browse historical briefings
- **Refresh Now button** — trigger an update at any time with live progress bar
- **Mobile responsive** — works on phone/tablet

---

## Manual Setup (Advanced)

If you prefer to set things up manually without the script:

### 1. Install dependencies
```bash
npm install
```

### 2. Create .env file
```bash
cp .env.example .env
```
Edit `.env` and fill in:
```
GROQ_API_KEY=gsk_your-key-here
SERPER_API_KEY=your-serper-key-here
PORT=3000
```

### 3. Run locally
```bash
npm start
```
Open http://localhost:3000 — then click **Refresh Now** for the first update.

### 4. Deploy to Render manually
1. Push this repo to GitHub
2. Go to https://dashboard.render.com → New → Web Service
3. Connect your GitHub repo
4. Render will detect `render.yaml` automatically
5. Add your environment variables under **Environment**
6. Click **Deploy**

---

## Project Structure

```
ener-f2-dashboard/
├── setup.sh                    ← One-command setup (Mac/Linux)
├── setup.bat                   ← One-command setup (Windows)
├── scripts/
│   └── setup-interactive.js    ← Cross-platform deploy logic (Node.js)
├── server.js                   ← Express server + API routes
├── jobs/
│   └── dailyUpdate.js          ← Cron job · Serper search · Groq summarisation
├── public/
│   ├── index.html              ← Single-page app
│   ├── style.css               ← EU navy & gold colour scheme
│   └── app.js                  ← Frontend JavaScript
├── data/                       ← Daily JSON briefings (auto-created)
├── render.yaml                 ← Render.com deployment blueprint
├── .env.example                ← Environment variable template
└── package.json
```

---

## Customising Search Queries

Each country in `jobs/dailyUpdate.js` has two search queries:

- `englishQuery` — international/English search
- `localQuery` — local language for better domestic coverage

To add topics (e.g. hydrogen for France):
```js
{
  code: 'FR', name: 'France', ...
  englishQuery: 'France energy policy hydrogen nuclear electricity 2025',
  localQuery: 'France politique énergétique hydrogène nucléaire 2025',
}
```

---

## Troubleshooting

**"No briefings available yet"**
→ Click **Refresh Now**. The first run takes ~5–8 minutes for all 27 countries.

**Dashboard opens but shows blank for a long time**
→ Render free tier is waking up (takes ~30s). Refresh the page once it's awake.

**Render deployment fails with GitHub error**
→ Go to https://dashboard.render.com → Profile → Git Providers and connect your GitHub account, then run `setup.sh` again.

**"Your Render API key is invalid"**
→ Create a new key at https://dashboard.render.com → Account Settings → API Keys.

**Some countries show error cards**
→ Normal — individual country failures don't block the others. Check the server console for details.

**Cron job doesn't fire at 06:30**
→ Render free tier sleeps after 15 min of inactivity. The cron runs inside the Node process — if the service is asleep it won't fire. Upgrade to Render Starter for always-on, or click **Refresh Now** each morning.

---

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| `GET`  | `/api/dates` | List all dates with saved briefings |
| `GET`  | `/api/briefings/latest` | Latest briefing |
| `GET`  | `/api/briefings/YYYY-MM-DD` | Briefing for a specific date |
| `GET`  | `/api/status` | Update job status (running / idle) |
| `POST` | `/api/refresh` | Manually trigger an update |

---

*Built for DG ENER Unit F2 — Relations with Member States and the Energy Community.*
