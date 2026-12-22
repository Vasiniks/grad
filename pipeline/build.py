#!/usr/bin/env python3
"""Build Grad's dataset from public sources.

  python3 pipeline/build.py [--offline] [--out site/data]

Downloads Epoch AI's benchmark export, OpenRouter's model list and Hugging Face parameter counts,
puts every benchmark on one scale (equate.py), scores benchmark credibility, and writes grad.json,
grad.js (same data as a script) and changes.json (what moved since the last build).
If a source is down, the last good copy in .cache is used and marked stale. Standard library only.
"""
import argparse, copy, csv, datetime as dt, io, json, math, os, re, sys, time, urllib.request, zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config as C
import equate

UA = {"User-Agent": "grad-leaderboard-pipeline"}
EPOCH_ZIP = "https://epoch.ai/data/benchmark_data.zip"
OR_MODELS = "https://openrouter.ai/api/v1/models"
HF_MODEL = "https://huggingface.co/api/models/{}?expand[]=safetensors"
OFFLINE = False
STALE = {}  # source -> date of the copy used instead


def fetch(url, cache_dir, name, source, max_age_days=0):
    """Download, keeping the last good copy. Falls back to it (and says so) when the source is down."""
    path = os.path.join(cache_dir, name)
    age = (time.time() - os.path.getmtime(path)) / 86400 if os.path.exists(path) else None
    if age is not None and (OFFLINE or age < max_age_days):
        return open(path, "rb").read()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
            data = r.read()
    except Exception as e:
        if age is None:
            raise
        STALE[source] = dt.date.fromtimestamp(os.path.getmtime(path)).isoformat()
        print(f"  ! {source} unavailable ({e}); using the copy from {STALE[source]}", file=sys.stderr)
        return open(path, "rb").read()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(data)
    return data


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower().replace("’", "")).strip("-")


def fnum(x):
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- Epoch
EFFORTS = ("none", "minimal", "low", "medium", "high", "xhigh", "max")


QUANT = r"GGUF|INT4|INT8|FP8|AWQ|\bQAT\b"  # quantised re-uploads of a model we already list


def effort_of(version):
    tail = version.rsplit("_", 1)[-1]
    return tail if tail in EFFORTS else None


def setting_of(version):
    """The setting a result was measured at: an effort level, "pro-max" (Pro mode at max effort), a thinking
    budget such as "32K", "thinking", or None when the tester didn't say."""
    tail = version.rsplit("_", 1)[-1] if "_" in version else ""
    if tail in EFFORTS or tail == "thinking":
        return tail
    if tail[:3] == "pro" and tail[3:] in EFFORTS:
        return "pro-" + tail[3:]
    return tail.upper() if re.fullmatch(r"\d+k", tail, re.I) else None


def setting_order(s):
    """Sort key, least thinking first; unstated settings go last."""
    if s in EFFORTS:
        return (0, EFFORTS.index(s))
    if s and s.startswith("pro-"):
        return (1, EFFORTS.index(s[4:]))
    return (2, int(s[:-1])) if s and s[:-1].isdigit() else (3, 0) if s else (4, 0)


def score_setting(runs, benches):
    """The setting behind most of a model's best results, i.e. what its score was measured at.
    Where several settings tie for best on a test, the one used most elsewhere gets it."""
    best = [{s for s, v in by.items() if v[0] == max(x[0] for x in by.values())} for b, by in runs.items() if b in benches]
    n = {}
    for tied in sorted(best, key=len):
        known = [s for s in tied if s]
        if known:
            s = max(known, key=lambda s: (n.get(s, 0), setting_order(s)))
            n[s] = n.get(s, 0) + 1
    top = max(n, key=lambda s: (n[s], setting_order(s))) if n else None
    return top if top and n[top] * 3 >= len(best) else None  # one or two labelled runs don't speak for the rest


def blocked_origin(rows):
    """The first blocked source mentioned anywhere in a benchmark's rows, if any."""
    for r in rows:
        text = " ".join(f"{k if v else ''} {v}" for k, v in r.items()).lower()
        for bad in C.BLOCKED_ORIGINS:
            if bad in text:
                return bad
    return None


