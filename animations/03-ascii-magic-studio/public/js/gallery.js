import { mountPiece, buildLookOptions } from "./runtime-bridge.js";

const BATCH_SIZE = 36;

export class GalleryController {
  constructor({ gridEl, sentinelEl, loadMoreBtn, countEl, categoryMap, onOpenStudio, onToggleFavorite, onCopyEmbed }) {
    this.gridEl = gridEl;
    this.sentinelEl = sentinelEl;
    this.loadMoreBtn = loadMoreBtn;
    this.countEl = countEl;
    this.categoryMap = categoryMap;
    this.onOpenStudio = onOpenStudio;
    this.onToggleFavorite = onToggleFavorite;
    this.onCopyEmbed = onCopyEmbed;

    this.filtered = [];
    this.renderedCount = 0;
    this.globalLook = "original";
    this.playbackMode = "auto";
    this.favorites = new Set();

    // Map<slug, { stageEl, stop, mounted, controller }>
    this.cards = new Map();

    this.cardObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const slug = entry.target.dataset.slug;
          const rec = this.cards.get(slug);
          if (rec && !rec.mounted) {
            this.activateCard(slug, rec);
          }
        }
      },
      { rootMargin: "240px 0px" }
    );

    this.sentinelObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this.renderNextBatch();
        }
      },
      { rootMargin: "400px 0px" }
    );
    if (this.sentinelEl) this.sentinelObserver.observe(this.sentinelEl);

    if (this.loadMoreBtn) {
      this.loadMoreBtn.addEventListener("click", () => this.renderNextBatch());
    }
  }

  setFavorites(favSet) {
    this.favorites = favSet;
    for (const [slug, rec] of this.cards) {
      const btn = rec.cardEl.querySelector(".btn-fav");
      if (btn) {
        const active = favSet.has(slug);
        btn.classList.toggle("is-fav", active);
        btn.setAttribute("aria-pressed", String(active));
        btn.title = active ? "Remove from favorites" : "Add to favorites";
      }
    }
  }

  setItems(pieces, { globalLook, playbackMode }) {
    this.teardown();
    this.filtered = pieces;
    this.globalLook = globalLook;
    this.playbackMode = playbackMode;
    this.renderedCount = 0;

    if (!pieces.length) {
      this.gridEl.innerHTML = `
        <div class="empty-gallery">
          <div class="empty-ascii" aria-hidden="true">( ._.)  no matching pieces</div>
          <h3>No ASCII pieces match those filters</h3>
          <p>Try clearing your search query or switching back to All Categories.</p>
        </div>
      `;
      this.updateCountUI();
      return;
    }

    this.gridEl.innerHTML = "";
    this.renderNextBatch();
  }

  updateLookOrMode({ globalLook, playbackMode }) {
    const changed = globalLook !== this.globalLook || playbackMode !== this.playbackMode;
    this.globalLook = globalLook;
    this.playbackMode = playbackMode;
    if (!changed) return;

    for (const [slug, rec] of this.cards) {
      if (rec.mounted) {
        rec.controller?.abort();
        rec.stop?.();
        rec.mounted = false;
        rec.stop = null;
        this.activateCard(slug, rec);
      }
    }
  }

  teardown() {
    this.cardObserver.disconnect();
    for (const rec of this.cards.values()) {
      rec.controller?.abort();
      rec.stop?.();
    }
    this.cards.clear();
  }

  renderNextBatch() {
    if (this.renderedCount >= this.filtered.length) {
      this.updateCountUI();
      return;
    }

    const end = Math.min(this.filtered.length, this.renderedCount + BATCH_SIZE);
    const frag = document.createDocumentFragment();

    for (let i = this.renderedCount; i < end; i++) {
      const piece = this.filtered[i];
      const cardEl = this.createCardElement(piece);
      frag.appendChild(cardEl);
      const stageEl = cardEl.querySelector(".card-stage");
      this.cards.set(piece.slug, { cardEl, stageEl, mounted: false, stop: null, controller: null });
      this.cardObserver.observe(stageEl);
    }

    this.gridEl.appendChild(frag);
    this.renderedCount = end;
    this.updateCountUI();
  }

  updateCountUI() {
    if (this.countEl) {
      this.countEl.textContent =
        this.filtered.length === 0
          ? "0 pieces"
          : `Showing ${this.renderedCount} of ${this.filtered.length} pieces`;
    }
    if (this.loadMoreBtn) {
      const hasMore = this.renderedCount < this.filtered.length;
      this.loadMoreBtn.hidden = !hasMore;
      if (hasMore) {
        const remaining = this.filtered.length - this.renderedCount;
        this.loadMoreBtn.textContent = `Load next ${Math.min(BATCH_SIZE, remaining)} (${remaining} remaining)`;
      }
    }
  }

  createCardElement(piece) {
    const card = document.createElement("article");
    card.className = "piece-card";
    card.dataset.slug = piece.slug;

    const catName = this.categoryMap.get(piece.category)?.name || piece.category;
    const isFav = this.favorites.has(piece.slug);
    const swatches = (piece.swatch || [])
      .slice(0, 5)
      .map((hex) => `<span class="swatch-dot" style="background:${hex}" title="${hex}"></span>`)
      .join("");

    card.innerHTML = `
      <header class="card-head">
        <div class="card-title-wrap">
          <h3 class="card-title"></h3>
          <span class="card-cat"></span>
        </div>
        <button type="button" class="btn-icon btn-fav${isFav ? " is-fav" : ""}" aria-pressed="${isFav}" title="${isFav ? "Remove from favorites" : "Add to favorites"}">★</button>
      </header>
      <div class="card-stage" data-slug="${piece.slug}" role="button" tabindex="0" aria-label="Open ${piece.name} in Studio">
        <div class="stage-skeleton">Loading ${piece.slug}…</div>
      </div>
      <footer class="card-foot">
        <div class="card-meta">
          <span class="meta-pill">${piece.cols}×${piece.rows}</span>
          <span class="meta-pill">${piece.fps} fps</span>
          ${piece.hasParams ? `<span class="meta-pill meta-accent">customizable</span>` : ""}
          <span class="card-swatches">${swatches}</span>
        </div>
        <div class="card-actions">
          <button type="button" class="btn-chip btn-copy-tag" title="Copy <ascii-art> HTML tag">&lt;/&gt;</button>
          <button type="button" class="btn-chip btn-open-studio">Studio →</button>
        </div>
      </footer>
    `;

    card.querySelector(".card-title").textContent = piece.name;
    card.querySelector(".card-cat").textContent = catName;

    const stage = card.querySelector(".card-stage");
    const open = () => this.onOpenStudio(piece.slug);
    stage.addEventListener("click", open);
    stage.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });

    card.querySelector(".btn-open-studio").addEventListener("click", open);
    card.querySelector(".btn-fav").addEventListener("click", (e) => {
      e.stopPropagation();
      this.onToggleFavorite(piece.slug);
    });
    card.querySelector(".btn-copy-tag").addEventListener("click", (e) => {
      e.stopPropagation();
      this.onCopyEmbed(piece);
    });

    return card;
  }

  async activateCard(slug, rec) {
    rec.mounted = true;
    const controller = new AbortController();
    rec.controller = controller;
    const look = buildLookOptions({ look: this.globalLook });

    try {
      const mounted = await mountPiece(rec.stageEl, slug, {
        signal: controller.signal,
        boxWidth: rec.stageEl.clientWidth - 16 || 268,
        boxHeight: rec.stageEl.clientHeight - 16 || 168,
        fitBounds: { min: 1.8, max: 11 },
        still: this.playbackMode === "still",
        t0: 0.75,
        maxFps: 20,
        look,
      });
      if (mounted && !controller.signal.aborted) {
        rec.stop = mounted.stop;
      } else {
        mounted?.stop?.();
      }
    } catch {
      if (!controller.signal.aborted) {
        rec.stageEl.innerHTML = `<div class="stage-error">Could not load ${slug}</div>`;
      }
    }
  }
}
