/**
 * Build a compact, same-origin snapshot of the EPD past-24-hour AQHI data.
 *
 * WHY THIS EXISTS
 * The official XML (aqhi.gov.hk/epd/ddata/html/out/24aqhi_Eng.xml) sends
 * Access-Control-Allow-Origin: https://aqhi.gov.hk only, so a static page on
 * another origin cannot fetch it (verified 2026-12-13). The ArcGIS mirror
 * (EPD_24H_AQHI) is stale since Jan 2023. Same pattern as EV availability:
 * fetch outside the browser (Node / GitHub Action), write data/aqhi-history.json.
 *
 * Output: { generatedAt, source, stations: { "<StationName>": [[isoHour, aqhi], ...] } }
 * Station names match the dashboard API station names used by the page.
 *
 * Usage: node tools/build-aqhi-history.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'aqhi-history.json');
const SRC = 'https://www.aqhi.gov.hk/epd/ddata/html/out/24aqhi_Eng.xml';

const res = await fetch(SRC);
if (!res.ok) throw new Error(`upstream returned HTTP ${res.status}`);
const xml = await res.text();

const stations = {};
const itemRe = /<item>[\s\S]*?<StationName>([^<]+)<\/StationName><DateTime>([^<]+)<\/DateTime><aqhi>([^<]+)<\/aqhi>/g;
let m, count = 0;
while ((m = itemRe.exec(xml)) !== null) {
  const name = m[1].trim();
  const when = new Date(m[2].trim());
  const val = Number(m[3].trim());
  if (!name || isNaN(when) || !isFinite(val)) continue;
  (stations[name] = stations[name] || []).push([when.toISOString(), val]);
  count++;
}
Object.values(stations).forEach((arr) => arr.sort((a, b) => a[0].localeCompare(b[0])));
if (!count) throw new Error('no AQHI history items parsed — upstream format may have changed');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({
  generatedAt: new Date().toISOString(),
  source: SRC,
  stations
}));
console.log(`wrote ${OUT}: ${Object.keys(stations).length} stations, ${count} hourly readings`);