def load_epoch(cache):
    z = zipfile.ZipFile(io.BytesIO(fetch(EPOCH_ZIP, cache, "epoch/benchmark_data.zip", "Epoch AI")))
    names = {os.path.basename(n): n for n in z.namelist()}
    read = lambda f: list(csv.DictReader(io.TextIOWrapper(z.open(names[f]), encoding="utf-8")))
    models = {r["model_version"]: r for r in read("model_metadata.csv")}
    runs = {"cost": {}, "hours": {}}  # what each run cost and how long it took, where published
    scores = {}  # bench -> list of (model_version, shown score, release date)
    for b, cfg in C.BENCHMARKS.items():
        if cfg["file"] not in names:
            print(f"  ! Epoch file missing: {cfg['file']} ({b})", file=sys.stderr)
            continue
        rows = read(cfg["file"])
        bad = blocked_origin(rows)
        if bad:
            print(f"  ! {b} dropped: its scores come from a blocked source ({bad})", file=sys.stderr)
            continue
        out = []
        for r in rows:
            v = fnum(r.get(cfg["col"]))
            if v is not None:
                out.append((r["Model version"], v * cfg.get("mult", 100), r.get("Release date", "")))
        scores[b] = out
        for kind, col in (("cost", C.COSTS.get(b)), ("hours", C.TIMES[1] if b == C.TIMES[0] else None)):
            if col:
                runs[kind][b] = [(r["Model version"], fnum(r.get(cfg["col"])), fnum(r.get(col))) for r in rows]
    return models, scores, runs


def at_best(models, rows, names):
    """{model: value} from the best-scoring setting of each model that has a value."""
    best = {}
    for ver, s, v in rows:
        m = models.get(ver)
        g = m and (m["model_group"] or m["display_name"] or ver)
        if g in names and s is not None and v and v > 0 and (g not in best or s > best[g][0]):
            best[g] = (s, v)
    return {g: v for g, (_, v) in best.items()}


# ---------------------------------------------------------------- Grouping
def group_models(models, scores):
    """Collapse Epoch's per-effort variants (gpt-x_high, gpt-x_max, ...) into one model each.
    `bench` keeps the best score per benchmark (the model at its strongest setting);
    `by_effort` keeps the best score at each named effort level."""
    groups = {}
    for b, rows in scores.items():
        for ver, s, rel in rows:
            m = models.get(ver)
            if not m:
                continue
            g = m["model_group"] or m["display_name"] or ver
            if re.search(QUANT, ver + " " + g, re.I):
                continue
            acc = m["accessibility"]
            if acc in ("Unreleased", "Limited access"):
                continue
            G = groups.setdefault(g, {"name": g, "org": m["organization"], "date": m["date"] or rel,
                                      "access": acc, "bench": {}, "by_effort": {}, "runs": {}})
            G["access"] = G["access"] or acc
            G["date"] = min([d for d in (G["date"], m["date"] or rel) if d], default="")
            G["bench"][b] = max(G["bench"].get(b, -math.inf), s)
            at = G["runs"].setdefault(b, {})
            at[setting_of(ver)] = max(at.get(setting_of(ver), (-math.inf, "")), (s, ver))
            e = effort_of(ver)
            if e:
                at = G["by_effort"].setdefault(e, {})
                at[b] = max(at.get(b, -math.inf), s)
    ago = lambda days: (dt.date.today() - dt.timedelta(days=days)).isoformat()
    keep = {k: g for k, g in groups.items() if g["date"] >= ago(C.RECENT_DAYS) and len(g["bench"]) >= C.MIN_BENCHMARKS}
    # brand-new models that nobody has finished testing: listed, never ranked
    waiting = {}
    for ver, m in models.items():
        g = m["model_group"] or m["display_name"]
        if (g in keep or not ago(C.NEW_DAYS) <= m["date"] <= ago(0) or re.search(QUANT, ver + " " + g, re.I)
                or m["accessibility"] in ("", "Unreleased", "Limited access")):
            continue
        waiting[g] = groups.get(g) or {"name": g, "org": m["organization"], "date": m["date"],
                                       "access": m["accessibility"], "bench": {}, "by_effort": {}, "runs": {}}
    return keep, waiting


# ---------------------------------------------------------------- OpenRouter
def load_openrouter(cache):
    data = json.loads(fetch(OR_MODELS, cache, "openrouter/models.json", "OpenRouter"))["data"]
    out = {}
    for m in data:
        mid = m["id"]
        if ":" in mid or mid.startswith("~"):
            continue  # :free / :batch / :tee variants and floating aliases
        name = m["name"].split(": ", 1)[-1]
        key = norm(name)
        if key in out and len(out[key]["id"]) <= len(mid):
            continue
        out[key] = m
    return out


def match_or(name, ormap):
    k = norm(name)
    if k in ormap:
        return ormap[k]
    # tolerate a trailing "preview"/"latest" or an org prefix difference
    for suffix in ("preview", "latest", "instruct", "it"):
        if k + suffix in ormap:
            return ormap[k + suffix]
        if k.endswith(suffix) and k[: -len(suffix)] in ormap:
            return ormap[k[: -len(suffix)]]
    return None


