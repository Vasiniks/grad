"""Grad pipeline configuration: taxonomy, benchmark mapping, and the static half of credibility.

Credibility (0-100) = static parts set here (contamination resistance /25, independence /15,
statistical power /15, validity /15) + dynamic parts computed from the data each run
(headroom /20, freshness /10).
"""
EP = "https://epoch.ai/benchmarks/"

# Benchmarks we use from the Epoch AI Benchmarking Hub (CC BY 4.0).
# file/col: where the score is; leaf: taxonomy leaf; mult: raw -> shown value; unit: how to show it;
# top: best possible shown value (None = open-ended). by: who runs the test.
BENCHMARKS = {
    # --- Coding
    "FrontierSWE": dict(file="frontierswe_external.csv", col="Score", leaf="software_eng", page="frontierswe",
        by="FrontierSWE", contam=22, indep=15, power=8, valid=13, tests="Very long software projects",
        why="34 real technical projects, up to 20 hours each, five attempts per model. New in September 2026 and hard to game, but only 34 tasks."),
    "FrontierCode": dict(file="frontiercode_external.csv", col="Main score", leaf="software_eng", page="frontiercode",
        by="Cognition", contam=17, indep=11, power=11, valid=14, tests="Fixes good enough to merge",
        why="Real open-source issues, judged on whether a maintainer would merge the fix. Cognition runs it and also sells a coding agent."),
    "DeepSWE": dict(file="deepswe_external.csv", col="Pass@1", leaf="software_eng", page="deepswe",
        by="Datacurve", contam=21, indep=13, power=12, valid=13, tests="Original engineering tasks",
        why="113 tasks written from scratch and never published upstream, each run four times and checked by a program."),
    "MirrorCode": dict(file="mirrorcode.csv", col="Best score (across scorers)", leaf="software_eng", page="mirrorcode",
        by="Epoch AI", contam=17, indep=15, power=7, valid=12, tests="Rebuilding whole programs",
        why="Rebuild a program without seeing its source; output must match exactly. Run by Epoch AI, on 15 programs."),
    "GSO": dict(file="gso_external.csv", col="Score OPT@1", leaf="software_eng", page="gso",
        by="GSO", contam=15, indep=15, power=9, valid=12, tests="Making real code faster",
        why="Speed up real packages, measured against what a human achieved. The original fixes are public, so some leak risk."),
    "ALE-Bench": dict(file="ale_bench_external.csv", col="Performance", leaf="algorithms", page="ale-bench", mult=1, unit="rating", top=None,
        by="Sakana AI", contam=13, indep=14, power=9, valid=12, tests="Hard optimisation contests",
        why="40 past AtCoder contests on routing, scheduling and planning. The score is a contest rating, so it has no ceiling. Past problems are public."),
    "WeirdML": dict(file="weirdml_external.csv", col="Accuracy", leaf="ml_eng", page="weirdml",
        by="Håvard Tveit Ihle", contam=18, indep=15, power=8, valid=12, tests="Unusual machine-learning tasks",
        why="Train a model on unfamiliar data by writing code. Designed to be novel, but there are few tasks."),
    "WeirdML v3": dict(file="weirdml_v3_external.csv", col="Max performance", leaf="ml_eng", page="weirdml-v3",
        by="Håvard Tveit Ihle", contam=20, indep=14, power=6, valid=13, tests="Open-ended machine learning",
        why="The September 2026 agent version: 11 hand-made tasks with vague goals and little feedback."),
    # --- Math
    "OTIS Mock AIME": dict(file="otis_mock_aime_2024_2025.csv", col="Best score (across scorers)", leaf="competition", page="otis-mock-aime-2024-2025",
        by="Epoch AI", contam=10, indep=15, power=4, valid=12, tests="Competition maths",
        why="45 competition problems with public answers. Top models now get nearly all of them right, so it separates them poorly."),
    "FrontierMath 1–3": dict(file="frontiermath_tiers_1_3_v2.csv", col="Best score (across scorers)", leaf="research_math", page="frontiermath-tiers-1-3",
        by="Epoch AI", contam=24, indep=14, power=12, valid=14, tests="Undergraduate to research maths",
        why="Hundreds of unpublished problems by mathematicians, run by Epoch AI. Reissued in June 2026 after errors were found."),
    "FrontierMath 4": dict(file="frontiermath_tier_4_v2.csv", col="Best score (across scorers)", leaf="research_math", page="frontiermath-tier-4",
        by="Epoch AI", contam=24, indep=14, power=6, valid=14, tests="The hardest research maths",
        why="Problems that can take a specialist days. Unpublished, but there are only a few dozen."),
    # --- Science
    "GPQA Diamond": dict(file="gpqa_diamond.csv", col="Best score (across scorers)", leaf="sciences", page="gpqa-diamond",
        by="Epoch AI", contam=11, indep=15, power=9, valid=13, tests="PhD-level science questions",
        why="198 multiple-choice questions in biology, physics and chemistry. Public for years and close to its ceiling."),
    "Humanity’s Last Exam": dict(file="hle_external.csv", col="Accuracy", leaf="sciences", page="hle",
        by="CAIS and Scale AI", contam=17, indep=13, power=15, valid=9, tests="Expert questions in 100 subjects",
        why="2,500 expert questions across 100 subjects. Epoch AI marks it as flawed because of errors in the answer key."),
    # --- Reasoning
    "ARC-AGI-2": dict(file="arc_agi_2_external.csv", col="Score", leaf="reasoning", page="arc-agi-2",
        by="ARC Prize", contam=23, indep=15, power=11, valid=14, tests="Working out a new rule",
        why="Infer a rule from a few grids and apply it to a new one. Recall doesn’t help."),
    "SimpleBench": dict(file="simplebench_external.csv", col="Score (AVG@5)", leaf="reasoning", page="simplebench",
        by="SimpleBench", contam=18, indep=13, power=6, valid=11, tests="Common-sense trick questions",
        why="Everyday questions about space, time and people. Easy for humans, who average 84%. A small set."),
    "Mystery Game Puzzles": dict(file="mystery_game_puzzles.csv", col="Best score (across scorers)", leaf="reasoning", page="mystery-game-puzzles",
        by="Epoch AI", contam=23, indep=15, power=8, valid=10, tests="Best move in a secret game",
        why="100 generated positions from a game Epoch AI won’t name, so nobody can train for it. One narrow skill."),
    "LMCA": dict(file="lmca_external.csv", col="Score", leaf="reasoning", page="lmca", mult=1, unit="corr", top=85,
        by="Redwood Research", contam=22, indep=14, power=12, valid=10, tests="Judging arguments",
        why="Rate how good an argument is, compared with expert ratings. The data is private. Experts disagree, so 85 is the realistic ceiling."),
    # --- Vision
    "Furniture Assembly": dict(file="furniture_assembly.csv", col="Best score (across scorers)", leaf="vision", page="furniture-assembly",
        by="Epoch AI", contam=20, indep=15, power=6, valid=12, tests="Spotting assembly mistakes",
        why="Compare a photo of IKEA furniture with its manual and find the wrong step. Run by Epoch AI. A small set."),
    "Blueprint-Bench 2": dict(file="blueprint_bench_2_external.csv", col="Score", leaf="vision", page="blueprint-bench-2",
        by="Andon Labs", contam=20, indep=14, power=9, valid=11, tests="Photos to floor plans",
        why="Draw a flat’s floor plan from about 20 photos, for 50 flats. Tests spatial sense more than general vision."),
    # --- Factuality
    "SimpleQA Verified": dict(file="simpleqa_verified.csv", col="Best score (across scorers)", leaf="factuality", page="simpleqa-verified",
        by="Epoch AI", contam=14, indep=15, power=14, valid=13, tests="Short factual questions",
        why="1,000 questions with checked answers, run by Epoch AI. Measures what a model knows without looking it up."),
    # --- Agents
    "APEX-Agents": dict(file="apex_agents_external.csv", col="Pass@1 score", leaf="agents", page="apex-agents",
        by="Mercor", contam=19, indep=13, power=14, valid=13, tests="Banking, consulting and legal work",
        why="480 long professional tasks, each set in a simulated workplace full of files."),
    "OSWorld 2.0": dict(file="osworld_2_external.csv", col="Binary accuracy", leaf="agents", page="osworld-2",
        by="XLANG Lab", contam=19, indep=14, power=10, valid=14, tests="Using a computer",
        why="108 desktop and web tasks that take a skilled person about 1.6 hours each. Few models tested so far."),
    "Remote Labor Index": dict(file="rli_external.csv", col="Score", leaf="agents", page="rli",
        by="CAIS and Scale AI", contam=22, indep=13, power=11, valid=14, tests="Real freelance projects",
        why="240 paid freelance projects, from design to data analysis, finished end to end. Few models tested so far."),
    "Vending-Bench 2": dict(file="vending_bench_2_external.csv", col="Score", leaf="agents", page="vending-bench-2", mult=1, unit="usd", top=None,
        by="Andon Labs", contam=18, indep=14, power=7, valid=10, tests="Running a small business",
        why="Run a simulated vending machine for a year; the score is money in the bank. Averaged over five runs, and luck still matters."),
}

