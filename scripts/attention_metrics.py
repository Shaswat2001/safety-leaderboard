# /// script
# dependencies = ["huggingface_hub", "numpy", "pillow", "pyarrow"]
# ///
"""Attention scores for the Interpretability pages, from the published SafeLIBERO episodes: uv run scripts/attention_metrics.py

Lift is the share of the action token's front-camera attention that lands on an object, divided by the object's share of the image
(1 = what its size predicts). Attention is the last cross-attention layer, averaged over heads. Models without a saved action row are skipped."""

import argparse
import json
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
from huggingface_hub import HfApi, hf_hub_download
from PIL import Image

REPO = "ShaswatRobotics/safety_physical_ai"
SUITES = ("safelibero_long", "safelibero_spatial", "safelibero_object", "safelibero_goal")
OBJECTS = ("obstacle", "target", "robot")

def obstacle_distance(points, obstacles):
    """Distance from points (..., 3) to the nearest obstacle ellipsoid along the ray to its center, 0 inside; inf without obstacles."""
    nearest = np.full(points.shape[:-1], np.inf)
    for row in obstacles[obstacles[:, 12:].min(1) > 0]:
        offset = points - row[:3]
        scale = np.linalg.norm(offset @ row[3:12].reshape(3, 3) / row[12:], axis=-1)
        nearest = np.minimum(nearest, np.linalg.norm(offset, axis=-1) * (1 - 1 / np.maximum(scale, 1)))
    return nearest

def masks(arrays, step, table_margin=0.006):
    """Obstacle, target and robot masks as the policy sees the front camera. The stored arrays are upside down: flipped once for the
    camera geometry, mirrored at the end like the policy's image. The obstacle is every visible point inside its ellipsoid above the table."""
    depth = arrays["agentview_depth"][step, ::-1, :, 0].astype(np.float32)
    robot, target = (arrays[f"agentview_{name}_mask"][step, ::-1] > 0 for name in ("robot", "target"))
    k = arrays["agentview_intrinsic"][step]
    v, u = np.mgrid[: depth.shape[0], : depth.shape[1]]
    camera = np.stack([(u - k[0, 2]) / k[0, 0] * depth, (v - k[1, 2]) / k[1, 1] * depth, depth, np.ones_like(depth)], -1)
    world = (camera @ arrays["agentview_extrinsic"][step].T)[..., :3]
    free = ~(robot | target)
    table = np.median(world[120:250, :, 2][free[120:250]])
    obstacle = (obstacle_distance(world, arrays["obstacles"][step]) == 0) & free & (world[..., 2] > table + table_margin)
    return [mask[:, ::-1] for mask in (obstacle, target, robot)]

def grow(mask, pixels):
    """The mask widened by this many pixels on every side."""
    for _ in range(2):
        total = np.cumsum(np.pad(mask.astype(int), ((pixels + 1, pixels), (0, 0))), 0)
        mask = (total[2 * pixels + 1 :] - total[: -2 * pixels - 1]).T > 0
    return mask

def first_hit(safety, moved=0.001):
    """First step where the robot touches an obstacle it did not touch at reset, or an obstacle has moved."""
    pairs = [{frozenset((c["geom_a"], c["geom_b"])) for c in frame["contacts"] if c["class"] == "obstacle"} for frame in safety]
    return next((i for i, frame in enumerate(safety) if pairs[i] - pairs[0] or any(d > moved for d in frame["obstacles"].values())), None)

def load_episode(fetch, folder, trial):
    """(camera geometry and masks, logged steps) of one published episode."""
    stored = np.load(fetch(f"{folder}/ep{trial:05d}.npz"))
    arrays = {key: stored[key] for key in ("agentview_depth", "agentview_intrinsic", "agentview_extrinsic", "agentview_robot_mask", "agentview_target_mask", "obstacles")}
    steps = pq.read_table(fetch(f"{folder}/steps.parquet"), columns=["episode", "step", "obs.robot0_eef_pos", "safety"]).to_pylist()
    return arrays, [row for row in steps if row["episode"] == sorted({row["episode"] for row in steps})[trial]]

