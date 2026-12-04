# Lab v0.5 — optimizer preview
- start_optimization: bounded deterministic count ranges (including zero/new snapshot IDs), 1–100 distinct candidates, at most 20,000 planned A/B games. Greedy screen; independent validation seed, configurable pilot for finalists. Fixed dated opponent subset; never compare different subsets.
- optimization_status: job progress, complete rankings, optional candidate detail. cancel_optimization: stop after current atomic pair. One job per process, in-memory only; restarting or sleeping loses progress. Export completed results before starting another job.
- Pair deadlines: up to 120 seconds in the optimizer, not the existing 15s HTTP tools. An aborted/errored pair fails the job; never contributes a score. Six-hour job limit.
- New telemetry: Meganium in play, basic Grass seen in hand at own main decisions, first declared attack, Rare Candy played, basic Grass attachment events. These are observational, not proof of successful setup or human win rate.
- Tournament legality remains external: use DeckPal on every finalist. No deck modifications.
- Before production: pass simulator typecheck/regression and authenticated MCP smoke; verify OAuth tools/list and Railway CPU/memory/sleep settings. For durable resumable jobs, add a persistent checkpoint store (not included here).
