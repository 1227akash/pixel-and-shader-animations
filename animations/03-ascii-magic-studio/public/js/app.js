import { mountPiece, buildLookOptions, LOOKS } from "./runtime-bridge.js";
import { GalleryController } from "./gallery.js";
import { StudioModal } from "./studio.js";
import { buildWebComponentSnippet } from "./snippets.js";

const SPOTLIGHT_POOL = [
  "moonlit-sea",
  "spinning-torus",
  "matrix-rain",
  "taj-mahal-dawn",
  "sleeping-cat",
  "aurora-borealis",
  "cyberpunk-alley",
  "tokyo-crossing-dusk",
  "black-hole",
  "diwali-diyas",
];

const HERO_LOOKS = ["original", "dots", "ascii", "dither", "binary", "blocks"];

const FAV_KEY = "ascii_studio_favorites_v1";
const THEME_KEY = "ascii_studio_theme_v1";

function loadFavorites() {
  try {
    return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function saveFavorites(set) {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...set]));
  } catch {}
}

class App {
  constructor() {
    this.catalog = null;
    this.pieceMap = new Map();
    this.categoryMap = new Map();
    this.favorites = loadFavorites();

    this.state = {
      query: "",
      category: "all",
      typeFilter: "all",
      sort: "curated",
      globalLook: "original",
      playbackMode: "auto",
      heroSlug: SPOTLIGHT_POOL[0],
      heroLook: "original",
    };

    this.filtered = [];
    this.heroMount = null;
    this.heroAbort = null;
    this.logoMount = null;
    this.toastTimer = null;
  }

  async init() {
    this.initTheme();
    this.bindHeaderAndDocs();

    const res = await fetch("./data/catalog.json");
    this.catalog = await res.json();

    for (const c of this.catalog.categories) this.categoryMap.set(c.id, c);
    for (const p of this.catalog.pieces) this.pieceMap.set(p.slug, p);

    // Pick a spotlight piece that definitely exists in catalog
    const availableSpotlights = SPOTLIGHT_POOL.filter((s) => this.pieceMap.has(s));
    if (availableSpotlights.length) {
      this.state.heroSlug = availableSpotlights[Math.floor(Math.random() * availableSpotlights.length)];
    } else if (this.catalog.pieces.length) {
      this.state.heroSlug = this.catalog.pieces[0].slug;
    }

    this.studio = new StudioModal({
      modalEl: document.querySelector("#studio-modal"),
      onClose: () => {
        if (location.hash.startsWith("#piece=")) {
          history.replaceState(null, "", location.pathname + location.search);
        }
      },
      onNavigate: (delta) => this.navigateStudio(delta),
      onToggleFavorite: (slug) => this.toggleFavorite(slug),
      isFavorite: (slug) => this.favorites.has(slug),
      onToast: (msg) => this.showToast(msg),
      copyText: (text, msg) => this.copyText(text, msg),
    });

    this.gallery = new GalleryController({
      gridEl: document.querySelector("#gallery-grid"),
      sentinelEl: document.querySelector("#gallery-sentinel"),
      loadMoreBtn: document.querySelector("#btn-load-more"),
      countEl: document.querySelector("#gallery-count"),
      categoryMap: this.categoryMap,
      onOpenStudio: (slug) => this.openPieceBySlug(slug),
      onToggleFavorite: (slug) => this.toggleFavorite(slug),
      onCopyEmbed: (piece) => {
        const snippet = buildWebComponentSnippet(piece, { look: this.state.globalLook, size: 12, speed: 1, bg: "transparent" });
        this.copyText(snippet, `Copied <ascii-art> tag for ${piece.name}`);
      },
    });
    this.gallery.setFavorites(this.favorites);

    this.renderCategories();
    this.renderLookSelect();
    this.renderHeroControls();
    this.bindFilterControls();
    this.updateFavCounter();
    this.applyFilters();

    this.mountLogoBadge();
    this.mountHeroPiece();

    window.addEventListener("hashchange", () => this.handleHashRoute());
    this.handleHashRoute();
  }

  initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || "obsidian";
    this.setTheme(saved);
    document.querySelectorAll("[data-theme-btn]").forEach((btn) => {
      btn.addEventListener("click", () => this.setTheme(btn.dataset.themeBtn));
    });
  }

  setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
    document.querySelectorAll("[data-theme-btn]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeBtn === theme);
    });
  }

  bindHeaderAndDocs() {
    document.querySelector("#btn-surprise").addEventListener("click", () => {
      if (!this.catalog?.pieces?.length) return;
      const pick = this.catalog.pieces[Math.floor(Math.random() * this.catalog.pieces.length)];
      this.openPieceBySlug(pick.slug);
    });

    document.querySelector("#btn-nav-favs").addEventListener("click", () => {
      this.state.typeFilter = this.state.typeFilter === "favorites" ? "all" : "favorites";
      this.state.category = "all";
      this.syncFilterUI();
      this.applyFilters();
      document.querySelector("#gallery-section").scrollIntoView({ behavior: "smooth" });
    });

    const docsModal = document.querySelector("#docs-modal");
    document.querySelector("#btn-open-docs").addEventListener("click", () => {
      docsModal.hidden = false;
      document.body.classList.add("modal-open");
    });
    docsModal.querySelectorAll("[data-close-docs]").forEach((el) => {
      el.addEventListener("click", () => {
        docsModal.hidden = true;
        document.body.classList.remove("modal-open");
      });
    });
  }

  async mountLogoBadge() {
    const badge = document.querySelector("#brand-live-badge");
    if (!badge || !this.pieceMap.has("spinning-torus")) return;
    try {
      this.logoMount = await mountPiece(badge, "spinning-torus", {
        boxWidth: 34,
        boxHeight: 34,
        fitBounds: { min: 1.5, max: 3 },
        maxFps: 15,
        look: { mono: true },
      });
    } catch {}
  }

  renderHeroControls() {
    const lookBar = document.querySelector("#hero-look-pills");
    lookBar.innerHTML = HERO_LOOKS.map(
      (k) => `<button type="button" class="hero-look-btn${k === this.state.heroLook ? " is-active" : ""}" data-hero-look="${k}">${LOOKS[k].label}</button>`
    ).join("");

    lookBar.querySelectorAll("[data-hero-look]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.state.heroLook = btn.dataset.heroLook;
        lookBar.querySelectorAll("[data-hero-look]").forEach((b) => b.classList.toggle("is-active", b === btn));
        this.mountHeroPiece();
      });
    });

    document.querySelector("#hero-shuffle").addEventListener("click", () => {
      const pool = this.catalog.pieces;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.state.heroSlug = pick.slug;
      this.mountHeroPiece();
    });

    document.querySelector("#hero-open-studio").addEventListener("click", () => {
      this.openPieceBySlug(this.state.heroSlug, this.state.heroLook);
    });

    document.querySelectorAll("[data-quick-slug]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.quickSlug;
        if (this.pieceMap.has(slug)) {
          this.state.heroSlug = slug;
          this.mountHeroPiece();
        }
      });
    });
  }

  async mountHeroPiece() {
    const piece = this.pieceMap.get(this.state.heroSlug);
    if (!piece) return;

    document.querySelector("#hero-piece-name").textContent = piece.name;
    document.querySelector("#hero-piece-meta").textContent =
      `${this.categoryMap.get(piece.category)?.name || piece.category} · ${piece.cols}×${piece.rows} · ${piece.fps} fps`;

    this.heroAbort?.abort();
    this.heroMount?.stop?.();
    const ctrl = new AbortController();
    this.heroAbort = ctrl;

    const stage = document.querySelector("#hero-stage");
    try {
      const mounted = await mountPiece(stage, piece.slug, {
        signal: ctrl.signal,
        boxWidth: Math.max(260, stage.clientWidth - 28 || 480),
        boxHeight: Math.max(220, stage.clientHeight - 28 || 320),
        fitBounds: { min: 2.5, max: 14 },
        look: buildLookOptions({ look: this.state.heroLook }),
      });
      if (mounted && !ctrl.signal.aborted) {
        this.heroMount = mounted;
      } else {
        mounted?.stop?.();
      }
    } catch {}
  }

  renderCategories() {
    const rail = document.querySelector("#category-rail");
    const total = this.catalog.totalPieces;
    const pills = [
      `<button type="button" class="cat-pill is-active" data-cat="all">All <span>${total}</span></button>`,
      ...this.catalog.categories.map(
        (c) => `<button type="button" class="cat-pill" data-cat="${c.id}">${c.name} <span>${c.count}</span></button>`
      ),
    ];
    rail.innerHTML = pills.join("");

    rail.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.state.category = btn.dataset.cat;
        this.syncFilterUI();
        this.applyFilters();
      });
    });
  }

  renderLookSelect() {
    const select = document.querySelector("#filter-look");
    select.innerHTML = Object.entries(LOOKS)
      .map(([k, v]) => `<option value="${k}">Look: ${v.label}</option>`)
      .join("");
  }

  bindFilterControls() {
    const searchInput = document.querySelector("#search-input");
    const clearBtn = document.querySelector("#search-clear");
    let timer;

    searchInput.addEventListener("input", () => {
      clearBtn.hidden = !searchInput.value;
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.state.query = searchInput.value.trim().toLowerCase();
        this.applyFilters();
      }, 110);
    });

    clearBtn.addEventListener("click", () => {
      searchInput.value = "";
      clearBtn.hidden = true;
      this.state.query = "";
      this.applyFilters();
      searchInput.focus();
    });

    // "/" shortcut to jump to search
    window.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.querySelector("#studio-modal").hidden) {
        e.preventDefault();
        searchInput.focus();
      }
    });

    document.querySelector("#filter-type").addEventListener("change", (e) => {
      this.state.typeFilter = e.target.value;
      this.applyFilters();
    });

    document.querySelector("#filter-sort").addEventListener("change", (e) => {
      this.state.sort = e.target.value;
      this.applyFilters();
    });

    document.querySelector("#filter-look").addEventListener("change", (e) => {
      this.state.globalLook = e.target.value;
      this.gallery.updateLookOrMode({
        globalLook: this.state.globalLook,
        playbackMode: this.state.playbackMode,
      });
    });

    document.querySelector("#filter-playback").addEventListener("change", (e) => {
      this.state.playbackMode = e.target.value;
      this.gallery.updateLookOrMode({
        globalLook: this.state.globalLook,
        playbackMode: this.state.playbackMode,
      });
    });
  }

  syncFilterUI() {
    document.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.cat === this.state.category);
    });
    document.querySelector("#filter-type").value = this.state.typeFilter;
    document.querySelector("#filter-sort").value = this.state.sort;
    document.querySelector("#filter-look").value = this.state.globalLook;
    document.querySelector("#filter-playback").value = this.state.playbackMode;

    const blurbEl = document.querySelector("#category-blurb");
    if (this.state.category === "all") {
      blurbEl.textContent = `Showing all ${this.catalog.totalPieces} MIT-licensed animated ASCII pieces across ${this.catalog.categories.length} curated categories.`;
    } else {
      const cat = this.categoryMap.get(this.state.category);
      blurbEl.textContent = cat ? `${cat.name} (${cat.count}) — ${cat.blurb}` : "";
    }
  }

  applyFilters() {
    this.syncFilterUI();
    const q = this.state.query;
    const cat = this.state.category;
    const tf = this.state.typeFilter;

    let list = this.catalog.pieces.filter((p) => {
      if (cat !== "all" && p.category !== cat) return false;
      if (tf === "halftone" && p.cell !== "square" && p.look !== "dots") return false;
      if (tf === "text" && (p.cell === "square" || p.look === "dots")) return false;
      if (tf === "params" && !p.hasParams) return false;
      if (tf === "favorites" && !this.favorites.has(p.slug)) return false;
      if (q) {
        const hay = `${p.name} ${p.slug} ${p.note} ${p.tags.join(" ")} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (this.state.sort === "az") {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (this.state.sort === "za") {
      list = [...list].sort((a, b) => b.name.localeCompare(a.name));
    } else if (this.state.sort === "fps") {
      list = [...list].sort((a, b) => b.fps - a.fps || a.name.localeCompare(b.name));
    } else if (this.state.sort === "grid") {
      list = [...list].sort((a, b) => b.cols * b.rows - a.cols * a.rows);
    }

    this.filtered = list;
    this.gallery.setItems(list, {
      globalLook: this.state.globalLook,
      playbackMode: this.state.playbackMode,
    });
  }

  toggleFavorite(slug) {
    if (this.favorites.has(slug)) {
      this.favorites.delete(slug);
      this.showToast("Removed from favorites");
    } else {
      this.favorites.add(slug);
      this.showToast("Saved to favorites ★");
    }
    saveFavorites(this.favorites);
    this.gallery.setFavorites(this.favorites);
    this.updateFavCounter();
    if (this.state.typeFilter === "favorites") {
      this.applyFilters();
    }
  }

  updateFavCounter() {
    const el = document.querySelector("#fav-count");
    if (el) el.textContent = String(this.favorites.size);
  }

  openPieceBySlug(slug, initialLook) {
    const piece = this.pieceMap.get(slug);
    if (!piece) return;
    if (location.hash !== `#piece=${slug}`) {
      history.replaceState(null, "", `#piece=${slug}`);
    }
    const catName = this.categoryMap.get(piece.category)?.name || piece.category;
    this.studio.open(piece, catName, {
      initialLook: initialLook || this.state.globalLook,
    });
  }

  navigateStudio(delta) {
    if (!this.studio.piece) return;
    const pool = this.filtered.length ? this.filtered : this.catalog.pieces;
    const idx = pool.findIndex((p) => p.slug === this.studio.piece.slug);
    const nextIdx = idx === -1 ? 0 : (idx + delta + pool.length) % pool.length;
    this.openPieceBySlug(pool[nextIdx].slug);
  }

  handleHashRoute() {
    const m = location.hash.match(/^#piece=([a-z0-9-]+)$/);
    if (m && this.pieceMap.has(m[1])) {
      this.openPieceBySlug(m[1]);
    }
  }

  async copyText(text, toastMsg = "Copied to clipboard") {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(toastMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      this.showToast(toastMsg);
    }
  }

  showToast(message) {
    const el = document.querySelector("#toast");
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2300);
  }
}

const app = new App();
app.init().catch((err) => {
  console.error("Failed to initialize ASCII Magic Studio:", err);
  const grid = document.querySelector("#gallery-grid");
  if (grid) {
    grid.innerHTML = `<div class="empty-gallery"><h3>Failed to load catalog</h3><p>${err.message}</p></div>`;
  }
});
