/* Application behaviour. Exercise content is loaded from the official JSON source. */
const CHAPTERS = window.CHAPTERS || [];
let EXERCISES_BY_CHAPTER = {};
let TOTAL_EXERCISES = 0;
let DATA_READY = false;

function escapeExerciseHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function answerParagraph(value) {
  if (!value) return "<p>—</p>";
  const source = String(value).trim();
  // Accept inline and line-separated lists, closing-parenthesis markers, and
  // multi-digit numbering (for example 1), 2), ... 10)).
  const markerPattern = /(^|[\\s;])((?:[0-9]{1,2}|[०-९]{1,2}|[a-z]|[क-ह])[.)])\\s+/gim;
  const markers = [...source.matchAll(markerPattern)].map((match) => ({
    label: match[2].slice(0, -1),
    index: match.index + match[1].length,
    contentStart: match.index + match[0].length
  }));
  const isSequential = (labels, expected) =>
    labels.length >= 2 && labels.every((label, index) => label.toLowerCase() === expected[index]);
  const latinOrder = "abcdefghijklmnopqrstuvwxyz".split("");
  const nepaliOrder = ["क", "ख", "ग", "घ", "ङ", "च", "छ", "ज", "झ", "ञ", "ट", "ठ", "ड", "ढ", "ण", "त", "थ", "द", "ध", "न", "प", "फ", "ब", "भ", "म", "य", "र", "ल", "व", "श", "ष", "स", "ह"];
  const digitOrder = Array.from({ length: 20 }, (_, index) => String(index + 1));
  const nepaliDigitOrder = Array.from({ length: 20 }, (_, index) =>
    String(index + 1).replace(/[0-9]/g, (digit) => "०१२३४५६७८९"[Number(digit)])
  );
  const labels = markers.map((item) => item.label.toLowerCase());
  const isNepaliNumbered = isSequential(labels, nepaliDigitOrder);
  const isEnglishNumbered = isSequential(labels, digitOrder);
  const isEnglishLettered = isSequential(labels, latinOrder);
  const isNepaliLettered = isSequential(labels, nepaliOrder);
  const isNumbered = isEnglishNumbered || isNepaliNumbered;
  const isLettered = isEnglishLettered || isNepaliLettered;

  if (!isNumbered && !isLettered) {
    return "<p>" + escapeExerciseHtml(source).replace(/\\n/g, "<br>") + "</p>";
  }

  const intro = source.slice(0, markers[0].index).trim();
  const items = markers.map((marker, index) => {
    const end = index + 1 < markers.length ? markers[index + 1].index : source.length;
    return { label: marker.label, text: source.slice(marker.contentStart, end).trim() };
  }).filter((item) => item.text);

  if (items.length < 2) {
    return "<p>" + escapeExerciseHtml(source).replace(/\\n/g, "<br>") + "</p>";
  }

  const keepLabel = isNepaliNumbered || isNepaliLettered;
  const listItems = items.map((item) => {
    const label = keepLabel
      ? '<span class="solution-list-label">' + escapeExerciseHtml(item.label) + '.</span> '
      : "";
    return "<li>" + label + escapeExerciseHtml(item.text).replace(/\\n/g, "<br>") + "</li>";
  }).join("");
  const listTag = (isNumbered && !isNepaliNumbered) || isEnglishLettered ? "ol" : "ul";
  const listType = isEnglishLettered ? ' type="a"' : "";
  return (intro ? "<p>" + escapeExerciseHtml(intro) + "</p>" : "") +
    "<" + listTag + ' class="solution-answer-list"' + listType + ">" + listItems + "</" + listTag + ">";
}

const APP_SCRIPT_URL = document.currentScript && document.currentScript.src
  ? document.currentScript.src
  : window.location.href;
