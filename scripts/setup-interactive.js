#!/usr/bin/env node
// ── ENER·F2 Intelligence Dashboard — Interactive Setup & Deployment ──────────
// Cross-platform: run via setup.sh (Mac/Linux) or setup.bat (Windows)
'use strict';

const readline = require('readline');
const fs = require('fs');
const path = require('path');
const { execSync, exec } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

// Require axios — installed by npm install which runs before this script
let axios;
try {
  axios = require('axios');
} catch (_) {
  console.error('\n  ❌ Cannot find axios. Please run:  npm install\n');
  process.exit(1);
}

// ── Terminal helpers ──────────────────────────────────────────────────────────
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function ask(question) {
  return new Promise(resolve => rl.question(question, a => resolve(a.trim())));
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function hr(char = '─', width = 58) { return '  ' + char.repeat(width); }

function openBrowser(url) {
  try {
    const cmd =
      process.platform === 'darwin' ? `open "${url}"` :
      process.platform === 'win32'  ? `start "" "${url}"` :
                                      `xdg-open "${url}"`;
    exec(cmd);
  } catch (_) { /* silent — not critical */ }
}

function getGitInfo() {
  try {
    const remote = execSync('git remote get-url origin', { cwd: ROOT, stdio: 'pipe' })
      .toString().trim()
      .replace(/^git@github\.com:/, 'https://github.com/')
      .replace(/\.git$/, '');
    const branch = execSync('git branch --show-current', { cwd: ROOT, stdio: 'pipe' })
      .toString().trim();
    return { repoUrl: remote, branch };
  } catch (_) {
    return {
      repoUrl: 'https://github.com/zahabha/my-project',
      branch: 'claude/energy-policy-dashboard-43f2X',
    };
  }
}

// ── Render API helpers ────────────────────────────────────────────────────────
function renderHeaders(apiKey) {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function getRenderOwnerId(apiKey) {
  const resp = await axios.get('https://api.render.com/v1/owners?limit=1', {
    headers: renderHeaders(apiKey),
    timeout: 15000,
  });
  if (!resp.data || !resp.data.length) {
    throw new Error('No Render owner found — is your API key correct?');
  }
  return resp.data[0].owner.id;
}

async function findExistingService(apiKey, ownerId) {
  const resp = await axios.get(
    `https://api.render.com/v1/services?ownerId=${ownerId}&limit=50`,
    { headers: renderHeaders(apiKey), timeout: 15000 }
  );
  const match = (resp.data || []).find(
    item => item.service && item.service.name === 'ener-f2-dashboard'
  );
  return match ? match.service : null;
}

async function createService(apiKey, ownerId, repoUrl, branch, groqKey, serperKey) {
  const resp = await axios.post(
    'https://api.render.com/v1/services',
    {
      autoDeploy: 'yes',
      branch,
      name: 'ener-f2-dashboard',
      ownerId,
      repo: repoUrl,
      type: 'web_service',
      serviceDetails: {
        buildCommand: 'npm install',
        startCommand: 'node server.js',
        plan: 'free',
        runtime: 'node',
        envVars: [
          { key: 'GROQ_API_KEY',    value: groqKey   },
          { key: 'SERPER_API_KEY',  value: serperKey },
          { key: 'NODE_ENV',        value: 'production' },
        ],
      },
    },
    { headers: renderHeaders(apiKey), timeout: 30000 }
  );
  return resp.data.service;
}

async function updateEnvVars(apiKey, serviceId, groqKey, serperKey) {
  await axios.put(
    `https://api.render.com/v1/services/${serviceId}/env-vars`,
    [
      { key: 'GROQ_API_KEY',    value: groqKey   },
      { key: 'SERPER_API_KEY',  value: serperKey },
      { key: 'NODE_ENV',        value: 'production' },
    ],
    { headers: renderHeaders(apiKey), timeout: 15000 }
  );
}

async function triggerRedeploy(apiKey, serviceId) {
  await axios.post(
    `https://api.render.com/v1/services/${serviceId}/deploys`,
    {},
    { headers: renderHeaders(apiKey), timeout: 15000 }
  );
}

async function getServiceUrl(apiKey, serviceId, serviceName) {
  try {
    const resp = await axios.get(
      `https://api.render.com/v1/services/${serviceId}`,
      { headers: renderHeaders(apiKey), timeout: 15000 }
    );
    const url = resp.data.serviceDetails && resp.data.serviceDetails.url;
    return url ? `https://${url}` : `https://${serviceName}.onrender.com`;
  } catch (_) {
    return `https://${serviceName}.onrender.com`;
  }
}

async function pollDeployment(apiKey, serviceId, timeoutMinutes = 15) {
  const maxAttempts = (timeoutMinutes * 60) / 10;
  for (let i = 0; i < maxAttempts; i++) {
    await sleep(10000);
    try {
      const resp = await axios.get(
        `https://api.render.com/v1/services/${serviceId}/deploys?limit=1`,
        { headers: renderHeaders(apiKey), timeout: 15000 }
      );
      const deploys = resp.data || [];
      if (deploys.length > 0) {
        const status = deploys[0].deploy.status;
        process.stdout.write(
          `\r  ⏳  Deploy status: ${status.padEnd(22)}  (${(i + 1) * 10}s elapsed)  `
        );
        if (status === 'live') { process.stdout.write('\n'); return 'live'; }
        if (['build_failed', 'update_failed', 'canceled'].includes(status)) {
          process.stdout.write('\n');
          return status;
        }
      } else {
        process.stdout.write(`\r  ⏳  Waiting for build to start...  (${(i + 1) * 10}s elapsed)  `);
      }
    } catch (_) { /* transient — keep polling */ }
  }
  process.stdout.write('\n');
  return 'timeout';
}

async function triggerFirstRefresh(baseUrl) {
  try {
    await axios.post(`${baseUrl}/api/refresh`, {}, { timeout: 20000 });
    return true;
  } catch (_) { return false; }
}

function handleRenderError(err) {
  const status  = err.response && err.response.status;
  const body    = err.response && err.response.data;
  const bodyStr = body ? JSON.stringify(body) : '';

  console.log('\n  ❌ Render API error:\n');

  if (status === 401) {
    console.log('  Your Render API key is invalid or expired.');
    console.log('  → Go to https://dashboard.render.com → Account Settings → API Keys');
    console.log('  → Create a new key and run setup again.');
  } else if (status === 422 && (bodyStr.includes('github') || bodyStr.includes('repo'))) {
    console.log('  Render could not access your GitHub repository.');
    console.log('');
    console.log('  To fix this:');
    console.log('   1. Go to https://dashboard.render.com');
    console.log('   2. Sign in and connect your GitHub account under Profile → Git Providers');
    console.log('   3. Make sure your GitHub repo is not private (or grant Render access)');
    console.log('   4. Run setup again');
    openBrowser('https://dashboard.render.com');
  } else if (status === 409 || bodyStr.includes('already exists')) {
    console.log('  A service named "ener-f2-dashboard" already exists.');
    console.log('  The script will try to update it on next run.');
    console.log('  → Or manage it at https://dashboard.render.com');
  } else {
    console.log(`  HTTP status : ${status || 'unknown'}`);
    console.log(`  Message     : ${err.message}`);
    if (body) console.log(`  API response: ${JSON.stringify(body, null, 2)}`);
    console.log('');
    console.log('  → Check https://status.render.com for service status');
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.clear();
  console.log('');
  console.log('  ╔══════════════════════════════════════════════════════════╗');
  console.log('  ║     ENER·F2 Intelligence Dashboard — One-Command Setup   ║');
  console.log('  ║     European Commission · DG ENER · Unit F2              ║');
  console.log('  ╚══════════════════════════════════════════════════════════╝');
  console.log('');
  console.log('  This script will:');
  console.log('   1. Save your API keys to a local .env file');
  console.log('   2. Deploy the dashboard to Render.com (free tier)');
  console.log('   3. Trigger the first intelligence refresh');
  console.log('   4. Open your live dashboard in the browser');
  console.log('');
  console.log('  You need 3 free API keys — the prompts below include');
  console.log('  direct links to each sign-up page.');
  console.log('');

  // ── Step 1: Collect API keys ───────────────────────────────────────────────
  console.log(hr());
  console.log('  STEP 1 OF 4 — API Keys');
  console.log(hr());
  console.log('');

  console.log('  [1/3] GROQ API KEY (AI summarisation — completely free)');
  console.log('        Sign up at: https://console.groq.com');
  console.log('        Then: API Keys → Create API Key');
  const groqKey = await ask('        Paste your Groq key here: ');
  if (!groqKey || !groqKey.startsWith('gsk_')) {
    console.log('\n  ❌ That does not look like a Groq key (should start with "gsk_").');
    console.log('     Please check at https://console.groq.com and try again.\n');
    rl.close(); process.exit(1);
  }
  console.log('        ✓ Groq key accepted\n');

  console.log('  [2/3] SERPER API KEY (Google Search — 2,500 free searches/month)');
  console.log('        Sign up at: https://serper.dev');
  console.log('        Your API key is shown on the dashboard home page.');
  const serperKey = await ask('        Paste your Serper key here: ');
  if (!serperKey || serperKey.length < 10) {
    console.log('\n  ❌ That key looks too short. Please check at https://serper.dev\n');
    rl.close(); process.exit(1);
  }
  console.log('        ✓ Serper key accepted\n');

  console.log('  [3/3] RENDER API KEY (hosting — free tier)');
  console.log('        Sign up at: https://dashboard.render.com');
  console.log('        Then: Account Settings (top-right) → API Keys → Create API Key');
  const renderKey = await ask('        Paste your Render key here: ');
  if (!renderKey || renderKey.length < 20) {
    console.log('\n  ❌ That key looks too short. Please check at https://dashboard.render.com\n');
    rl.close(); process.exit(1);
  }
  console.log('        ✓ Render key accepted\n');

  // ── Step 2: Write .env ─────────────────────────────────────────────────────
  console.log(hr());
  console.log('  STEP 2 OF 4 — Local configuration');
  console.log(hr());
  console.log('');

  const envContent = [
    `GROQ_API_KEY=${groqKey}`,
    `SERPER_API_KEY=${serperKey}`,
    `PORT=3000`,
  ].join('\n') + '\n';

  fs.writeFileSync(path.join(ROOT, '.env'), envContent, 'utf8');
  console.log('  ✓ .env file written (your keys are saved locally)\n');

  // ── Step 3: Deploy to Render ───────────────────────────────────────────────
  console.log(hr());
  console.log('  STEP 3 OF 4 — Deploying to Render.com');
  console.log(hr());
  console.log('');

  let serviceUrl;

  try {
    // Authenticate
    process.stdout.write('  → Authenticating with Render API...');
    const ownerId = await getRenderOwnerId(renderKey);
    console.log(' ✓');

    // Detect repository + branch from git
    const { repoUrl, branch } = getGitInfo();
    console.log(`  → Repository : ${repoUrl}`);
    console.log(`  → Branch     : ${branch}`);
    console.log('');

    // Check for existing service
    process.stdout.write('  → Checking for existing Render service...');
    const existing = await findExistingService(renderKey, ownerId);
    let serviceId, serviceName;

    if (existing) {
      serviceId   = existing.id;
      serviceName = existing.name;
      console.log(` ✓ Found (ID: ${serviceId})`);
      console.log('  → Updating API keys and triggering redeploy...');
      await updateEnvVars(renderKey, serviceId, groqKey, serperKey);
      await triggerRedeploy(renderKey, serviceId);
      console.log('  ✓ Redeploy triggered\n');
    } else {
      console.log(' not found — creating new service...');
      const service = await createService(
        renderKey, ownerId, repoUrl, branch, groqKey, serperKey
      );
      serviceId   = service.id;
      serviceName = service.name;
      console.log(`  ✓ Service created: ${serviceName} (ID: ${serviceId})\n`);
    }

    // Resolve the actual service URL
    serviceUrl = await getServiceUrl(renderKey, serviceId, serviceName);
    console.log(`  → Live URL   : ${serviceUrl}`);
    console.log('');
    console.log('  Waiting for Render to build and deploy your app...');
    console.log('  (First deployment typically takes 2–4 minutes)\n');

    const result = await pollDeployment(renderKey, serviceId, 15);

    if (result === 'live') {
      console.log('\n  ✓ Deployment is live!');
    } else if (result === 'timeout') {
      console.log(`\n  ⚠  Deployment is taking longer than expected.`);
      console.log(`     Monitor progress at: https://dashboard.render.com`);
      console.log(`     Your URL will be:    ${serviceUrl}`);
    } else {
      console.log(`\n  ❌ Deployment ended with status: ${result}`);
      console.log(`     Check the logs at:  https://dashboard.render.com`);
    }

  } catch (err) {
    handleRenderError(err);
    rl.close();
    process.exit(1);
  }

  // ── Step 4: First data refresh ─────────────────────────────────────────────
  if (serviceUrl) {
    console.log('');
    console.log(hr());
    console.log('  STEP 4 OF 4 — First intelligence refresh');
    console.log(hr());
    console.log('');
    console.log('  Giving the service 35 seconds to fully start...');
    await sleep(35000);

    console.log('  Triggering first refresh across all 27 EU Member States...');
    const ok = await triggerFirstRefresh(serviceUrl);
    if (ok) {
      console.log('  ✓ First refresh started!');
      console.log('    (Takes ~5–8 minutes to process all 27 countries)');
      console.log('    A progress bar will show in the dashboard.');
    } else {
      console.log('  ⚠  Could not auto-trigger — the app may still be waking up.');
      console.log('     Once the dashboard opens, click the "Refresh Now" button.');
    }

    openBrowser(serviceUrl);

    console.log('');
    console.log('');
    console.log('  ╔════════════════════════════════════════════════════════════╗');
    console.log('  ║                                                            ║');
    console.log('  ║   ✅  YOUR DASHBOARD IS LIVE AT:                          ║');
    console.log(`  ║                                                            ║`);
    console.log(`  ║   🌐  ${serviceUrl.padEnd(55)}║`);
    console.log('  ║                                                            ║');
    console.log('  ║   Your browser is opening now.                            ║');
    console.log('  ║   Briefings refresh automatically at 06:30 Brussels time. ║');
    console.log('  ║                                                            ║');
    console.log('  ╚════════════════════════════════════════════════════════════╝');
    console.log('');
    console.log('  NOTE: Render free tier may sleep after 15 min of inactivity.');
    console.log('  The first request after sleep takes ~30s to wake up.');
    console.log('  Upgrade to Render Starter ($7/mo) for always-on hosting.');
    console.log('');
  }

  rl.close();
}

main().catch(err => {
  console.error('\n  ❌ Unexpected error:', err.message);
  if (err.response) {
    console.error('  API response:', JSON.stringify(err.response.data, null, 2));
  }
  rl.close();
  process.exit(1);
});
