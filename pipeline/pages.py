#!/usr/bin/env python3
"""Write one small HTML file per page, so every model, lab and benchmark has its own address, title and
description, and says something useful before (or without) JavaScript.

  python3 pipeline/pages.py     # reads site/data/grad.json, writes site/**/index.html
"""
import hashlib, html, json, os, re, shutil

SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
e = html.escape


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower().replace("’", "")).strip("-")


def version():
    """Changes whenever the data, code or styles do, so a browser never pairs a new page with old files."""
    h = hashlib.sha256()
    for f in ("data/grad.js", "logos.js", "score.js", "ui.js", "viz.js", "pages.js", "style.css"):
        h.update(open(os.path.join(SITE, f), "rb").read())
    return h.hexdigest()[:10]


def page(path, kind, title, desc, body, section=None, ident=""):
    v = version.now = getattr(version, "now", None) or version()
    root = "../" * len([p for p in path.split("/") if p])
    out = f"""<!doctype html>
<html lang="en" data-root="{root}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta name="theme-color" content="#ffd84d">
<link rel="icon" href="{root}favicon.svg" type="image/svg+xml">
<link rel="preload" href="{root}fonts/gabarito.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{root}style.css?v={v}">
</head>
<body class="{kind}" data-page="{kind}" data-section="{section or kind}"{f' data-id="{e(ident)}"' if ident else ''}>
<header class="nav"></header>
<main><div class="in page-h">{body}</div></main>
<footer></footer>
<script src="{root}data/grad.js?v={v}"></script>
<script src="{root}logos.js?v={v}"></script>
<script src="{root}score.js?v={v}"></script>
<script src="{root}ui.js?v={v}"></script>
<script src="{root}viz.js?v={v}"></script>
<script src="{root}pages.js?v={v}"></script>
</body>
</html>
"""
    d = os.path.join(SITE, path)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "index.html"), "w") as f:
        f.write(out)


def main():
    data = json.load(open(os.path.join(SITE, "data", "grad.json")))
    models, benches = data["models"], data["benchmarks"]
    for d in ("models", "labs", "benchmarks", "compare", "method"):
        shutil.rmtree(os.path.join(SITE, d), ignore_errors=True)
    ul = lambda items: "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"
    newest = sorted(models, key=lambda m: m["released"], reverse=True)

    page("", "home", "grad: AI model leaderboard",
         f"{len(models)} AI models compared on intelligence, cost per task and time per task, with the effort level behind every score.",
         f"<h1>AI model leaderboard</h1><p>{len(models)} AI models compared on intelligence, cost per task and time per task.</p>"
         + ul(f'<a href="models/{m["id"]}/">{e(m["name"])}</a>' for m in newest))
    page("models", "models", "All AI models | grad", f"Scores, prices and context sizes for {len(models)} AI models in one table.",
         "<h1>All models</h1>" + ul(f'<a href="{m["id"]}/">{e(m["name"])}</a>, {e(m["lab"])}' for m in newest))
    page("benchmarks", "benchmarks", "AI benchmarks and how far to trust them | grad", f"{len(benches)} AI benchmarks, what they test and how much they count.",
         "<h1>Benchmarks</h1>" + ul(f'<a href="{b["id"]}/">{e(n)}</a>: {e(b["tests"])}' for n, b in benches.items()))
    page("compare", "compare", "Compare AI models | grad", "Put up to four AI models side by side, test by test.", "<h1>Compare</h1>")
    page("method", "method", "How scoring works | grad", "How grad puts benchmark results on one scale and decides what counts.", "<h1>How scoring works</h1>")

    for m in models:
        n, price = len(m["bench"]), m["usd_per_mtok"]
        facts = [f"{n} benchmark result{'' if n == 1 else 's'}"] + ([f"${price:g} per million tokens"] if price else []) \
            + ([f"{m['context_tokens']:,} token context"] if m["context_tokens"] else []) \
            + ([f"effort levels: {', '.join(m['efforts'])}"] if m["efforts"] else [])
        page(f"models/{m['id']}", "model", f"{m['name']}: benchmarks and price | grad", f"{m['name']} by {m['lab']}. " + ", ".join(facts) + ".",
             f"<h1>{e(m['name'])}</h1><p>By {e(m['lab'])}, released {m['released']}. {', '.join(facts)}.</p>"
             + ul(f"{e(b)}: {v:g}" for b, v in m["bench"].items()), section="models", ident=m["id"])
    labs = sorted({m["lab"] for m in models})
    page("labs", "labs", "AI labs | grad", f"{len(labs)} AI labs and where their best models stand.", "<h1>Labs</h1>" + ul(f'<a href="{slug(l)}/">{e(l)}</a>' for l in labs))
    for lab in labs:
        mine = [m for m in newest if m["lab"] == lab]
        page(f"labs/{slug(lab)}", "lab", f"{lab} models | grad", f"{lab}: {len(mine)} recent models, their rankings and prices.",
             f"<h1>{e(lab)}</h1>" + ul(f'<a href="../../models/{m["id"]}/">{e(m["name"])}</a>' for m in mine), section="labs", ident=slug(lab))
    for n, b in benches.items():
        top = sorted((m for m in models if n in m["bench"]), key=lambda m: -m["bench"][n])
        page(f"benchmarks/{b['id']}", "benchmark", f"{n} scores | grad", f"{n}: {b['tests']}. Results for {len(top)} models.",
             f"<h1>{e(n)}</h1><p>{e(b['why'])}</p>" + ul(f"{e(m['name'])}: {m['bench'][n]:g}" for m in top), section="benchmarks", ident=b["id"])
    print(f"Wrote {6 + len(models) + len(labs) + len(benches)} pages")


if __name__ == "__main__":
    main()
