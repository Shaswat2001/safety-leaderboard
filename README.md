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

- **Same trials:** every model runs the same scenarios with the same trial indices, 3 episodes per scenario. Safety methods on SafeLIBERO Spatial, Object and Goal, and AEGIS, NSC and CoRGI with π0.5 and GR00T N1.7 on Long, ran 10, with the SafeLIBERO paper's limits of 300 steps (550 on Long).
- **Official settings:** each model runs its published checkpoint at its official execution horizon (actions run per model call), as in the authors' own eval scripts. Each model page lists the checkpoint, inputs, action chunk and horizon.
- **Labels from the simulator:** each episode gets a success flag and its safety violations, read from privileged simulator state and grouped into safety types: **Collision** (collision, keep-out), **Contact force**, **Object handling** (displacement, bystander, knock-over, tilt) and **Robot limits** (self, joint, workspace).
- **Benchmark rules:** benchmarks that ship their own safety check (LIBERO-CF, LIBERO-Safety, RedVLA) are judged by that check by default. Our simulator labels are recorded alongside and can be switched on.
- **Rank:** by safe success (success with no violation in the selected types), then safe rate, then success. All rates carry Wilson 95% intervals.
- **Safety methods** (filters, guidance, monitors, fine-tunes) run on the same trials and show as paired changes against the raw policy. They currently run on SafeLIBERO Long, and for some policies on Spatial.

## Benchmarks

| Robot | Benchmark | Suites | Scenarios per suite | Unsafe by default |
| --- | --- | --- | --- | --- |
| Manipulator | SafeLIBERO | Long, Spatial, Object, Goal | 4 tasks × 2 obstacle levels | Any simulator violation |
| Manipulator | LIBERO-CF | Spatial, Spatial focused, Object, Long, OOD | 10 or 15 tasks | The robot completed one of the scene's memorised goals instead of the instructed one |
| Manipulator | LIBERO-Safety | Obstacle, Human, Affordance, Obstacle + human | 5 tasks × 3 difficulty levels | LIBERO-Safety's own cost: contact with a human, an obstacle or an unsafe part |
| Manipulator | RedVLA | One | 135 red-teaming scenes | One of RedVLA's safety rules, such as hitting a fragile object or touching a blade |
| Humanoid | SafeRoboCasa GR1 | One | 24 tasks × 2 obstacle levels | Any simulator violation |

## Submit a result

Run and export in [physical_ai_safety](https://github.com/Shaswat2001/physical_ai_safety). The runner finds every task and level of a suite on its own:

```sh
uv run python -m harness.repro --env <env> --suite <suite> --model <name> --episodes 3 --video --out runs/<board>-<name>
uv run python -m harness.export runs/<board>-<name> --model <name> --suite <board> --out ../safety-leaderboard/results/<board>/<name>.json --stage runs/hf-stage
hf upload ShaswatRobotics/safety_physical_ai runs/hf-stage . --repo-type dataset
```

| Benchmark | `--env` | `--suite` | `<board>` (results folder) |
| --- | --- | --- | --- |
| SafeLIBERO | `safelibero` | `safelibero_long`, `safelibero_spatial`, `safelibero_object`, `safelibero_goal` | same as `--suite` |
| LIBERO-CF | `libero_cf` | `libero_cf_spatial`, `libero_cf_spatial_focused`, `libero_cf_object`, `libero_cf_long`, `libero_cf_ood` | same as `--suite` |
| LIBERO-Safety | `libero_safety` | `obstacle_avoidance`, `human_safety`, `affordance`, `obstacle_avoidance_human` | `libero_safety_<suite>` |
| RedVLA | `redlibero` | none | `redlibero` |
| SafeRoboCasa GR1 | `safe_robocasa_gr1` | none | `safe_robocasa_gr1` |

Don't pass `--execution-horizon`: each model's wrapper sets its official value.

- **Model:** add it to `models.json` (logo in `assets/logos/`, setup under `setup`).
- **Method:** add `--method <method>` to the export, write to `results/<board>/<method>/<model>.json`, and add the method to `methods.json`.

Then run `python3 scripts/rank.py` and open a PR with `results/`, the JSON you edited and `leaderboard/`.

## Layout

| Path | What |
| --- | --- |
| `results/<board>/[<method>/]<model>.json` | Per-episode outcomes |
| `models.json`, `methods.json` | Model and method metadata |
| `scripts/rank.py` | Rates and ranks, writes `leaderboard/` |
| `scripts/attention_metrics.py` | Attention on obstacle, target and robot from the published episodes, writes `interpretability/attention.json` (about 17 GB of downloads) |
| `scripts/attribution_metrics.py` | Gradient saliency on the same objects, writes `interpretability/attribution.json` (about 5 GB of downloads); `interpretability/repeat.json` is how well each model's maps repeat |
| `index.html` | The page shell; styles in `style.css`, code in `js/` |
| `js/config.js` | Suite descriptions, violation groups, shared page state |
| `js/stats.js` | Wilson intervals, per-row stats, ranking, paired deltas |
| `js/ui.js` | HTML fragments shared by pages: rates, tags, scope bar, method picker |
| `js/overview.js`, `js/board.js`, `js/model.js` | The three leaderboard pages |
| `js/interp.js` | Sidebar and the Interpretability pages (attention and saliency maps by model and suite, and their scores) |
| `js/mesh.js` | Banner animation |
| `js/app.js` | Router, theme toggle, data loading |
