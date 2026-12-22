"""Put benchmarks of different difficulty on one scale.

Averaging raw percentages rewards a model for skipping hard tests: 95% on an easy exam and no
result on a brutal one looks better than 95% on the easy exam and 20% on the brutal one. So each
benchmark is linked to a shared ability scale (mean 0, spread 1 across models) using the models
that took it: if only strong models sat a test, its average sits above the shared mean, not at it.

  ability on benchmark b = mean ability of its takers + spread of its takers * (score - mean_b) / sd_b

Abilities and links depend on each other, so both are refined until they stop moving.
"""
import math


def _mean_sd(xs, ws=None):
    ws = ws or [1.0] * len(xs)
    t = sum(ws)
    mu = sum(w * x for w, x in zip(ws, xs)) / t
    return mu, math.sqrt(sum(w * (x - mu) ** 2 for w, x in zip(ws, xs)) / t)


def link(scores, weights, rounds=500, tol=1e-7):
    """scores: {model: {bench: raw score}}, weights: {bench: weight}.
    Returns (links, ability): links[b] = (offset, scale) so that ability = (raw - offset) / scale."""
    takers = {b: [m for m in scores if b in scores[m]] for b in weights}
    takers = {b: ms for b, ms in takers.items() if len(ms) >= 5}
    raw = {b: _mean_sd([scores[m][b] for m in ms]) for b, ms in takers.items()}
    takers = {b: ms for b, ms in takers.items() if raw[b][1] > 0}
    models = [m for m in scores if any(b in scores[m] for b in takers)]
    ability = {m: 0.0 for m in models}
    links = {}
    for i in range(rounds):
        for b, ms in takers.items():
            mu, sd = _mean_sd([ability[m] for m in ms])
            if i == 0:
                mu, sd = 0.0, 1.0
            # a very uniform group of takers would make the scale explode; keep some spread
            scale = raw[b][1] / max(sd, 0.25)
            links[b] = (raw[b][0] - mu * scale, scale)
        new = {}
        for m in models:
            bs = [b for b in scores[m] if b in takers]
            new[m] = sum(weights[b] * place(links[b], scores[m][b]) for b in bs) / sum(weights[b] for b in bs)
        mu, sd = _mean_sd(list(new.values()))
        new = {m: (v - mu) / sd for m, v in new.items()}
        moved = max(abs(new[m] - ability[m]) for m in models)
        ability = new
        if moved < tol:
            break
    return links, ability


def place(lk, raw):
    return (raw - lk[0]) / lk[1]


def to_100(x):
    """50 is a typical model in the set; 20 points is one standard deviation."""
    return max(0.0, min(100.0, 50 + 20 * x))


def per_task(costs, rounds=400):
    """costs: {model: {bench: dollars per task}}. Returns {model: dollars for a typical task}.
    Fits log(cost) = model + benchmark, so a model that only ran the big, expensive tasks doesn't look
    expensive. A typical task is the geometric middle of the benchmarks."""
    logs = {m: {b: math.log(c) for b, c in cs.items() if c and c > 0} for m, cs in costs.items()}
    logs = {m: cs for m, cs in logs.items() if cs}
    size = {b: 0.0 for cs in logs.values() for b in cs}
    model = {}
    for _ in range(rounds):
        model = {m: sum(v - size[b] for b, v in cs.items()) / len(cs) for m, cs in logs.items()}
        for b in size:
            gaps = [cs[b] - model[m] for m, cs in logs.items() if b in cs]
            size[b] = sum(gaps) / len(gaps)
        mid = sum(size.values()) / len(size)
        size = {b: v - mid for b, v in size.items()}
    return {m: math.exp(sum(v - size[b] for b, v in cs.items()) / len(cs)) for m, cs in logs.items()}
