import fs from 'node:fs/promises';
import path from 'node:path';

const API_KEY = process.env.FOOTBALL_DATA_API_KEY;
if (!API_KEY) {
  console.error('Missing FOOTBALL_DATA_API_KEY environment variable.');
  process.exit(1);
}

const LEAGUES = [
  { code: 'PL', name: 'Premier League' },
  { code: 'ELC', name: 'Championship' }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchLeague(code, fallbackName) {
  const url = `https://api.football-data.org/v4/competitions/${code}/matches`;
  const res = await fetch(url, {
    headers: { 'X-Auth-Token': API_KEY }
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} for ${code}: ${body.slice(0, 200)}`);
  }

  const raw = await res.json();
  const seasonObj = raw.matches?.[0]?.season || raw.season || {};
  const startYear = seasonObj.startDate ? seasonObj.startDate.slice(0, 4) : '';
  const endYear = seasonObj.endDate ? seasonObj.endDate.slice(2, 4) : '';
  const seasonLabel = startYear && endYear ? `${startYear}/${endYear}` : '2026/27';

  const matches = (raw.matches || [])
    .filter((m) => m.homeTeam?.id && m.awayTeam?.id && m.utcDate)
    .map((m) => ({
      id: m.id,
      utcDate: m.utcDate,
      matchday: m.matchday ?? 0,
      status: m.status,
      home: {
        id: m.homeTeam.id,
        tla: m.homeTeam.tla || (m.homeTeam.shortName || 'HOM').slice(0, 3).toUpperCase(),
        shortName: m.homeTeam.shortName || m.homeTeam.name,
        crest: m.homeTeam.crest || ''
      },
      away: {
        id: m.awayTeam.id,
        tla: m.awayTeam.tla || (m.awayTeam.shortName || 'AWY').slice(0, 3).toUpperCase(),
        shortName: m.awayTeam.shortName || m.awayTeam.name,
        crest: m.awayTeam.crest || ''
      },
      score: {
        home: m.score?.fullTime?.home ?? null,
        away: m.score?.fullTime?.away ?? null
      }
    }));

  return {
    name: raw.competition?.name || fallbackName,
    season: seasonLabel,
    matches
  };
}

async function main() {
  const output = {
    isDemo: false,
    updatedAt: new Date().toISOString(),
    leagues: {}
  };

  for (let i = 0; i < LEAGUES.length; i++) {
    const { code, name } = LEAGUES[i];
    try {
      console.log(`Fetching ${name} (${code})...`);
      output.leagues[code] = await fetchLeague(code, name);
      console.log(`  -> Loaded ${output.leagues[code].matches.length} matches.`);
    } catch (err) {
      console.warn(`Warning: Failed to fetch ${code}: ${err.message}`);
      if (code === 'PL') {
        throw err;
      }
    }
    if (i < LEAGUES.length - 1) {
      await sleep(1500);
    }
  }

  const outPath = path.join(process.cwd(), 'data', 'matches.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(output), 'utf-8');
  console.log('Saved data/matches.json successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