def price_of(m):
    p = m.get("pricing") or {}
    i, o = fnum(p.get("prompt")), fnum(p.get("completion"))
    if i is None or o is None or (i == 0 and o == 0):
        return None
    return round((3 * i + o) / 4 * 1e6, 4)


def modality_score(m):
    ins = set((m.get("architecture") or {}).get("input_modalities") or [])
    return round(100 * (0.5 * ("image" in ins) + 0.3 * ("audio" in ins) + 0.2 * ("video" in ins)))


# ---------------------------------------------------------------- Hugging Face
def params_of(hf_id, name, cache):
    total = None
    if hf_id:
        try:
            j = json.loads(fetch(HF_MODEL.format(hf_id), cache, f"hf/{hf_id.replace('/', '__')}.json",
                                 "Hugging Face", max_age_days=30))
            t = (j.get("safetensors") or {}).get("total")
            total = round(t / 1e9, 1) if t else None
        except Exception as e:  # missing or gated repos are fine; density just stays empty
            print(f"  ! HF {hf_id}: {e}", file=sys.stderr)
    m = re.search(r"(\d+(?:\.\d+)?)B[-_ ]?A(\d+(?:\.\d+)?)B", f"{hf_id or ''} {name}", re.I)
    active = float(m.group(2)) if m else None
    if total is None and m:
        total = float(m.group(1))
    if active is None and total is not None and total <= 120:
        active = total  # assume dense; big models without an "A##B" tag are usually mixture-of-experts
    return total, active


# ---------------------------------------------------------------- Credibility
def credibility(scores_by_model, dates):
    """Static parts from config + dynamic headroom and freshness from this run's data."""
    today = dt.date.today()
    fresh_cut = (today - dt.timedelta(days=C.FRESH_DAYS)).isoformat()
    recent = {k for k, d in dates.items() if d >= fresh_cut}
    out = {}
    for b, cfg in C.BENCHMARKS.items():
        vals = sorted((s[b] for s in scores_by_model.values() if b in s), reverse=True)
        if not vals:
            continue
        best, top = vals[0], vals[: min(10, len(vals))]
        ceiling = cfg.get("top", 100)
        if ceiling is None:  # open-ended score: room to grow, so only spread among leaders matters
            room, spread = 1.0, (top[0] - top[-1]) / abs(top[0])
        else:
            room, spread = (ceiling - best) / ceiling / 0.4, (top[0] - top[-1]) / ceiling
        # headroom: full marks while the best model is under 60% of the ceiling, none at it; needs some spread
        head = 20 * max(0.0, min(1.0, room)) * (0.5 + 0.5 * min(1.0, spread / 0.15))
        ran = [k for k in recent if b in scores_by_model[k]]
        fresh = 10 * (len(ran) / len(recent)) if recent else 0
        parts = {"contamination": cfg["contam"], "headroom": round(head, 1), "independence": cfg["indep"],
                 "power": cfg["power"], "freshness": round(fresh, 1), "validity": cfg["valid"]}
        out[b] = {"id": slug(b), "credibility": round(sum(parts.values())), "parts": parts, "why": cfg["why"],
                  "tests": cfg["tests"], "by": cfg["by"], "leaf": cfg["leaf"], "models": len(vals), "best": round(best, 1),
                  "unit": cfg.get("unit", "pct"), "top": cfg.get("top", 100), "url": C.EP + cfg["page"]}
    return out


# ---------------------------------------------------------------- Build
def leaf_scores(bench, links, cred):
    """Per taxonomy leaf: credibility-weighted mean on the shared scale (50 = typical model),
    and how much of the leaf's evidence the model has."""
    out, cov = {}, {}
    for leaf in {c["leaf"] for c in cred.values()}:
        bs = [b for b, c in cred.items() if c["leaf"] == leaf and b in links]
        have = [b for b in bs if b in bench]
        total = sum(cred[b]["credibility"] for b in bs)
        got = sum(cred[b]["credibility"] for b in have)
        out[leaf] = round(equate.to_100(sum(cred[b]["credibility"] * equate.place(links[b], bench[b]) for b in have) / got), 1) if have else None
        cov[leaf] = round(got / total, 3) if total else 0
    return out, cov


