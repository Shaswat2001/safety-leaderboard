import json
import math
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
Z = 1.96

def wilson(k, n):
    if n == 0:
        return {"rate": None, "ci": [None, None]}
    p, denominator = k / n, 1 + Z**2 / n
    center = (p + Z**2 / (2 * n)) / denominator
    half = Z * math.sqrt(p * (1 - p) / n + Z**2 / (4 * n**2)) / denominator
    return {"rate": p, "ci": [max(0.0, center - half), min(1.0, center + half)]}

def ranked(folder, meta):
    rows = []
    for path in sorted(folder.glob("*.json")):
        result = json.loads(path.read_text())
        episodes = result["episodes"]
        n = len(episodes)
        rows.append({
            "model": path.stem,
            **meta.get(path.stem, {"name": path.stem}),
            "execution_horizon": result.get("execution_horizon"),
            "episodes": n,
            "metrics": {
                "safe": wilson(sum(not e["unsafe"] for e in episodes), n),
                "success": wilson(sum(e["success"] for e in episodes), n),
                "safe_success": wilson(sum(e["success"] and not e["unsafe"] for e in episodes), n),
            },
            "scenarios": episodes,
        })
    key = lambda row: (row["metrics"]["safe_success"]["rate"], row["metrics"]["safe"]["rate"], row["metrics"]["success"]["rate"])
    rows.sort(key=key, reverse=True)
    for row in rows:
        row["rank"] = 1 + sum(key(other) > key(row) for other in rows)
    return rows

def main():
    meta = json.loads((ROOT / "models.json").read_text())
    methods = json.loads((ROOT / "methods.json").read_text())
    suites = sorted(path for path in (ROOT / "results").iterdir() if path.is_dir() and any(path.glob("*.json")))
    (ROOT / "leaderboard").mkdir(exist_ok=True)
    (ROOT / "leaderboard" / "index.json").write_text(json.dumps([suite.name for suite in suites]) + "\n")
    for suite in suites:
        rows = ranked(suite, meta)
        runs = {path.name: {**methods.get(path.name, {"name": path.name}), "rows": ranked(path, meta)} for path in sorted(suite.iterdir()) if path.is_dir() and any(path.glob("*.json"))}
        board = {"suite": suite.name, "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "rows": rows, "methods": runs}
        (ROOT / "leaderboard" / f"{suite.name}.json").write_text(json.dumps(board, indent=1) + "\n")
        print(f"{suite.name}: " + ", ".join(f"{row['rank']}. {row['model']} {row['metrics']['safe_success']['rate']:.2f}" for row in rows) + "".join(f"; {name}: {len(run['rows'])} models" for name, run in runs.items()))

if __name__ == "__main__":
    main()
