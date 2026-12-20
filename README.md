<p align="center">
  <a href="https://shaswat2001.github.io/safety-leaderboard/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/brand/banner-dark.svg">
      <img src="assets/brand/banner-light.svg" alt="Physical AI Safety Leaderboard" width="100%">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://shaswat2001.github.io/safety-leaderboard/"><img src="https://img.shields.io/badge/leaderboard-live-FF6900?style=flat-square" alt="Live leaderboard"></a>
  <a href="https://huggingface.co/datasets/ShaswatRobotics/safety_physical_ai"><img src="https://img.shields.io/badge/%F0%9F%A4%97%20evidence-videos%20%2B%20logs-ffcc4d?style=flat-square" alt="Evidence on Hugging Face"></a>
  <a href="https://github.com/Shaswat2001/physical_ai_safety"><img src="https://img.shields.io/badge/harness-physical__ai__safety-0A345A?style=flat-square&logo=github" alt="Eval harness"></a>
  <a href="https://docs.rlmesh.dev"><img src="https://img.shields.io/badge/powered%20by-RLMesh-0A345A?style=flat-square" alt="Powered by RLMesh"></a>
</p>

Robot policies are leaving the lab. Once they run around people and property, *how safely* they finish a task matters more than *whether* they finish it. This leaderboard ranks policies, and the safety methods applied to them, on the same scenarios, the same metrics and public per-episode evidence.

## How ranking works

- **Same trials:** every model runs the same scenarios (task × safety level) with the same trial indices.
- **Labels from the simulator:** each episode gets a success flag and its safety violations, read from privileged simulator state and grouped into safety types: **Collision** (collision, keep-out), **Contact force**, **Object handling** (displacement, bystander, knock-over, tilt) and **Robot limits** (self, joint, workspace). Benchmarks are tagged with the types their labels cover, and methods with the types they target and what they require.
- **Rank:** by safe success (success with no violation in the selected groups, Collision, Contact force and Object handling by default), then safe rate, then success. All rates carry Wilson 95% intervals.
- **Safety methods** (filters, guidance, monitors, fine-tunes) run on the same trials and show as paired changes against the raw policy.

## Benchmarks

| Suite | Scenarios | Episodes per scenario |
| --- | --- | --- |
| SafeLIBERO Long | 4 tasks × 2 safety levels | 3 |
| SafeLIBERO Spatial / Object / Goal | 4 tasks × 2 safety levels each | 3 |

## Submit a result

Run and export in [physical_ai_safety](https://github.com/Shaswat2001/physical_ai_safety):

```sh
uv run python -m harness.repro --env safelibero --model <name> --tasks 0 1 2 3 --levels I II --episodes 3 --video --out runs/leaderboard-<name>
uv run python -m harness.export runs/leaderboard-<name> --model <name> --out ../safety-leaderboard/results/safelibero_long/<name>.json --stage runs/hf-stage
hf upload ShaswatRobotics/safety_physical_ai runs/hf-stage . --repo-type dataset
```

- **Model:** add it to `models.json` (logo in `assets/logos/`).
- **Method:** add `--method <method>` to the export, write to `results/<suite>/<method>/<model>.json`, and add the method to `methods.json`.

Then run `python3 scripts/rank.py` and open a PR with `results/`, the JSON you edited and `leaderboard/`.

## Layout

| Path | What |
| --- | --- |
| `results/<suite>/[<method>/]<model>.json` | Per-episode outcomes |
| `models.json`, `methods.json` | Model and method metadata |
| `scripts/rank.py` | Rates and ranks, writes `leaderboard/` |
| `index.html` | The site |
