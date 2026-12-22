import os, random, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "pipeline"))
import equate


def rank_corr(a, b):
    ms = list(a)
    ra = {m: i for i, m in enumerate(sorted(ms, key=a.get))}
    rb = {m: i for i, m in enumerate(sorted(ms, key=b.get))}
    n = len(ms)
    return 1 - 6 * sum((ra[m] - rb[m]) ** 2 for m in ms) / (n * (n * n - 1))


def world(seed=1, n=100):
    """Models with known ability; hard tests are mostly sat by strong models, plus a few that skip them."""
    rnd = random.Random(seed)
    truth = {f"m{i}": rnd.gauss(0, 1) for i in range(n)}
    benches = {f"b{j}": (rnd.uniform(15, 85), rnd.uniform(8, 18)) for j in range(12)}
    scores = {}
    for m, t in truth.items():
        scores[m] = {}
        for b, (mid, scale) in benches.items():
            hard = mid < 50
            if rnd.random() < (0.25 + 0.5 * (t > 0) if hard else 0.85):
                scores[m][b] = mid + scale * (t + rnd.gauss(0, 0.35))
        if len(scores[m]) < 4:
            for b in list(benches)[:4]:
                scores[m][b] = benches[b][0] + benches[b][1] * t
    return truth, scores, {b: 1.0 for b in benches}


class Equate(unittest.TestCase):
    def test_skipping_the_hard_test_does_not_help(self):
        # a and b are equally good on the easy test; only a also sat the hard one, and did well for it
        scores = {f"m{i}": {"easy": 60 + 2 * i, "easy2": 58 + 2 * i, "hard": 5 + 2 * i} for i in range(15)}
        scores["a"] = {"easy": 88, "easy2": 86, "hard": 33}
        scores["b"] = {"easy": 88, "easy2": 86}
        _, ab = equate.link(scores, {"easy": 1, "easy2": 1, "hard": 1})
        self.assertAlmostEqual(ab["a"], ab["b"], places=2)
        plain = {m: sum(s.values()) / len(s) for m, s in scores.items()}
        self.assertGreater(plain["b"], plain["a"] + 10)  # what the old average did

    def test_recovers_true_order_better_than_averaging(self):
        for seed in range(5):
            truth, scores, w = world(seed)
            _, ab = equate.link(scores, w)
            plain = {m: sum(s.values()) / len(s) for m, s in scores.items()}
            self.assertGreater(rank_corr(truth, ab), 0.95)
            self.assertGreater(rank_corr(truth, ab), rank_corr(truth, plain) + 0.02)

    def test_units_do_not_matter(self):
        _, scores, w = world(3)
        _, a = equate.link(scores, w)
        dollars = {m: {b: (v * 130 - 900 if b == "b0" else v) for b, v in s.items()} for m, s in scores.items()}
        _, c = equate.link(dollars, w)
        for m in a:
            self.assertAlmostEqual(a[m], c[m], places=4)

    def test_scale_is_bounded(self):
        self.assertEqual(equate.to_100(0), 50)
        self.assertEqual(equate.to_100(9), 100)
        self.assertEqual(equate.to_100(-9), 0)


class PerTask(unittest.TestCase):
    def test_running_only_the_big_tasks_does_not_look_expensive(self):
        size = {"small": 0.1, "mid": 1.0, "big": 100.0}
        costs = {f"m{i}": {b: (i + 1) * s for b, s in size.items()} for i in range(5)}
        costs["only_big"], costs["only_small"], costs["none"] = {"big": 200.0}, {"small": 0.4}, {}
        out = equate.per_task(costs)
        self.assertAlmostEqual(out["only_big"], out["m1"], places=6)
        self.assertAlmostEqual(out["only_small"], out["m3"], places=6)
        self.assertNotIn("none", out)


if __name__ == "__main__":
    unittest.main()
