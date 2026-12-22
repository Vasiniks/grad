/* grad: one function per page. body[data-page] picks it; body[data-id] says which model, lab or benchmark. */
(() => {
  "use strict";
  const { DATA, ROOT, $, $$, clamp, esc, css, logo, slug, models, nodes, benches, cats, catOf, labs, board, fmt, url, every, main, byId, place, topicPlace, S, subs, setW, share, encode, eff, effWords, chip, bestRun } = G;
  const app = $("main"), id = document.body.dataset.id, linked = G.init();
  const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`, cap = (t) => t[0].toUpperCase() + t.slice(1);
  const put = (el, h) => { $("#" + el).innerHTML = h; }, press = (q, on) => $$(q).forEach((b) => b.setAttribute("aria-pressed", on(b)));
  const calm = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const link = (m) => `<a href="${url.model(m.id)}">${esc(m.name)}</a>`;
  const trail = (...parts) => `<nav class="trail" aria-label="You are here">${parts.map(([l, h]) => (h ? `<a href="${h}">${esc(l)}</a>` : `<span aria-current="page">${esc(l)}</span>`)).join('<span aria-hidden="true">/</span>')}</nav>`;
  const kinds = () => `<div class="kinds" role="group" aria-label="Which models">${[["all", "All"], ["open", "Open"], ["closed", "Closed"]].map(([k, l]) => `<button data-kind="${k}">${l}</button>`).join("")}</div>`;
  const costOf = (r) => r.m.cost_per_task, hoursOf = (r) => r.m.hours_per_task, topicOf = (r, c) => r.axes[c].score, rough = (m) => Object.keys(m.costs).length === 1;
  const costText = (m) => (rough(m) ? '<span title="From one test only">~</span>' : "") + fmt.cost(m.cost_per_task);
  const tile = (m) => `<span class="tile">${logo(m.lab)}</span>`;

  /* ---------- what we know about a model ---------- */
  const INPUT = { file: "files", image: "images" };
  const flop = (v) => { const e = Math.floor(Math.log10(v)); return `${(v / 10 ** e).toFixed(1)} × 10<sup>${e}</sup> operations`; };
  const facts = (m) => [
    ["Released", fmt.date(m.released)], ["Made by", `<a href="${url.lab(m.lab)}">${esc(m.lab)}</a>`],
    ["Country", m.country && fmt.list(m.country.split(",").map((c) => (c === "United States of America" ? "United States" : c)))],
    ["Weights", m.open_weights ? (m.hf_id ? `Open, <a href="https://huggingface.co/${esc(m.hf_id)}">download</a>` : "Open") : "Closed"],
    ["Size", m.params_total_b && `${fmt.size(m.params_total_b)} parameters${m.params_active_b && m.params_active_b !== m.params_total_b ? `, ${fmt.size(m.params_active_b)} active at once` : ""}`],
    ["Training compute", m.training_flop && flop(m.training_flop)],
    ["Context window", m.context_tokens && `${fmt.ctx(m.context_tokens)} tokens`], ["Longest answer", m.max_output_tokens && `${fmt.ctx(m.max_output_tokens)} tokens`],
    ["Takes in", m.inputs && cap(fmt.list([...m.inputs].sort((a, b) => (b === "text") - (a === "text")).map((x) => INPUT[x] || x)))],
    ["Knowledge cutoff", m.cutoff && fmt.date(m.cutoff, { month: "long", year: "numeric" })],
    ["Input price", m.usd_in != null && `${fmt.usd(m.usd_in)} per 1M tokens`], ["Output price", m.usd_out != null && `${fmt.usd(m.usd_out)} per 1M tokens`],
    ["Repeated input", m.usd_cached != null && `${fmt.usd(m.usd_cached)} per 1M tokens`],
    ["Can use tools", m.tools == null ? null : m.tools ? "Yes" : "No"], ["Fixed-format answers", m.structured == null ? null : m.structured ? "Yes" : "No"],
    ["Thinking", m.always_thinks == null ? null : m.always_thinks ? "Always on" : "Can be turned off"], ["Default effort", m.default_effort && cap(eff(m.default_effort))],
    ["Tests taken", `${Object.keys(m.bench).length} of ${benches.length}`],
  ].filter(([, v]) => v);
  const dl = (rows) => `<dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
  /* which effort the score comes from, in words, including how many testers didn't say */
  function effortWords(m) {
    const best = Object.keys(m.runs).map((b) => bestRun(m, b)[0]), n = best.length, at = best.filter((s) => s === m.score_effort).length, quiet = best.filter((s) => !s).length;
    const say = !n ? "No results yet, so there’s no effort level to report." : m.score_effort ? `The score is mostly measured ${effWords(m.score_effort)}: ${at} of its ${count(n, "best result")}.${quiet ? ` For ${quiet}, the tester didn’t say.` : ""}`
      : quiet === n ? "The testers didn’t say which setting they used." : quiet * 2 >= n ? `For ${quiet} of its ${count(n, "result")}, the tester didn’t say which setting they used.` : "The score is a mix of settings, with no single one behind most of it.";
    return say + (m.default_effort && m.default_effort !== m.score_effort ? ` If you don’t choose, it runs ${effWords(m.default_effort)}${m.score_effort && G.order(m.default_effort) < G.order(m.score_effort) ? ", so it may score a little lower and cost less" : ""}.` : "");
  }

  /* ---------- the table ---------- */
  const COL = {
    rank: { h: "Rank", get: (r) => (r.rank ? -r.rank : null), show: (r) => (r.rank < 4 ? `<span class="medal m${r.rank}">${r.rank}</span>` : r.rank) }, name: { h: "Model", get: (r) => r.m.name.toLowerCase(), up: true },
    score: { h: "Grad Intelligence", g: "Intelligence", get: (r) => r.score, show: (r) => `<span class="sc"><i><b style="width:${r.score}%"></b></i><strong>${r.score.toFixed(1)}</strong></span>` },
    mine: { h: "Your mix", g: "Intelligence", get: (r) => S.totals.get(r.m.id) ?? null, show: (r) => S.totals.get(r.m.id).toFixed(1) },
    effort: { h: "Effort", g: "Intelligence", get: (r) => (r.m.score_effort ? G.order(r.m.score_effort) : null), show: (r) => chip(r.m.score_effort) },
    cost: { h: "Cost per task", g: "Price", get: costOf, up: true, show: (r) => costText(r.m) },
    price: { h: "Per 1M tokens", g: "Price", get: (r) => r.m.usd_per_mtok, up: true, show: (r) => fmt.usd(r.m.usd_per_mtok) },
    time: { h: "Time per task", g: "Speed", get: hoursOf, up: true, show: (r) => fmt.hours(hoursOf(r)) },
    context: { h: "Context", g: "Features", get: (r) => r.m.context_tokens, show: (r) => fmt.ctx(r.m.context_tokens) },
    released: { h: "Released", g: "Features", get: (r) => Date.parse(r.m.released), show: (r) => fmt.date(r.m.released, { month: "short", year: "numeric" }) },
  };
  for (const c of cats) COL[c.id] = { h: c.label, g: "Intelligence", get: (r) => topicOf(r, c.id), show: (r) => topicOf(r, c.id).toFixed(0) };

  function detail(r) {
    const m = r.m, F = Object.fromEntries(facts(m)), cs = Object.entries(m.costs);
    return `<div class="detail"><div><h3>Topics</h3><ul class="meters">${cats.map((c) => { const v = topicOf(r, c.id); return `<li><span>${esc(c.label)}</span><i><b style="width:${v ?? 0}%"></b></i><em>${v == null ? "–" : v.toFixed(0)}</em></li>`; }).join("")}</ul></div>
      <div><h3>Effort levels</h3>${G.steps(m)}<p>${effortWords(m)}</p></div>
      <div><h3>Details</h3>${dl(["Input price", "Output price", "Context window", "Longest answer", "Takes in", "Weights", "Thinking", "Tests taken"].filter((k) => F[k]).map((k) => [k, F[k].replace(" per 1M tokens", " per 1M")]))}
      ${cs.length ? `<p>Spent per task: ${cs.map(([b, v]) => `${esc(b)} ${fmt.cost(v)}`).join(", ")}.</p>` : ""}</div><a class="btn" href="${url.model(m.id)}">All results and details</a></div>`;
  }

  /* rows(): what to list. keys(): which columns. With `open`, rows unfold; without, they go to the model's page. */
  function table(host, { rows, keys, limit = Infinity, open = false, key = "score", hot = () => null }) {
    const st = { key, dir: -1, open: null, all: false };
    const draw = () => {
      const ks = keys(); if (!ks.includes(st.key)) { st.key = "score"; st.dir = -1; }
      const c = COL[st.key], rs = rows().sort((a, b) => { const x = c.get(a), y = c.get(b); return (x == null) - (y == null) || (x < y ? -1 : x > y ? 1 : 0) * st.dir || (a.rank ?? 999) - (b.rank ?? 999); });
      if (!rs.length) return void (host.innerHTML = '<p class="none">No model matches that. Try a shorter name, or show all models.</p>');
      const groups = []; for (const k of ks) { const g = COL[k].g || "", l = groups.at(-1); if (l && l[0] === g) l[1]++; else groups.push([g, 1]); }
      const cell = (r, k, on) => (k === "name" ? `<${open ? `button data-open="${r.m.id}" aria-expanded="${on}"` : `a href="${url.model(r.m.id)}"`} class="who">${tile(r.m)}<span class="nm"><span>${esc(r.m.name)}${ks.includes("effort") ? "" : ` ${chip(r.m.score_effort)}`}</span><small>${esc(r.m.lab)}</small></span></${open ? "button" : "a"}>`
        : COL[k].get(r) == null ? `<span class="nil"${k === "score" && r.reason ? ` title="${esc(r.reason)}"` : ""}>–</span>` : COL[k].show(r));
      host.innerHTML = `<div class="scroll"><table class="${ks.length > 9 ? "many" : ""}"><thead><tr class="gr">${groups.map(([g, n]) => `<th colspan="${n}" scope="colgroup">${g ? `<span>${g}</span>` : ""}</th>`).join("")}</tr>
        <tr>${ks.map((k) => `<th scope="col" class="c-${k}"${k === st.key ? ` aria-sort="${st.dir > 0 ? "ascending" : "descending"}"` : ""}><button data-sort="${k}">${COL[k].h}</button></th>`).join("")}</tr></thead>
        <tbody>${rs.slice(0, st.all ? Infinity : limit).map((r) => { const on = st.open === r.m.id; return `<tr class="row${on ? " on" : ""}" data-row="${r.m.id}" style="${css(r.m.lab)}">${ks.map((k) => `<td class="c-${k}${k === hot() ? " hot" : ""}">${cell(r, k, on)}</td>`).join("")}</tr>${on ? `<tr class="ex" style="${css(r.m.lab)}"><td colspan="${ks.length}">${detail(r)}</td></tr>` : ""}`; }).join("")}</tbody></table></div>
        ${rs.length > limit ? `<button class="btn more" data-more>${st.all ? `Show the top ${limit}` : `Show all ${rs.length} models`}</button>` : ""}`;
    };
    host.onclick = (e) => {
      const d = e.target.closest("button")?.dataset || {}, tr = e.target.closest("tr[data-row]");
      if (d.sort) { if (st.key === d.sort) st.dir = -st.dir; else { st.key = d.sort; st.dir = COL[d.sort].up ? 1 : -1; } draw(); $(`[data-sort="${d.sort}"]`, host).focus({ preventScroll: true }); }
      else if ("more" in d) { st.all = !st.all; draw(); $("[data-more]", host).focus({ preventScroll: true }); }
      else if (tr && !e.target.closest("a") && !String(getSelection())) { if (open) { st.open = st.open === tr.dataset.row ? null : tr.dataset.row; draw(); $(`[data-open="${tr.dataset.row}"]`, host).focus({ preventScroll: true }); } else $("a", tr).click(); }
    };
    return { draw, st, sort: (k) => { st.key = k; st.dir = -1; }, reveal: (m) => { st.open = m; draw(); if (!$(`[data-row="${m}"]`, host)) { st.all = true; draw(); } $(`[data-row="${m}"]`, host)?.scrollIntoView({ block: "center", behavior: calm() }); $(`[data-open="${m}"]`, host)?.focus({ preventScroll: true }); } };
  }

  /* tests that publish what each effort level cost, as {test: [{m, pts}]}, for models tried at two levels or more */
  const fill = (t) => t.groups.reduce((n, g) => n + g.pts.length, 0) / t.groups.length;
  const EFFORT_TESTS = benches.map((b) => ({ b, groups: every.map((r) => ({ m: r.m, pts: (r.m.runs[b.name] || []).filter((x) => x[0] && x[2]).map(([s, y, x]) => ({ s, y, x })) })).filter((g) => g.pts.length > 1).sort((a, z) => z.m.released.localeCompare(a.m.released)) }))
    .filter((t) => t.groups.length >= 5).sort((a, z) => fill(z) - fill(a));  // fullest lines first
  const head = (h, p, x = "") => `<div class="in page-h">${x}<h1>${h}</h1><p>${p}</p></div>`;

  const PAGE = {
    home() {
      const st = { topic: null, kind: "all", q: "", wide: false, mix: linked, test: EFFORT_TESTS[0]?.b.name }, wait = DATA.models.filter((m) => m.waiting).sort((a, b) => b.released.localeCompare(a.released));
      app.innerHTML = `<div class="in"><header class="hero"><div><h1>AI model leaderboard</h1><p>${main.length} models compared on intelligence, cost per task and time per task. Updated ${fmt.date(DATA.updated)}.</p></div><ol class="podium" id="podium" aria-label="Top three"></ol></header>
        <section class="tops" aria-label="Highlights" id="tops"></section></div>
        <div class="ctl in"><div class="topics" role="group" aria-label="Topic"><button data-topic="">Overall</button>${cats.map((c) => `<button data-topic="${c.id}">${c.label}</button>`).join("")}</div>${kinds()}</div>
        <div class="in"><section class="slab main"><h2 id="ch"></h2><p id="cs"></p><div id="bars"></div></section></div>
        <div class="ground white"><section class="in" id="board"><div class="hd"><div><h2>Leaderboard</h2><p>Click a heading to sort, or a model for details. The tag shows the effort level its score was measured at.</p></div><div class="tools"><input class="filter" type="search" placeholder="Filter by name" aria-label="Filter by model or lab name"><button data-wide aria-pressed="false">Show every topic</button><button data-mine aria-pressed="false">Add your own mix</button></div></div>
          <div class="mixer" id="mixer" hidden><p>Your mix gets its own column. The Grad Intelligence Score stays the same.</p><div>${nodes.get("root").children.map((c) => `<label><span>${esc(c.label)}</span><input type="range" min="0" max="100" step="5" data-w="${c.id}"><output data-o="${c.id}"></output></label>`).join("")}</div></div><div id="list"></div>
          ${wait.length ? `<h3 class="new">New, not ranked yet</h3><ul class="chips">${wait.map((m) => `<li style="${css(m.lab)}"><a href="${url.model(m.id)}">${tile(m)}<span>${esc(m.name)}<small>${Object.keys(m.bench).length ? count(Object.keys(m.bench).length, "result") + " so far" : "No results yet"}</small></span></a></li>`).join("")}</ul>` : ""}</section></div>
        <div class="ground sky"><div class="in pair"><section class="slab"><h2>Cost per task</h2><p>The 10 smartest models, cheapest first. Lower is better.</p><div id="cost"></div></section><section class="slab"><h2>Time per task</h2><p>The 10 smartest with timings, fastest first. Lower is better.</p><div id="time"></div></section></div></div>
        <div class="ground mint"><div class="in stack"><section class="slab"><h2>Intelligence against cost</h2><p>Up is smarter, left is cheaper. Along the dotted line, nothing cheaper scores higher.</p><div id="plot"></div></section>
          ${EFFORT_TESTS.length ? `<section class="slab"><div class="hd"><div><h2>What more effort buys</h2><p>Each line is one model on one test, from its lowest effort level to its highest.</p></div><div class="tools" role="group" aria-label="Test">${EFFORT_TESTS.map(({ b }) => `<button data-test="${esc(b.name)}">${esc(b.name)}</button>`).join("")}</div></div><div id="effort"></div></section>` : ""}</div></div>
        <div class="ground peach"><div class="in"><section class="slab"><h2>Who leads in each topic</h2><p>Follow a line to see where a model climbs or drops. Point at a line or tap it to pick it out.</p><div id="lanes"></div></section></div></div>
        <div class="ground navy"><section class="in"><h2>Every lab’s best model</h2><p>Height is the Grad Intelligence Score. Click a lab to see its models.</p><ol class="city" id="city"></ol></section>
        <section class="notes in"><div><h3>Grad Intelligence Score</h3><p>${benches.filter((b) => catOf(b).weight !== 0).length} independent tests in four equal parts: coding, knowledge work, science and general knowledge. 50 is a typical model. The weights are fixed, so it’s the same for everyone.</p></div>
        <div><h3>Cost per task</h3><p>Dollars actually spent per task in up to 6 public benchmarks, adjusted because some tasks are far bigger than others. A “~” means it comes from one benchmark only.</p></div>
        <div><h3>Time per task</h3><p>Average hours per project on FrontierSWE, whose projects run up to 20 hours. It’s the only open source of timings we’ve found, so many models have none yet. A short time can also mean a model gave up early.</p></div></section></div>`;
      const pool = () => main.filter((r) => st.kind === "all" || (st.kind === "open") === r.m.open_weights);
      const list = table($("#list"), { open: true, limit: 20, hot: () => st.topic, rows: () => { const w = st.q.toLowerCase().split(/\s+/).filter(Boolean); return pool().filter((r) => w.every((x) => `${r.m.name} ${r.m.lab}`.toLowerCase().includes(x))); },
        keys: () => ["rank", "name", "score", ...(st.mix ? ["mine"] : []), ...(st.wide ? cats.map((c) => c.id) : st.topic ? [st.topic] : []), "cost", ...(st.wide ? ["time"] : ["price", "time", "context", "released"])] });
      const marks = () => {
        press("[data-topic]", (b) => b.dataset.topic === (st.topic || "")); press("[data-kind]", (b) => b.dataset.kind === st.kind); press("[data-wide]", () => st.wide); press("[data-mine]", () => st.mix); press("[data-test]", (b) => b.dataset.test === st.test);
        $("#mixer").hidden = !st.mix; $$("[data-w]").forEach((i) => { if (i !== document.activeElement) i.value = S.w[i.dataset.w] * 100; $(`[data-o="${i.dataset.w}"]`).textContent = share(i.dataset.w) + "%"; });
      };
      const jump = (r, inner, cls = "") => `<button ${cls} data-jump="${r.m.id}" style="${css(r.m.lab)}">${inner}</button>`;
      const charts = () => {
        const p = pool(), byM = new Map(p.map((r) => [r.m.id, r]));
        G.plane($("#plot"), p.filter(costOf).map((r) => ({ m: r.m, pts: [{ x: costOf(r), y: r.score }] })), { floor: 0, zone: "Smart and cheap", x: "Cost per task, log scale", label: "Grad Intelligence Score against cost per task", first: p.find(costOf)?.m.id,
          say: (i) => { const r = byM.get(i); return `${link(r.m)} scores ${r.score.toFixed(1)}${r.m.score_effort ? ` ${effWords(r.m.score_effort)}` : ""} and costs ${rough(r.m) ? "about " : ""}${fmt.cost(costOf(r))} per task.`; } });
        const t = EFFORT_TESTS.find((x) => x.b.name === st.test);
        if (t) {
          const gs = t.groups.filter((g) => st.kind === "all" || (st.kind === "open") === g.m.open_weights).slice(0, 14), at = new Map(gs.map((g) => [g.m.id, g]));
          G.plane($("#effort"), gs, { zone: "Better and cheaper", x: `Cost per task on ${esc(t.b.name)}, log scale`, label: `${t.b.name}: score against cost at each effort level`, y: (v) => (t.b.unit === "pct" ? Math.round(v) + "%" : Math.round(v).toLocaleString("en-US")), first: [...gs].sort((a, b) => Math.max(...b.pts.map((q) => q.y)) - Math.max(...a.pts.map((q) => q.y)))[0]?.m.id,
            say: (i) => { const g = at.get(i); return `${link(g.m)}: ${g.pts.map((q) => `${eff(q.s)} ${fmt.raw(t.b, q.y)} for ${fmt.cost(q.x)}`).join(", ")}.`; } });
        }
        G.lanes($("#lanes"), p);
      };
      const paint = () => {
        const p = pool(), t = st.topic, get = t ? (r) => topicOf(r, t) : (r) => r.score, top = p.filter((r) => get(r) != null).sort((a, b) => get(b) - get(a)).slice(0, 16), ten = (f) => p.filter(f).slice(0, 10).sort((a, b) => f(a) - f(b));
        put("ch", t ? nodes.get(t).label : "Grad Intelligence Score"); put("cs", (t ? "One topic within Grad Intelligence. Higher is better." : "Coding, knowledge work, science and general knowledge. Higher is better.") + " The effort level is under each name.");
        put("bars", G.bars(top.map((r) => ({ m: r.m, v: get(r), t: get(r).toFixed(0), chip: r.m.score_effort }))));
        const c = ten(costOf), h = ten(hoursOf);
        put("cost", c.length ? G.lines(c.map((r) => ({ m: r.m, v: costOf(r), t: costText(r.m) }))) : '<p class="none">No cost data for these models.</p>'); put("time", h.length ? G.lines(h.map((r) => ({ m: r.m, v: hoursOf(r), t: fmt.hours(hoursOf(r)) }))) : '<p class="none">No timings for these models.</p>');
        const t25 = p.slice(0, 25), low = (f) => t25.filter(f).sort((a, b) => f(a) - f(b))[0], open = p.find((r) => r.m.open_weights), code = p.filter((r) => topicOf(r, "coding") != null).sort((a, b) => topicOf(b, "coding") - topicOf(a, "coding"))[0];
        put("tops", [["Best at coding", code, code && topicOf(code, "coding").toFixed(0)], ["Cheapest per task in the top 25", low(costOf), low(costOf) && costText(low(costOf).m)], ["Fastest per task in the top 25", low(hoursOf), low(hoursOf) && fmt.hours(hoursOf(low(hoursOf)))], ["Smartest open model", open, open?.score.toFixed(1)]]
          .filter((x) => x[1]).map(([l, r, v]) => jump(r, `<span class="lg">${logo(r.m.lab)}</span><span class="l">${l}</span><strong>${esc(r.m.name)}</strong><b>${v}</b>`, 'class="hi"')).join(""));
        put("podium", [p[1], p[0], p[2]].filter(Boolean).map((r) => { const n = p.indexOf(r) + 1; return `<li class="p${n}">${jump(r, `<span class="pn">${esc(r.m.name)}<b>${r.score.toFixed(1)}</b></span><span class="cube">${logo(r.m.lab)}</span><span class="step">${n}</span>`, `aria-label="${fmt.nth(n)}: ${esc(r.m.name)}, ${r.score.toFixed(1)}"`)}</li>`; }).join(""));
        list.draw(); charts(); marks();
      };
      const grow = () => { const b = $("#bars"); b.classList.remove("in-play"); void b.offsetWidth; b.classList.add("in-play"); };
      const best = new Map(); for (const r of main) if (!best.has(r.m.lab)) best.set(r.m.lab, r);
      put("city", [...best.values()].map((r) => `<li style="${css(r.m.lab)};--p:${(r.score / main[0].score).toFixed(4)}"><a href="${url.lab(r.m.lab)}" aria-label="${esc(r.m.lab)}: ${esc(r.m.name)}, ${r.score.toFixed(0)}"><span class="track"><b>${r.score.toFixed(0)}</b><i>${logo(r.m.lab)}</i></span><span class="x">${esc(r.m.lab)}<small>${esc(r.m.name)}</small></span></a></li>`).join(""));
      const mixUrl = () => history.replaceState(null, "", st.mix ? "?w=" + encode() : location.pathname);
      app.addEventListener("click", (e) => {
        const d = e.target.closest("button")?.dataset; if (!d) return;
        if ("topic" in d) { st.topic = d.topic || null; list.sort(st.topic || "score"); paint(); grow(); }
        else if (d.kind) { st.kind = d.kind; paint(); grow(); }
        else if ("wide" in d) { st.wide = !st.wide; list.draw(); marks(); }
        else if ("mine" in d) { st.mix = !st.mix; if (st.mix) list.sort("mine"); mixUrl(); list.draw(); marks(); }
        else if (d.test) { st.test = d.test; charts(); marks(); }
        else if (d.jump) { st.q = $(".filter").value = ""; list.reveal(d.jump); }
      });
      app.addEventListener("input", (e) => { const t = e.target; if (t.matches(".filter")) { st.q = t.value; list.draw(); } else if (t.dataset.w) { setW(t.dataset.w, t.value / 100); mixUrl(); } });
      let w = innerWidth; addEventListener("resize", () => { if ((innerWidth < 700) !== (w < 700)) charts(); w = innerWidth; });
      if (linked) list.sort("mine");
      subs.push(() => { list.draw(); marks(); }); paint(); grow();
    },

    model() {
      const m = models.get(id), r = byId.get(id), n = Object.keys(m.bench).length, i = r.rank && main.indexOf(r), scored = cats.filter((c) => topicOf(r, c.id) != null);
      const tops = r.rank ? scored.map((c) => ({ c, p: topicPlace(r, c.id) })).sort((a, b) => a.p - b.p) : [];
      const inOrder = (f, v) => 1 + main.filter((x) => f(x) != null && f(x) < v).length, having = (f) => main.filter((x) => f(x) != null).length;
      const rate = (f, low, high) => { const p = inOrder(f, f(r)), of = having(f), up = main.filter((x) => f(x) != null && f(x) > f(r)).length + 1, near = p <= up; return `${(near ? p : up) === 1 ? "The" : fmt.nth(near ? p : up)} ${near ? low : high} of ${of}`; };
      const say = r.rank ? `${fmt.nth(r.rank)} of ${main.length} models. ${tops.length > 1 ? `Its best topic is ${tops[0].c.label.toLowerCase()}, where it’s ${tops[0].p === 1 ? "first" : fmt.nth(tops[0].p)}. Its weakest is ${tops.at(-1).c.label.toLowerCase()}, at ${fmt.nth(tops.at(-1).p)}.` : ""}`
        : `Not ranked. ${!n ? "No results have been published on the tests grad uses." : m.waiting ? `It’s new, with only ${count(n, "result")} so far.` : `It has taken ${n} of ${benches.length} tests, too few to place it fairly.`}`;
      const stats = [["Grad Intelligence", r.score?.toFixed(1), r.score != null ? `${m.score_effort ? cap(effWords(m.score_effort)) : "Effort not stated"}` : "Not enough results"],
        ["Cost per task", m.cost_per_task != null ? costText(m) : null, m.cost_per_task != null ? (r.rank ? rate(costOf, "cheapest", "most expensive") : `From ${count(Object.keys(m.costs).length, "test")}`) : "Not measured yet"],
        ["Time per task", fmt.hours(m.hours_per_task), m.hours_per_task != null ? (r.rank ? rate(hoursOf, "fastest", "slowest") : "On FrontierSWE") : "Not measured yet"],
        ["Price per 1M tokens", fmt.usd(m.usd_per_mtok), m.usd_in != null ? `${fmt.usd(m.usd_in)} in, ${fmt.usd(m.usd_out)} out` : "No public price"]];
      // the tests it took at the most effort levels show best what effort does for it
      const multi = benches.map((b) => ({ b, rs: (m.runs[b.name] || []).filter((x) => x[0]) })).filter((t) => t.rs.length > 1).sort((a, b) => b.rs.length - a.rs.length || b.rs.filter((x) => x[2]).length - a.rs.filter((x) => x[2]).length).slice(0, 3);
      // who to look at next, each for a different reason
      const near = (list) => list.filter((x) => x !== r).sort((a, b) => Math.abs(a.score - r.score) - Math.abs(b.score - r.score))[0], seen = new Set([r]);
      const rivals = (r.rank ? [["Just above it", main[i - 1]], ["Closest from another lab", near(main.filter((x) => x.m.lab !== m.lab))], ["Cheapest within 5 points", costOf(r) && main.filter((x) => costOf(x) && costOf(x) < costOf(r) && x.score >= r.score - 5).sort((a, b) => costOf(a) - costOf(b))[0]], ["Closest open model", near(main.filter((x) => x.m.open_weights && !m.open_weights))]] : [["Top of the leaderboard", main[0]]])
        .concat([[`Previous from ${m.lab}`, main.filter((x) => x.m.lab === m.lab && x.m.released < m.released).sort((a, b) => b.m.released.localeCompare(a.m.released))[0]]]).filter(([, x]) => x && !seen.has(x) && seen.add(x)).slice(0, 4);
      app.innerHTML = `<div class="lead" style="${css(m.lab)}"><div class="in">${trail(["Leaderboard", ROOT || "./"], [m.lab, url.lab(m.lab)], [m.name])}<div class="lead-row"><div><h1>${esc(m.name)}</h1><p>${say}</p>
          <div class="acts"><a class="btn" href="${url.compare([m.id, rivals[0]?.[1].m.id].filter(Boolean))}">Compare it</a></div></div><span class="cube big">${logo(m.lab)}</span></div></div></div>
        <div class="ground white"><div class="in"><section class="stats" aria-label="Key figures">${stats.map(([k, v, s]) => `<div class="slab"><h2>${k}</h2><b>${v ?? "–"}</b><p>${s}</p></div>`).join("")}</section>
          <section class="cols"><div><h2>Effort levels</h2><p>${effortWords(m)}</p>${G.steps(m) || `<p class="none">${esc(m.lab)} doesn’t list effort levels for this model.</p>`}</div>
          <div><h2>Topics</h2><p>${scored.length ? "50 is a typical model. The place is among ranked models." : "No results in any topic yet."}</p><ul class="meters" style="${css(m.lab)}">${cats.map((c) => { const v = topicOf(r, c.id); return `<li><span>${esc(c.label)}</span><i><b style="width:${v ?? 0}%"></b></i><em>${v == null ? "–" : v.toFixed(0)}</em><small>${v == null ? "Not tested" : r.rank ? fmt.nth(topicPlace(r, c.id)) : ""}</small></li>`; }).join("")}</ul></div></section></div></div>
        ${multi.length ? `<div class="ground mint"><div class="in"><h2>What more effort buys</h2><p>The same test at each effort level it was tried at${multi.some((t) => t.rs.some((x) => x[2])) ? ", with the cost per task where it was published" : ""}.</p><div class="trio">${multi.map(({ b, rs }) => { const top = Math.max(...rs.map((x) => x[1]), 1e-9); return `<section class="slab"><h3><a href="${url.bench(b)}">${esc(b.name)}</a></h3><ol class="tries" style="${css(m.lab)}">${rs.map(([s, v, c]) => `<li style="--p:${Math.max(0, v / top).toFixed(4)}"><span class="track"><b>${fmt.raw(b, v)}</b><i></i></span><span class="x">${eff(s)}${c ? `<small>${fmt.cost(c)}</small>` : ""}</span></li>`).join("")}</ol></section>`; }).join("")}</div></div></div>` : ""}
        <div class="ground sky"><div class="in"><section class="slab"><h2>Details</h2>${dl(facts(m)).replace("<dl>", '<dl class="wide">')}</section></div></div>
        <div class="ground white"><div class="in"><h2>Every test result</h2><p>${n ? "Best result on each test, the effort level behind it, and its place among every model that took it." : `Nobody has published results for ${esc(m.name)} on the tests grad uses. They’ll appear here once they do.`}</p>
          ${cats.map((c) => { const bs = benches.filter((b) => catOf(b) === c && b.name in m.bench), miss = benches.filter((b) => catOf(b) === c && !(b.name in m.bench)); if (!n) return ""; return `<section class="tests-of"><h3>${c.label}${topicOf(r, c.id) == null ? "" : ` <b>${topicOf(r, c.id).toFixed(0)}</b>`}</h3>${bs.length ? `<div class="scroll"><table class="res"><thead><tr><th scope="col">Test</th><th scope="col">Result</th><th scope="col">Effort</th><th scope="col">Place</th><th scope="col">Cost per task</th></tr></thead><tbody>${bs.map((b) => { const [s, v, cost] = bestRun(m, b.name), rest = m.runs[b.name].filter((x) => x[0] !== s); return `<tr><td><a href="${url.bench(b)}">${esc(b.name)}</a><small>${esc(b.tests)}</small></td><td><strong>${fmt.raw(b, v)}</strong>${rest.length ? `<small>${rest.map((x) => `${x[0] ? eff(x[0]) : "not stated"} ${fmt.raw(b, x[1])}`).join(", ")}</small>` : ""}</td><td data-l="Effort">${s ? chip(s) : '<span class="nil">Not stated</span>'}</td><td data-l="Place">${fmt.nth(place(m, b))} of ${b.models}</td><td data-l="Cost per task">${fmt.cost(cost) ?? '<span class="nil">–</span>'}</td></tr>`; }).join("")}</tbody></table></div>` : ""}${miss.length ? `<p class="miss">Not tested on ${fmt.list(miss.map((b) => esc(b.name)))}.</p>` : ""}</section>`; }).join("")}</div></div>
        ${rivals.length ? `<div class="ground navy"><div class="in"><h2>Compare it with</h2><div class="tops">${rivals.map(([why, x]) => `<a class="hi" href="${url.compare([m.id, x.m.id])}" style="${css(x.m.lab)}"><span class="lg">${logo(x.m.lab)}</span><span class="l">${esc(why)}</span><strong>${esc(x.m.name)}</strong><b>${x.score.toFixed(1)}</b></a>`).join("")}</div></div></div>` : ""}`;
    },

    models() {
      app.innerHTML = head("All models", `${every.length} models from the last 18 months. ${main.length} have enough results to rank. The rest are listed at the end.`) + `<div class="ground white"><div class="in"><div class="hd bar"><input class="filter" type="search" placeholder="Filter by name or lab" aria-label="Filter by name or lab">${kinds()}</div><div id="list"></div></div></div>`;
      let kind = "all", q = ""; const t = table($("#list"), { rows: () => every.filter((r) => (kind === "all" || (kind === "open") === r.m.open_weights) && q.toLowerCase().split(/\s+/).every((w) => `${r.m.name} ${r.m.lab}`.toLowerCase().includes(w))), keys: () => (innerWidth < 700 ? ["rank", "name", "score", "cost"] : ["rank", "name", "score", ...cats.map((c) => c.id), "cost", "released"]) });
      const draw = () => { t.draw(); press("[data-kind]", (b) => b.dataset.kind === kind); };
      app.addEventListener("click", (e) => { const k = e.target.closest("[data-kind]")?.dataset.kind; if (k) { kind = k; draw(); } }); $(".filter").oninput = (e) => { q = e.target.value; draw(); }; draw();
    },

    labs() {
      const best = (l) => every.find((r) => r.m.lab === l), order = labs.sort((a, b) => every.indexOf(best(a)) - every.indexOf(best(b)));
      app.innerHTML = head("Labs", `${order.length} labs, ordered by their best model.`) + `<div class="ground white"><div class="in tops four">${order.map((l) => { const r = best(l), n = every.filter((x) => x.m.lab === l).length; return `<a class="hi" href="${url.lab(l)}" style="${css(l)}"><span class="lg">${logo(l)}</span><span class="l">${count(n, "model")}</span><strong>${esc(l)}</strong><b>${r.score?.toFixed(1) ?? "–"}</b><em>${r.rank ? esc(r.m.name) : "Nothing ranked yet"}</em></a>`; }).join("")}</div></div>`;
    },

    lab() {
      const lab = labs.find((l) => slug(l) === id), mine = every.filter((r) => r.m.lab === lab), top = mine.find((r) => r.rank), open = mine.filter((r) => r.m.open_weights).length;
      app.innerHTML = `<div class="lead" style="${css(lab)}"><div class="in">${trail(["Labs", ROOT + "labs/"], [lab])}<div class="lead-row"><div><h1>${esc(lab)}</h1><p>${count(mine.length, "model")} from the last 18 months, ${open === mine.length ? "all with open weights" : open ? open + " with open weights" : "none with open weights"}. ${top ? `Its best is ${esc(top.m.name)}, ${fmt.nth(top.rank)} of ${main.length}.` : "None has enough results to rank."}</p></div><span class="cube big">${logo(lab)}</span></div></div></div>
        <div class="ground white"><div class="in"><h2>Models</h2><p>Newest first. Click a heading to sort.</p><div id="list"></div></div></div>`;
      table($("#list"), { rows: () => mine, keys: () => ["rank", "name", "score", "cost", "price", "time", "context", "released"], key: "released" }).draw();
    },

    benchmarks() {
      app.innerHTML = head("Benchmarks", `${benches.length} tests feed the scores. Each gets a trust score out of 100, based on how hard it is to game, who runs it and how well it still separates models. More trusted tests count for more.`)
        + `<div class="ground white"><div class="in">${cats.map((c) => `<section class="tests-of" id="${c.id}"><h2>${c.label}</h2><div class="tests">${benches.filter((b) => catOf(b) === c).map((b) => { const m = board.get(b.name)[0]; return `<a href="${url.bench(b)}" style="${css(m.lab)}"><b>${esc(b.name)}</b><span>${esc(b.tests)}</span><span class="led">${tile(m)}<span>${esc(m.name)}, ${fmt.raw(b, m.bench[b.name])}</span></span><em>Trust ${b.credibility}</em></a>`; }).join("")}</div></section>`).join("")}</div></div>
        <div class="ground sky"><div class="in"><h2>Left out on purpose</h2><dl class="why">${Object.entries(DATA.excluded).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></div></div>`;
      if (location.hash) $(location.hash)?.scrollIntoView();
    },

    benchmark() {
      const b = benches.find((x) => x.id === id), all = board.get(b.name), short = (v) => (b.unit === "pct" || b.unit === "corr" ? v.toFixed(0) : b.unit === "usd" ? "$" + (v / 1000).toFixed(1) + "K" : String(Math.round(v)));
      const P = [["contamination", 25, "Hard to train for"], ["headroom", 20, "Room left at the top"], ["independence", 15, "Independent of the labs"], ["power", 15, "Enough questions"], ["validity", 15, "Measures what it claims"], ["freshness", 10, "Recent models tested"]];
      app.innerHTML = head(esc(b.name), esc(b.why), trail(["Benchmarks", ROOT + "benchmarks/"], [catOf(b).label, ROOT + "benchmarks/#" + catOf(b).id], [b.name]))
        + `<div class="in"><section class="slab main"><h2>Top ${Math.min(16, all.length)} of ${b.models} models</h2><p>Best result for each model, with the effort level under its name where the tester gave one.</p><div id="bars">${G.bars(all.slice(0, 16).map((m) => ({ m, v: m.bench[b.name], t: short(m.bench[b.name]), chip: bestRun(m, b.name)[0] })), { seam: 0.1 })}</div></section></div>
        <div class="ground sky"><div class="in"><section class="slab"><h2>Trust: ${b.credibility} out of 100</h2><p>This decides how much ${esc(b.name)} counts toward ${catOf(b).label.toLowerCase()}. It’s run by ${esc(b.by)}. <a href="${b.url}">Read more at Epoch AI</a>.</p><ul class="meters trust">${P.map(([k, max, l]) => `<li><span>${l}</span><i><b style="width:${(100 * b.parts[k]) / max}%"></b></i><em>${Math.round(b.parts[k])} of ${max}</em></li>`).join("")}</ul></section></div></div>
        <div class="ground white"><div class="in"><h2>Every result</h2><p>Including each effort level that was tried.</p><div class="scroll"><table class="res"><thead><tr><th scope="col">Model</th><th scope="col">Result</th><th scope="col">Effort</th><th scope="col">Other levels</th><th scope="col">Cost per task</th></tr></thead><tbody>${all.map((m) => { const [s, v, c] = bestRun(m, b.name), rest = m.runs[b.name].filter((x) => x[0] !== s); return `<tr style="${css(m.lab)}"><td><a class="who" href="${url.model(m.id)}">${tile(m)}<span class="nm">${esc(m.name)}<small>${esc(m.lab)}</small></span></a></td><td><strong>${fmt.raw(b, v)}</strong></td><td data-l="Effort">${s ? chip(s) : '<span class="nil">Not stated</span>'}</td><td data-l="Other levels">${rest.map((x) => `${x[0] ? eff(x[0]) : "not stated"} ${fmt.raw(b, x[1])}`).join(", ") || '<span class="nil">–</span>'}</td><td data-l="Cost per task">${fmt.cost(c) ?? '<span class="nil">–</span>'}</td></tr>`; }).join("")}</tbody></table></div></div></div>`;
    },

    compare() {
      let ids = [...new Set((new URLSearchParams(location.search).get("m") || "").split(",").filter((x) => models.has(x)))].slice(0, 4);
      if (!ids.length) { const seen = new Set(); ids = main.filter((r) => !seen.has(r.m.lab) && seen.add(r.m.lab)).slice(0, 3).map((r) => r.m.id); }
      app.innerHTML = `<div class="in page-h"><h1>Compare</h1><p id="say" aria-live="polite"></p><div class="versus" id="versus"></div></div><div class="ground white"><div class="in" id="cmp"></div></div>`;
      const names = [...DATA.models].sort((a, b) => b.released.localeCompare(a.released));
      const race = (ms, get, show, { low = false, max } = {}) => {
        const vs = ms.map(get), ok = vs.filter((v) => v != null), top = max ?? Math.max(...ok), win = low ? Math.min(...ok) : Math.max(...ok);
        return `<div class="race">${ms.map((m, i) => (vs[i] == null ? '<div class="nil">–</div>' : `<div class="${ok.length > 1 && vs[i] === win ? "win" : ""}" style="${css(m.lab)};--p:${clamp(vs[i] / top)}"><i></i><span>${show(vs[i])}</span></div>`)).join("")}</div>`;
      };
      const words = (ms, get) => `<div class="race words">${ms.map((m) => `<div>${get(m) || '<span class="nil">–</span>'}</div>`).join("")}</div>`;
      const draw = () => {
        const ms = ids.map((x) => models.get(x)), R = (m) => byId.get(m.id); history.replaceState(null, "", "?m=" + ids.join(","));
        const both = benches.filter((b) => ms.every((m) => b.name in m.bench)), wins = ms.map((m) => both.filter((b) => ms.every((o) => o === m || o.bench[b.name] < m.bench[b.name])).length), lead = wins.indexOf(Math.max(...wins));
        $("#say").textContent = ms.length < 2 ? "Pick a second model to compare it with." : both.length ? `${count(both.length, "test")} ${both.length === 1 ? "was" : "were"} taken by ${ms.length === 2 ? "both" : `all ${ms.length}`}. ${wins.filter((w) => w === wins[lead]).length > 1 ? "No one comes out ahead." : `${ms[lead].name} wins ${wins[lead]} of them.`}` : "They haven’t taken any of the same tests, so only price and size can be compared directly.";
        $("#versus").style.setProperty("--n", Math.min(4, ms.length + 1)); $("#cmp").style.setProperty("--n", ms.length);
        put("versus", ms.map((m) => `<div class="hi" style="${css(m.lab)}"><span class="lg">${logo(m.lab)}</span><span class="l">${esc(m.lab)}</span><strong><a href="${url.model(m.id)}">${esc(m.name)}</a></strong><b>${R(m).score?.toFixed(1) ?? "–"}</b><em>${R(m).rank ? fmt.nth(R(m).rank) + (m.score_effort ? ", " + effWords(m.score_effort) : "") : esc(R(m).reason)}</em>${ms.length > 1 ? `<button data-x="${m.id}" aria-label="Remove ${esc(m.name)}">Remove</button>` : ""}</div>`).join("")
          + (ms.length < 4 ? `<div class="add"><label for="add">Add a model</label><select id="add"><option value="">Choose one</option>${[...labs].sort().map((l) => `<optgroup label="${esc(l)}">${names.filter((m) => m.lab === l && !ids.includes(m.id)).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</optgroup>`).join("")}</select></div>` : ""));
        const line = (l, s, x) => `<div class="line"><div>${l}<small>${s}</small></div>${x}</div>`, F = ms.map((m) => Object.fromEntries(facts(m))), some = benches.filter((b) => ms.some((m) => b.name in m.bench));
        put("cmp", `<div class="line names"><div></div><div class="race">${ms.map((m) => `<div style="${css(m.lab)}">${tile(m)}<span>${esc(m.name)}</span></div>`).join("")}</div></div><section><h2>Overall</h2>${line("Grad Intelligence", "50 is a typical model", race(ms, (m) => R(m).score, (v) => v.toFixed(1), { max: 100 }))}${line("Cost per task", "Lower is better", race(ms, (m) => m.cost_per_task, fmt.cost, { low: true }))}${line("Time per task", "Hours on FrontierSWE", race(ms, (m) => m.hours_per_task, fmt.hours, { low: true }))}${line("Price", "Per 1M tokens, lower is better", race(ms, (m) => m.usd_per_mtok, fmt.usd, { low: true }))}</section>
          <section><h2>Effort levels</h2>${line("Score measured at", "The setting behind most results", words(ms, (m) => chip(m.score_effort)))}${line("Default", "If you don’t choose", words(ms, (m) => chip(m.default_effort)))}${line("Available", "Least thinking first", words(ms, (m) => m.efforts.map(eff).join(", ")))}</section>
          <section><h2>Topics</h2>${cats.map((c) => line(c.label, count(benches.filter((b) => catOf(b) === c).length, "test"), race(ms, (m) => topicOf(R(m), c.id), (v) => v.toFixed(0), { max: 100 }))).join("")}</section>
          <section><h2>Details</h2>${["Released", "Weights", "Size", "Context window", "Longest answer", "Takes in", "Knowledge cutoff", "Thinking", "Can use tools"].filter((k) => F.some((f) => f[k])).map((k) => line(k, "", words(ms, (m) => F[ms.indexOf(m)][k]))).join("")}</section>
          ${some.length ? `<section><h2>Test by test</h2>${some.map((b) => line(`<a href="${url.bench(b)}">${esc(b.name)}</a>`, esc(b.tests), race(ms, (m) => m.bench[b.name] ?? null, (v) => fmt.raw(b, v), { max: b.unit === "pct" ? 100 : undefined }))).join("")}</section>` : ""}`);
      };
      $("#versus").addEventListener("change", (e) => { if (e.target.value) { ids.push(e.target.value); draw(); $("#add")?.focus(); } });
      $("#versus").addEventListener("click", (e) => { const x = e.target.closest("[data-x]"); if (x) { ids = ids.filter((k) => k !== x.dataset.x); draw(); $("#add")?.focus(); } });
      draw();
    },

    method() {
      const all = cats.reduce((s, c) => s + (c.weight ?? 0.5), 0);
      app.innerHTML = head("How scoring works", "grad doesn’t run tests. It gathers public results and puts them on one scale.") + `<div class="ground white"><div class="in prose">
        <h2>Skipping a hard test doesn’t help</h2><p>Models don’t all take the same tests. If you just average percentages, a model that only sat the easy ones looks brilliant. So grad works out how hard each test is from the models that took it, and scores every result against that. 50 is a typical model from the last 18 months. Every 20 points is one standard deviation.</p>
        <h2>The Grad Intelligence Score</h2><p>The main score has four equal quarters: coding, knowledge work, science and general knowledge. That’s the same split as the Artificial Analysis Intelligence Index, so the two are easier to compare. grad uses different tests and none of its scores, so ranks won’t always match. The weights are fixed.</p><table class="mini"><thead><tr><th scope="col">Topic</th><th scope="col">Share</th></tr></thead><tbody>${cats.map((c) => `<tr><td>${esc(c.label)}</td><td>${Math.round((100 * (c.weight ?? 0.5)) / all)}%</td></tr>`).join("")}</tbody></table><p>Agents is the knowledge work quarter. Science and Maths make up the science quarter, and Facts and Reasoning the general one. Vision is shown but doesn’t count.</p>
        <h2>Effort levels</h2><p>Many models can think for longer if you ask. grad uses each model’s best result on each test, which is usually at its highest effort. The tag next to a name is the effort level behind most of those results. There’s no tag when testers used a mix or didn’t say.</p><p>Results at lower levels are on each model’s page. There are too few of them to rank every level separately.</p>
        <h2>Cost per task</h2><p>Six public benchmarks publish what each run cost. Their tasks differ hugely in size, so grad compares models on the tests they share and adjusts for how expensive each test is. A “~” means the figure comes from one benchmark only.</p>
        <h2>Time per task</h2><p>This is average hours per project on FrontierSWE, the only open source of timings we’ve found. Projects run up to 20 hours. A short time can mean a model was quick, or that it gave up early.</p>
        <h2>Some tests count for more</h2><p>Each benchmark has a trust score out of 100. It’s higher when the questions are private, when nobody with a stake runs it, when there are enough questions, and when the best models haven’t maxed it out. Trust decides how much a test counts within its topic. <a href="${ROOT}benchmarks/">See all ${benches.length}</a>.</p>
        <h2>When a model isn’t ranked</h2><ul><li>It has results for less than ${Math.round(GradScore.MIN_INTEL * 100)}% of the evidence the score asks for.</li><li>It’s new, and fewer than four results are out.</li></ul><p>These models still have pages. Nothing is ever filled in with a guess.</p>
        <h2>Your own mix</h2><p>On the leaderboard you can add a column with your own weights. It never changes the main score. You can weigh:</p><ul>${nodes.get("root").children.filter((c) => c.about).map((c) => `<li>${c.label}: ${esc(c.about)}</li>`).join("")}</ul>
        <h2>Where the data comes from</h2><ul>${DATA.sources.map((s) => `<li><a href="${s.url}">${s.name}</a>: ${s.what.toLowerCase()}. ${esc(s.credit)}.</li>`).join("")}</ul><p>There’s no tokens-per-second score, because no source we’ve found allows republishing speed measurements.</p></div></div>`;
    },
  };
  PAGE[document.body.dataset.page]?.();
})();