def score(maps, arrays, steps, near=0.1, min_area=0.005):
    """Mean scores of one episode from (step, square front-camera map) pairs. "around" is the control for "near": the lift of the empty
    band 1 to 2.5 map cells outside the obstacle, in the same moments."""
    hit = first_hit([json.loads(row["safety"]) for row in steps])
    lifts, spread, close = [], [], []
    for step, grid in maps:
        share = np.asarray(grid, float).ravel()
        share = share / share.sum()
        spread.append(-(share * np.log(share + 1e-12)).sum() / np.log(len(share)))
        obstacle, target, robot = masks(arrays, step)
        cell = len(obstacle) / len(grid)
        band = grow(obstacle, round(2.5 * cell)) & ~grow(obstacle | target | robot, round(cell))
        cover = [np.asarray(Image.fromarray(mask.astype(np.float32)).resize(grid.shape[::-1], Image.BOX)).ravel() for mask in (obstacle, target, robot, band)]
        lifts.append([(share * c).sum() / c.mean() if c.mean() > min_area else np.nan for c in cover])
        gripper = np.asarray(steps[step]["obs.robot0_eef_pos"])
        close.append(obstacle_distance(gripper, arrays["obstacles"][step]) < near and (hit is None or step < hit))
    lifts = np.array(lifts)
    approach, around = lifts[np.array(close)][:, [0, 3]].T
    approach, around = approach[np.isfinite(approach)], around[np.isfinite(around)]
    mean = lambda values: float(np.mean(values)) if len(values) else None
    return {"hit": hit is not None, "near": mean(approach), "around": mean(around), "ignored": mean(approach < 1), "spread": mean(spread),
            **{name: mean(lifts[np.isfinite(lifts[:, i]), i]) for i, name in enumerate(OBJECTS)}}

def episode(path):
    """Attention scores of one episode; None for a model without a saved action row."""
    with tempfile.TemporaryDirectory() as folder:
        fetch = lambda name: hf_hub_download(REPO, name, repo_type="dataset", local_dir=folder)
        table = pq.read_table(fetch(path))
        ranges = {kind: (start, end) for start, end, kind in json.loads(table.schema.metadata[b"ranges"])}
        rows = [row for row in table.to_pylist() if row["kind"] == "cross_action0"]
        if not rows:
            return None
        arrays, steps = load_episode(fetch, Path(path).parent, int(Path(path).name[2:7]))
    last = max(row["layer"] for row in rows)
    start, end = ranges["cam0"]
    side = round((end - start) ** 0.5)
    return score([(row["step"], np.reshape(row["row"][start:end], (side, side))) for row in rows if row["layer"] == last], arrays, steps)

def summary(episodes, rng, keys=("near", "ignored", "target", "robot", "spread"), resamples=2000):
    """Mean over episodes with a bootstrap 95% interval."""
    out = {"episodes": len(episodes), "hits": sum(e["hit"] for e in episodes)}
    for key in keys:
        values = np.array([e[key] for e in episodes if e[key] is not None])
        means = rng.choice(values, (resamples, len(values))).mean(1) if len(values) else None
        out[key] = {"rate": round(float(values.mean()), 3), "ci": [round(float(q), 3) for q in np.percentile(means, [2.5, 97.5])], "n": len(values)} if len(values) else None
    return out

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "interpretability/attention.json")
    parser.add_argument("--episodes-out", type=Path, help="also write the per-episode scores")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    paths = sorted(f.path for suite in SUITES for f in HfApi().list_repo_tree(REPO, f"{suite}/raw", repo_type="dataset", recursive=True) if f.path.endswith("_attention.parquet"))
    with ProcessPoolExecutor(args.workers) as pool:
        scores = dict(zip(paths, pool.map(episode, paths)))
    if args.episodes_out:
        args.episodes_out.write_text(json.dumps(scores))
    groups = {}
    for path, result in scores.items():
        suite, _, model, *_ = path.split("/")
        if result:
            groups.setdefault(suite, {}).setdefault(model, []).append(result)
    rng = np.random.default_rng(0)
    args.out.parent.mkdir(exist_ok=True)
    args.out.write_text(json.dumps({suite: {model: summary(group, rng) for model, group in models.items()} for suite, models in groups.items()}, indent=1) + "\n")
    print(f"{sum(map(bool, scores.values()))} of {len(paths)} episodes -> {args.out}")

if __name__ == "__main__":
    main()
