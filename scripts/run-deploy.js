// ── ENER·F2 — Non-interactive Render deployment ───────────────────────────────
// Reads keys from env, deploys to Render, polls until live, triggers refresh.
'use strict';
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { execSync, exec } = require('child_process');
const path  = require('path');
const ROOT  = path.resolve(__dirname, '..');
const axios = require('axios');

const GROQ_KEY   = process.env.GROQ_API_KEY;
const SERPER_KEY = process.env.SERPER_API_KEY;
const RENDER_KEY = process.argv[2]; // passed as CLI arg so it never touches disk

if (!GROQ_KEY || !SERPER_KEY || !RENDER_KEY) {
  console.error('Usage: node scripts/run-deploy.js <RENDER_API_KEY>');
  process.exit(1);
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function openBrowser(url) {
  try {
    const cmd = process.platform === 'darwin' ? `open "${url}"` :
                process.platform === 'win32'  ? `start "" "${url}"` : `xdg-open "${url}"`;
    exec(cmd);
  } catch (_) {}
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
    return { repoUrl: 'https://github.com/zahabha/my-project',
             branch: 'claude/energy-policy-dashboard-43f2X' };
  }
}

function hdrs() {
  return { Authorization: `Bearer ${RENDER_KEY}`,
           'Content-Type': 'application/json', Accept: 'application/json' };
}

async function main() {
  console.log('\n  ─── Deploying ENER·F2 to Render.com ────────────────────\n');

  // 1. Auth
  process.stdout.write('  → Authenticating...');
  const ownersResp = await axios.get('https://api.render.com/v1/owners?limit=1',
    { headers: hdrs(), timeout: 15000 });
  if (!ownersResp.data || !ownersResp.data.length)
    throw new Error('No Render owner found — check your API key');
  const ownerId = ownersResp.data[0].owner.id;
  console.log(` ✓  (${ownerId})`);

  // 2. Git info
  const { repoUrl, branch } = getGitInfo();
  console.log(`  → Repo  : ${repoUrl}`);
  console.log(`  → Branch: ${branch}`);

  // 3. Find or create service
  process.stdout.write('  → Checking for existing service...');
  const listResp = await axios.get(
    `https://api.render.com/v1/services?ownerId=${ownerId}&limit=50`,
    { headers: hdrs(), timeout: 15000 });
  const existing = (listResp.data || [])
    .find(item => item.service && item.service.name === 'ener-f2-dashboard');

  let serviceId, serviceName;

  if (existing) {
    serviceId   = existing.service.id;
    serviceName = existing.service.name;
    console.log(` ✓  Found: ${serviceName}`);

    // Update env vars
    process.stdout.write('  → Updating environment variables...');
    await axios.put(`https://api.render.com/v1/services/${serviceId}/env-vars`,
      [ { key: 'GROQ_API_KEY',   value: GROQ_KEY   },
        { key: 'SERPER_API_KEY', value: SERPER_KEY },
        { key: 'NODE_ENV',       value: 'production' } ],
      { headers: hdrs(), timeout: 15000 });
    console.log(' ✓');

    process.stdout.write('  → Triggering redeploy...');
    await axios.post(`https://api.render.com/v1/services/${serviceId}/deploys`,
      {}, { headers: hdrs(), timeout: 15000 });
    console.log(' ✓');

  } else {
    console.log(' not found — creating...');
    const body = {
      autoDeploy: 'yes', branch, name: 'ener-f2-dashboard',
      ownerId, repo: repoUrl, type: 'web_service',
      serviceDetails: {
        buildCommand: 'npm install', startCommand: 'node server.js',
        plan: 'free', runtime: 'node',
        envVars: [
          { key: 'GROQ_API_KEY',   value: GROQ_KEY   },
          { key: 'SERPER_API_KEY', value: SERPER_KEY },
          { key: 'NODE_ENV',       value: 'production' },
        ],
      },
    };
    const createResp = await axios.post('https://api.render.com/v1/services',
      body, { headers: hdrs(), timeout: 30000 });
    serviceId   = createResp.data.service.id;
    serviceName = createResp.data.service.name;
    console.log(`  ✓  Created: ${serviceName} (${serviceId})`);
  }

  // 4. Get URL
  let serviceUrl;
  try {
    const svcResp = await axios.get(`https://api.render.com/v1/services/${serviceId}`,
      { headers: hdrs(), timeout: 15000 });
    const u = svcResp.data.serviceDetails && svcResp.data.serviceDetails.url;
    serviceUrl = u ? `https://${u}` : `https://${serviceName}.onrender.com`;
  } catch (_) {
    serviceUrl = `https://${serviceName}.onrender.com`;
  }
  console.log(`  → URL   : ${serviceUrl}\n`);

  // 5. Poll deployment
  console.log('  Waiting for build to complete (typically 2–4 min)...\n');
  const maxAttempts = 90; // 15 min
  let finalStatus = 'unknown';

  for (let i = 0; i < maxAttempts; i++) {
    await sleep(10000);
    try {
      const depResp = await axios.get(
        `https://api.render.com/v1/services/${serviceId}/deploys?limit=1`,
        { headers: hdrs(), timeout: 15000 });
      const deploys = depResp.data || [];
      if (deploys.length) {
        const status = deploys[0].deploy.status;
        process.stdout.write(
          `\r  ⏳  ${status.padEnd(24)}  (${(i+1)*10}s elapsed)  `);
        if (status === 'live') { finalStatus = 'live'; break; }
        if (['build_failed','update_failed','canceled'].includes(status)) {
          finalStatus = status; break;
        }
      } else {
        process.stdout.write(`\r  ⏳  Starting build...  (${(i+1)*10}s elapsed)  `);
      }
    } catch (_) {}
  }

  process.stdout.write('\n\n');

  if (finalStatus !== 'live') {
    console.log(`  ⚠  Build ended with: ${finalStatus}`);
    console.log(`  Check logs: https://dashboard.render.com`);
    console.log(`  URL will be: ${serviceUrl}\n`);
    return;
  }

  console.log('  ✅  Deployment live!\n');

  // 6. Wait and trigger first refresh
  console.log('  Waiting 35s for service to fully start...');
  await sleep(35000);

  process.stdout.write('  Triggering first intelligence refresh...');
  try {
    await axios.post(`${serviceUrl}/api/refresh`, {}, { timeout: 20000 });
    console.log(' ✓  Started!\n    (All 27 EU countries — takes ~5 min. Progress bar shows in dashboard.)');
  } catch (_) {
    console.log(' ⚠  App still warming up. Click "Refresh Now" once the dashboard opens.');
  }

  // 7. Open browser
  openBrowser(serviceUrl);

  // 8. Print result
  console.log('\n');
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
}

main().catch(err => {
  const status = err.response && err.response.status;
  const body   = err.response && err.response.data;
  console.error('\n  ❌  Deployment error:', err.message);
  if (status === 401)
    console.error('  → Invalid Render API key. Get one at: https://dashboard.render.com → Account Settings → API Keys');
  else if (status === 422 || (body && JSON.stringify(body||'').includes('repo')))
    console.error('  → Render cannot access the GitHub repo. Connect GitHub at: https://dashboard.render.com → Profile → Git Providers\n  Then run again.');
  else if (body)
    console.error('  → API response:', JSON.stringify(body, null, 2));
  process.exit(1);
});
