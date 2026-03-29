require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const cron = require('node-cron');
const Anthropic = require('@anthropic-ai/sdk');

const DATA_DIR = path.join(__dirname, '..', 'data');
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── Update state (in-memory) ──────────────────────────────────────────────────
let updateStatus = {
  running: false,
  startedAt: null,
  completedAt: null,
  progress: 0,
  total: 27,
  currentCountry: null,
  lastError: null,
};

function getUpdateStatus() {
  return { ...updateStatus };
}

// ── EU Member States ──────────────────────────────────────────────────────────
const EU_MEMBER_STATES = [
  {
    code: 'AT', name: 'Austria', flag: '🇦🇹',
    region: 'West',
    englishQuery: 'Austria energy policy news renewable electricity prices security 2025',
    localQuery: 'Österreich Energiepolitik Erneuerbare Energien Strompreise aktuell 2025',
    outlets: 'Der Standard, Die Presse, ORF, Wiener Zeitung',
  },
  {
    code: 'BE', name: 'Belgium', flag: '🇧🇪',
    region: 'West',
    englishQuery: 'Belgium energy policy news renewable electricity nuclear prices 2025',
    localQuery: 'Belgique politique énergétique énergie renouvelable prix électricité 2025',
    outlets: 'De Standaard, Le Soir, L\'Echo, De Tijd',
  },
  {
    code: 'BG', name: 'Bulgaria', flag: '🇧🇬',
    region: 'East',
    englishQuery: 'Bulgaria energy policy news renewable electricity gas prices 2025',
    localQuery: 'България енергийна политика възобновяема енергия цени електричество 2025',
    outlets: 'Capital.bg, Dnevnik, BTA',
  },
  {
    code: 'HR', name: 'Croatia', flag: '🇭🇷',
    region: 'Balkans',
    englishQuery: 'Croatia energy policy news renewable electricity gas prices 2025',
    localQuery: 'Hrvatska energetska politika obnovljivi izvori energije cijene struje 2025',
    outlets: 'Jutarnji list, Večernji list, HRT',
  },
  {
    code: 'CY', name: 'Cyprus', flag: '🇨🇾',
    region: 'South',
    englishQuery: 'Cyprus energy policy news renewable solar electricity gas prices 2025',
    localQuery: 'Κύπρος ενεργειακή πολιτική ανανεώσιμες πηγές ενέργειας τιμές ηλεκτρισμός 2025',
    outlets: 'Cyprus Mail, Phileleftheros, Politis',
  },
  {
    code: 'CZ', name: 'Czech Republic', flag: '🇨🇿',
    region: 'East',
    englishQuery: 'Czech Republic energy policy news nuclear renewable electricity gas prices 2025',
    localQuery: 'Česká republika energetická politika obnovitelné zdroje elektřina ceny 2025',
    outlets: 'Hospodářské noviny, Lidové noviny, ČTK',
  },
  {
    code: 'DK', name: 'Denmark', flag: '🇩🇰',
    region: 'North',
    englishQuery: 'Denmark energy policy news wind offshore renewable electricity prices 2025',
    localQuery: 'Danmark energipolitik vedvarende energi vindkraft elpriser 2025',
    outlets: 'Berlingske, Politiken, Børsen, DR',
  },
  {
    code: 'EE', name: 'Estonia', flag: '🇪🇪',
    region: 'Baltics',
    englishQuery: 'Estonia energy policy news renewable electricity Baltic grid prices 2025',
    localQuery: 'Eesti energiapoliitika taastuvenergia elektrihind Balti võrk 2025',
    outlets: 'Postimees, Delfi, ERR',
  },
  {
    code: 'FI', name: 'Finland', flag: '🇫🇮',
    region: 'North',
    englishQuery: 'Finland energy policy news nuclear renewable electricity prices Olkiluoto 2025',
    localQuery: 'Suomi energiapolitiikka uusiutuva energia sähkön hinta ydinvoima 2025',
    outlets: 'Helsingin Sanomat, Yle, Kauppalehti',
  },
  {
    code: 'FR', name: 'France', flag: '🇫🇷',
    region: 'West',
    englishQuery: 'France energy policy news nuclear renewable electricity prices EDF 2025',
    localQuery: 'France politique énergétique nucléaire énergie renouvelable prix électricité EDF 2025',
    outlets: 'Le Monde, Les Echos, Le Figaro, RFI',
  },
  {
    code: 'DE', name: 'Germany', flag: '🇩🇪',
    region: 'West',
    englishQuery: 'Germany energy policy news Energiewende renewable electricity gas prices 2025',
    localQuery: 'Deutschland Energiepolitik Energiewende erneuerbare Energien Strompreise Gasversorgung 2025',
    outlets: 'Spiegel, Handelsblatt, FAZ, Süddeutsche Zeitung',
  },
  {
    code: 'GR', name: 'Greece', flag: '🇬🇷',
    region: 'South',
    englishQuery: 'Greece energy policy news renewable electricity gas prices interconnection 2025',
    localQuery: 'Ελλάδα ενεργειακή πολιτική ανανεώσιμες πηγές τιμές ηλεκτρισμός φυσικό αέριο 2025',
    outlets: 'Kathimerini, To Vima, Naftemporiki',
  },
  {
    code: 'HU', name: 'Hungary', flag: '🇭🇺',
    region: 'East',
    englishQuery: 'Hungary energy policy news nuclear Paks renewable electricity gas prices 2025',
    localQuery: 'Magyarország energiapolitika nukleáris megújuló energia villamosenergia gáz árak 2025',
    outlets: 'HVG, Telex, Portfolio.hu',
  },
  {
    code: 'IE', name: 'Ireland', flag: '🇮🇪',
    region: 'West',
    englishQuery: 'Ireland energy policy news renewable wind offshore electricity prices grid 2025',
    localQuery: 'Ireland energy policy offshore wind renewable electricity prices grid 2025',
    outlets: 'Irish Times, Irish Examiner, RTE, Business Post',
  },
  {
    code: 'IT', name: 'Italy', flag: '🇮🇹',
    region: 'South',
    englishQuery: 'Italy energy policy news renewable electricity gas prices Mattei Plan 2025',
    localQuery: 'Italia politica energetica rinnovabili prezzi energia gas sicurezza Piano Mattei 2025',
    outlets: 'Corriere della Sera, La Repubblica, Il Sole 24 Ore',
  },
  {
    code: 'LV', name: 'Latvia', flag: '🇱🇻',
    region: 'Baltics',
    englishQuery: 'Latvia energy policy news renewable electricity Baltic grid synchronisation 2025',
    localQuery: 'Latvija enerģētikas politika atjaunojamā enerģija elektroenerģija Baltijas tīkls 2025',
    outlets: 'Delfi, LSM, Diena',
  },
  {
    code: 'LT', name: 'Lithuania', flag: '🇱🇹',
    region: 'Baltics',
    englishQuery: 'Lithuania energy policy news renewable electricity Baltic grid synchronisation 2025',
    localQuery: 'Lietuva energetikos politika atsinaujinanti energija elektra Baltijos tinklas 2025',
    outlets: 'Delfi, LRT, Verslo žinios',
  },
  {
    code: 'LU', name: 'Luxembourg', flag: '🇱🇺',
    region: 'West',
    englishQuery: 'Luxembourg energy policy news renewable electricity prices 2025',
    localQuery: 'Luxembourg politique énergétique énergie renouvelable prix électricité 2025',
    outlets: 'Luxemburger Wort, Tageblatt, RTL',
  },
  {
    code: 'MT', name: 'Malta', flag: '🇲🇹',
    region: 'South',
    englishQuery: 'Malta energy policy news renewable solar electricity gas prices interconnector 2025',
    localQuery: 'Malta politika tal-enerġija rinnovabbli prezzijiet tal-elettriku 2025',
    outlets: 'Times of Malta, The Malta Independent, MaltaToday',
  },
  {
    code: 'NL', name: 'Netherlands', flag: '🇳🇱',
    region: 'West',
    englishQuery: 'Netherlands energy policy news wind offshore Groningen gas renewable electricity 2025',
    localQuery: 'Nederland energiebeleid windenergie offshore Groningen gasveld hernieuwbare energie stroomprijzen 2025',
    outlets: 'NRC Handelsblad, De Volkskrant, Financieele Dagblad',
  },
  {
    code: 'PL', name: 'Poland', flag: '🇵🇱',
    region: 'East',
    englishQuery: 'Poland energy policy news coal nuclear renewable electricity prices 2025',
    localQuery: 'Polska polityka energetyczna węgiel jądrowa odnawialne energia elektryczność ceny 2025',
    outlets: 'Gazeta Wyborcza, Rzeczpospolita, Wprost',
  },
  {
    code: 'PT', name: 'Portugal', flag: '🇵🇹',
    region: 'South',
    englishQuery: 'Portugal energy policy news renewable solar wind electricity prices 2025',
    localQuery: 'Portugal política energética renováveis solar eólica preços electricidade 2025',
    outlets: 'Público, Expresso, Jornal de Negócios',
  },
  {
    code: 'RO', name: 'Romania', flag: '🇷🇴',
    region: 'East',
    englishQuery: 'Romania energy policy news nuclear Cernavoda renewable electricity gas prices 2025',
    localQuery: 'România politică energetică nuclear Cernavodă regenerabilă electricitate gaz prețuri 2025',
    outlets: 'Digi24, G4Media, Ziarul Financiar',
  },
  {
    code: 'SK', name: 'Slovakia', flag: '🇸🇰',
    region: 'East',
    englishQuery: 'Slovakia energy policy news nuclear renewable electricity gas prices 2025',
    localQuery: 'Slovensko energetická politika jadrová energia obnoviteľné zdroje elektrina ceny 2025',
    outlets: 'Sme, Pravda, Denník N',
  },
  {
    code: 'SI', name: 'Slovenia', flag: '🇸🇮',
    region: 'Balkans',
    englishQuery: 'Slovenia energy policy news nuclear renewable electricity prices Krsko 2025',
    localQuery: 'Slovenija energetska politika jedrska energija obnovljivi viri elektrika cene Krško 2025',
    outlets: 'Delo, Dnevnik, RTV Slovenija',
  },
  {
    code: 'ES', name: 'Spain', flag: '🇪🇸',
    region: 'South',
    englishQuery: 'Spain energy policy news renewable solar wind electricity prices nuclear 2025',
    localQuery: 'España política energética renovables solar eólica precios electricidad nuclear 2025',
    outlets: 'El País, El Mundo, Expansión, Cinco Días',
  },
  {
    code: 'SE', name: 'Sweden', flag: '🇸🇪',
    region: 'North',
    englishQuery: 'Sweden energy policy news nuclear renewable wind electricity prices 2025',
    localQuery: 'Sverige energipolitik kärnkraft förnybar energi vindkraft elpriser 2025',
    outlets: 'Dagens Nyheter, SVT, Dagens Industri',
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function todayString() {
  return new Date().toISOString().split('T')[0];
}

// ── Serper API: fetch news for a country ─────────────────────────────────────
async function fetchNewsForCountry(country) {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) throw new Error('SERPER_API_KEY is not set');

  async function search(query) {
    const response = await axios.post(
      'https://google.serper.dev/search',
      { q: query, num: 8, gl: 'eu', hl: 'en' },
      {
        headers: {
          'X-API-KEY': apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );
    return response.data;
  }

  const [englishResults, localResults] = await Promise.allSettled([
    search(country.englishQuery),
    search(country.localQuery),
  ]);

  const combined = [];

  function extractItems(result) {
    if (result.status !== 'fulfilled') return;
    const data = result.value;
    const items = [
      ...(data.organic || []),
      ...(data.news || []),
      ...(data.topStories || []),
    ];
    items.forEach(item => {
      combined.push({
        title: item.title || '',
        snippet: item.snippet || item.description || '',
        link: item.link || item.url || '',
        source: item.source || item.domain || '',
        date: item.date || item.publishedAt || '',
      });
    });
  }

  extractItems(englishResults);
  extractItems(localResults);

  // Deduplicate by URL
  const seen = new Set();
  return combined.filter(item => {
    if (!item.link || seen.has(item.link)) return false;
    seen.add(item.link);
    return true;
  });
}

// ── Claude API: summarise raw results into structured briefing ────────────────
async function summariseWithClaude(country, rawResults) {
  if (!rawResults || rawResults.length === 0) {
    return buildFallbackBriefing(country, 'No search results returned');
  }

  const formattedResults = rawResults.map((r, i) =>
    `[${i + 1}] Title: ${r.title}\nSnippet: ${r.snippet}\nURL: ${r.link}\nDate: ${r.date}`
  ).join('\n\n');

  const prompt = `You are a senior policy analyst at the European Commission DG ENER, Unit F2. Based on the following search results, produce a structured intelligence briefing for ${country.name} covering: energy policy developments, renewable energy news, energy prices, energy security measures, ministerial/political changes relevant to energy, and EU directive transposition status. Be precise, use EU institutional language, flag anything politically significant for the Commission. Search results:\n\n${formattedResults}\n\nReturn JSON only with fields: summary (string, 2-3 sentences), details (array of bullet strings, each starting with a category tag like [POLICY], [RENEWABLES], [PRICES], [SECURITY], [POLITICAL], [DIRECTIVES], [INFRASTRUCTURE]), urgency (high/medium/low), key_sources (array of max 3 URLs from the search results), last_updated (ISO timestamp). Do not include any text outside the JSON object.`;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1500,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = message.content[0].text.trim();

  // Extract JSON (strip any accidental markdown code fences)
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('Claude did not return valid JSON');

  const parsed = JSON.parse(jsonMatch[0]);

  // Ensure required fields
  return {
    country_code: country.code,
    country_name: country.name,
    flag: country.flag,
    region: country.region,
    summary: parsed.summary || 'No summary available',
    details: Array.isArray(parsed.details) ? parsed.details : [],
    urgency: ['high', 'medium', 'low'].includes(parsed.urgency) ? parsed.urgency : 'low',
    key_sources: Array.isArray(parsed.key_sources) ? parsed.key_sources.slice(0, 3) : [],
    last_updated: parsed.last_updated || new Date().toISOString(),
    source_count: rawResults.length,
  };
}

function buildFallbackBriefing(country, reason) {
  return {
    country_code: country.code,
    country_name: country.name,
    flag: country.flag,
    region: country.region,
    summary: `Data unavailable for ${country.name}. ${reason}.`,
    details: [`[ERROR] Unable to retrieve briefing: ${reason}`],
    urgency: 'low',
    key_sources: [],
    last_updated: new Date().toISOString(),
    error: true,
    source_count: 0,
  };
}

// ── Main update job ───────────────────────────────────────────────────────────
async function runUpdate() {
  if (updateStatus.running) {
    console.log('Update already in progress, skipping');
    return;
  }

  updateStatus = {
    running: true,
    startedAt: new Date().toISOString(),
    completedAt: null,
    progress: 0,
    total: EU_MEMBER_STATES.length,
    currentCountry: null,
    lastError: null,
  };

  console.log(`[${new Date().toISOString()}] Starting ENER·F2 daily update for ${EU_MEMBER_STATES.length} countries`);

  const results = {};
  const date = todayString();

  for (let i = 0; i < EU_MEMBER_STATES.length; i++) {
    const country = EU_MEMBER_STATES[i];
    updateStatus.currentCountry = country.name;
    updateStatus.progress = i;

    try {
      console.log(`  [${i + 1}/${EU_MEMBER_STATES.length}] Fetching news for ${country.name}...`);
      const rawResults = await fetchNewsForCountry(country);
      console.log(`    → ${rawResults.length} results retrieved`);

      console.log(`    → Summarising with Claude...`);
      const briefing = await summariseWithClaude(country, rawResults);
      results[country.code] = briefing;
      console.log(`    → Done (urgency: ${briefing.urgency})`);
    } catch (err) {
      console.error(`  [!] Error processing ${country.name}: ${err.message}`);
      results[country.code] = buildFallbackBriefing(country, err.message);
      updateStatus.lastError = `${country.name}: ${err.message}`;
    }

    // Stagger requests by 2 seconds to avoid rate limits
    if (i < EU_MEMBER_STATES.length - 1) {
      await sleep(2000);
    }
  }

  // Save to daily JSON file
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const filePath = path.join(DATA_DIR, `${date}.json`);
  fs.writeFileSync(filePath, JSON.stringify(results, null, 2), 'utf8');

  updateStatus.running = false;
  updateStatus.completedAt = new Date().toISOString();
  updateStatus.progress = EU_MEMBER_STATES.length;
  updateStatus.currentCountry = null;

  console.log(`[${new Date().toISOString()}] Update complete. Saved to ${filePath}`);
}

// ── Cron scheduler ────────────────────────────────────────────────────────────
function scheduleDailyJob() {
  // Run at 06:30 every morning (server local time / UTC on Railway)
  cron.schedule('30 6 * * *', () => {
    console.log('[CRON] Triggering daily ENER·F2 update at 06:30');
    runUpdate().catch(err => console.error('[CRON] Update failed:', err));
  }, {
    timezone: 'Europe/Brussels',
  });

  console.log('Daily update scheduled for 06:30 Europe/Brussels');
}

module.exports = { scheduleDailyJob, runUpdate, getUpdateStatus, EU_MEMBER_STATES };
