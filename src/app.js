/* Progressive enhancement for The Yang Lab v3.0 ("Quiet Prestige") */
(function () {
  const foldDiacritics = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  // Shared clipboard helper with safe modal/iOS fallback
  const copyTextSafely = async (text, containerEl) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    const host = containerEl || document.body;
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    host.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    host.removeChild(ta);
    return ok;
  };

  // 1. Scroll-settled masthead refinement
  const header = document.getElementById("site-header");
  if (header) {
    let ticking = false;
    const syncScroll = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
      ticking = false;
    };
    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(syncScroll);
        }
      },
      { passive: true }
    );
    syncScroll();
  }

  // 2. Mobile navigation drawer with Escape & desktop resize safety
  const toggle = document.getElementById("menu-toggle");
  const drawer = document.getElementById("mobile-drawer");
  if (toggle && drawer) {
    const closeDrawer = () => {
      drawer.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    };
    toggle.addEventListener("click", () => {
      const open = drawer.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("open")) {
        closeDrawer();
        toggle.focus();
      }
    });
    document.addEventListener("click", (e) => {
      if (
        drawer.classList.contains("open") &&
        !drawer.contains(e.target) &&
        !toggle.contains(e.target)
      ) {
        closeDrawer();
      }
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 840 && drawer.classList.contains("open")) {
        closeDrawer();
      }
    });
  }

  // 3. Tactile 1-click copy micro-buttons (email copy on Team & Join)
  document.querySelectorAll("[data-copy-text]").forEach((btn) => {
    const baseLabel = btn.textContent || "Copy";
    let timer = null;
    btn.addEventListener("click", async () => {
      const val = btn.getAttribute("data-copy-text") || "";
      if (!val) return;
      const ok = await copyTextSafely(val, document.body);
      btn.textContent = ok ? "Copied" : "Copy failed";
      btn.classList.toggle("copied", ok);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        btn.textContent = baseLabel;
        btn.classList.remove("copied");
      }, 1800);
    });
  });

  // 4. Publications inline filter, diacritic-aware search, empty state & enhanced BibTeX modal
  const pubSearch = document.getElementById("pub-search");
  const pubYear = document.getElementById("pub-year");
  const pubCount = document.getElementById("pub-count");
  const pubEmpty = document.getElementById("pub-empty");
  const pubReset = document.getElementById("pub-reset");
  const firstToggle = document.getElementById("pub-first-toggle");
  const bibItems = Array.from(document.querySelectorAll(".bib-entry"));
  const yearBlocks = Array.from(document.querySelectorAll(".pub-year-block"));

  if (bibItems.length > 0) {
    let onlyFirst = false;

    const applyFilter = () => {
      const q = foldDiacritics((pubSearch ? pubSearch.value : "").trim());
      const yr = pubYear ? pubYear.value : "all";
      let visible = 0;

      bibItems.forEach((item) => {
        const okYear = yr === "all" || item.dataset.year === yr;
        const okFirst = !onlyFirst || item.dataset.first === "true";
        const okText = !q || foldDiacritics(item.dataset.search || "").includes(q);
        const show = okYear && okFirst && okText;
        item.style.display = show ? "" : "none";
        if (show) visible++;
      });

      yearBlocks.forEach((blk) => {
        const visInBlk = Array.from(blk.querySelectorAll(".bib-entry")).filter(
          (el) => el.style.display !== "none"
        ).length;
        blk.style.display = visInBlk > 0 ? "" : "none";
        const yrCountEl = blk.querySelector("[data-year-count]");
        if (yrCountEl) {
          yrCountEl.textContent = `${visInBlk} ${visInBlk === 1 ? "entry" : "entries"}`;
        }
      });

      if (pubCount) {
        pubCount.textContent =
          visible === bibItems.length
            ? `${bibItems.length} publications`
            : `${visible} of ${bibItems.length} publications`;
      }
      if (pubEmpty) {
        pubEmpty.classList.toggle("visible", visible === 0);
      }
    };

    if (pubSearch) {
      pubSearch.addEventListener("input", applyFilter);
      pubSearch.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          if (pubSearch.value) {
            pubSearch.value = "";
            applyFilter();
          } else {
            pubSearch.blur();
          }
        }
      });
    }
    if (pubYear) pubYear.addEventListener("change", applyFilter);

    if (firstToggle) {
      firstToggle.addEventListener("click", () => {
        onlyFirst = !onlyFirst;
        firstToggle.classList.toggle("active", onlyFirst);
        firstToggle.setAttribute("aria-pressed", String(onlyFirst));
        applyFilter();
      });
    }

    if (pubReset) {
      pubReset.addEventListener("click", () => {
        onlyFirst = false;
        if (pubSearch) pubSearch.value = "";
        if (pubYear) pubYear.value = "all";
        if (firstToggle) {
          firstToggle.classList.remove("active");
          firstToggle.setAttribute("aria-pressed", "false");
        }
        applyFilter();
      });
    }

    const modal = document.getElementById("bibtex-modal");
    const pre = document.getElementById("bibtex-content");
    const copyBtn = document.getElementById("bibtex-copy");
    const copyPlainBtn = document.getElementById("bibtex-copy-plain");
    const dlBtn = document.getElementById("bibtex-download");
    const closeBtn = document.getElementById("bibtex-close");

    if (modal && pre) {
      let currentKey = "citation";
      let currentPlain = "";

      document.querySelectorAll("[data-bibtex]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pre.textContent = btn.getAttribute("data-bibtex") || "";
          currentKey = btn.getAttribute("data-bibkey") || "citation";
          currentPlain = btn.getAttribute("data-plain-cite") || "";
          if (copyBtn) copyBtn.textContent = "Copy BibTeX";
          if (copyPlainBtn) copyPlainBtn.textContent = "Copy Plain Citation";
          modal.showModal();
        });
      });

      const closeModal = () => modal.close();
      if (closeBtn) closeBtn.addEventListener("click", closeModal);
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
      });

      if (copyBtn) {
        copyBtn.addEventListener("click", async () => {
          const ok = await copyTextSafely(pre.textContent || "", modal);
          copyBtn.textContent = ok ? "Copied" : "Select text to copy";
          setTimeout(() => {
            copyBtn.textContent = "Copy BibTeX";
          }, 2000);
        });
      }

      if (copyPlainBtn) {
        copyPlainBtn.addEventListener("click", async () => {
          if (!currentPlain) return;
          const ok = await copyTextSafely(currentPlain, modal);
          copyPlainBtn.textContent = ok ? "Copied" : "Copy failed";
          setTimeout(() => {
            copyPlainBtn.textContent = "Copy Plain Citation";
          }, 2000);
        });
      }

      if (dlBtn) {
        dlBtn.addEventListener("click", () => {
          const text = pre.textContent || "";
          const blob = new Blob([text + "\n"], { type: "application/x-bibtex;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${currentKey}.bib`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
      }
    }
  }

  // 5. News category filter with empty section hiding
  const newsTabs = Array.from(document.querySelectorAll("[data-news-filter]"));
  const newsSections = Array.from(document.querySelectorAll(".news-group-section"));
  const newsEmpty = document.getElementById("news-empty");
  if (newsTabs.length > 0 && newsSections.length > 0) {
    newsTabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = btn.dataset.newsFilter || "all";
        newsTabs.forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-pressed", String(isAct));
        });
        let totalVisible = 0;
        newsSections.forEach((sec) => {
          const rows = Array.from(sec.querySelectorAll(".chronicle-row[data-cat]"));
          let secVisible = 0;
          rows.forEach((row) => {
            const show = cat === "all" || row.dataset.cat === cat;
            row.style.display = show ? "" : "none";
            if (show) secVisible++;
          });
          sec.style.display = secVisible > 0 ? "" : "none";
          totalVisible += secVisible;
        });
        if (newsEmpty) {
          newsEmpty.classList.toggle("visible", totalVisible === 0);
        }
      });
    });
  }

  // 6. Gallery Lightbox with keyboard navigation, touch swipe & counter
  const lightbox = document.getElementById("gallery-lightbox");
  const lbImg = document.getElementById("lightbox-img");
  const lbCap = document.getElementById("lightbox-caption");
  const lbCounter = document.getElementById("lightbox-counter");
  const lbPrev = document.getElementById("lightbox-prev");
  const lbNext = document.getElementById("lightbox-next");
  const lbClose = document.getElementById("lightbox-close");
  const triggers = Array.from(document.querySelectorAll(".album-trigger"));

  if (lightbox && lbImg && lbCap && triggers.length > 0) {
    let currentIdx = 0;
    let touchStartX = null;

    const showIndex = (idx) => {
      currentIdx = (idx + triggers.length) % triggers.length;
      const trig = triggers[currentIdx];
      const img = trig.querySelector("img");
      const fig = trig.closest(".album-fig");
      const cap = fig ? fig.querySelector("figcaption") : null;
      if (!img) return;
      lbImg.src = img.src;
      lbImg.alt = img.alt || "";
      lbCap.textContent = cap ? cap.textContent : img.alt || "";
      if (lbCounter) lbCounter.textContent = `${currentIdx + 1} / ${triggers.length}`;
    };

    triggers.forEach((trig, idx) => {
      trig.addEventListener("click", () => {
        showIndex(idx);
        lightbox.showModal();
      });
    });

    const closeLightbox = () => {
      lightbox.close();
      lbImg.removeAttribute("src");
    };

    if (lbPrev) lbPrev.addEventListener("click", () => showIndex(currentIdx - 1));
    if (lbNext) lbNext.addEventListener("click", () => showIndex(currentIdx + 1));
    if (lbClose) lbClose.addEventListener("click", closeLightbox);
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
    lightbox.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        showIndex(currentIdx - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        showIndex(currentIdx + 1);
      }
    });
    lightbox.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches && e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
        }
      },
      { passive: true }
    );
    lightbox.addEventListener(
      "touchend",
      (e) => {
        if (touchStartX === null || !e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        touchStartX = null;
        if (Math.abs(dx) > 45) {
          showIndex(dx > 0 ? currentIdx - 1 : currentIdx + 1);
        }
      },
      { passive: true }
    );
  }
})();
