# grad

An AI model leaderboard: intelligence, cost per task and time per task, with the effort level behind every score.

## Run it

```sh
python3 pipeline/build.py            # fetch sources, score, write site/data (add --offline to reuse downloads)
python3 pipeline/pages.py            # write one HTML page per model, lab and benchmark
python3 -m http.server -d site 8000  # open http://localhost:8000
```

Tests: `python3 -m unittest discover -s tests` and `node --test tests/*.test.js`. Nothing to install.

## How it fits together

| Where | What |
| --- | --- |
| `pipeline/config.py` | Which benchmarks count, their trust scores, what's left out and why |
| `pipeline/equate.py` | Puts benchmarks of different difficulty on one scale |
| `pipeline/build.py` | Fetches, matches models across sources, reads effort levels, scores, logs what changed |
| `pipeline/pages.py` | Writes the HTML pages |
| `site/score.js` | Turns weights into a ranking, in the browser: the fixed Grad Intelligence Score, and a visitor’s own mix |
| `site/viz.js` | The bars, the scatterplots with effort lines, the topic lanes, the effort steps |
| `site/pages.js`, `site/ui.js` | One function per page; menu, search and shared state |

`.github/workflows/update.yml` runs all of it daily and publishes to GitHub Pages. If a source is down, the last good copy is used and the footer says so. If more than 20% of models vanish at once, nothing is published.

## Data

Benchmark results: Epoch AI, "Capabilities & benchmarking", CC BY 4.0. Prices, context windows and input types: OpenRouter. Parameter counts: Hugging Face. Lab marks: LobeHub Icons (MIT). Font: Gabarito (OFL).

Results that originate from Artificial Analysis, Vals AI or LMArena aren't used, even when another source passes them on. `build.py` checks every benchmark for them.
