/* Progressive enhancement for The Yang Lab v3.2 ("Quiet Prestige") */
(function () {
  const foldDiacritics = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  const normalizeToken = (raw) => {
    const trimmed = String(raw || "").trim();
    const urlMatch = trimmed.match(/^https?:\/\/(?:dx\.)?doi\.org\/(.+)$/i);
    if (urlMatch) {
      let pathPart = urlMatch[1].split(/[?#]/)[0].replace(/^\/+/, "");
      try {
        pathPart = decodeURIComponent(pathPart);
      } catch (_) {}
      return foldDiacritics(pathPart);
    }
    return foldDiacritics(trimmed.replace(/^doi:\s*/i, ""));
  };

  // Shared clipboard helper with safe modal/iOS fallback & focus restoration
  const copyTextSafely = async (text, containerEl) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    const prevFocus = document.activeElement;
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
    if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
      prevFocus.focus({ preventScroll: true });
    }
    return ok;
  };

  // Ensure lazy images decode eagerly when printing
  window.addEventListener("beforeprint", () => {
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
      img.loading = "eager";
    });
  });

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

  // 2. Mobile navigation drawer with Escape, pointerdown (iOS Safari), focusout & resize safety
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
    document.addEventListener("pointerdown", (e) => {
      if (
        drawer.classList.contains("open") &&
        !drawer.contains(e.target) &&
        !toggle.contains(e.target)
      ) {
        closeDrawer();
      }
    });
    document.addEventListener("focusin", (e) => {
      if (
        drawer.classList.contains("open") &&
        header &&
        !header.contains(e.target)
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

  // 3. Tactile 1-click copy micro-buttons (email copy on Team & Join) with live status announcement
  document.querySelectorAll("[data-copy-text]").forEach((btn) => {
    const baseLabel = btn.textContent || "Copy";
    const statusEl = btn.parentElement
      ? btn.parentElement.querySelector("[data-copy-status]")
      : null;
    let timer = null;
    btn.addEventListener("click", async () => {
      const val = btn.getAttribute("data-copy-text") || "";
      if (!val) return;
      const ok = await copyTextSafely(val, document.body);
      btn.textContent = ok ? "Copied" : "Copy failed";
      btn.classList.toggle("copied", ok);
      if (statusEl) {
        statusEl.textContent = ok
          ? `Copied ${val} to clipboard.`
          : `Could not copy ${val}. Please copy manually.`;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        btn.textContent = baseLabel;
        btn.classList.remove("copied");
        if (statusEl) statusEl.textContent = "";
      }, 1800);
    });
  });

  // 4. Publications filter (topic + year + Yang first/co-first + multi-token & DOI URL search) & BibTeX modal
  const pubSearch = document.getElementById("pub-search");
  const pubTopic = document.getElementById("pub-topic");
  const pubYear = document.getElementById("pub-year");
  const pubCount = document.getElementById("pub-count");
  const pubEmpty = document.getElementById("pub-empty");
  const pubReset = document.getElementById("pub-reset");
  const pubToolbarReset = document.getElementById("pub-toolbar-reset");
  const firstToggle = document.getElementById("pub-first-toggle");
  const bibItems = Array.from(document.querySelectorAll(".bib-entry"));
  const yearBlocks = Array.from(document.querySelectorAll(".pub-year-block"));

  if (bibItems.length > 0) {
    let onlyFirst = false;

    const clearStalePaperHash = () => {
      const h = window.location.hash;
      if (!h || !h.startsWith("#paper-")) return;
      const target = document.getElementById(h.slice(1));
      if (target && target.style.display === "none" && window.history && window.history.replaceState) {
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + window.location.search
        );
      }
    };

    const applyFilter = (syncHash = true) => {
      const rawVal = pubSearch ? pubSearch.value.trim() : "";
      const tokens = rawVal
        ? rawVal.split(/\s+/).map(normalizeToken).filter(Boolean)
        : [];
      const topic = pubTopic ? pubTopic.value : "all";
      const yr = pubYear ? pubYear.value : "all";
      const isFiltered = Boolean(rawVal) || topic !== "all" || yr !== "all" || onlyFirst;
      let visible = 0;

      bibItems.forEach((item) => {
        const okYear = yr === "all" || item.dataset.year === yr;
        const okTopic = topic === "all" || item.dataset.topic === topic;
        const okFirst = !onlyFirst || item.dataset.first === "true";
        const hay = foldDiacritics(item.dataset.search || "");
        const okText = tokens.length === 0 || tokens.every((tk) => hay.includes(tk));
        const show = okYear && okTopic && okFirst && okText;
        item.style.display = show ? "" : "none";
        if (show) visible++;
      });

      yearBlocks.forEach((blk) => {
        const visInBlk = Array.from(blk.querySelectorAll(".bib-entry")).filter(
          (el) => el.style.display !== "none"
        ).length;
        blk.style.display = visInBlk > 0 ? "" : "none";
      });

      if (pubCount) {
        pubCount.textContent =
          visible === bibItems.length
            ? `${bibItems.length} publications`
            : `${visible} of ${bibItems.length} publications`;
      }
      if (pubToolbarReset) {
        pubToolbarReset.hidden = !isFiltered;
      }
      if (pubEmpty) {
        pubEmpty.classList.toggle("visible", visible === 0);
      }
      if (syncHash) clearStalePaperHash();
    };

    const resetAllFilters = (focusSearch = true) => {
      onlyFirst = false;
      if (pubSearch) pubSearch.value = "";
      if (pubTopic) pubTopic.value = "all";
      if (pubYear) pubYear.value = "all";
      if (firstToggle) {
        firstToggle.classList.remove("active");
        firstToggle.setAttribute("aria-pressed", "false");
      }
      applyFilter(false);
      if (focusSearch && pubSearch) pubSearch.focus();
    };

    const revealHashPaper = () => {
      const hash = window.location.hash;
      if (!hash || !hash.startsWith("#paper-")) return;
      const target = document.getElementById(hash.slice(1));
      if (target && target.style.display === "none") {
        resetAllFilters(false);
        target.scrollIntoView({ behavior: "auto", block: "start" });
      }
    };

    if (pubSearch) {
      pubSearch.addEventListener("input", () => applyFilter(true));
      pubSearch.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && pubSearch.value) {
          pubSearch.value = "";
          applyFilter(true);
        }
      });
    }
    if (pubTopic) pubTopic.addEventListener("change", () => applyFilter(true));
    if (pubYear) pubYear.addEventListener("change", () => applyFilter(true));

    if (firstToggle) {
      firstToggle.addEventListener("click", () => {
        onlyFirst = !onlyFirst;
        firstToggle.classList.toggle("active", onlyFirst);
        firstToggle.setAttribute("aria-pressed", String(onlyFirst));
        applyFilter(true);
      });
    }

    if (pubReset) pubReset.addEventListener("click", () => resetAllFilters(true));
    if (pubToolbarReset) pubToolbarReset.addEventListener("click", () => resetAllFilters(true));
    window.addEventListener("hashchange", revealHashPaper);
    window.addEventListener("pageshow", () => {
      applyFilter(false);
      revealHashPaper();
    });
    applyFilter(false);
    revealHashPaper();

    const modal = document.getElementById("bibtex-modal");
    const pre = document.getElementById("bibtex-content");
    const copyBtn = document.getElementById("bibtex-copy");
    const copyPlainBtn = document.getElementById("bibtex-copy-plain");
    const dlBtn = document.getElementById("bibtex-download");
    const closeBtn = document.getElementById("bibtex-close");
    const statusEl = document.getElementById("bibtex-status");
    const plainFallback = document.getElementById("bibtex-plain-fallback");
    const plainInput = document.getElementById("bibtex-plain-input");

    if (modal && pre) {
      let currentKey = "citation";
      let currentPlain = "";
      let lastTrigger = null;
      let sessionGen = 0;
      let bibTimer = null;
      let plainTimer = null;
      let backdropDown = false;

      const clearTimers = () => {
        if (bibTimer) { clearTimeout(bibTimer); bibTimer = null; }
        if (plainTimer) { clearTimeout(plainTimer); plainTimer = null; }
      };

      document.querySelectorAll("[data-bibtex]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sessionGen++;
          clearTimers();
          lastTrigger = btn;
          pre.textContent = btn.getAttribute("data-bibtex") || "";
          currentKey = btn.getAttribute("data-bibkey") || "citation";
          currentPlain = btn.getAttribute("data-plain-cite") || "";
          if (copyBtn) copyBtn.textContent = "Copy BibTeX";
          if (copyPlainBtn) copyPlainBtn.textContent = "Copy Plain Citation";
          if (plainFallback) plainFallback.hidden = true;
          if (plainInput) plainInput.value = currentPlain;
          if (statusEl) statusEl.textContent = "";
          modal.showModal();
        });
      });

      const closeModal = () => modal.close();
      if (closeBtn) closeBtn.addEventListener("click", closeModal);
      modal.addEventListener("mousedown", (e) => {
        backdropDown = e.target === modal;
      });
      modal.addEventListener("click", (e) => {
        if (backdropDown && e.target === modal) closeModal();
        backdropDown = false;
      });
      modal.addEventListener("close", () => {
        if (modal.open) return;
        sessionGen++;
        clearTimers();
        if (lastTrigger && typeof lastTrigger.focus === "function") {
          lastTrigger.focus();
        }
      });

      if (copyBtn) {
        copyBtn.addEventListener("click", async () => {
          const gen = sessionGen;
          const payload = pre.textContent || "";
          const ok = await copyTextSafely(payload, modal);
          if (gen !== sessionGen || !modal.open) return;
          copyBtn.textContent = ok ? "Copied" : "Select text to copy";
          if (statusEl) {
            statusEl.textContent = ok
              ? "BibTeX copied to clipboard."
              : "Clipboard unavailable. Please select the BibTeX text manually.";
          }
          if (bibTimer) clearTimeout(bibTimer);
          bibTimer = setTimeout(() => {
            if (gen === sessionGen && copyBtn) copyBtn.textContent = "Copy BibTeX";
          }, 2000);
        });
      }

      if (copyPlainBtn) {
        copyPlainBtn.addEventListener("click", async () => {
          if (!currentPlain) return;
          const gen = sessionGen;
          const payload = currentPlain;
          const ok = await copyTextSafely(payload, modal);
          if (gen !== sessionGen || !modal.open) return;
          copyPlainBtn.textContent = ok ? "Copied" : "Select below";
          if (!ok && plainFallback && plainInput) {
            plainFallback.hidden = false;
            plainInput.value = payload;
            plainInput.focus();
            plainInput.select();
          }
          if (statusEl) {
            statusEl.textContent = ok
              ? "Plain citation copied to clipboard."
              : "Clipboard unavailable. Plain citation shown below for manual copy.";
          }
          if (plainTimer) clearTimeout(plainTimer);
          plainTimer = setTimeout(() => {
            if (gen === sessionGen && copyPlainBtn) copyPlainBtn.textContent = "Copy Plain Citation";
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
          if (statusEl) statusEl.textContent = `Downloaded ${currentKey}.bib.`;
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
      }
    }
  }

  // 5. News category filter with live status announcements, hash sync & reveal
  const newsTabs = Array.from(document.querySelectorAll("[data-news-filter]"));
  const newsSections = Array.from(document.querySelectorAll(".news-group-section"));
  const newsEmpty = document.getElementById("news-empty");
  const newsStatus = document.getElementById("news-status");
  if (newsTabs.length > 0 && newsSections.length > 0) {
    const clearStaleNewsHash = () => {
      const h = window.location.hash;
      if (!h || h.length < 2) return;
      const target = document.getElementById(h.slice(1));
      if (
        target &&
        target.classList.contains("chronicle-row") &&
        target.style.display === "none" &&
        window.history &&
        window.history.replaceState
      ) {
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + window.location.search
        );
      }
    };

    const applyNewsFilter = (cat, announce = true, syncHash = true) => {
      newsTabs.forEach((b) => {
        const isAct = (b.dataset.newsFilter || "all") === cat;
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
      if (announce && newsStatus) {
        const label = cat === "all" ? "all categories" : cat;
        newsStatus.textContent = `Showing ${totalVisible} news ${
          totalVisible === 1 ? "item" : "items"
        } in ${label}.`;
      }
      if (syncHash) clearStaleNewsHash();
    };

    newsTabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        applyNewsFilter(btn.dataset.newsFilter || "all", true, true);
      });
    });

    const revealHashNews = () => {
      const hash = window.location.hash;
      if (!hash || hash.length < 2) return;
      const target = document.getElementById(hash.slice(1));
      if (target && target.classList.contains("chronicle-row") && target.style.display === "none") {
        applyNewsFilter("all", true, false);
        target.scrollIntoView({ behavior: "auto", block: "start" });
      }
    };
    window.addEventListener("hashchange", revealHashNews);
    revealHashNews();
  }

  // 6. Album-scoped Lightbox with keyboard navigation, 2-axis touch swipe & race-safe close cleanup
  const lightbox = document.getElementById("gallery-lightbox");
  const lbImg = document.getElementById("lightbox-img");
  const lbCap = document.getElementById("lightbox-caption");
  const lbCounter = document.getElementById("lightbox-counter");
  const lbPrev = document.getElementById("lightbox-prev");
  const lbNext = document.getElementById("lightbox-next");
  const lbClose = document.getElementById("lightbox-close");
  const allTriggers = Array.from(document.querySelectorAll(".album-trigger"));

  if (lightbox && lbImg && lbCap && allTriggers.length > 0) {
    let scopedTriggers = [];
    let currentIdx = 0;
    let lastTrigger = null;
    let lbGen = 0;
    let touchStartX = null;
    let touchStartY = null;
    let backdropDown = false;

    const showIndex = (idx) => {
      if (!scopedTriggers.length) return;
      lbGen++;
      const myGen = lbGen;
      currentIdx = (idx + scopedTriggers.length) % scopedTriggers.length;
      const trig = scopedTriggers[currentIdx];
      const img = trig.querySelector("img");
      const fig = trig.closest(".album-fig");
      const cap = fig ? fig.querySelector("figcaption") : null;
      if (!img) return;
      const fullSrc = img.dataset.full || img.currentSrc || img.src;
      const capText = cap ? cap.textContent : img.alt || "";
      const multi = scopedTriggers.length > 1;
      lbImg.onerror = () => {
        if (myGen !== lbGen) return;
        lbCap.textContent = `${capText} (Image failed to load)`;
      };
      lbImg.src = fullSrc;
      lbImg.alt = img.alt || "";
      lbCap.textContent = capText;
      if (lbCounter) {
        lbCounter.textContent = multi ? `${currentIdx + 1} / ${scopedTriggers.length}` : "";
        lbCounter.hidden = !multi;
      }
      if (lbPrev) lbPrev.hidden = !multi;
      if (lbNext) lbNext.hidden = !multi;
    };

    allTriggers.forEach((trig) => {
      trig.addEventListener("click", () => {
        lastTrigger = trig;
        const scopeRoot = trig.closest(".album-block, .chronicle-row");
        scopedTriggers = scopeRoot
          ? Array.from(scopeRoot.querySelectorAll(".album-trigger"))
          : [trig];
        const idx = Math.max(0, scopedTriggers.indexOf(trig));
        showIndex(idx);
        lightbox.showModal();
      });
    });

    const closeLightbox = () => lightbox.close();

    lightbox.addEventListener("close", () => {
      if (lightbox.open) return;
      lbImg.onerror = null;
      lbImg.removeAttribute("src");
      touchStartX = null;
      touchStartY = null;
      if (lastTrigger && typeof lastTrigger.focus === "function") {
        lastTrigger.focus();
      }
    });

    if (lbPrev) lbPrev.addEventListener("click", () => showIndex(currentIdx - 1));
    if (lbNext) lbNext.addEventListener("click", () => showIndex(currentIdx + 1));
    if (lbClose) lbClose.addEventListener("click", closeLightbox);
    lightbox.addEventListener("mousedown", (e) => {
      backdropDown = e.target === lightbox;
    });
    lightbox.addEventListener("click", (e) => {
      if (backdropDown && e.target === lightbox) closeLightbox();
      backdropDown = false;
    });
    lightbox.addEventListener("keydown", (e) => {
      if (scopedTriggers.length <= 1) return;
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
          touchStartY = e.touches[0].clientY;
        } else {
          touchStartX = null;
          touchStartY = null;
        }
      },
      { passive: true }
    );
    lightbox.addEventListener(
      "touchcancel",
      () => {
        touchStartX = null;
        touchStartY = null;
      },
      { passive: true }
    );
    lightbox.addEventListener(
      "touchend",
      (e) => {
        if (
          scopedTriggers.length <= 1 ||
          touchStartX === null ||
          touchStartY === null ||
          !e.changedTouches ||
          e.changedTouches.length !== 1
        ) {
          touchStartX = null;
          touchStartY = null;
          return;
        }
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        touchStartX = null;
        touchStartY = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          showIndex(dx > 0 ? currentIdx - 1 : currentIdx + 1);
        }
      },
      { passive: true }
    );
  }
})();