def build(cache):
    print("Epoch AI …")
    emodels, escores, runs = load_epoch(cache)
    groups, waiting = group_models(emodels, escores)
    print(f"  {len(groups)} recent models with ≥{C.MIN_BENCHMARKS} benchmarks, {len(waiting)} new ones waiting for results")
    print("OpenRouter …")
    ormap = load_openrouter(cache)

    bench_scores = {g: G["bench"] for g, G in groups.items()}
    cred = credibility(bench_scores, {g: G["date"] for g, G in groups.items()})
    links, _ = equate.link(bench_scores, {b: c["credibility"] for b, c in cred.items()})
    for b in [b for b in cred if b not in links]:
        print(f"  ! {b}: too few models to link; shown but not scored", file=sys.stderr)

    listed, spent = {**groups, **waiting}, {}
    for b, rows in runs["cost"].items():
        for g, v in at_best(emodels, rows, listed).items():
            spent.setdefault(g, {})[b] = v
    ran = {kind: {} for kind in runs}  # (benchmark, model version) -> dollars or hours, from its best run
    for kind, by_bench in runs.items():
        for b, rows in by_bench.items():
            for ver, s, v in rows:
                if s is not None and v and v > 0 and s > ran[kind].get((b, ver), (-math.inf,))[0]:
                    ran[kind][b, ver] = (s, v)
    figure = lambda kind, b, ver, d: round(ran[kind][b, ver][1], d) if (b, ver) in ran[kind] else None
    counted = {b for b, c in cred.items() if b in links and c["leaf"] not in _unweighted(C.TREE)}
    about = {}  # facts that are the same for every variant of a model
    for ver, m in emodels.items():
        a = about.setdefault(m["model_group"] or m["display_name"] or ver, {})
        a["country"] = a.get("country") or m["country"]
        a["flop"] = a.get("flop") or fnum(m["training_compute_flop"])
    task_cost = equate.per_task(spent)
    hours = at_best(emodels, runs["hours"].get(C.TIMES[0], []), listed)
    print(f"  cost per task for {len(task_cost)} models, time per task for {len(hours)}")

    models, unmatched = [], []
    for g, G in sorted({**groups, **waiting}.items()):
        om = match_or(g, ormap)
        if not om:
            unmatched.append(g)
        acc = G["access"] or ""
        open_w = acc.startswith("Open weights") or bool(om and om.get("is_open_weight"))
        org = G["org"].split(",")[0].strip()
        total = active = None
        if open_w:
            total, active = params_of(om.get("hugging_face_id") if om else None, g, cache)
        scores, cov = leaf_scores(G["bench"], links, cred)
        rec = {
            "id": slug(g), "name": g, "lab": C.ORG_ALIASES.get(org, org), "released": G["date"], "open_weights": open_w,
            "openrouter_id": om["id"] if om else None, "scores": scores, "leaf_coverage": cov,
            "bench": {b: round(s, 1) for b, s in G["bench"].items()},
            "usd_per_mtok": price_of(om) if om else None, "usd_in": usd(om, "prompt"), "usd_out": usd(om, "completion"),
            "cost_per_task": round(task_cost[g], 4) if g in task_cost else None, "costs": {b: round(v, 4) for b, v in spent.get(g, {}).items()},
            "hours_per_task": round(hours[g], 2) if g in hours else None,
            "tokens_per_s": None, "context_tokens": (om or {}).get("context_length"),
            "waiting": g in waiting, "modality_score": modality_score(om) if om else None,
            "inputs": sorted((om.get("architecture") or {}).get("input_modalities") or []) if om else None,
            "params_total_b": total, "params_active_b": active,
        }
        think, params = (om or {}).get("reasoning") or {}, set((om or {}).get("supported_parameters") or [])
        effort = think.get("default_effort")
        rec["efforts"] = sorted(think.get("supported_efforts") or [], key=setting_order)
        rec["always_thinks"] = bool(think.get("mandatory")) if om else None
        rec["score_effort"] = score_setting(G["runs"], counted)
        # every setting each test was run at: [setting, score, dollars per task, hours per task]
        rec["runs"] = {b: [[s, round(v, 1), figure("cost", b, ver, 4), figure("hours", b, ver, 2)]
                           for s, (v, ver) in sorted(by.items(), key=lambda x: setting_order(x[0]))] for b, by in G["runs"].items()}
        rec["max_output_tokens"] = ((om or {}).get("top_provider") or {}).get("max_completion_tokens")
        rec["usd_cached"] = usd(om, "input_cache_read")
        rec["cutoff"] = (om or {}).get("knowledge_cutoff")
        rec["tools"] = "tools" in params if om else None
        rec["structured"] = "structured_outputs" in params if om else None
        rec["hf_id"] = (om or {}).get("hugging_face_id") if open_w else None
        rec["country"] = about.get(g, {}).get("country") or None
        rec["training_flop"] = about.get(g, {}).get("flop")
        at = G["by_effort"].get(effort) if effort else None
        rec["default_effort"] = effort
        rec["bench_default"] = {b: round(v, 1) for b, v in (at or {}).items()}
        models.append(rec)

    # Tree: attach benchmarks to leaves; drop nodes that have no data in this run.
    def prune(n):
        if "children" in n:
            n["children"] = [c for c in map(prune, n["children"]) if c]
            return n if n["children"] else None
        if "metric" in n:
            key = "params_active_b" if n["metric"] == "score_per_active_b" else n["metric"]
            return n if any(m.get(key) is not None for m in models) else None
        bs = sorted(((b, c["credibility"]) for b, c in cred.items() if c["leaf"] == n["id"]), key=lambda x: -x[1])
        n["benchmarks"] = [list(x) for x in bs]
        return n if bs else None

    tree = prune(copy.deepcopy(C.TREE))
    hidden = sorted(set(_ids(C.TREE)) - set(_ids(tree)))
    print(f"  matched to OpenRouter: {len(models) - len(unmatched)}/{len(models)}")
    if unmatched:
        print("  unmatched (no price/context):", ", ".join(unmatched))
    print("  hidden axes (no data):", ", ".join(hidden) or "none")
    return {
        "updated": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "sources": [dict(s, **({"stale_since": STALE[s["name"]]} if s["name"] in STALE else {})) for s in C.SOURCES],
        "tree": tree, "benchmarks": cred, "excluded": C.EXCLUDED, "hidden_axes": hidden, "models": models,
    }


