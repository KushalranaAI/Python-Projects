// Progressive enhancements: theme, outline drawer, progress (and the shared roadmap switcher), tabs,
// lazy Mermaid diagrams that follow the theme, the code viewer and the test runner.
(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const root = document.documentElement;
  const store = {
    get(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode: keep going */ } },
  };

  // ---- theme: dark by default, light is a toggle (applied before paint by base.html)
  const themeBtn = $("[data-theme-toggle]");
  function paintThemeButton() {
    if (!themeBtn) return;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    themeBtn.setAttribute("aria-label", `Switch to ${next} theme`);
    themeBtn.title = `Switch to ${next} theme`;
  }
  paintThemeButton();
  themeBtn?.addEventListener("click", () => {
    const next = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = next;
    root.style.colorScheme = next;
    store.set("pp-theme", next);
    paintThemeButton();
    rerenderDiagrams();
  });

  // ---- Mermaid: themed from the shared tokens, rendered only when visible (it can't measure hidden nodes)
  const token = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  function initMermaid() {
    if (!window.mermaid) return;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      flowchart: { htmlLabels: true, curve: "basis" },
      theme: "base",
      themeVariables: {
        darkMode: root.dataset.theme !== "light",
        fontFamily: token("--font"),
        fontSize: "14px",
        background: token("--panel"),
        primaryColor: token("--panel-2"),
        primaryTextColor: token("--text"),
        primaryBorderColor: token("--line-3"),
        secondaryColor: token("--panel-3"),
        tertiaryColor: token("--bg-2"),
        lineColor: token("--wire-live"),
        textColor: token("--text-2"),
        mainBkg: token("--panel-2"),
        nodeBorder: token("--line-3"),
        clusterBkg: token("--bg-2"),
        clusterBorder: token("--line-2"),
        edgeLabelBackground: token("--panel"),
        classText: token("--text"),
      },
    });
  }
  const diagrams = $$("pre.mermaid");
  diagrams.forEach((d) => { d.dataset.src = d.textContent; });
  // Mermaid sizes each box from the text it measures, so wait for Inter: measuring the fallback font clips labels.
  const fontsReady = document.fonts?.ready ?? Promise.resolve();
  function renderVisibleDiagrams() {
    if (!window.mermaid) return;
    fontsReady.then(() => {
      const nodes = diagrams.filter((n) => !n.hasAttribute("data-processed") && n.offsetParent !== null);
      // --w is the diagram's natural width: on a small screen app.css keeps it readable and lets it scroll in its box
      if (nodes.length) mermaid.run({ nodes }).then(() => nodes.forEach((n) => {
        const svg = n.querySelector("svg");
        if (svg && svg.viewBox.baseVal.width) svg.style.setProperty("--w", svg.viewBox.baseVal.width + "px");
      })).catch((e) => console.error(e));
    });
  }
  function rerenderDiagrams() {
    initMermaid();
    diagrams.forEach((d) => { d.removeAttribute("data-processed"); d.textContent = d.dataset.src; });
    renderVisibleDiagrams();
  }
  initMermaid();

  // ---- outline drawer (below 1000px)
  const outline = $("#outline");
  const outlineBtn = $("[data-outline-toggle]");
  const scrim = $("[data-outline-scrim]");
  function setOutline(open) {
    if (!outline) return;
    outline.classList.toggle("open", open);
    if (scrim) scrim.hidden = !open;
    outlineBtn?.setAttribute("aria-expanded", String(open));
    if (open) (outline.querySelector("a.active") || outline.querySelector("a"))?.focus({ preventScroll: true });
  }
  outlineBtn?.addEventListener("click", () => setOutline(!outline.classList.contains("open")));
  scrim?.addEventListener("click", () => setOutline(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && outline?.classList.contains("open")) { setOutline(false); outlineBtn?.focus(); }
  });
  outline?.querySelector("a.active")?.scrollIntoView({ block: "center" });

  // ---- progress: { slug: true } in this browser only
  const KEY = "pp-progress";
  let course = [];
  try { course = JSON.parse($("#pp-projects")?.textContent || "[]"); } catch { course = []; }
  const load = () => { try { return JSON.parse(store.get(KEY, "{}")) || {}; } catch { return {}; } };
  const save = (v) => store.set(KEY, JSON.stringify(v));

  function paintProgress() {
    const done = load();
    const doneCount = course.filter((p) => done[p.slug]).length;
    const total = course.length || 1;
    const next = course.find((p) => !done[p.slug]);
    const started = doneCount > 0;

    $$("[data-done]").forEach((el) => el.classList.toggle("done", !!done[el.dataset.done]));
    $$("[data-card]").forEach((el) => el.classList.toggle("is-done", !!done[el.dataset.card]));
    $$("[data-done-pill]").forEach((el) => { el.hidden = !done[el.dataset.donePill]; });
    $$("[data-progress-count]").forEach((el) => { el.textContent = String(doneCount); });
    $$("[data-progress-meter]").forEach((el) => { el.style.width = `${(100 * doneCount) / total}%`; });
    for (const level of new Set(course.map((p) => p.level))) {
      const items = course.filter((p) => p.level === level);
      const n = items.filter((p) => done[p.slug]).length;
      $$(`[data-level-done="${level}"]`).forEach((el) => { el.textContent = String(n); });
      $$(`[data-level-ring="${level}"]`).forEach((el) => {
        const c = 2 * Math.PI * 15;
        el.setAttribute("stroke-dasharray", `${(c * n) / items.length} ${c}`);
      });
    }
    $$("[data-next-marker]").forEach((el) => el.classList.toggle("next", !!next && el.dataset.nextMarker === next.slug));

    // completion button on a project page
    $$("[data-complete]").forEach((btn) => {
      const isDone = !!done[btn.dataset.complete];
      btn.setAttribute("aria-pressed", String(isDone));
      btn.classList.toggle("done", isDone);
      btn.classList.toggle("primary", !isDone);
      const label = $("[data-complete-label]", btn);
      if (label) label.textContent = isDone ? "Completed" : "Mark as complete";
    });

    // "Continue" buttons and the resume card
    $$("[data-continue]").forEach((a) => {
      const label = $("[data-continue-label]", a);
      if (!next) { a.href = "/progress"; if (label) label.textContent = "All 20 done: see your progress"; return; }
      a.href = next.url;
      if (label && started) label.textContent = `Continue: ${next.title}`;
    });
    const resume = $("[data-resume]");
    if (resume) {
      resume.hidden = !started;
      const link = $("[data-resume-next]", resume);
      if (link) {
        link.href = next ? next.url : "/progress";
        $("[data-resume-kicker]", resume).textContent = next ? `Next project · ${doneCount} of ${course.length} done` : "Every project is complete";
        $("[data-resume-title]", resume).textContent = next ? `${next.icon} ${next.title}` : "See what comes after Python Projects";
      }
    }
    const navCount = $("[data-nav-count]");
    if (navCount) navCount.hidden = !started;

    // the Lantern map on the home page: one stop per project, Pip on the next one. Set through attributes,
    // because this runs before the <kr-world> module has defined the element.
    const world = $("kr-world");
    if (world) {
      world.setAttribute("places", JSON.stringify(course.map((p) => ({ id: p.slug, title: p.title, href: p.url, done: done[p.slug] ? 1 : 0, total: 1 }))));
      if (next) { world.setAttribute("here", next.slug); world.setAttribute("resume-href", next.url); world.setAttribute("resume-label", next.title); }
    }

    // the shared Learn in Public switcher saves this so the hub and the other roadmaps can show it
    const switcher = $("kr-roadmaps");
    if (switcher) {
      switcher.setAttribute("done", String(doneCount));
      switcher.setAttribute("total", String(course.length));
      const resumeAt = next || course[course.length - 1];
      if (resumeAt) {
        switcher.setAttribute("resume-href", resumeAt.url);
        switcher.setAttribute("resume-label", resumeAt.title);
      }
    }
  }
  $$("[data-complete]").forEach((btn) => btn.addEventListener("click", () => {
    const done = load();
    done[btn.dataset.complete] = !done[btn.dataset.complete];
    save(done);
    paintProgress();
  }));
  $("[data-progress-reset]")?.addEventListener("click", () => {
    if (window.confirm("Clear every completed mark in this browser?")) { save({}); paintProgress(); }
  });
  window.addEventListener("storage", (e) => { if (e.key === KEY) paintProgress(); });
  paintProgress();

  // ---- tabs (the URL hash remembers the open tab)
  const tabs = $$("[data-tab]");
  const tabBar = $(".tabs");
  function openTab(name, focus = false) {
    if (!tabs.length) return;
    if (!tabs.some((t) => t.dataset.tab === name)) name = tabs[0].dataset.tab;
    tabs.forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
      if (on) tabBar.scrollLeft = t.offsetLeft - 24;   // on a phone the tab strip scrolls sideways: keep the open tab in view
    });
    $$(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
    history.replaceState(null, "", `#${name}`);
    renderVisibleDiagrams();
  }
  const scrollToTabs = () => {
    const navH = $(".nav")?.offsetHeight || 56;
    window.scrollTo({ top: tabBar.getBoundingClientRect().top + window.scrollY - navH - 8, behavior: "smooth" });
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => openTab(t.dataset.tab));
    t.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (step) { e.preventDefault(); openTab(tabs[(i + step + tabs.length) % tabs.length].dataset.tab, true); }
    });
  });
  $$("[data-tab-link]").forEach((b) => b.addEventListener("click", () => { openTab(b.dataset.tabLink); scrollToTabs(); }));
  openTab(location.hash.slice(1));

  // ---- code viewer
  function openFile(name) {
    $$("[data-file]").forEach((b) => b.classList.toggle("active", b.dataset.file === name));
    $$("[data-file-body]").forEach((f) => { f.hidden = f.dataset.fileBody !== name; });
  }
  $$("[data-file]").forEach((b) => b.addEventListener("click", () => openFile(b.dataset.file)));
  $$("[data-open-file]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); openTab("code"); openFile(a.dataset.openFile); scrollToTabs();
  }));

  // ---- test runner (127.0.0.1 only; the server checks Host and Origin)
  const runBtn = $("#run-tests");
  runBtn?.addEventListener("click", async () => {
    const out = $("#test-output");
    const status = $("#test-status");
    runBtn.disabled = true;
    out.className = "terminal";
    out.textContent = "Running pytest…";
    status.hidden = false;
    status.className = "test-status running";
    status.innerHTML = '<span class="pulse"></span> Running the tests on your machine…';
    try {
      const res = await fetch(`/api/projects/${runBtn.dataset.slug}/tests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await res.json();
      out.textContent = data.output;
      out.classList.add(data.ok ? "ok" : "fail");
      const summary = (data.output.match(/=+ (.*(?:passed|failed|error).*?) =+\s*$/m) || [])[1];
      status.className = `test-status ${data.ok ? "ok" : "fail"}`;
      status.textContent = `${data.ok ? "✓ All tests passed" : "✗ Some tests failed"}${summary ? ` · ${summary}` : ""}`;
    } catch (e) {
      out.textContent = `Could not run the tests: ${e}`;
      out.classList.add("fail");
      status.className = "test-status fail";
      status.textContent = "✗ The test run did not complete";
    }
    runBtn.disabled = false;
  });

  // ---- reading progress in the top bar
  const bar = $("[data-read-progress]");
  if (bar) {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = `scaleX(${max > 40 ? Math.min(1, window.scrollY / max) : 0})`;
    };
    window.addEventListener("scroll", () => { if (!frame) frame = requestAnimationFrame(update); }, { passive: true });
    update();
  }

  renderVisibleDiagrams();
})();