const EXERCISE_DATA_URL = new URL("../data/exercise-solutions.json", APP_SCRIPT_URL).toString();
const EXERCISE_DATA_PROMISE = fetch(EXERCISE_DATA_URL, { cache: "no-store" })
  .then((response) => {
    if (!response.ok) throw new Error("Exercise JSON could not be loaded (" + response.status + ").");
    return response.json();
  })
  .then((source) => {
    if (!source || !Array.isArray(source.chapters) || source.chapters.length !== 13) {
      throw new Error("The exercise JSON does not contain all 13 chapters.");
    }
    const typeLabels = {
      mcq: ["Multiple Choice", "बहुवैकल्पिक प्रश्न"],
      true_false: ["True / False", "सही / गलत"],
      fill_blanks: ["Fill in the Blanks", "खाली ठाउँ भर्नुहोस्"],
      match: ["Matching", "जोडा मिलाउनुहोस्"],
      qa: ["Question / Answer", "प्रश्न / उत्तर"]
    };
    source.chapters.forEach((sourceChapter) => {
      const chapter = CHAPTERS.find((item) => item.id === sourceChapter.chapter_number);
      if (chapter) {
        chapter.titleEn = sourceChapter.chapter_title_en;
        chapter.titleNe = sourceChapter.chapter_title_np;
        // The old chapter summaries were not part of the supplied exercise source.
        chapter.takeawayEn = "";
        chapter.takeawayNe = "";
      }
    });
    EXERCISES_BY_CHAPTER = Object.fromEntries(source.chapters.map((chapter) => [
      chapter.chapter_number,
      (chapter.exercises || []).map((item, index) => {
        const labels = typeLabels[item.type] || typeLabels.qa;
        let answerEn = answerParagraph(item.answer_en);
        let answerNe = answerParagraph(item.answer_np);
        if (item.type === "mcq") {
          answerEn = answerParagraph(item.answer_en ? "Correct answer: " + item.answer_en : "");
          answerNe = answerParagraph(item.answer_np ? "सही उत्तर: " + item.answer_np : "");
        }
        if (item.type === "match" && Array.isArray(item.pairs)) {
          const rowsEn = item.pairs.map((pair) => "<tr><td>" + escapeExerciseHtml(pair.left_en) + "</td><td>" + escapeExerciseHtml(pair.right_en) + "</td></tr>").join("");
          const rowsNe = item.pairs.map((pair) => "<tr><td>" + escapeExerciseHtml(pair.left_np) + "</td><td>" + escapeExerciseHtml(pair.right_np) + "</td></tr>").join("");
          answerEn = "<table class='answer-match-table'><tbody>" + rowsEn + "</tbody></table>";
          answerNe = "<table class='answer-match-table'><tbody>" + rowsNe + "</tbody></table>";
        }
        return {
          id: chapter.chapter_number + "-" + (index + 1),
          num: item.question_number,
          type: item.type,
          typeLabel: labels[0],
          typeNe: labels[1],
          qEn: item.question_en || "",
          qNe: item.question_np || "",
          aEn: answerEn,
          aNe: answerNe,
          optionsEn: item.options_en || [],
          optionsNe: item.options_np || [],
          pairs: item.pairs || [],
          sourceType: item.type
        };
      })
    ]));
    TOTAL_EXERCISES = Object.values(EXERCISES_BY_CHAPTER).reduce((sum, items) => sum + items.length, 0);
    const chapterCount = source.chapters.length;
    const summary = document.getElementById("dataset-summary");
    if (summary) summary.textContent = chapterCount + " units · " + TOTAL_EXERCISES + " exercises · English and नेपाली";
    const chapterMetric = document.getElementById("metric-chapters");
    if (chapterMetric) chapterMetric.textContent = chapterCount + " Chapters";
    const exerciseMetric = document.getElementById("metric-total");
    if (exerciseMetric) exerciseMetric.textContent = TOTAL_EXERCISES + " Exercises";
    const railChapterCount = document.getElementById("rail-chapter-count");
    if (railChapterCount) railChapterCount.textContent = "Contents · " + chapterCount + " units";
    const railTotal = document.getElementById("rail-total-pill");
    if (railTotal) railTotal.textContent = "0/" + TOTAL_EXERCISES;
    DATA_READY = true;
  });

    // Persistence helpers via notebookAppApi
    async function savePersistedState() {
      if (window.notebookAppApi && typeof window.notebookAppApi.setAppState === `function`) {
        try {
          await window.notebookAppApi.setAppState({
            activeChapterId: appState.activeChapterId,
            languageMode: appState.languageMode,
            viewScope: appState.viewScope,
            practiceMode: appState.practiceMode,
            reviewedIds: appState.reviewedIds,
            bookmarkedIds: appState.bookmarkedIds
          });
        } catch (err) {
          // Graceful fallback inside non-host environments
        }
      }
    }

    async function loadPersistedState() {
      if (window.notebookAppApi && typeof window.notebookAppApi.getAppState === `function`) {
        try {
          const saved = await window.notebookAppApi.getAppState();
          if (saved && typeof saved === `object`) {
            if (typeof saved.activeChapterId === `number` && saved.activeChapterId >= 1 && saved.activeChapterId <= 13) {
              appState.activeChapterId = saved.activeChapterId;
            }
            if (saved.languageMode === `both` || saved.languageMode === `en` || saved.languageMode === `ne`) {
              appState.languageMode = saved.languageMode;
            }
            if (saved.viewScope === `chapter` || saved.viewScope === `all`) {
              appState.viewScope = saved.viewScope;
            }
            if (typeof saved.practiceMode === `boolean`) {
              appState.practiceMode = saved.practiceMode;
            }
            if (Array.isArray(saved.reviewedIds)) {
              appState.reviewedIds = saved.reviewedIds;
            }
            if (Array.isArray(saved.bookmarkedIds)) {
              appState.bookmarkedIds = saved.bookmarkedIds;
            }
          }
        } catch (err) {
          // Ignore if unavailable
        }
      }
    }

    function announceStatus(msg) {
      const live = document.getElementById(`live-status`);
      if (live) live.textContent = msg;
    }

    // Hoisted interaction handlers
    function selectChapter(chapterId) {
      appState.activeChapterId = chapterId;
      appState.viewScope = `chapter`;
      appState.bookmarksOnly = false;
      const bmkBtn = document.getElementById(`btn-bookmarks-only`);
      if (bmkBtn) bmkBtn.setAttribute(`aria-pressed`, `false`);
      syncControlButtons();
      renderAll();
      savePersistedState();
      const ch = CHAPTERS.find((c) => c.id === chapterId);
      if (ch) announceStatus(`Showing Chapter ${ch.id}: ${ch.titleEn}`);
      const mainEl = document.getElementById(`main-content`);
      if (mainEl) mainEl.scrollIntoView({ behavior: `smooth`, block: `start` });
    }

    function handleSearchInput(val) {
      appState.searchQuery = val.trim();
      if (appState.searchQuery.length > 0 && appState.viewScope === `chapter`) {
        appState.viewScope = `all`;
        syncControlButtons();
      }
      renderStudyArea();
    }

    function handleStrandChange(val) {
      appState.strandFilter = val;
      if (val !== `all` && appState.viewScope === `chapter`) {
        const currentCh = CHAPTERS.find((c) => c.id === appState.activeChapterId);
        if (currentCh && currentCh.strand !== val) {
          const firstMatch = CHAPTERS.find((c) => c.strand === val);
          if (firstMatch) appState.activeChapterId = firstMatch.id;
        }
      }
      renderRail();
      renderMobileSelect();
      renderStudyArea();
    }

    function handleTypeChange(val) {
      appState.typeFilter = val;
      renderStudyArea();
    }

    function setLanguageMode(mode) {
      appState.languageMode = mode;
      syncControlButtons();
      renderStudyArea();
      savePersistedState();
    }

    function setViewScope(scope) {
      appState.viewScope = scope;
      syncControlButtons();
      renderStudyArea();
      savePersistedState();
    }

    function toggleBookmarksOnly() {
      appState.bookmarksOnly = !appState.bookmarksOnly;
      const btn = document.getElementById(`btn-bookmarks-only`);
      if (btn) btn.setAttribute(`aria-pressed`, String(appState.bookmarksOnly));
      if (appState.bookmarksOnly) {
        appState.viewScope = `all`;
        syncControlButtons();
      }
      renderStudyArea();
    }

    function togglePracticeMode() {
      appState.practiceMode = !appState.practiceMode;
      appState.revealedIds = [];
      syncControlButtons();
      renderStudyArea();
      savePersistedState();
      announceStatus(appState.practiceMode ? `Practice mode enabled. Answers hidden.` : `Practice mode disabled. All answers visible.`);
    }

    function toggleRevealAnswer(exId) {
      const idx = appState.revealedIds.indexOf(exId);
      if (idx === -1) {
        appState.revealedIds.push(exId);
      } else {
        appState.revealedIds.splice(idx, 1);
      }
      renderStudyArea();
    }

    function toggleReviewed(exId) {
      const idx = appState.reviewedIds.indexOf(exId);
      if (idx === -1) {
        appState.reviewedIds.push(exId);
        announceStatus(`Marked exercise as reviewed.`);
      } else {
        appState.reviewedIds.splice(idx, 1);
        announceStatus(`Removed reviewed mark.`);
      }
      renderMetrics();
      renderRail();
      renderStudyArea();
      savePersistedState();
    }

    function toggleBookmark(exId) {
      const idx = appState.bookmarkedIds.indexOf(exId);
      if (idx === -1) {
        appState.bookmarkedIds.push(exId);
        announceStatus(`Saved exercise to bookmarks.`);
      } else {
        appState.bookmarkedIds.splice(idx, 1);
        announceStatus(`Removed exercise from bookmarks.`);
      }
      renderMetrics();
      renderStudyArea();
      savePersistedState();
    }

    function markChapterReviewed(chapterId) {
      const ch = CHAPTERS.find((c) => c.id === chapterId);
      if (!ch) return;
      const allReviewed = (EXERCISES_BY_CHAPTER[ch.id] || []).every((ex) => appState.reviewedIds.includes(ex.id));
      if (allReviewed) {
        (EXERCISES_BY_CHAPTER[ch.id] || []).forEach((ex) => {
          const i = appState.reviewedIds.indexOf(ex.id);
          if (i !== -1) appState.reviewedIds.splice(i, 1);
        });
      } else {
        (EXERCISES_BY_CHAPTER[ch.id] || []).forEach((ex) => {
          if (!appState.reviewedIds.includes(ex.id)) appState.reviewedIds.push(ex.id);
        });
      }
      renderMetrics();
      renderRail();
      renderStudyArea();
      savePersistedState();
    }

    function clearAllFilters() {
      appState.searchQuery = ``;
      appState.strandFilter = `all`;
      appState.typeFilter = `all`;
      appState.bookmarksOnly = false;
      appState.viewScope = `chapter`;

      const searchEl = document.getElementById(`search-input`);
      if (searchEl) searchEl.value = ``;
      const strandEl = document.getElementById(`strand-filter`);
      if (strandEl) strandEl.value = `all`;
      const typeEl = document.getElementById(`type-filter`);
      if (typeEl) typeEl.value = `all`;
      const bmkEl = document.getElementById(`btn-bookmarks-only`);
      if (bmkEl) bmkEl.setAttribute(`aria-pressed`, `false`);

      syncControlButtons();
      renderAll();
    }

    function handleResetProgress(btn) {
      if (!btn) return;
      if (btn.dataset.armed !== `true`) {
        btn.dataset.armed = `true`;
        btn.innerHTML = `<i data-lucide="alert-circle" aria-hidden="true"></i><span>Confirm Reset?</span>`;
        if (window.lucide) window.lucide.createIcons();
        setTimeout(() => {
          if (btn && btn.dataset.armed === `true`) {
            btn.dataset.armed = `false`;
            btn.innerHTML = `<i data-lucide="rotate-ccw" aria-hidden="true"></i><span>Reset Progress</span>`;
            if (window.lucide) window.lucide.createIcons();
          }
        }, 4000);
        return;
      }
      btn.dataset.armed = `false`;
      btn.innerHTML = `<i data-lucide="rotate-ccw" aria-hidden="true"></i><span>Reset Progress</span>`;
      appState.reviewedIds = [];
      appState.bookmarkedIds = [];
      appState.revealedIds = [];
      renderAll();
      savePersistedState();
      announceStatus(`Study progress and bookmarks reset.`);
    }

    function stripHtml(htmlStr) {
      const tmp = document.createElement(`div`);
      tmp.innerHTML = htmlStr;
      return (tmp.textContent || tmp.innerText || ``).trim();
    }

    function exportChapterNotes() {
      const chaptersToExport = appState.viewScope === `all`
        ? CHAPTERS
        : CHAPTERS.filter((c) => c.id === appState.activeChapterId);

      const lines = [
        `GRADE 7 HEALTH, PHYSICAL & CREATIVE ARTS — EXERCISE SOLUTIONS`,
        `============================================================`,
        ``
      ];

      chaptersToExport.forEach((ch) => {
        lines.push(`UNIT ${ch.id}: ${ch.titleEn} (${ch.titleNe}) [${ch.strandEn}]`);
        lines.push(`Key Takeaway (EN): ${ch.takeawayEn}`);
        lines.push(`Key Takeaway (NE): ${ch.takeawayNe}`);
        lines.push(``);
        (EXERCISES_BY_CHAPTER[ch.id] || []).forEach((ex) => {
          lines.push(`Q${ex.num} [${ex.type}]: ${ex.qEn}`);
          lines.push(`   [नेपाली]: ${ex.qNe}`);
          lines.push(`Answer (EN): ${stripHtml(ex.aEn)}`);
          lines.push(`उत्तर (NE): ${stripHtml(ex.aNe)}`);
          lines.push(`------------------------------------------------------------`);
        });
        lines.push(``);
      });

      const content = lines.join(`\n`);
      const filename = appState.viewScope === `all`
        ? `grade7-hpc-all-13-units.txt`
        : `grade7-hpc-unit-${appState.activeChapterId}.txt`;

      if (window.notebookAppApi && typeof window.notebookAppApi.triggerFileDownload === `function`) {
        window.notebookAppApi.triggerFileDownload({
          content: content,
          contentType: `text/plain`,
          encoding: `UTF-8`,
          filename: filename
        });
      } else {
        const blob = new Blob([content], { type: `text/plain;charset=utf-8` });
        const url = URL.createObjectURL(blob);
        const a = document.createElement(`a`);
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      const msgEl = document.getElementById(`export-status-msg`);
      if (msgEl) msgEl.textContent = `Downloaded ${filename}`;
    }

    // Sync button states
    function syncControlButtons() {
      const pageTitle = document.getElementById(`page-title`);
      if (pageTitle) {
        const nepaliSelected = appState.languageMode === `ne`;
        pageTitle.textContent = nepaliSelected
          ? `स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला`
          : `Health, Physical & Creative Arts`;
        pageTitle.setAttribute(`lang`, nepaliSelected ? `ne` : `en`);
        document.title = nepaliSelected
          ? `स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला | कक्षा ७`
          : `Health, Physical & Creative Arts | Grade 7`;
      }

      const langIds = [`both`, `en`, `ne`];
      langIds.forEach((id) => {
        const el = document.getElementById(`lang-${id}`);
        if (el) el.setAttribute(`aria-pressed`, String(appState.languageMode === id));
      });

      const scopeIds = [`chapter`, `all`];
      scopeIds.forEach((id) => {
        const el = document.getElementById(`scope-${id}`);
        if (el) el.setAttribute(`aria-pressed`, String(appState.viewScope === id));
      });

      const pBtn = document.getElementById(`btn-practice-mode`);
      const pLbl = document.getElementById(`practice-mode-label`);
      if (pBtn && pLbl) {
        pBtn.setAttribute(`aria-pressed`, String(appState.practiceMode));
        pLbl.textContent = appState.practiceMode ? `Practice Mode: On` : `Practice Mode: Off`;
      }
    }

    // Render top summary metrics
    function renderMetrics() {
      const reviewedCount = appState.reviewedIds.length;
      const pct = Math.round((reviewedCount / TOTAL_EXERCISES) * 100);
      const bmkCount = appState.bookmarkedIds.length;

      const revEl = document.getElementById(`metric-reviewed`);
      if (revEl) revEl.textContent = `${reviewedCount} / ${TOTAL_EXERCISES} Reviewed`;

      const barEl = document.getElementById(`progress-fill-bar`);
      if (barEl) barEl.style.width = `${pct}%`;

      const capEl = document.getElementById(`metric-progress-caption`);
      if (capEl) {
        if (reviewedCount === 0) {
          capEl.textContent = `Start reviewing any chapter below`;
        } else if (pct >= 70) {
          capEl.textContent = `${pct}% complete — Inside mastery target range`;
        } else {
          capEl.textContent = `${pct}% complete — Keep going toward 70%+`;
        }
      }

      const bmkEl = document.getElementById(`metric-bookmarks`);
      if (bmkEl) bmkEl.textContent = `${bmkCount} Saved`;

      const bmkCap = document.getElementById(`metric-bookmark-caption`);
      if (bmkCap) {
        bmkCap.textContent = bmkCount > 0
          ? `Use "Saved Only" filter to revise`
          : `Bookmark tough questions to revisit`;
      }

      const railPill = document.getElementById(`rail-total-pill`);
      if (railPill) {
        railPill.textContent = `${reviewedCount}/${TOTAL_EXERCISES}`;
        railPill.classList.toggle(`is-done`, reviewedCount === TOTAL_EXERCISES);
      }
    }

    function toggleChapterSidebar() {
      const workspace = document.getElementById(`workspace-grid`);
      const button = document.getElementById(`sidebar-toggle`);
      if (!workspace || !button) return;
      const isCollapsed = workspace.classList.toggle(`is-sidebar-collapsed`);
      button.setAttribute(`aria-expanded`, String(!isCollapsed));
      button.innerHTML = isCollapsed
        ? `<i data-lucide="panel-left-open" aria-hidden="true"></i><span>Show chapter sidebar</span>`
        : `<i data-lucide="panel-left-close" aria-hidden="true"></i><span>Hide chapter sidebar</span>`;
      if (window.lucide) window.lucide.createIcons();
      try { localStorage.setItem(`grade7-hpc-sidebar-collapsed`, String(isCollapsed)); } catch (error) {}
    }

    function restoreChapterSidebarState() {
      const workspace = document.getElementById(`workspace-grid`);
      const button = document.getElementById(`sidebar-toggle`);
      if (!workspace || !button) return;
      let isCollapsed = false;
      try { isCollapsed = localStorage.getItem(`grade7-hpc-sidebar-collapsed`) === `true`; } catch (error) {}
      workspace.classList.toggle(`is-sidebar-collapsed`, isCollapsed);
      button.setAttribute(`aria-expanded`, String(!isCollapsed));
      button.innerHTML = isCollapsed
        ? `<i data-lucide="panel-left-open" aria-hidden="true"></i><span>Show chapter sidebar</span>`
        : `<i data-lucide="panel-left-close" aria-hidden="true"></i><span>Hide chapter sidebar</span>`;
    }

    // Render Desktop Sidebar Chapter Rail
    function renderRail() {
      const container = document.getElementById(`chapter-rail-content`);
      if (!container) return;

      const strands = [
        { key: `health`, label: `Health Education (Units 1–5)` },
        { key: `physical`, label: `Physical Ed & Yoga (Units 6–9)` },
        { key: `arts`, label: `Creative Arts (Units 10–13)` }
      ];

      let html = ``;
      strands.forEach((st) => {
        if (appState.strandFilter !== `all` && appState.strandFilter !== st.key) return;
        const chs = CHAPTERS.filter((c) => c.strand === st.key);
        html += `<div class="strand-group-label">${st.label}</div>`;
        html += `<ul class="chapter-nav-list">`;
        chs.forEach((ch) => {
          const doneCount = (EXERCISES_BY_CHAPTER[ch.id] || []).filter((ex) => appState.reviewedIds.includes(ex.id)).length;
          const isDone = doneCount === (EXERCISES_BY_CHAPTER[ch.id] || []).length;
          const isCurrent = appState.viewScope === `chapter` && appState.activeChapterId === ch.id;
          html += `
            <li>
              <button
                type="button"
                class="chapter-nav-btn"
                aria-current="${isCurrent ? `true` : `false`}"
                onclick="selectChapter(${ch.id})"
              >
                <span class="ch-num-badge">${ch.id}</span>
                <span class="ch-nav-titles">
                  <span class="ch-nav-en">${ch.titleEn}</span>
                  <span class="ch-nav-ne" lang="ne">${ch.titleNe}</span>
                </span>
                <span class="ch-progress-pill ${isDone ? `is-done` : ``}">${doneCount}/${(EXERCISES_BY_CHAPTER[ch.id] || []).length}</span>
              </button>
            </li>
          `;
        });
        html += `</ul>`;
      });

      container.innerHTML = html;
    }

    // Render Mobile Chapter Select Dropdown
    function renderMobileSelect() {
      const sel = document.getElementById(`mobile-chapter-select`);
      if (!sel) return;
      const list = appState.strandFilter === `all`
        ? CHAPTERS
        : CHAPTERS.filter((c) => c.strand === appState.strandFilter);

      sel.innerHTML = list.map((ch) => {
        const doneCount = (EXERCISES_BY_CHAPTER[ch.id] || []).filter((ex) => appState.reviewedIds.includes(ex.id)).length;
        return `<option value="${ch.id}" ${ch.id === appState.activeChapterId ? `selected` : ``}>Unit ${ch.id}: ${ch.titleEn} (${ch.titleNe}) — ${doneCount}/${(EXERCISES_BY_CHAPTER[ch.id] || []).length}</option>`;
      }).join(``);
    }

    // Check if an exercise matches current filters
    function exerciseMatchesFilters(ch, ex) {
      if (appState.strandFilter !== `all` && ch.strand !== appState.strandFilter) return false;
      if (appState.typeFilter !== `all` && ex.type !== appState.typeFilter) return false;
      if (appState.bookmarksOnly && !appState.bookmarkedIds.includes(ex.id)) return false;

      if (appState.searchQuery.length > 0) {
        const q = appState.searchQuery.toLowerCase();
        const haystack = `${ch.titleEn} ${ch.titleNe} ${ex.qEn} ${ex.qNe} ${stripHtml(ex.aEn)} ${stripHtml(ex.aNe)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    }

    // Render Single Exercise Card

    function formatQuestionText(question, language) {
      // Split clearly structured textbook prompts into one subquestion per line.
      const isStructured = /fill in the blanks|true\s*\/\s*false|state\s+true\s+or\s+false|choose the correct|match the following|खाली ठाउँ भर्नुहोस्|ठिक वा बेठिक|सही वा गलत|मिलाउनुहोस्/i.test(question);
      if (!isStructured) return question;

      const markerPattern = /\(([a-z]|[क-ह])\)\s*/gi;
      const markers = [...question.matchAll(markerPattern)];
      if (markers.length < 2) return question;

      const intro = question.slice(0, markers[0].index).trim();
      const items = markers.map((marker, index) => {
        const itemStart = marker.index + marker[0].length;
        const itemEnd = index + 1 < markers.length ? markers[index + 1].index : question.length;
        return { label: marker[1], text: question.slice(itemStart, itemEnd).trim() };
      }).filter((item) => item.text);

      if (items.length < 2) return question;
      const list = items.map((item) =>
        `<li><span class="fill-blank-label">(${item.label})</span><span>${item.text}</span></li>`
      ).join("");
      return `<span class="fill-blank-instruction">${intro}</span><ol class="fill-blank-list">${list}</ol>`;
    }

    function renderExerciseExtras(ex, language) {
      const options = language === "en" ? ex.optionsEn : ex.optionsNe;
      let html = "";
      if (options && options.length) {
        html += '<ul class="exercise-options">' + options.map((option) => '<li>' + escapeExerciseHtml(option) + '</li>').join("") + '</ul>';
      }
      if (ex.sourceType === "match" && ex.pairs && ex.pairs.length) {
        const leftKey = language === "en" ? "left_en" : "left_np";
        const rightKey = language === "en" ? "right_en" : "right_np";
        html += '<div class="matching-prompt"><div><strong>' + (language === "en" ? "Column A" : "समूह क") + '</strong><ol>' +
          ex.pairs.map((pair) => '<li>' + escapeExerciseHtml(pair[leftKey]) + '</li>').join("") +
          '</ol></div><div><strong>' + (language === "en" ? "Column B" : "समूह ख") + '</strong><ol>' +
          ex.pairs.slice().reverse().map((pair) => '<li>' + escapeExerciseHtml(pair[rightKey]) + '</li>').join("") +
          '</ol></div></div>';
      }
      return html;
    }

    function renderExerciseCard(ch, ex) {
      const isReviewed = appState.reviewedIds.includes(ex.id);
      const isBookmarked = appState.bookmarkedIds.includes(ex.id);
      const isAnswerVisible = !appState.practiceMode || appState.revealedIds.includes(ex.id);

      const showEn = appState.languageMode === `both` || appState.languageMode === `en`;
      const showNe = appState.languageMode === `both` || appState.languageMode === `ne`;
      const splitClass = appState.languageMode === `both` ? `is-split` : ``;

      const prefix = appState.viewScope === `all` ? `Unit ${ch.id} · ` : ``;

      return `
        <div class="exercise-card-wrap">
          <article class="exercise-card ${isReviewed ? `is-reviewed` : ``}" id="ex-${ex.id}">
            <div class="exercise-header">
              <div class="exercise-meta">
                <span class="q-number">${prefix}Question ${ex.num}</span>
                <span class="chip" data-status="info">${ex.typeLabel} · <span class="ne-text" lang="ne">${ex.typeNe}</span></span>
                ${isReviewed ? `<span class="chip">Reviewed</span>` : ``}
              </div>
              <div class="exercise-actions">
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  aria-pressed="${isBookmarked ? `true` : `false`}"
                  onclick="toggleBookmark('${ex.id}')"
                >
                  <i data-lucide="bookmark" aria-hidden="true"></i>
                  <span>${isBookmarked ? `Saved` : `Bookmark`}</span>
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  aria-pressed="${isReviewed ? `true` : `false`}"
                  onclick="toggleReviewed('${ex.id}')"
                >
                  <i data-lucide="check-circle-2" aria-hidden="true"></i>
                  <span>${isReviewed ? `Reviewed` : `Mark Reviewed`}</span>
                </button>
              </div>
            </div>

            <!-- Question Text -->
            <div class="bilingual-grid ${splitClass}">
              ${showEn ? `
                <div>
                  <span class="lang-badge">Question · English</span>
                  <div class="question-text">${formatQuestionText(ex.qEn, `en`)}</div>
                  ${renderExerciseExtras(ex, "en")}
                </div>
              ` : ``}
              ${showNe ? `
                <div class="${appState.languageMode === `both` ? `lang-col-ne` : ``}">
                  <span class="lang-badge">प्रश्न · नेपाली</span>
                  <div class="question-text ne-text" lang="ne">${formatQuestionText(ex.qNe, `ne`)}</div>
                  ${renderExerciseExtras(ex, "ne")}
                </div>
              ` : ``}
            </div>

            <!-- Model Solution Box -->
            <div class="solution-box">
              <div class="solution-bar">
                <span class="solution-label">Model Solution · नमुना उत्तर</span>
                ${appState.practiceMode ? `
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    aria-expanded="${isAnswerVisible ? `true` : `false`}"
                    onclick="toggleRevealAnswer('${ex.id}')"
                  >
                    <i data-lucide="${isAnswerVisible ? `eye-off` : `eye`}" aria-hidden="true"></i>
                    <span>${isAnswerVisible ? `Hide Answer` : `Show Answer`}</span>
                  </button>
                ` : ``}
              </div>

              ${isAnswerVisible ? `
                <div class="bilingual-grid ${splitClass}">
                  ${showEn ? `
                    <div class="answer-content">${ex.aEn}</div>
                  ` : ``}
                  ${showNe ? `
                    <div class="answer-content ne-text ${appState.languageMode === `both` ? `lang-col-ne` : ``}" lang="ne">${ex.aNe}</div>
                  ` : ``}
                </div>
              ` : `
                <div class="answer-hidden-notice">
                  <span>Practice Mode is active. Try answering in your notebook first, then click <strong>Show Answer</strong> to verify.</span>
                </div>
              `}
            </div>
          </article>
        </div>
      `;
    }

    // Render Main Study Container
    function renderStudyArea() {
      const container = document.getElementById(`study-container`);
      if (!container) return;

      const targetChapters = appState.viewScope === `all`
        ? CHAPTERS
        : CHAPTERS.filter((c) => c.id === appState.activeChapterId);

      let totalMatches = 0;
      let html = ``;

      targetChapters.forEach((ch) => {
        const matchingExercises = (EXERCISES_BY_CHAPTER[ch.id] || []).filter((ex) => exerciseMatchesFilters(ch, ex));
        if (matchingExercises.length === 0) return;

        totalMatches += matchingExercises.length;
        const doneCount = (EXERCISES_BY_CHAPTER[ch.id] || []).filter((ex) => appState.reviewedIds.includes(ex.id)).length;
        const allDone = doneCount === (EXERCISES_BY_CHAPTER[ch.id] || []).length;
        const showEn = appState.languageMode === `both` || appState.languageMode === `en`;
        const showNe = appState.languageMode === `both` || appState.languageMode === `ne`;

        html += `
          <section class="chapter-section" aria-labelledby="ch-title-${ch.id}">
            <div class="chapter-banner">
              <div class="chapter-banner-top">
                <div>
                  <div class="chip-row">
                    <span class="chip" data-status="info">Unit ${ch.id} of 13</span>
                    <span class="chip" data-status="neutral">${ch.strandEn} · <span class="ne-text" lang="ne">${ch.strandNe}</span></span>
                    <span class="chip">${doneCount}/${(EXERCISES_BY_CHAPTER[ch.id] || []).length} Reviewed</span>
                  </div>
                  <h2 class="chapter-title" id="ch-title-${ch.id}">${ch.titleEn}</h2>
                  <p class="chapter-title-ne" lang="ne">${ch.titleNe}</p>
                </div>

                <div>
                  <button
                    type="button"
                    class="btn ${allDone ? `btn-ghost` : `btn-secondary`}"
                    aria-pressed="${allDone ? `true` : `false`}"
                    onclick="markChapterReviewed(${ch.id})"
                  >
                    <i data-lucide="check-check" aria-hidden="true"></i>
                    <span>${allDone ? `Unit Completed` : `Mark Unit Reviewed`}</span>
                  </button>
                </div>
              </div>

            </div>

            <div class="exercises-list">
              ${matchingExercises.map((ex) => renderExerciseCard(ch, ex)).join(``)}
            </div>
          </section>
        `;
      });

      if (totalMatches === 0) {
        html = `
          <div class="empty-state">
            <h3>No exercises match your current filters</h3>
            <p>
              ${appState.bookmarksOnly && appState.bookmarkedIds.length === 0
                ? `You have not saved any bookmarks yet. Click the Bookmark button on any question to save it for quick review.`
                : `Try clearing your search keyword or resetting the Strand and Exercise Type filters to view all 13 chapters.`}
            </p>
            <button type="button" class="btn btn-primary" onclick="clearAllFilters()">
              <i data-lucide="rotate-ccw" aria-hidden="true"></i>
              <span>Show All Chapters</span>
            </button>
          </div>
        `;
      } else if (appState.viewScope === `chapter`) {
        const prevCh = CHAPTERS.find((c) => c.id === appState.activeChapterId - 1);
        const nextCh = CHAPTERS.find((c) => c.id === appState.activeChapterId + 1);
        html += `
          <nav class="chapter-pager" aria-label="Chapter Pagination">
            <div>
              ${prevCh ? `
                <button type="button" class="btn btn-secondary" onclick="selectChapter(${prevCh.id})">
                  <i data-lucide="arrow-left" aria-hidden="true"></i>
                  <span>Unit ${prevCh.id}: ${prevCh.titleEn}</span>
                </button>
              ` : `<span class="metric-caption">First chapter of the syllabus</span>`}
            </div>
            <div>
              ${nextCh ? `
                <button type="button" class="btn btn-primary" onclick="selectChapter(${nextCh.id})">
                  <span>Next — Unit ${nextCh.id}: ${nextCh.titleEn}</span>
                  <i data-lucide="arrow-right" aria-hidden="true"></i>
                </button>
              ` : `<span class="metric-caption is-ok">Completed all 13 chapters!</span>`}
            </div>
          </nav>
        `;
      }

      container.innerHTML = html;
      if (window.lucide) window.lucide.createIcons();
    }

    function renderAll() {
      syncControlButtons();
      renderMetrics();
      renderRail();
      renderMobileSelect();
      renderStudyArea();
    }

    async function initApp() {
      try {
        await EXERCISE_DATA_PROMISE;
      } catch (error) {
        console.error("Grade 7 exercise data failed to load:", error);
        const message = "Unable to load exercise data: " + error.message;
        const summary = document.getElementById("dataset-summary");
        if (summary) summary.textContent = message;
        const total = document.getElementById("metric-total");
        if (total) total.textContent = "Unavailable";
        const target = document.getElementById("study-container");
        if (target) target.innerHTML = '<section class="load-error" role="alert"><strong>Exercise content could not be loaded.</strong><p>' + escapeExerciseHtml(error.message) + '</p><p>Check that data/exercise-solutions.json is published with this site, then reload.</p><button class="btn btn-primary" type="button" onclick="window.location.reload()">Reload page</button></section>';
        return;
      }
      await loadPersistedState();
      restoreChapterSidebarState();
      renderAll();
      if (window.lucide) window.lucide.createIcons();
      if (window.notebookAppApi && typeof window.notebookAppApi.notifyAppReady === `function`) {
        window.notebookAppApi.notifyAppReady();
      }
    }

    document.addEventListener(`DOMContentLoaded`, initApp);
