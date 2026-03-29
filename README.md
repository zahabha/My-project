# ENER·F2 Intelligence Dashboard

**Daily EU Energy Policy Monitor for DG ENER, Unit F2 — Relations with Member States**

A full-stack web application that automatically searches the internet every morning for the latest energy policy news across all 27 EU Member States and produces structured intelligence briefings using the Claude AI model — all in one clean, dark-themed dashboard.

---

## What It Does

Every day at **06:30 Brussels time**, the dashboard:

1. Searches Google (via Serper API) for energy policy news for each of the 27 EU Member States — using both **English and local-language queries** for better coverage
2. Sends the raw results to **Claude Sonnet** (Anthropic API) to produce structured intelligence briefings in EU institutional language
3. Saves the results as a daily JSON file
4. Displays everything in a clean, filterable dashboard with urgency indicators, country cards, and source links

Topics covered per country:
- Energy policy and legislation (national & EU-level)
- Renewable energy (solar, wind, hydrogen, nuclear)
- Energy prices and affordability measures
- Energy security and supply (geopolitical context incl. Russia, Middle East)
- Ministerial/government changes relevant to energy
- Transposition of EU energy directives
- Grid infrastructure, interconnectors, storage

---

## Estimated Daily Cost

| Service | Daily usage | Estimated cost |
|---|---|---|
| Serper API | 54 searches (2 per country × 27) | ~€0.11 (at $2/1000 searches) |
| Claude Sonnet | 27 API calls, ~1000 tokens each | ~€0.90–1.20 |
| **Total** | | **~€1.00–1.30/day** |

> Serper offers **2,500 free searches/month** on their free tier, which covers about 46 daily runs per month.

---

## Prerequisites

You need three things before you start:

1. **Node.js** (version 18 or higher) — download at https://nodejs.org
2. **An Anthropic API key** — sign up at https://console.anthropic.com
3. **A Serper API key** — sign up at https://serper.dev (free tier available)

---

## Setup — Step by Step

### Step 1: Clone or download the project

If you have Git installed:
```bash
git clone <repository-url>
cd ener-f2-dashboard
```

Or download the ZIP file and unzip it, then open a terminal in the folder.

### Step 2: Install dependencies

```bash
npm install
```

This downloads all the required packages. It may take a minute.

### Step 3: Set up your environment variables

Copy the example file:
```bash
cp .env.example .env
```

Now open the `.env` file in any text editor and fill in your API keys:

```
ANTHROPIC_API_KEY=sk-ant-your-key-here
SERPER_API_KEY=your-serper-key-here
PORT=3000
```

**Where to find your keys:**
- **Anthropic key**: Log into https://console.anthropic.com → click your profile → API Keys → Create Key
- **Serper key**: Log into https://serper.dev → Dashboard → API Key (shown on the home screen)

### Step 4: Start the server

```bash
npm start
```

You should see:
```
ENER·F2 Intelligence Dashboard running on port 3000
Daily update scheduled for 06:30 Europe/Brussels
```

### Step 5: Open the dashboard

Open your browser and go to: **http://localhost:3000**

### Step 6: Run your first update

The dashboard will be empty until the first update runs. Click the **"Refresh Now"** button in the top-right corner to immediately fetch briefings for all 27 countries.

This takes approximately **5–10 minutes** (27 countries × 2 API calls each, staggered). A progress bar shows which country is being processed.

---

## Daily Automatic Updates

The dashboard automatically refreshes every morning at **06:30 Brussels time** when the server is running. If you need a different time, edit line ~175 in `jobs/dailyUpdate.js`:

```js
cron.schedule('30 6 * * *', () => { ... }, { timezone: 'Europe/Brussels' });
```

Change `'30 6 * * *'` to any cron expression. For example:
- `'0 7 * * *'` = 07:00 every day
- `'0 6 * * 1-5'` = 06:00 on weekdays only

---

## Deploying to Railway.app

Railway is a simple cloud hosting platform. Here's how to deploy:

### Step 1: Create a Railway account

Go to https://railway.app and sign up (free tier available).

### Step 2: Create a new project

1. Click **"New Project"**
2. Choose **"Deploy from GitHub repo"** — connect your GitHub account and select this repository
3. Railway will detect the `railway.json` file and configure automatically

### Step 3: Add environment variables

In Railway:
1. Click your project → **"Variables"** tab
2. Add each variable:
   - `ANTHROPIC_API_KEY` = your key
   - `SERPER_API_KEY` = your key
   - `PORT` = 3000 (Railway may set this automatically)

### Step 4: Deploy

Click **"Deploy"**. Railway will build and start the server. You'll get a public URL like `https://ener-f2-dashboard.up.railway.app`.

> **Note**: Railway's free tier sleeps idle apps. For daily scheduling to work reliably, use the **Hobby plan** ($5/month) which keeps apps always-on.

---

## Project Structure

```
ener-f2-dashboard/
├── server.js               ← Express server and API routes
├── jobs/
│   └── dailyUpdate.js      ← Cron job, Serper API calls, Claude summarisation
├── public/
│   ├── index.html          ← Frontend single-page app
│   ├── style.css           ← EU colour scheme styling
│   └── app.js              ← Frontend JavaScript
├── data/                   ← Daily JSON briefing files (auto-created)
│   └── YYYY-MM-DD.json     ← One file per day
├── .env.example            ← Template for environment variables
├── .gitignore
├── package.json
├── railway.json            ← Railway deployment config
├── Procfile                ← Process file for Heroku/Railway
└── README.md
```

---

## API Reference

The server exposes these endpoints (for power users):

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/dates` | List all dates with available briefings |
| `GET` | `/api/briefings/latest` | Get the most recent briefing |
| `GET` | `/api/briefings/YYYY-MM-DD` | Get briefings for a specific date |
| `GET` | `/api/status` | Check if an update is running |
| `POST` | `/api/refresh` | Manually trigger an update |

---

## Customising the Search Queries

Each country has two search queries defined in `jobs/dailyUpdate.js` in the `EU_MEMBER_STATES` array:

- `englishQuery` — English-language Google search query
- `localQuery` — Local-language query for better coverage of domestic outlets

To add topics or change the search focus, edit the query strings for each country. For example, to add hydrogen to France's search:

```js
{
  code: 'FR', name: 'France', ...
  englishQuery: 'France energy policy hydrogen nuclear renewable electricity 2025',
  localQuery: 'France politique énergétique hydrogène nucléaire renouvelable 2025',
}
```

---

## Troubleshooting

**"No briefings available yet" on first load**
→ Click "Refresh Now". The dashboard is empty until the first update runs.

**Update fails for some countries**
→ Normal — API errors are handled gracefully. Those countries will show an error card. Other countries still load. Check the server console for details.

**"SERPER_API_KEY is not set"**
→ Your `.env` file is missing or the key is not filled in. Check Step 3 above.

**Cron job doesn't fire**
→ The server must be running at 06:30 Brussels time. On Railway, ensure you're using always-on hosting (Hobby plan).

**High API costs**
→ You can reduce costs by only updating on weekdays: change the cron schedule to `'30 6 * * 1-5'`. This reduces monthly cost by ~30%.

---

## Licence

MIT — for internal European Commission use.

Built for DG ENER Unit F2 — Relations with Member States and the Energy Community.
