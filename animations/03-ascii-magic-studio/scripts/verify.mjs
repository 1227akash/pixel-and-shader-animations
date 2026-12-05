import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "../server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const VENDOR = path.join(PUBLIC, "vendor", "ascii-magic-art");

async function main() {
  const catalogPath = path.join(PUBLIC, "data", "catalog.json");
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  const pieceFiles = fs.readdirSync(path.join(VENDOR, "pieces")).filter((f) => f.endsWith(".js")).sort();

  assert.equal(catalog.totalPieces, 734, `Expected 734 pieces in catalog, got ${catalog.totalPieces}`);
  assert.equal(catalog.pieces.length, pieceFiles.length, "Catalog count must match piece file count");
  assert.equal(catalog.categories.length, 24, `Expected 24 categories, got ${catalog.categories.length}`);

  const { restyle } = await import(pathToFileURL(path.join(VENDOR, "runtime", "glyphs.js")).href);
  const { withParams } = await import(pathToFileURL(path.join(VENDOR, "runtime", "player.js")).href);

  // Verify all 734 pieces instantiate and render frames at t=0 and t=1.2
  let paramCount = 0;
  for (const file of pieceFiles) {
    const mod = await import(pathToFileURL(path.join(VENDOR, "pieces", file)).href);
    assert.ok(mod.meta?.slug, `Missing meta.slug in ${file}`);
    assert.equal(typeof mod.default, "function", `Missing default create() in ${file}`);
    const active = mod.meta.params ? withParams(mod, {}) : mod;
    if (mod.meta.params) paramCount++;
    const draw = active.default();
    const f0 = draw(0);
    const f1 = draw(1.2);
    const t0 = typeof f0 === "string" ? f0 : f0?.text;
    const t1 = typeof f1 === "string" ? f1 : f1?.text;
    assert.ok(typeof t0 === "string" && t0.length > 0, `Empty frame at t=0 for ${file}`);
    assert.ok(typeof t1 === "string" && t1.length > 0, `Empty frame at t=1.2 for ${file}`);
  }
  assert.ok(paramCount >= 3, `Expected at least 3 pieces with params, got ${paramCount}`);

  // Verify restyle works cleanly on a sample piece
  const torusMod = await import(pathToFileURL(path.join(VENDOR, "pieces", "spinning-torus.js")).href);
  const restyled = restyle(torusMod.default()(0.5), torusMod.meta.palette, { look: "dots" });
  assert.ok(restyled, "restyle returned empty output");

  // Verify static HTTP server serves core routes and assets
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const checks = [
      ["/", "text/html"],
      ["/styles/main.css", "text/css"],
      ["/js/app.js", "text/javascript"],
      ["/js/gallery.js", "text/javascript"],
      ["/js/studio.js", "text/javascript"],
      ["/js/runtime-bridge.js", "text/javascript"],
      ["/js/snippets.js", "text/javascript"],
      ["/data/catalog.json", "application/json"],
      ["/vendor/ascii-magic-art/runtime/ascii.js", "text/javascript"],
      ["/vendor/ascii-magic-art/runtime/player.js", "text/javascript"],
      ["/vendor/ascii-magic-art/pieces/moonlit-sea.js", "text/javascript"],
    ];

    for (const [route, expectedMime] of checks) {
      const res = await fetch(baseUrl + route);
      assert.equal(res.status, 200, `GET ${route} returned ${res.status}`);
      const ct = res.headers.get("content-type") || "";
      assert.ok(ct.includes(expectedMime), `GET ${route} expected ${expectedMime}, got ${ct}`);
    }

    const html = await (await fetch(baseUrl + "/")).text();
    assert.ok(html.includes("ASCII MAGIC // STUDIO"), "index.html missing studio title");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`PASS: Verified ${pieceFiles.length} pieces, 24 categories, ${paramCount} param pieces, restyle, and HTTP server.`);
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