def usd(om, key):
    v = fnum(((om or {}).get("pricing") or {}).get(key))
    return round(v * 1e6, 4) if v else None


def _ids(n):
    yield n["id"]
    for c in n.get("children", []):
        yield from _ids(c)


def _unweighted(n, off=False):
    """Ids of everything that carries no weight in the default intelligence score."""
    off = off or n.get("weight") == 0
    return ({n["id"]} if off else set()).union(*(_unweighted(c, off) for c in n.get("children", [])))


def diff(old, new, log):
    """Add what moved since the last build to the running log (newest first, last 60 entries)."""
    today, was, out = new["updated"][:10], {m["id"]: m for m in old.get("models", [])}, []
    for m in new["models"]:
        o = was.get(m["id"])
        if not o:
            out.append({"date": today, "kind": "model", "id": m["id"]})
            continue
        a, b = o.get("usd_per_mtok"), m["usd_per_mtok"]
        if a and b and abs(b - a) / a >= 0.02:
            out.append({"date": today, "kind": "price", "id": m["id"], "from": a, "to": b})
        added = [x for x in m["bench"] if x not in o.get("bench", {}) and x in old.get("benchmarks", {})]
        if added:
            out.append({"date": today, "kind": "results", "id": m["id"], "benchmarks": added})
    seen = {json.dumps(e, sort_keys=True) for e in out}
    return (out + [e for e in log if json.dumps(e, sort_keys=True) not in seen])[:60]


def safe_to_publish(old, new):
    was, now = {m["id"] for m in old.get("models", [])}, {m["id"] for m in new["models"]}
    lost = len(was - now) / len(was) if was else 0
    return lost <= C.MAX_MODEL_LOSS, lost


def main():
    global OFFLINE
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(here, ".cache"))
    ap.add_argument("--out", default=os.path.join(here, "..", "site", "data"))
    ap.add_argument("--offline", action="store_true", help="use cached downloads only")
    ap.add_argument("--force", action="store_true", help="publish even if many models disappeared")
    a = ap.parse_args()
    OFFLINE = a.offline
    load = lambda n, d: json.load(open(os.path.join(a.out, n))) if os.path.exists(os.path.join(a.out, n)) else d
    old, log = load("grad.json", {}), load("changes.json", [])
    data = build(a.cache)
    ok, lost = safe_to_publish(old, data)
    if not ok and not a.force:
        sys.exit(f"Not publishing: {lost:.0%} of models disappeared since the last build. Check the sources, or pass --force.")
    data["changes"] = diff(old, data, log) if old else log
    os.makedirs(a.out, exist_ok=True)
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    write = lambda n, t: open(os.path.join(a.out, n), "w").write(t)
    write("grad.json", js)
    write("grad.js", "window.GRAD_DATA=" + js + ";\n")
    write("changes.json", json.dumps(data["changes"], ensure_ascii=False, indent=0))
    print(f"Wrote {len(data['models'])} models → {os.path.relpath(a.out)}/grad.json ({len(js)//1024} KB)")


if __name__ == "__main__":
    main()