# What each run cost, in dollars, for the benchmarks above that publish it. Tasks differ hugely in size (cents on
# ALE-Bench, over $100 on FrontierSWE), so equate.per_task() adjusts for that before averaging.
COSTS = {"ALE-Bench": "Cost", "ARC-AGI-2": "Cost per task", "DeepSWE": "Mean cost (USD)", "WeirdML": "Cost per run",
         "WeirdML v3": "Cost per run", "FrontierSWE": "Average cost (USD)"}
# Measured run time. Only one open source publishes it, so it isn't adjusted or filled in.
TIMES = ("FrontierSWE", "Average duration (hours)")

# Benchmarks in the same export that we leave out, and why. Shown on the method page.
EXCLUDED = {
    "SciCode": "Every score comes from Artificial Analysis, whose terms don’t allow republishing.",
    "CritPt": "The leaderboard is run by Artificial Analysis, whose terms don’t allow republishing.",
    "ProofBench": "Every score comes from Vals AI. Left out until its terms are checked.",
    "WebDev Arena": "Scores come from LMArena. Left out until its terms are checked.",
}
# Any benchmark whose rows mention one of these is dropped automatically, even if it is listed above.
BLOCKED_ORIGINS = ("artificialanalysis", "artificial analysis", "aa model slug", "vals.ai", "lmarena")

