/* Progressive enhancement for The Yang Lab v2.1 */
(function () {
  const foldDiacritics = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  // 1. Mobile navigation drawer with Escape & desktop resize safety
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

  // 2. Publications inline filter, diacritic-aware search, empty state & BibTeX modal
  const pubSearch = document.getElementById("pub-search");
  const pubYear = document.getElementById("pub-year");
  const pubCount = document.getElementById("pub-count");
  const pubEmpty = document.getElementById("pub-empty");
  const pubReset = document.getElementById("pub-reset");
  const topicBtns = Array.from(document.querySelectorAll("[data-topic-filter]"));
  const firstToggle = document.getElementById("pub-first-toggle");
  const bibItems = Array.from(document.querySelectorAll(".bib-entry"));
  const yearBlocks = Array.from(document.querySelectorAll(".pub-year-block"));

  if (bibItems.length > 0) {
    let activeTopic = "all";
    let onlyFirst = false;

    const applyFilter = () => {
      const q = foldDiacritics((pubSearch ? pubSearch.value : "").trim());
      const yr = pubYear ? pubYear.value : "all";
      let visible = 0;

      bibItems.forEach((item) => {
        const okTopic = activeTopic === "all" || item.dataset.topic === activeTopic;
        const okYear = yr === "all" || item.dataset.year === yr;
        const okFirst = !onlyFirst || item.dataset.first === "true";
        const okText = !q || foldDiacritics(item.dataset.search || "").includes(q);
        const show = okTopic && okYear && okFirst && okText;
        item.style.display = show ? "" : "none";
        if (show) visible++;
      });

      yearBlocks.forEach((blk) => {
        const any = Array.from(blk.querySelectorAll(".bib-entry")).some(
          (el) => el.style.display !== "none"
        );
        blk.style.display = any ? "" : "none";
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

    if (pubSearch) pubSearch.addEventListener("input", applyFilter);
    if (pubYear) pubYear.addEventListener("change", applyFilter);

    topicBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTopic = btn.dataset.topicFilter || "all";
        topicBtns.forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-pressed", String(isAct));
        });
        applyFilter();
      });
    });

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
        activeTopic = "all";
        onlyFirst = false;
        if (pubSearch) pubSearch.value = "";
        if (pubYear) pubYear.value = "all";
        topicBtns.forEach((b) => {
          const isAll = b.dataset.topicFilter === "all";
          b.classList.toggle("active", isAll);
          b.setAttribute("aria-pressed", String(isAll));
        });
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
    const closeBtn = document.getElementById("bibtex-close");
    const closeFooter = document.getElementById("bibtex-close-footer");

    if (modal && pre) {
      document.querySelectorAll("[data-bibtex]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pre.textContent = btn.getAttribute("data-bibtex") || "";
          if (copyBtn) copyBtn.textContent = "Copy BibTeX";
          modal.showModal();
        });
      });
      const closeModal = () => modal.close();
      if (closeBtn) closeBtn.addEventListener("click", closeModal);
      if (closeFooter) closeFooter.addEventListener("click", closeModal);
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
      });
      if (copyBtn) {
        copyBtn.addEventListener("click", async () => {
          const text = pre.textContent || "";
          let copied = false;
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              await navigator.clipboard.writeText(text);
              copied = true;
            }
          } catch (_) {
            copied = false;
          }
          if (!copied) {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            modal.appendChild(ta);
            ta.select();
            try {
              copied = document.execCommand("copy");
            } catch (_) {
              copied = false;
            }
            modal.removeChild(ta);
          }
          copyBtn.textContent = copied ? "Copied" : "Select text to copy";
          setTimeout(() => {
            copyBtn.textContent = "Copy BibTeX";
          }, 2000);
        });
      }
    }
  }

  // 3. News category filter with empty section hiding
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

  // 4. Gallery Lightbox with keyboard navigation & counter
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
  }
})();
