/*
  app.js
  Purpose: Interactive logic for NASA SPEAS APPS "Haxon Map".
  - Fetches hotspots from map-data.json and renders percent-based markers
  - Provides pan & zoom (mouse, touch, buttons) and keyboard navigation
  - Sidebar flow shows shortComment first, then lazy-loads image + description
  - Persists visited hotspots to localStorage for progress restore

  Public elements used (see index.html):
  - #mapStage, #mapCanvas, #mapImage, #hotspotsLayer
  - #btnStart, #btnReset, #btnPrev, #btnNext, #btnZoomIn, #btnZoomOut, #btnCenter
  - #sidebar and content elements within
*/

(function () {
  "use strict";

  /**
   * Utilities
   */
  const qs = (sel, el = document) => el.querySelector(sel);
  const qsa = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const storageKeyVisited = "haxon_visited_v1";

  /**
   * Show a temporary toast message
   * @param {string} msg - message to show
   */
  function showToast(msg) {
    const toast = qs("#toast");
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  /**
   * Loads JSON data for hotspots
   * @returns {Promise<Array>} array of hotspot objects
   */
  async function loadData() {
    try {
      const res = await fetch("map-data.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (err) {
      console.warn("Falling back to embedded data:", err);
      // Fallback data aligned with the provided schema
      return [
        {
          id: "gate",
          type: "start",
          title: "واجهة المبنى - البوابة",
          shortComment: "أولاً: نظرة خارجية للمبنى. انقر لرؤية صورة الغلاف.",
          description:
            "صورة توضيحية للواجهة الخارجية، تحتوي على مداخل التسجيل ومكان القاعة الرئيسية.",
          img: "assets/gate.jpg",
          xPercent: 14,
          yPercent: 75,
        },
        {
          id: "path1",
          type: "path",
          title: "الطريق الرئيسي",
          shortComment: "هذا هو الطريق إلى القاعات. هل تريد رؤية المسار؟",
          description: "خريطة السلوك في الحديقة المؤدية إلى قاعات التحدي.",
          img: "assets/path1.jpg",
          xPercent: 40,
          yPercent: 60,
        },
        {
          id: "roomA",
          type: "room",
          title: "قاعة A - تحديات برمجة",
          shortComment: "قاعة A — تحديات البرمجة الأساسية.",
          description:
            "تفاصيل الأجهزة، الشبكة، والقواعد الخاصة بتحدي قاعة A.",
          img: "assets/roomA.jpg",
          xPercent: 55,
          yPercent: 45,
        },
      ];
    }
  }

  /**
   * Simple state container for map interactions
   */
  const state = {
    data: [],
    currentIndex: 0,
    visited: new Set(JSON.parse(localStorage.getItem(storageKeyVisited) || "[]")),
    // Transform
    scale: 0.55,
    minScale: 0.35,
    maxScale: 2.2,
    tx: 0,
    ty: 0,
    // Dragging
    isPanning: false,
    panStart: { x: 0, y: 0, tx: 0, ty: 0 },
  };

  // DOM references
  const mapStage = qs("#mapStage");
  const mapCanvas = qs("#mapCanvas");
  const mapImage = qs("#mapImage");
  const hotspotsLayer = qs("#hotspotsLayer");

  const btnStart = qs("#btnStart");
  const btnReset = qs("#btnReset");
  const btnPrev = qs("#btnPrev");
  const btnNext = qs("#btnNext");
  const btnZoomIn = qs("#btnZoomIn");
  const btnZoomOut = qs("#btnZoomOut");
  const btnCenter = qs("#btnCenter");

  // Sidebar elements
  const sidebar = qs("#sidebar");
  const sidebarClose = null;
  const contentTitle = qs("#contentTitle");
  const shortComment = qs("#shortComment");
  const imageSkeleton = qs("#imageSkeleton");
  const contentImage = qs("#contentImage");
  const contentDescription = qs("#contentDescription");
  const btnSidebarPrev = qs("#btnSidebarPrev");
  const btnSidebarNext = qs("#btnSidebarNext");
  const btnOpenDetails = qs("#btnOpenDetails");

  /**
   * Apply transform to the canvas
   */
  function applyTransform() {
    mapCanvas.style.transform = `translate(${state.tx}px, ${state.ty}px) scale(${state.scale})`;
  }

  /**
   * Center camera on a hotspot (by index)
   * @param {number} idx - hotspot index
   * @param {boolean} smooth - whether to animate
   */
  function centerOnHotspot(idx, smooth = true) {
    const spot = state.data[idx];
    if (!spot) return;

    const imgWidth = mapImage.getBoundingClientRect().width;
    const imgHeight = mapImage.getBoundingClientRect().height;
    const stageRect = mapStage.getBoundingClientRect();

    const px = (spot.xPercent / 100) * imgWidth;
    const py = (spot.yPercent / 100) * imgHeight;

    const targetTx = stageRect.width / 2 - px * state.scale;
    const targetTy = stageRect.height / 2 - py * state.scale;

    if (smooth) {
      mapCanvas.style.transition = "transform 260ms ease";
      state.tx = targetTx;
      state.ty = targetTy;
      applyTransform();
      setTimeout(() => (mapCanvas.style.transition = ""), 280);
    } else {
      state.tx = targetTx;
      state.ty = targetTy;
      applyTransform();
    }
  }

  /**
   * Render hotspots into the layer using percent coordinates
   */
  function renderHotspots() {
    hotspotsLayer.innerHTML = "";
    state.data.forEach((spot, i) => {
      const el = document.createElement("button");
      el.className = "hotspot";
      el.setAttribute("data-id", spot.id);
      el.setAttribute("data-type", spot.type || "node");
      el.style.left = `${spot.xPercent}%`;
      el.style.top = `${spot.yPercent}%`;
      el.title = spot.title;
      el.addEventListener("click", () => openSidebarForIndex(i));
      hotspotsLayer.appendChild(el);
    });
  }

  /**
   * Open sidebar for specific hotspot index
   * - Shows shortComment immediately, then lazy-loads image
   * @param {number} idx
   */
  function openSidebarForIndex(idx) {
    state.currentIndex = idx;
    const spot = state.data[idx];
    if (!spot) return;

    contentTitle.textContent = spot.title;
    shortComment.textContent = spot.shortComment || "";
    contentDescription.textContent = "";
    contentImage.hidden = true;
    contentImage.removeAttribute("src");
    imageSkeleton.style.display = "block";

    // Mark visited
    state.visited.add(spot.id);
    localStorage.setItem(storageKeyVisited, JSON.stringify(Array.from(state.visited)));

    // Lazy-load image
    const img = new Image();
    img.onload = () => {
      contentImage.src = spot.img;
      contentImage.alt = spot.title || "";
      contentImage.hidden = false;
      imageSkeleton.style.display = "none";
      contentDescription.textContent = spot.description || "";
    };
    img.onerror = () => {
      imageSkeleton.style.display = "none";
      contentDescription.textContent = spot.description || "";
    };
    // Defer loading slightly to ensure comment is perceptibly shown first
    setTimeout(() => (img.src = spot.img), 80);

    // Open UI
    sidebar.classList.add("open");
    sidebar.setAttribute("aria-hidden", "false");
    // centerOnHotspot(idx, true); // Disabled to keep the map static
  }

  /** Move selection by delta (±1) */
  function moveSelection(delta) {
    if (!state.data.length) return;
    const next = (state.currentIndex + delta + state.data.length) % state.data.length;
    openSidebarForIndex(next);
  }

  /** Jump to first start node if available */
  function openStart() {
    const startIdx = state.data.findIndex((d) => d.type === "start");
    openSidebarForIndex(startIdx >= 0 ? startIdx : 0);
  }

  /** Reset progression and camera */
  function resetAll() {
    state.visited.clear();
    localStorage.removeItem(storageKeyVisited);
    // Recalculate and apply the initial centered state
    setInitialScale();
    sidebar.classList.remove("open");
    sidebar.setAttribute("aria-hidden", "true");
    showToast("تمت إعادة التعيين");
  }

  /**
   * Pan and zoom handlers
   */
  function onWheel(e) {
    e.preventDefault();
    const delta = -Math.sign(e.deltaY) * 0.1;
    const oldScale = state.scale;
    const newScale = clamp(state.scale + delta, state.minScale, state.maxScale);
    if (newScale === oldScale) return;

    // Zoom towards mouse position
    const rect = mapStage.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const dx = cx - state.tx;
    const dy = cy - state.ty;
    const factor = newScale / oldScale;
    state.tx = cx - dx * factor;
    state.ty = cy - dy * factor;
    state.scale = newScale;
    applyTransform();
  }

  function beginPan(x, y) {
    state.isPanning = true;
    state.panStart.x = x; state.panStart.y = y; state.panStart.tx = state.tx; state.panStart.ty = state.ty;
    mapStage.style.cursor = "grabbing";
  }
  function movePan(x, y) {
    if (!state.isPanning) return;

    // Only allow panning if zoomed in
    if (state.scale <= state.minScale) {
      // Optional: a small tolerance to allow minimal movement
      const tolerance = 0.001;
      if (state.scale - state.minScale < tolerance) return;
    }

    const dx = x - state.panStart.x; const dy = y - state.panStart.y;
    state.tx = state.panStart.tx + dx;
    state.ty = state.panStart.ty + dy;
    applyTransform();
  }
  function endPan() { state.isPanning = false; mapStage.style.cursor = "default"; }

  // Mouse
  mapStage.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return; beginPan(e.clientX, e.clientY);
  });
  window.addEventListener("mousemove", (e) => movePan(e.clientX, e.clientY));
  window.addEventListener("mouseup", endPan);
  mapStage.addEventListener("wheel", onWheel, { passive: false });

  // Touch
  let touchCache = [];
  mapStage.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) {
      const t = e.touches[0]; beginPan(t.clientX, t.clientY);
    }
    touchCache = Array.from(e.touches);
  }, { passive: true });
  mapStage.addEventListener("touchmove", (e) => {
    if (e.touches.length === 1 && state.isPanning) {
      const t = e.touches[0]; movePan(t.clientX, t.clientY);
    } else if (e.touches.length === 2 && touchCache.length === 2) {
      // Pinch zoom
      const [a, b] = e.touches;
      const [pa, pb] = touchCache;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const pdist = Math.hypot(pa.clientX - pb.clientX, pa.clientY - pb.clientY);
      const delta = (dist - pdist) / 300; // heuristic
      const old = state.scale;
      state.scale = clamp(state.scale + delta, state.minScale, state.maxScale);
      // Zoom around center of stage
      const rect = mapStage.getBoundingClientRect();
      const cx = rect.width / 2, cy = rect.height / 2;
      const dx = cx - state.tx, dy = cy - state.ty;
      const factor = state.scale / old;
      state.tx = cx - dx * factor; state.ty = cy - dy * factor;
      applyTransform();
      touchCache = Array.from(e.touches);
    }
  }, { passive: false });
  window.addEventListener("touchend", () => { state.isPanning = false; touchCache = []; }, { passive: true });

  // Buttons
  btnZoomIn.addEventListener("click", () => { state.scale = clamp(state.scale + 0.12, state.minScale, state.maxScale); applyTransform(); });
  btnZoomOut.addEventListener("click", () => { state.scale = clamp(state.scale - 0.12, state.minScale, state.maxScale); applyTransform(); });
  btnCenter.addEventListener("click", () => centerOnHotspot(state.currentIndex));
  btnPrev.addEventListener("click", () => moveSelection(-1));
  btnNext.addEventListener("click", () => moveSelection(1));
  btnStart.addEventListener("click", openStart);
  btnReset.addEventListener("click", resetAll);

  // footer nav events
  btnSidebarPrev.addEventListener("click", () => moveSelection(-1));
  btnSidebarNext.addEventListener("click", () => moveSelection(1));
  btnOpenDetails.addEventListener("click", () => {
    const spot = state.data[state.currentIndex];
    if (spot && spot.img) window.open(spot.img, "_blank");
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { moveSelection(-1); }
    else if (e.key === "ArrowRight") { moveSelection(1); }
    else if (e.key === "Enter") { if (!sidebar.classList.contains("open")) openStart(); }
    else if (e.key === "Escape") { sidebar.classList.remove("open"); sidebar.setAttribute("aria-hidden", "true"); }
  });

  // Resize: just re-apply transform so layout stays consistent
  window.addEventListener("resize", () => { applyTransform(); });

  // Initialization
  (async function init() {
    // Fallback if custom board image missing
    mapImage.addEventListener("error", () => {
      console.warn("board image missing, falling back to assets/map-bg.svg");
      showToast("لم يتم العثور على الصورة: استخدم assets/board.jpg. تم استخدام الخلفية الافتراضية.");
      mapImage.src = "assets/map-bg.svg";
    }, { once: true });

    // Wait for data to load
    state.data = await loadData();
    renderHotspots();

    // This function calculates the initial scale to fit the image within the stage
    const setInitialScale = () => {
      const stageRect = mapStage.getBoundingClientRect();
      const imgWidth = mapImage.naturalWidth;
      const imgHeight = mapImage.naturalHeight;

      if (!imgWidth || !imgHeight || !stageRect.width || !stageRect.height) {
        console.warn("Cannot set initial scale, dimensions are zero.");
        return;
      }

      // Calculate scale to fit the whole image (contain)
      const scaleX = stageRect.width / imgWidth;
      const scaleY = stageRect.height / imgHeight;
      const initialScale = Math.min(scaleX, scaleY) * 0.75; // Zoom out a bit

      state.scale = initialScale;
      state.minScale = initialScale; // Prevent zooming out beyond this initial fit

      // Center the map perfectly
      state.tx = (stageRect.width - imgWidth * initialScale) / 2 + 350; // Shifted 80px to the right
      state.ty = (stageRect.height - imgHeight * initialScale) / 2 - 85; // Shifted up by 50px

      applyTransform();
    };

    // Set scale after image is loaded to ensure dimensions are correct
    if (mapImage.complete) {
      setInitialScale();
    } else {
      mapImage.addEventListener('load', setInitialScale, { once: true });
    }
    window.addEventListener('resize', setInitialScale); // Recalculate on resize

    // If there is previous progress, select last visited if exists
    const lastVisitedId = Array.from(state.visited).reverse()[0];
    if (lastVisitedId) {
      const idx = state.data.findIndex((d) => d.id === lastVisitedId);
      if (idx >= 0) state.currentIndex = idx;
    }
    // Focus stage for keyboard panning
    mapStage.focus();
    // centerOnHotspot(state.currentIndex, false); // Centering is now handled by setInitialScale
    showToast("استخدم السحب للتنقل وعجلة الفأرة للتكبير");
  })();
})();
