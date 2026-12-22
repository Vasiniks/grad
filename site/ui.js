/* grad: shared state, page chrome and search. Data comes from data/grad.js (built by pipeline/build.py). */
const ICO = "M6.27 8.69L17.73 8.69M6.27 8.69L2.73 17.35M6.27 8.69L2.73 6.65M6.27 8.69L12.00 18.61M6.27 8.69L12.00 1.30M17.73 8.69L21.27 17.35M17.73 8.69L21.27 6.65M17.73 8.69L12.00 18.61M17.73 8.69L12.00 1.30M2.73 17.35L2.73 6.65M2.73 17.35L12.00 18.61M2.73 17.35L12.00 22.70M2.73 6.65L12.00 1.30M21.27 17.35L21.27 6.65M21.27 17.35L12.00 18.61M21.27 17.35L12.00 22.70M21.27 6.65L12.00 1.30M12.00 18.61L12.00 22.70";
const G = (() => {
  "use strict";
  const DATA = window.GRAD_DATA, LOGOS = window.GRAD_LOGOS || {};
  const ROOT = document.documentElement.dataset.root || "";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- labs ---------- */
  const COLOR = {
    OpenAI: "#f1efe8", Anthropic: "#f28b5e", Google: "#6ea8ff", Meta: "#41d3e2", Alibaba: "#b490ff", DeepSeek: "#8d97ff",
    xAI: "#a9afba", Mistral: "#ffb21f", "Z.ai": "#52d79c", "Moonshot AI": "#f1df6d", Amazon: "#e5a35f", MiniMax: "#ff7396",
    Nvidia: "#9ce04c", Xiaomi: "#ff93bd", "Thinking Machines": "#c5ecd2", Reflection: "#dabaff", Recursive: "#93e2ff", ByteDance: "#6fbcd2",
  };
  /* the same hues, strong enough to sit on white */
  const HUE = {
    OpenAI: "#262b34", Anthropic: "#e0693a", Google: "#2f74f5", Meta: "#079ec4", Alibaba: "#7a4df0", DeepSeek: "#4a56e8",
    xAI: "#79818f", Mistral: "#f39200", "Z.ai": "#0c9f67", "Moonshot AI": "#cda600", Amazon: "#b9681c", MiniMax: "#ea3b68",
    Nvidia: "#6ba800", "Thinking Machines": "#5a9d76", Reflection: "#ab5fde", Recursive: "#2aa5d6", ByteDance: "#2a8aa4",
  };
  const dark = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.3; };
  const css = (lab) => { const h = HUE[lab] || "#8a8577"; return `--lab:${h};--lab-d:${color(lab)};--on-lab:${dark(h) ? "#fff" : "#16233f"}`; };
  const color = (lab) => COLOR[lab] || "#c9c5bb";
  const logo = (lab) => {
    const L = LOGOS[lab];
    return L ? `<svg class="logo" viewBox="${L.vb}" aria-hidden="true">${L.p.map(([d, r]) => `<path fill-rule="${r}" d="${d}"/>`).join("")}</svg>`
      : `<span class="logo word" aria-hidden="true">${esc(lab.split(/\s/).map((w) => w[0]).join("").slice(0, 2).toUpperCase())}</span>`;
  };
  const slug = (s) => s.toLowerCase().replace(/’/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  /* ---------- data ---------- */
  const models = new Map(DATA.models.map((m) => [m.id, m]));
  const nodes = new Map(), parent = new Map();
  (function index(n, p) { nodes.set(n.id, n); if (p) parent.set(n.id, p.id); (n.children || []).forEach((c) => index(c, n)); })(DATA.tree);
  const benches = Object.entries(DATA.benchmarks).map(([name, b]) => ({ name, ...b })).sort((a, b) => b.credibility - a.credibility);
  const cats = nodes.get("intelligence").children;
  const catOf = (b) => { let id = b.leaf; while (parent.get(id) !== "intelligence") id = parent.get(id); return nodes.get(id); };
  const labs = [...new Set(DATA.models.map((m) => m.lab))];
  const board = new Map(benches.map((b) => [b.name, DATA.models.filter((m) => b.name in m.bench).sort((x, y) => y.bench[b.name] - x.bench[b.name])]));

  /* ---------- words and numbers ---------- */
  const fmt = {
    usd: (v) => (v == null ? null : "$" + (v >= 10 ? v.toFixed(v % 1 ? 1 : 0) : v >= 1 ? v.toFixed(2) : v.toFixed(v < 0.1 ? 3 : 2))),
    ctx: (v) => (v == null ? null : v >= 1e6 ? +(v / 1e6).toFixed(1) + "M" : Math.round(v / 1000) + "K"),
    size: (v) => (v == null ? null : v >= 1000 ? +(v / 1000).toFixed(1) + "T" : +v.toFixed(v < 10 ? 1 : 0) + "B"),
    date: (d, o = { day: "numeric", month: "short", year: "numeric" }) => new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", o),
    raw: (b, v) => (v == null ? null : b.unit === "usd" ? (v < 0 ? "−$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US") : b.unit === "rating" ? Math.round(v).toLocaleString("en-US") : b.unit === "corr" ? v.toFixed(1) : v.toFixed(1) + "%"),
    cost: (v) => (v == null ? null : v >= 100 ? "$" + Math.round(v).toLocaleString("en-US") : v >= 10 ? "$" + v.toFixed(1) : v >= 0.1 ? "$" + v.toFixed(2) : "$" + +v.toPrecision(2)),
    hours: (v) => (v == null ? null : v.toFixed(1) + " h"),
    nth: (n) => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || "th"),
    list: (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1)),
  };
  const url = { model: (id) => `${ROOT}models/${id}/`, lab: (l) => `${ROOT}labs/${slug(l)}/`, bench: (b) => `${ROOT}benchmarks/${b.id || DATA.benchmarks[b].id}/`,
    compare: (ids) => `${ROOT}compare/?m=${ids.join(",")}` };

  /* ---------- the Grad Intelligence Score: fixed weights, so it is the same for everyone ---------- */
  const FIXED = { intelligence: 1, cost: 0, context: 0, multimodal: 0, density: 0 };
  const every = GradScore.score(DATA, FIXED).map((r) => ({ m: r.model, rank: r.rank, score: r.ranked ? r.total : null, axes: r.axes, reason: r.reason }));
  const main = every.filter((r) => r.rank), byId = new Map(every.map((r) => [r.m.id, r]));
  const place = (m, b) => 1 + board.get(b.name).filter((x) => x.bench[b.name] > m.bench[b.name]).length;
  const topicPlace = (r, id) => 1 + main.filter((x) => (x.axes[id].score ?? -1) > r.axes[id].score).length;

  /* a visitor's own mix: a column beside the score, never instead of it. Remembered, and shareable as ?w= */
  const START = { intelligence: 0.7, cost: 0.6, context: 0.2, multimodal: 0.2, density: 0 };
  const S = { w: { ...START }, totals: new Map() }, subs = [];
  const store = { get: () => { try { return localStorage.getItem("grad.mix"); } catch { return null; } }, set: (v) => { try { localStorage.setItem("grad.mix", v); } catch { /* private mode */ } } };
  const encode = () => Object.entries(S.w).map(([k, v]) => `${k}:${Math.round(v * 100)}`).join(".");
  function decode(t) {
    const w = {};
    for (const p of (t || "").split(".")) { const [k, v] = p.split(":"); if (k in START && v && isFinite(v)) w[k] = clamp(v / 100); }
    if (!Object.keys(w).length) return false;
    S.w = { ...START, ...w }; return true;
  }
  const remix = () => { S.totals = new Map(GradScore.score(DATA, S.w).filter((r) => r.ranked).map((r) => [r.model.id, r.total])); subs.forEach((f) => f()); };
  const setW = (id, v) => { S.w[id] = clamp(v); store.set(encode()); remix(); };
  const share = (id) => { const t = Object.values(S.w).reduce((s, v) => s + v, 0); return t ? Math.round((100 * S.w[id]) / t) : 0; };

  /* ---------- effort levels ---------- */
  const LEVELS = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
  const order = (s) => (LEVELS.includes(s) ? LEVELS.indexOf(s) : s.startsWith("pro-") ? 10 + LEVELS.indexOf(s.slice(4)) : 20 + (parseInt(s) || 0));
  const eff = (s) => (s === "none" ? "off" : s.startsWith("pro-") ? "pro, " + s.slice(4) : s);
  const effWords = (s) => (s === "none" ? "with thinking off" : /^\d/.test(s) ? `with a ${s}-token thinking budget` : s === "thinking" ? "with thinking on" : s.startsWith("pro-") ? `in Pro mode at ${s.slice(4)} effort` : `at ${s} effort`);
  const chip = (s) => (s ? `<span class="eff" title="Measured ${effWords(s)}">${eff(s)}</span>` : "");
  /* the run behind a model's best result on a test: [setting, score, dollars, hours] */
  const bestRun = (m, b) => { const rs = m.runs[b], top = Math.max(...rs.map((r) => r[1])); return rs.find((r) => r[1] === top && r[0] === m.score_effort) || rs.filter((r) => r[1] === top).at(-1); };

  /* ---------- chrome ---------- */
  const PAGES = [["home", "Leaderboard", ROOT || "./"], ["models", "Models", ROOT + "models/"], ["benchmarks", "Benchmarks", ROOT + "benchmarks/"], ["labs", "Labs", ROOT + "labs/"], ["compare", "Compare", ROOT + "compare/"], ["method", "Method", ROOT + "method/"]];
  const LENS = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.7" cy="8.7" r="5.7"/><path d="m13 13 4.4 4.4"/></svg>';
  function chrome() {
    const here = document.body.dataset.section, links = PAGES.map(([id, l, h]) => `<a href="${h}"${id === here ? ' aria-current="page"' : ""}>${l}</a>`).join("");
    $(".nav").innerHTML = `<a class="brand" href="${ROOT || "./"}" aria-label="grad, home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO}"/></svg>grad</a><nav class="lk" aria-label="Main">${links}</nav>
      <div class="nav-end"><button class="find">${LENS}<span>Find a model</span></button><button class="burger" aria-label="Menu"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h14M3 14h14"/></svg></button></div>`;
    $(".find").onclick = openSearch;
    $(".burger").onclick = () => {
      const d = document.createElement("dialog"); d.className = "sheet";
      d.innerHTML = `<button class="burger" aria-label="Close menu"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button><nav aria-label="Main">${links}</nav>`;
      document.body.append(d); d.showModal(); d.onclick = (e) => { if (e.target === d || e.target.closest("button")) d.close(); }; d.onclose = () => d.remove();
    };
    const src = DATA.sources;
    $("footer").innerHTML = `<div class="in"><p>Data from ${fmt.list(src.map((s) => `<a href="${s.url}">${s.name}</a>`))}. Benchmark results: ${esc(src[0].credit)}. Last updated ${fmt.date(DATA.updated)}.${src.filter((s) => s.stale_since).map((s) => ` ${s.name} was unreachable, so its numbers are from ${fmt.date(s.stale_since)}.`).join("")}</p>
      <p><a href="${ROOT}method/">How scoring works</a><a href="${ROOT}data/grad.json">Download the data</a></p></div>`;
  }

  /* ---------- search ---------- */
  const INDEX = [
    ...DATA.models.map((m) => ({ t: m.name, k: `${m.name} ${m.lab}`, end: m.lab, href: url.model(m.id), lab: m.lab, boost: m.released })),
    ...labs.map((l) => ({ t: l, k: l, end: "Lab", href: url.lab(l), lab: l, boost: "9" })),
    ...benches.map((b) => ({ t: b.name, k: `${b.name} ${b.tests}`, end: "Benchmark", href: url.bench(b), boost: "0" })),
  ].map((x) => ({ ...x, n: x.k.toLowerCase().replace(/[^a-z0-9.]+/g, " "), j: x.k.toLowerCase().replace(/[^a-z0-9]/g, "") }));
  function lookup(q) {
    const s = q.toLowerCase().trim(), words = s.split(/[^a-z0-9.]+/).filter(Boolean), j = s.replace(/[^a-z0-9]/g, "");
    if (!words.length) return main.slice(0, 7).map((r) => ({ t: r.m.name, end: fmt.nth(r.rank), href: url.model(r.m.id), lab: r.m.lab }));
    return INDEX.map((x) => {
      const hit = words.every((w) => x.n.includes(w)) || x.j.includes(j);
      return hit ? [(x.t.toLowerCase().startsWith(s) ? 2 : 0) + (x.n.split(" ").some((w) => w.startsWith(words[0])) ? 1 : 0), x] : null;
    }).filter(Boolean).sort((a, b) => b[0] - a[0] || String(b[1].boost).localeCompare(String(a[1].boost))).slice(0, 9).map((x) => x[1]);
  }
  function openSearch() {
    if ($(".search")) return;
    const d = document.createElement("dialog"); d.className = "search";
    d.innerHTML = `<input type="text" role="combobox" aria-expanded="true" aria-controls="hits" aria-autocomplete="list" aria-label="Search models, labs and benchmarks" placeholder="Find a model, lab or benchmark" autocomplete="off" spellcheck="false"><ul id="hits" role="listbox"></ul>`;
    document.body.append(d);
    const input = $("input", d), ul = $("ul", d); let at = 0;
    const mark = () => { $$("a", ul).forEach((a, i) => a.setAttribute("aria-selected", i === at)); const a = $$("a", ul)[at]; if (a) { input.setAttribute("aria-activedescendant", a.id); a.scrollIntoView({ block: "nearest" }); } };
    const draw = () => {
      const hits = lookup(input.value); at = 0;
      ul.innerHTML = hits.map((h, i) => `<li role="presentation"><a id="hit${i}" role="option" tabindex="-1" href="${h.href}" style="${h.lab ? css(h.lab) : ""}">${h.lab ? `<span class="tile">${logo(h.lab)}</span>` : ""}<span>${esc(h.t)}</span><small>${esc(h.end)}</small></a></li>`).join("")
        || `<li class="none">Nothing matches “${esc(input.value)}”. Try a lab name, or part of a model’s name.</li>`;
      mark();
    };
    input.oninput = draw;
    d.onkeydown = (e) => {
      const n = $$("a", ul).length;
      if (e.key === "ArrowDown") { at = (at + 1) % n; mark(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { at = (at - 1 + n) % n; mark(); e.preventDefault(); }
      else if (e.key === "Enter" && n) { e.preventDefault(); $$("a", ul)[at].click(); }
    };
    ul.onpointermove = (e) => { const i = $$("a", ul).indexOf(e.target.closest("a")); if (i >= 0 && i !== at) { at = i; mark(); } };
    d.onclick = (e) => { if (e.target === d) d.close(); };
    d.onclose = () => d.remove();
    d.showModal(); draw();
  }
  addEventListener("keydown", (e) => {
    if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) { e.preventDefault(); openSearch(); }
  });

  const init = () => { const linked = decode(new URLSearchParams(location.search).get("w")); if (!linked) decode(store.get()); remix(); chrome(); return linked; };
  return { DATA, ROOT, $, $$, clamp, esc, color, css, logo, slug, models, nodes, benches, cats, catOf, labs, board, fmt, url, every, main, byId, place, topicPlace,
    S, subs, setW, share, encode, order, eff, effWords, chip, bestRun, init };
})();
