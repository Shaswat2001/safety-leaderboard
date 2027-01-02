# /// script
# dependencies = ["huggingface_hub", "numpy", "pillow", "pyarrow"]
# ///
"""Gradient-saliency scores for the Interpretability pages, from the published SafeLIBERO episodes: uv run scripts/attribution_metrics.py

Lift is the share of the front camera's saliency (how much each image cell moves the planned x, y, z) that lands on an object, divided by
the object's share of the image. Objects, distances and averages are the same as in attention_metrics.py."""

import argparse
import json
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from attention_metrics import REPO, SUITES, load_episode, score, summary
from huggingface_hub import HfApi, hf_hub_download

def episode(path):
    """Scores of one episode, and how strong its path and gripper maps are at each model call (both cameras, share of the episode's peak)."""
    suite, _, _, model, cell, name, _ = path.split("/")
    with tempfile.TemporaryDirectory() as folder:
        fetch = lambda name: hf_hub_download(REPO, name, repo_type="dataset", local_dir=folder)
        maps = dict(np.load(fetch(path.replace("info.json", "maps.npz"))))
        arrays, steps = load_episode(fetch, f"{suite}/raw/{model}/{cell}", int(name[2:]))
    strength = [np.sqrt((maps[key].astype(float) ** 2).mean((1, 2, 3))) for key in ("xyz", "gripper")]
    strength = [[int(step), *(round(float(v), 3) for v in values)] for step, *values in zip(maps["step"], *(s / s.max() for s in strength))]
    _, task, level = cell.split("-")
    return {**score(list(zip(maps["step"], maps["xyz"][:, 0])), arrays, steps), "id": {"task": int(task), "level": level, "trial": int(name[2:])}, "strength": strength}

def main():
    folder = Path(__file__).resolve().parents[1] / "interpretability"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=folder / "attribution.json")
    parser.add_argument("--repeat", type=Path, default=folder / "repeat.json", help="how well two maps of the same moment match; only models listed here are scored")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    repeat = json.loads(args.repeat.read_text())
    paths = sorted(f.path for suite in SUITES for f in HfApi().list_repo_tree(REPO, f"{suite}/attribution/saliency", repo_type="dataset", recursive=True) if f.path.endswith("info.json") and f.path.split("/")[3] in repeat)
    groups = {}
    with ProcessPoolExecutor(args.workers) as pool:
        for path, result in zip(paths, pool.map(episode, paths)):
            suite, _, _, model, *_ = path.split("/")
            groups.setdefault(suite, {}).setdefault(model, []).append(result)
    rng = np.random.default_rng(0)
    out = {suite: {model: {**summary(group, rng, ("near", "around", "target", "robot", "spread")), "repeat": repeat[model], "strength": [{**e["id"], "calls": e["strength"]} for e in group]} for model, group in models.items()} for suite, models in groups.items()}
    args.out.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(f"{len(paths)} episodes -> {args.out}")

if __name__ == "__main__":
    main()
