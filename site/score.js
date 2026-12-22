/* grad scoring engine. Pure functions, no DOM. Tested in tests/score.test.js.
   GradScore.score(data, weights) -> [{model, total, coverage, ranked, reason, rank, axes, parts}], best first.
   - weights: {nodeId: 0..1}; ids that are missing use the node's own default, or 0.5.
   - Benchmark leaves arrive from the pipeline already on one scale (50 = typical model).
   - An axis that can't apply (density for closed models) drops out and the rest is reweighted.
   - An axis with no data also drops out, but if it matters to the visitor the model isn't ranked:
     otherwise a missing price would beat a high one. */
(function (g) {
  "use strict";
  const MIN_INTEL = 0.35;     // share of benchmark evidence a model needs to be ranked
  const MATTERS = 0.1;        // an axis with at least this share of the weight must have data
  const LOG = new Set(["usd_per_mtok", "context_tokens", "tokens_per_s"]);
  const NEED = { cost: "No public price", context: "Context size unknown", multimodal: "Input types unknown", density: "Size not published" };
  const weigh = (w, n) => (w && n.id in w ? w[n.id] : n.weight ?? 0.5);

  function normaliser(models, key, lower) {
    const tf = (v) => (LOG.has(key) ? Math.log10(v) : v);
    const vals = models.map((m) => m[key]).filter((v) => v != null).map(tf);
    if (!vals.length) return () => null;
    const lo = Math.min(...vals), hi = Math.max(...vals);
    return (v) => {
      if (v == null) return null;
      const t = hi === lo ? 1 : (tf(v) - lo) / (hi - lo);
      return 100 * (lower ? 1 - t : t);
    };
  }

  function score(data, weights) {
    const { tree, models } = data, norms = {};
    for (const n of tree.children) if (n.metric && !n.raw && n.metric !== "score_per_active_b") norms[n.id] = normaliser(models, n.metric, n.lower_is_better);

    function walk(n, m, w, axes) {
      let s = null, cov = 0;
      if (n.benchmarks) { s = m.scores[n.id] ?? null; cov = s == null ? 0 : m.leaf_coverage[n.id]; }
      else if (n.children) {
        let num = 0, den = 0, all = 0;
        for (const c of n.children) {
          const r = walk(c, m, w, axes), k = weigh(w, c);
          all += k;
          if (r.score != null) { num += k * r.score; den += k; cov += k * r.coverage; }
        }
        s = den ? num / den : null; cov = all ? cov / all : 0;
      } else { s = n.raw ? m[n.metric] ?? null : norms[n.id](m[n.metric]); cov = s == null ? 0 : 1; }
      return (axes[n.id] = { score: s, coverage: cov });
    }

    // Density uses intelligence at the default weights, so it holds still while intelligence is re-weighted.
    const intel = tree.children.find((n) => n.id === "intelligence");
    const dens = new Map();
    for (const m of models) {
      if (!m.open_weights || !m.params_active_b || m.waiting) continue;
      const s = walk(intel, m, {}, {}).score;
      if (s != null) dens.set(m, s / Math.log10(1 + m.params_active_b));
    }
    const dv = [...dens.values()], lo = Math.min(...dv), hi = Math.max(...dv);

    const out = models.map((m) => {
      const axes = {}, parts = {};
      let num = 0, den = 0, all = 0, cov = 0;
      const missing = [];
      for (const n of tree.children) {
        let a;
        if (n.metric === "score_per_active_b") {
          a = !m.open_weights ? { score: null, coverage: 0, na: true }
            : dens.has(m) ? { score: hi === lo ? 100 : (100 * (dens.get(m) - lo)) / (hi - lo), coverage: 1 } : { score: null, coverage: 0 };
          axes[n.id] = a;
        } else a = walk(n, m, weights, axes);
        if (a.na) continue;
        const k = weigh(weights, n);
        all += k;
        if (a.score != null) { num += k * a.score; den += k; cov += k * a.coverage; parts[n.id] = k * a.score; }
        else missing.push([n.id, k]);
      }
      for (const id in parts) parts[id] /= den || 1;
      let reason = null;
      if (m.waiting) reason = Object.keys(m.bench).length ? "Too few results so far" : "No results yet";
      else if (!den) reason = "Nothing to score on these weights";
      else {
        const gap = missing.find(([id, k]) => id !== "density" && k / all >= MATTERS);
        const uses = weigh(weights, intel) / all >= MATTERS;
        if (uses && axes.intelligence.coverage < MIN_INTEL) reason = "Too few results on what you weighted";
        else if (gap) reason = NEED[gap[0]] || "Missing data";
      }
      return { model: m, axes, parts, total: den ? num / den : null, coverage: all ? cov / all : 0, ranked: !reason, reason };
    });
    out.sort((a, b) => b.ranked - a.ranked || (b.total ?? -1) - (a.total ?? -1) || a.model.name.localeCompare(b.model.name));
    out.forEach((r, i) => (r.rank = r.ranked ? i + 1 : null));
    return out;
  }
  g.GradScore = { score, MIN_INTEL };
})(typeof window !== "undefined" ? window : globalThis);
