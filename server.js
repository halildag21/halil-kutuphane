const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const cheerio = require("cheerio");

const ROOT = __dirname;
const SOURCE_URL = "https://www.fatih.bel.tr/tr/main/kutuphaneler";
const DATA_PATH = path.join(ROOT, "data", "occupancy_snapshots.json");
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".geojson": "application/geo+json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml"
};

function normalize(s) {
  return String(s || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}
function parseTurkishTimestamp(segment) {
  const m = segment.match(/Son\s*Güncelleme\s*:?\s*(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/i);
  if (!m) throw new Error("A library update timestamp could not be read.");
  return `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00+03:00`;
}
function parseDeskGroups(segment) {
  const matches = [...segment.matchAll(/Kapasite\s*(\d+)\s*Dolu\s*(\d+)\s*Boş\s*(\d+)\s*Bekleyen\s*(\d+)/gi)];
  if (matches.length < 2) {
    throw new Error("The source page did not expose both desk capacity groups in the expected format.");
  }
  return matches.slice(0, 2).map(m => ({
    capacity: Number(m[1]),
    occupied: Number(m[2]),
    available: Number(m[3]),
    waiting: Number(m[4])
  }));
}
async function getLiveOccupancy() {
  const response = await fetch(SOURCE_URL, {
    headers: { "User-Agent": "IstanbulLibraryExplorer/1.0 (educational project)" },
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(`Fatih Municipality returned HTTP ${response.status}`);
  const html = await response.text();
  const $ = cheerio.load(html);
  const pageText = normalize($("body").text());
  const baseline = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const records = [];
  for (const old of baseline.libraries) {
    const aliases = [old.name, ...(old.aliases || [])];
    let at = -1;
    for (const alias of aliases) {
      const candidate = pageText.indexOf(normalize(alias));
      if (candidate >= 0 && (at < 0 || candidate < at)) at = candidate;
    }
    if (at < 0) throw new Error(`Library not found on official page: ${old.name}`);
    const laterPositions = baseline.libraries
      .filter(x => x.id !== old.id)
      .flatMap(x => [x.name, ...(x.aliases || [])])
      .map(n => pageText.indexOf(normalize(n), at + normalize(old.name).length))
      .filter(n => n > at);
    const end = laterPositions.length ? Math.min(...laterPositions) : pageText.length;
    const segment = pageText.slice(at, end);
    const last_updated = parseTurkishTimestamp(segment);
    const [work, computer] = parseDeskGroups(segment);
    records.push({
      id: old.id,
      name: old.name,
      aliases: old.aliases || [],
      last_updated,
      work_desks: work,
      computer_desks: computer
    });
  }
  return {
    source: SOURCE_URL,
    fetchedAt: new Date().toISOString(),
    libraries: records
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (url.pathname === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: true, service: "istanbul-library-live-api" }));
    return;
  }
  if (url.pathname === "/api/occupancy") {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    try {
      const result = await getLiveOccupancy();
      res.writeHead(200);
      res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(502);
      res.end(JSON.stringify({
        error: "Could not retrieve/parse the official municipality data.",
        detail: error.message,
        source: SOURCE_URL
      }));
    }
    return;
  }
  let requested = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const fullPath = path.resolve(ROOT, "." + requested);
  if (!fullPath.startsWith(ROOT + path.sep) && fullPath !== ROOT) {
    res.writeHead(403); res.end("Forbidden"); return;
  }
  fs.readFile(fullPath, (err, content) => {
    if (err) { res.writeHead(404); res.end("Not found"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(fullPath)] || "application/octet-stream" });
    res.end(content);
  });
});
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Istanbul Library Explorer running at http://localhost:${PORT}`);
  console.log(`Live occupancy API: http://localhost:${PORT}/api/occupancy`);
});
