export function buildWebComponentSnippet(piece, state) {
  const attrs = [`piece="${piece.slug}"`];
  if (state.size && state.size !== 12) attrs.push(`size="${state.size}"`);
  if (state.speed && state.speed !== 1) attrs.push(`speed="${state.speed}"`);
  if (state.bg && state.bg !== "transparent") attrs.push(`bg="${state.bg}"`);
  if (state.chars && state.chars.trim()) {
    attrs.push(`chars="${state.chars.replace(/"/g, "&quot;")}"`);
  } else if (state.look && state.look !== "original") {
    attrs.push(`look="${state.look}"`);
  }
  if (state.mono) attrs.push("mono");
  if (state.all) attrs.push("all");
  if (state.contrast > 0) attrs.push(`contrast="${state.contrast}"`);
  if (state.look === "dots" || state.look === "squares" || piece.look === "dots") {
    if (state.dotSize !== 51) attrs.push(`dot-size="${state.dotSize}"`);
    if (state.density !== 131) attrs.push(`density="${state.density}"`);
    if (state.steps !== 3) attrs.push(`steps="${state.steps}"`);
  }
  if (state.params) {
    for (const [k, v] of Object.entries(state.params)) {
      if (v !== "" && v !== undefined && v !== null) {
        attrs.push(`${k}="${String(v).replace(/"/g, "&quot;")}"`);
      }
    }
  }

  return `<script type="module" src="https://www.ascii-magic.com/ascii/ascii.js"></script>\n\n<ascii-art ${attrs.join(" ")}></ascii-art>`;
}

export function buildEsmSnippet(piece, state) {
  const lookEntries = [];
  if (state.chars && state.chars.trim()) {
    lookEntries.push(`chars: ${JSON.stringify(state.chars)}`);
  } else if (state.look && state.look !== "original") {
    lookEntries.push(`look: ${JSON.stringify(state.look)}`);
  }
  if (state.mono) lookEntries.push("mono: true");
  if (state.all) lookEntries.push("all: true");
  if (state.contrast > 0) {
    const gamma = Number((0.35 + (state.contrast / 100) * 0.8).toFixed(3));
    lookEntries.push(`gamma: ${gamma}`);
  }

  const hasParams = state.params && Object.keys(state.params).length > 0;
  const modExpr = hasParams
    ? `withParams(mod, ${JSON.stringify(state.params)})`
    : "mod";

  const playOpts = [];
  if (state.speed !== 1) playOpts.push(`speed: ${state.speed}`);
  if (lookEntries.length) playOpts.push(`look: { ${lookEntries.join(", ")} }`);

  return [
    `import { play${hasParams ? ", withParams" : ""} } from "ascii-magic-art/runtime/player.js";`,
    `import * as mod from "ascii-magic-art/pieces/${piece.slug}.js";`,
    ``,
    `const pre = document.querySelector("#ascii-stage");`,
    `const stop = play(pre, ${modExpr}${playOpts.length ? `, { ${playOpts.join(", ")} }` : ""});`,
  ].join("\n");
}

export function buildCliSnippet(piece, state) {
  const flags = [];
  if (state.chars && state.chars.trim()) {
    flags.push(`--chars=${JSON.stringify(state.chars)}`);
  } else if (state.look && state.look !== "original") {
    flags.push(`--look=${state.look}`);
  }
  if (state.mono) flags.push("--mono");
  if (state.all) flags.push("--all");
  const suffix = flags.length ? " " + flags.join(" ") : "";

  return [
    `# Play live in terminal`,
    `npx ascii-magic-art ${piece.slug}${suffix}`,
    ``,
    `# Print one still frame (for MOTD / scripts)`,
    `npx ascii-magic-art ${piece.slug}${suffix} --frame`,
    ``,
    `# Copy AI coding agent prompt`,
    `npx ascii-magic-art prompt ${piece.slug}${suffix}`,
  ].join("\n");
}

export function buildAgentPrompt(piece, state) {
  const lookAttr =
    state.chars && state.chars.trim()
      ? ` chars="${state.chars.replace(/"/g, "&quot;")}"`
      : state.look && state.look !== "original"
        ? ` look="${state.look}"`
        : "";
  const allAttr = lookAttr && state.all ? " all" : "";
  return `Add the animated ASCII art piece "${piece.slug}" (${piece.name}) from ASCII Magic to this project.

1. Load the script once, in the browser only (in SSR frameworks such as Next.js, load it on the client):
   <script type="module" src="https://www.ascii-magic.com/ascii/ascii.js"></script>
2. Put the piece where it fits best, such as the hero, a loading state, an empty state or the 404 page:
   <ascii-art piece="${piece.slug}"${lookAttr}${allAttr}></ascii-art>
3. Keep a real heading or text next to it (the art is decoration), and size it with the size attribute or CSS.

Preview and options: https://www.ascii-magic.com/ascii/${piece.slug}`;
}
