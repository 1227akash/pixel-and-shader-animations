import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(ROOT, "public", "vendor", "ascii-magic-art");
const PIECES_DIR = path.join(VENDOR, "pieces");
const CATEGORIES_FILE = path.join(VENDOR, "categories.json");
const OUT_FILE = path.join(ROOT, "public", "data", "catalog.json");

function extractSwatch(palette) {
  if (!palette) return [];
  const hexes = [...new Set(Object.values(palette).filter((h) => typeof h === "string" && /^#[0-9a-f]{6}$/i.test(h)))];
  if (hexes.length <= 5) return hexes;
  const picks = [];
  const step = (hexes.length - 1) / 4;
  for (let i = 0; i < 5; i++) {
    picks.push(hexes[Math.round(i * step)]);
  }
  return [...new Set(picks)];
}

async function main() {
  const categories = JSON.parse(fs.readFileSync(CATEGORIES_FILE, "utf8"));
  const files = fs.readdirSync(PIECES_DIR).filter((f) => f.endsWith(".js")).sort();

  const counts = new Map();
  const pieces = [];

  for (const file of files) {
    const mod = await import(pathToFileURL(path.join(PIECES_DIR, file)).href);
    const m = mod.meta;
    if (!m || !m.slug) {
      throw new Error(`Invalid meta in ${file}`);
    }
    counts.set(m.category, (counts.get(m.category) || 0) + 1);
    pieces.push({
      slug: m.slug,
      name: m.name || m.slug,
      category: m.category || "uncategorized",
      note: m.note || "",
      tags: Array.isArray(m.tags) ? m.tags : [],
      cols: m.cols || 60,
      rows: m.rows || 20,
      fps: m.fps || 15,
      cell: m.cell || "text",
      look: m.look || "original",
      still: !!m.still,
      hasParams: !!m.params,
      swatch: extractSwatch(m.palette),
    });
  }

  const enrichedCategories = categories.map((c) => ({
    ...c,
    count: counts.get(c.id) || 0,
  }));

  const catalog = {
    generatedAt: new Date().toISOString(),
    totalPieces: pieces.length,
    categories: enrichedCategories,
    pieces,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(catalog));
  console.log(`Built catalog: ${pieces.length} pieces across ${enrichedCategories.length} categories -> ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