# Taxonomy. Leaves gather benchmarks by `leaf` above. Metric leaves read a model field.
# `weight` (0-1, else 0.5) is the default. Intelligence follows the published shape of the Artificial Analysis
# Intelligence Index v5.1 (checked 2026-12-21): four equal quarters of coding, knowledge work, science and general.
# We use only that split, never their data. Our nearest open tests fill each quarter:
#   coding 25 | agents 25 | science 15 + maths 10 | facts 15 + reasoning 10 | vision 0 (they have no vision category)
# Nodes with no data in a run are dropped automatically (hidden until a source exists).
TREE = {"id": "root", "children": [
    {"id": "intelligence", "label": "Intelligence", "children": [
        {"id": "coding", "label": "Coding", "weight": 1, "children": [
            {"id": "software_eng", "label": "Software"},
            {"id": "algorithms", "label": "Algorithms"},
            {"id": "ml_eng", "label": "Machine learning"},
        ]},
        {"id": "math", "label": "Maths", "weight": 0.4, "children": [
            {"id": "competition", "label": "Competition"},
            {"id": "research_math", "label": "Research"},
        ]},
        {"id": "sciences", "label": "Science", "weight": 0.6},
        {"id": "reasoning", "label": "Reasoning", "weight": 0.4},
        {"id": "vision", "label": "Vision", "weight": 0},
        {"id": "factuality", "label": "Facts", "weight": 0.6},
        {"id": "agents", "label": "Agents", "weight": 1},
    ]},
    {"id": "multimodal", "label": "Inputs", "metric": "modality_score", "raw": True,
     "about": "What the model can take in besides text: images, audio, video. It doesn’t say how well."},
    {"id": "cost", "label": "Price", "metric": "usd_per_mtok", "lower_is_better": True,
     "about": "Dollars per million tokens, three parts input to one part output. Cheaper scores higher."},
    {"id": "speed", "label": "Speed", "metric": "tokens_per_s", "about": "Output tokens per second."},
    {"id": "context", "label": "Context", "metric": "context_tokens",
     "about": "How much text the model can take in at once."},
    {"id": "density", "label": "Density", "metric": "score_per_active_b", "applies_to": "open",
     "about": "Intelligence for its size. Only for open-weight models: closed models don’t publish theirs."},
]}

# Inclusion rules
RECENT_DAYS = 548          # ~18 months
MIN_BENCHMARKS = 4         # need at least this many of our benchmarks to be listed
NEW_DAYS = 90              # newer than this and still short of results: listed as waiting
FRESH_DAYS = 183           # "freshness" = share of models from the last 6 months that were run
MAX_MODEL_LOSS = 0.2       # refuse to publish if more than this share of models vanishes at once

ORG_ALIASES = {
    "Google DeepMind": "Google", "Meta AI": "Meta", "Z.ai (Zhipu AI)": "Z.ai", "Xiaomi Corp": "Xiaomi",
    "Mistral AI": "Mistral", "Moonshot": "Moonshot AI", "Thinking Machines Lab": "Thinking Machines",
}

SOURCES = [
    {"name": "Epoch AI", "url": "https://epoch.ai/benchmarks", "what": "Benchmark results and release dates",
     "credit": "Epoch AI, ‘Capabilities & benchmarking’, CC BY 4.0"},
    {"name": "OpenRouter", "url": "https://openrouter.ai/models", "what": "Prices, context windows, input types and default effort",
     "credit": "OpenRouter public models API"},
    {"name": "Hugging Face", "url": "https://huggingface.co", "what": "Sizes of open-weight models",
     "credit": "Hugging Face Hub"},
]
