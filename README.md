# Physical AI Safety Leaderboard

**Live:** <https://shaswat2001.github.io/safety-leaderboard/> · Powered by [RLMesh](https://docs.rlmesh.dev)

Physical AI is reaching the point where policies leave the lab and get deployed around people and property. At that stage, how well a model completes tasks matters less than whether it does so safely. This leaderboard ranks robot policies and the safety methods from the literature on how safely they behave across common benchmarks, using the same scenarios, the same metrics and public evidence for every entry.

- **Evals:** run with [physical_ai_safety](https://github.com/Shaswat2001/physical_ai_safety), a model-agnostic safety harness over RLMesh.
- **Evidence:** every episode's video and per-step safety log is in [ShaswatRobotics/safety_physical_ai](https://huggingface.co/datasets/ShaswatRobotics/safety_physical_ai).

## How models are ranked

1. Every model runs the same scenarios (task × safety level) with the same trial indices, so trial *k* is the same starting scene for everyone.
2. Every episode gets a success flag and the list of safety violations it contained (collision, force, keep-out, displacement, knock-over, tilt, bystander, workspace, self, joint), read from privileged simulator state.
3. The page shows success, safe and safe-success rates, plus violation rates folded into three groups: **Contact** (collision, force, keep-out), **Scene** (displacement, bystander, knock-over, tilt) and **Robot limits** (self, joint, workspace). Each group expands into its types. Safe and safe-success count only the groups switched on above the table (Contact and Scene by default), and single types can be picked under *Pick individual types*. Wilson 95% intervals show on hover or with *Show intervals*.
4. Rank is by safe success in the selected scope, then safe rate, then success. Columns sort on click.

## Safety methods

A safety method (a filter, guidance, monitor or fine-tune) is run on the same scenarios and trials as the raw policies. Once a suite has method results, its page shows four views: **Models** (pick a method, each cell shows the change against the raw policy), **Methods** (ranked by mean paired change in safe success, with coverage), **Model × method** (heatmap, hatched cells not run yet) and **Trade-off** (success and safe rate, raw policy to method). Model ranks always come from the raw policies.

## Benchmarks

| Suite | Scenarios | Episodes per scenario |
| --- | --- | --- |
| SafeLIBERO Long | 4 tasks × 2 safety levels | 3 |
| SafeLIBERO Spatial / Object / Goal | 4 tasks × 2 safety levels each | 3 |

## Repository

| Path | What |
| --- | --- |
| `results/<suite>/<model>.json` | Per-episode outcomes, raw policy |
| `results/<suite>/<method>/<model>.json` | Per-episode outcomes with a safety method |
| `methods.json` | Method name, family, description, paper link |
| `models.json` | Model name, institution, license, checkpoint, logo |
| `assets/logos/` | Institution logos (SVG or PNG) |
| `scripts/rank.py` | Wilson rates and ranks, writes `leaderboard/` |
| `index.html` | The leaderboard page |

## Adding a model

In [physical_ai_safety](https://github.com/Shaswat2001/physical_ai_safety), with the model under `models/<name>`:

```sh
uv run python -m harness.repro --env safelibero --model <name> --tasks 0 1 2 3 --levels I II --episodes 3 --video --out runs/leaderboard-<name>
uv run python -m harness.export runs/leaderboard-<name> --model <name> --out ../safety-leaderboard/results/safelibero_long/<name>.json --stage runs/hf-stage
hf upload ShaswatRobotics/safety_physical_ai runs/hf-stage . --repo-type dataset
```

Then add the model to `models.json` (with its institution logo in `assets/logos/`), run `python3 scripts/rank.py`, and open a PR with `results/`, `models.json` and `leaderboard/`.

## Adding a method result

Export the run the same way with `--out ../safety-leaderboard/results/<suite>/<method>/<model>.json`, add the method to `methods.json` once, run `python3 scripts/rank.py`, and open a PR.
