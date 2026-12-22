const test = require("node:test"), assert = require("node:assert");
require("../site/score.js");
const { score } = globalThis.GradScore;
const tree = { id: "root", children: [
  { id: "intelligence", label: "Intelligence", children: [{ id: "a", benchmarks: [["A", 50]] }, { id: "b", benchmarks: [["B", 50]] }] },
  { id: "cost", metric: "usd_per_mtok", lower_is_better: true },
  { id: "density", metric: "score_per_active_b", applies_to: "open" }] };
const mk = (id, a, b, usd, x = {}) => ({ id, name: id, scores: { a, b }, leaf_coverage: { a: a == null ? 0 : 1, b: b == null ? 0 : 1 }, bench: { A: a }, usd_per_mtok: usd, open_weights: false, params_active_b: null, ...x });
const run = (models, w) => Object.fromEntries(score({ tree, models }, w).map((r) => [r.model.id, r]));
const W = { intelligence: 1, cost: 0.5, density: 0.2 };

test("weights decide the order", () => {
  const ms = [mk("smart", 90, 90, 20), mk("cheap", 60, 60, 0.1), mk("mid", 70, 70, 2)];
  assert.equal(run(ms, { intelligence: 1, cost: 0, density: 0 }).smart.rank, 1);
  assert.equal(run(ms, { intelligence: 0.2, cost: 1, density: 0 }).cheap.rank, 1);
});
test("a missing price can't help: unranked while price matters, ranked when it doesn't", () => {
  const ms = [mk("known", 80, 80, 20), mk("cheap", 50, 50, 0.1), mk("hidden", 80, 80, null)];
  const r = run(ms, W);
  assert.equal(r.hidden.ranked, false); assert.equal(r.hidden.reason, "No public price");
  assert.equal(run(ms, { intelligence: 1, cost: 0, density: 0 }).hidden.ranked, true);
});
test("closed models aren't punished for unknown size; open ones aren't unranked for it", () => {
  const ms = [mk("closed", 80, 80, 1), mk("open", 80, 80, 1, { open_weights: true }), mk("tiny", 60, 60, 1, { open_weights: true, params_active_b: 4 })];
  const r = run(ms, W);
  assert.equal(r.closed.axes.density.na, true); assert.ok(r.closed.ranked && r.open.ranked);
  assert.equal(r.closed.total, r.open.total);
});
test("too little evidence is shown but not ranked, and waiting models never rank", () => {
  const thin = mk("thin", 95, null, 1); thin.leaf_coverage.a = 0.4;
  const r = run([thin, mk("ok", 60, 60, 1), mk("new", null, null, 1, { waiting: true, bench: {} })], W);
  assert.equal(r.thin.ranked, false); assert.equal(r.ok.rank, 1); assert.equal(r.new.reason, "No results yet");
});
test("parts add up to the total", () => {
  const r = run([mk("x", 80, 60, 1), mk("y", 50, 50, 9)], W).x;
  assert.ok(Math.abs(Object.values(r.parts).reduce((s, v) => s + v, 0) - r.total) < 1e-9);
});
test("a node's own default weight applies until the visitor changes it", () => {
  const t = structuredClone(tree); t.children[0].children[0].weight = 1; t.children[0].children[1].weight = 0;
  const go = (w) => score({ tree: t, models: [mk("x", 80, 20, 1), mk("y", 50, 50, 2)] }, w).find((r) => r.model.id === "x").axes.intelligence.score;
  assert.equal(go({}), 80); assert.equal(go({ b: 1 }), 50);
});
