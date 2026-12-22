/* grad: the charts. Bars, cost and time lines, the two scatterplots, and the topic lanes. */
(() => {
  "use strict";
  const { $, $$, esc, css, logo, fmt, url, cats, eff } = G;

  /* upright bars, tallest first. Each seam is a tenth of the scale. items: [{m, v, t, chip}] */
  const bars = (items, { top = items[0]?.v || 1, seam = 10 / top } = {}) => `<ol class="bars" style="--u:${seam.toFixed(4)}">${items.map((d) => `<li style="${css(d.m.lab)};--p:${Math.max(0, d.v / top).toFixed(4)}"><a href="${url.model(d.m.id)}" aria-label="${esc(d.m.name)}, ${d.t}"><span class="track"><b>${d.t}</b><i><span class="lg">${logo(d.m.lab)}</span></i></span><span class="x">${esc(d.m.name)}${d.chip ? `<small>${eff(d.chip)}</small>` : ""}</span></a></li>`).join("")}</ol>`;
  const lines = (items) => { const top = Math.max(...items.map((d) => d.v)); return `<ol class="lines">${items.map((d) => `<li style="${css(d.m.lab)};--p:${(d.v / top).toFixed(4)}"><a href="${url.model(d.m.id)}"><span class="x">${esc(d.m.name)}</span><span class="track"><i>${logo(d.m.lab)}</i></span><b>${d.t}</b></a></li>`).join("")}</ol>`; };

  /* ---------- little SVG blocks ---------- */
  const cube = (x, y, h) => { const w = h * 0.46, l = x - h - w / 2, r = x + h - w / 2, t = y - h + w / 2; return `<rect class="f" x="${l}" y="${t}" width="${2 * h}" height="${2 * h}"/><path class="t" d="M${l} ${t}l${w} ${-w}h${2 * h}l${-w} ${w}z"/><path class="s" d="M${r} ${t}l${w} ${-w}v${2 * h}l${-w} ${w}z"/>`; };
  const icon = (lab, x, y, r) => { const L = logo(lab); return L.startsWith("<svg") ? L.replace("<svg", `<svg x="${x - r * 0.77}" y="${y - r * 0.39}" width="${r * 1.16}" height="${r * 1.16}"`) : `<text x="${x - r * 0.19}" y="${y + r * 0.5}" text-anchor="middle" style="font-size:${r * 0.85}px">${L.replace(/<[^>]+>/g, "")}</text>`; };
  /* point at (or tab to, or tap) one model: it stays lit, the rest fade, and `say` describes it */
  function pick(svg, read, first, say) {
    const all = $$("[data-lane]", svg); let kept = first;
    const show = (id, fade) => { all.forEach((g) => g.classList.toggle("on", g.dataset.lane === id)); svg.classList.toggle("pick", fade); read.innerHTML = say(id); };
    const of = (e) => e.target.closest("[data-lane]")?.dataset.lane;
    svg.onpointerover = (e) => { const id = of(e); if (id) show(id, true); };
    svg.onpointerleave = () => show(kept, kept !== first);
    svg.onfocusin = (e) => { const id = of(e); if (id) show(id, true); };
    svg.onfocusout = () => show(kept, kept !== first);
    svg.onclick = (e) => { if (e.target.closest("a")) return; const id = of(e); kept = id && id !== kept ? id : first; show(kept, kept !== first); };
    show(first, false);
  }

  /* ---------- scatterplot: cost on a log scale against a score ----------
     groups: [{m, pts: [{x, y, s}]}]. A model with several points gets a line joining its effort levels. */
  function plane(host, groups, { y: yf = (v) => v, x: xName, zone, floor = null, say, first, label }) {
    const small = host.clientWidth < 640, W = small ? Math.max(300, host.clientWidth) : 1240, H = small ? 420 : 600, L = small ? 42 : 58, B = 52, T = 26, R = small ? 14 : 30, linked = groups.some((g) => g.pts.length > 1);
    if (groups.length < 2) return void (host.innerHTML = '<p class="none">Not enough of these models have cost data. Try showing all models.</p>');
    const all = groups.flatMap((g) => g.pts.map((p) => ({ ...p, g }))), lx = all.map((p) => Math.log10(p.x)), ys = all.map((p) => p.y);
    const pad = (Math.max(...ys) - Math.min(...ys)) * 0.07, x0 = Math.min(...lx) - 0.08, x1 = Math.max(...lx) + 0.12, y0 = Math.max(floor ?? -Infinity, Math.min(...ys) - pad), y1 = Math.max(...ys) + pad;
    const X = (v) => L + ((Math.log10(v) - x0) / (x1 - x0)) * (W - L - R), Y = (v) => T + ((y1 - v) / (y1 - y0)) * (H - T - B), rad = linked ? (small ? 6 : 8.5) : small ? 9 : 14;
    const raw = (y1 - y0) / 6, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * mag).find((v) => v >= raw);
    const sorted = (a) => [...a].sort((p, q) => p - q), midX = sorted(lx)[Math.floor(lx.length / 2)], midY = sorted(ys)[Math.floor(ys.length * 0.6)];
    let s = `<rect class="good" x="${L}" y="${T}" width="${X(10 ** midX) - L}" height="${Y(midY) - T}"/><text class="gt" x="${L + 14}" y="${T + 26}">${zone}</text>`;
    for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) s += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 9}" y="${Y(v) + 5}" text-anchor="end">${yf(v)}</text>`;
    for (let e = Math.ceil(x0); e <= x1; e++) s += `<text class="ax" x="${X(10 ** e)}" y="${H - 22}" text-anchor="middle">$${10 ** e}</text>`;
    // the dotted line: nothing scores higher for less money
    let best = -Infinity; const front = [...all].sort((a, b) => a.x - b.x || b.y - a.y).filter((p) => p.y > best && (best = p.y, true)), ahead = new Set(front.map((p) => p.g));
    s += `<path class="front" d="M${front.map((p) => `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("L")}"/>`;
    const boxes = [], names = new Map(), dots = all.map((p) => [X(p.x), Y(p.y), p]);
    for (const g of [...groups].sort((a, b) => ahead.has(b) - ahead.has(a) || Math.max(...b.pts.map((p) => p.y)) - Math.max(...a.pts.map((p) => p.y))).slice(0, small ? 9 : 26)) {
      const p = g.pts.at(-1), px = X(p.x), py = Y(p.y), w = g.m.name.length * 8.4, h = 18;
      for (const [bx, by] of [[px + rad + 5, py - h / 2], [px - w / 2, py - rad - h - 3], [px - rad - 5 - w, py - h / 2], [px - w / 2, py + rad + 3]]) {
        if (bx < L + 2 || bx + w > W - 4 || by < T || by + h > H - B) continue;
        if (boxes.some((q) => bx < q[2] && bx + w > q[0] && by < q[3] && by + h > q[1]) || dots.some(([dx, dy, q]) => q.x !== p.x && dx + rad > bx && dx - rad < bx + w && dy + rad > by && dy - rad < by + h)) continue;
        boxes.push([bx, by, bx + w, by + h]); names.set(g, `<text class="pl" x="${bx + w / 2}" y="${by + 14}" text-anchor="middle">${esc(g.m.name)}</text>`); break;
      }
    }
    for (const g of [...groups].reverse()) {
      const end = g.pts.at(-1), many = g.pts.length > 1, d = "M" + g.pts.map((p) => `${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("L");
      s += `<g class="pt" data-lane="${g.m.id}" tabindex="0" role="img" aria-label="${esc(g.m.name)}" style="${css(g.m.lab)}">${many ? `<path class="hit" d="${d}"/><path class="ln" d="${d}"/>` : ""}
        ${g.pts.map((p) => cube(X(p.x), Y(p.y), (p === end && many ? rad * 1.35 : rad) * 0.84)).join("")}${icon(g.m.lab, X(end.x), Y(end.y), many ? rad * 1.35 : rad)}${many ? [g.pts[0], end].map((p) => `<text class="lv" x="${X(p.x)}" y="${Y(p.y) + rad + 19}" text-anchor="middle">${p.s ? eff(p.s) : ""}</text>`).join("") : ""}${names.get(g) || `<text class="pl late" x="${X(end.x)}" y="${Y(end.y) - rad - 10}" text-anchor="${X(end.x) > W - 120 ? "end" : X(end.x) < L + 90 ? "start" : "middle"}">${esc(g.m.name)}</text>`}</g>`;
    }
    host.innerHTML = `<svg class="sct" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(label)}">${s}</svg><p class="axis">${xName}</p><p class="read" aria-live="polite"></p>`;
    pick($("svg", host), $(".read", host), first && groups.some((g) => g.m.id === first) ? first : front.at(-1).g.m.id, say);
  }

  /* ---------- topic lanes: each model is one line, moving up and down with its place in each topic ---------- */
  function lanes(host, pool) {
    const small = host.clientWidth < 640, rs = pool.filter((r) => cats.every((c) => r.axes[c.id].score != null)).slice(0, small ? 10 : 15), n = rs.length;
    if (n < 2) return void (host.innerHTML = '<p class="none">Not enough of these models have results in every topic. Try showing all models.</p>');
    const cols = [{ label: "Overall", at: new Map(rs.map((r, i) => [r, i])) }, ...cats.map((c) => ({ label: c.label, at: new Map([...rs].sort((a, b) => b.axes[c.id].score - a.axes[c.id].score).map((r, i) => [r, i])) }))];
    const W = small ? 340 : 1240, rowH = small ? 34 : 38, T = small ? 84 : 58, side = small ? 146 : 214, H = T + n * rowH + 6, X = (i) => side + (small ? 8 : 30) + (i * (W - side - (small ? 24 : side + 60))) / (cols.length - 1), Y = (i) => T + (i + 0.5) * rowH;
    let s = rs.map((_, i) => `<line class="gl" x1="${X(0)}" x2="${X(cols.length - 1)}" y1="${Y(i)}" y2="${Y(i)}"/>`).join("");
    s += cols.map((c, i) => (small ? `<text class="ch" transform="translate(${X(i) + 4} ${T - 8}) rotate(-52)">${c.label}</text>` : `<text class="ch" x="${X(i)}" y="${T - 24}" text-anchor="middle">${c.label}</text>`)).join("");
    const short = (t) => { const s = t.replace(/^Claude /, ""); return s.length > 15 ? s.slice(0, 14) + "…" : s; };
    const node = small ? 9 : 12, name = (r, x, y, end) => `<text class="nm2" x="${x + (end ? -1 : 1) * (small ? 24 : 30)}" y="${y + 6}" text-anchor="${end ? "end" : "start"}">${esc(small ? short(r.m.name) : r.m.name)}</text><g class="lgo">${icon(r.m.lab, x + (end ? -10 : 12), y, small ? 12 : 15)}</g>`;
    for (const r of [...rs].reverse()) {
      const at = cols.map((c, i) => [X(i), Y(c.at.get(r)), c.at.get(r) + 1]), top = cols[0].at.get(r) < 4;
      const d = at.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [px, py] = at[i - 1], k = (x - px) * 0.45; return `C${px + k} ${py} ${x - k} ${y} ${x} ${y}`; }).join("");
      s += `<g class="pt lane${top ? " top" : ""}" data-lane="${r.m.id}" tabindex="0" role="img" aria-label="${esc(r.m.name)}" style="${css(r.m.lab)}"><path class="hit" d="${d}"/><path class="ln" d="${d}"/>
        ${at.map(([x, y, k]) => `<rect class="dot" x="${x - 4}" y="${y - 4}" width="8" height="8"/><g class="num">${cube(x, y, node)}<text x="${x - node * 0.23}" y="${y + node * 0.23 + 5}" text-anchor="middle">${k}</text></g>`).join("")}
        ${name(r, at[0][0] - (small ? 12 : 20), at[0][1], true)}${small ? "" : name(r, at.at(-1)[0] + 20, at.at(-1)[1], false)}</g>`;
    }
    host.innerHTML = `<svg class="sct lanes" viewBox="0 0 ${W} ${H}" role="group" aria-label="Place in each topic, among ${n} models">${s}</svg><p class="read" aria-live="polite"></p>`;
    const by = new Map(rs.map((r) => [r.m.id, r]));
    pick($("svg", host), $(".read", host), rs[0].m.id, (id) => { const r = by.get(id); return `<a href="${url.model(id)}">${esc(r.m.name)}</a>: ${cols.slice(1).map((c) => `${fmt.nth(c.at.get(r) + 1)} in ${c.label.toLowerCase()}`).join(", ")}.`; });
  }

  /* effort levels as steps, least thinking first. The coloured one is where the score was measured. */
  const steps = (m) => {
    const set = [...new Set([...m.efforts, m.score_effort].filter(Boolean))].sort((a, b) => G.order(a) - G.order(b));
    return set.length ? `<ol class="steps" style="${css(m.lab)}" aria-label="Effort levels">${set.map((e, i) => { const n = [e === m.score_effort && "Score", e === m.default_effort && "Default"].filter(Boolean); return `<li class="${e === m.score_effort ? "hit" : ""}" style="--s:${i + 1}"><small>${n.join(", ")}</small><i></i><b>${eff(e)}</b></li>`; }).join("")}</ol>` : "";
  };
  Object.assign(G, { bars, lines, plane, lanes, steps });
})();
