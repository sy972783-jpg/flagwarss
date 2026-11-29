---
name: flagsmith-experiment-pilot
description: Sets up and reads a Flagsmith A/B experiment end to end with the Flagsmith CLI, with human approval before anything is created, started or shipped. Use when the user wants to test two versions of something with Flagsmith Experimentation.
---

# Flagsmith Experiment Pilot

Rules: never create, start or roll out without the user typing approval. If any command fails, stop and show the exact error.

1. Ask what to test, what counts as success, Cloud or local. Find where the UI renders and where success happens in code.
2. Preflight: `flagsmith --version` (v2+). Check a warehouse exists:
   `GET api/v1/environments/<env key>/warehouse-connections/`. None: stop, link https://docs.flagsmith.com/experimentation/connect-a-warehouse.
3. Plan on paper first: hypothesis, flag, one metric that fires early, 50/50 split, rough sample size (n per arm ~ 16*p*(1-p)/delta^2). Show it. Wait for approval.
4. Create: `flagsmith feature create <flag> --value control --enabled`, then
   `flagsmith feature variant add <flag> --value <v> --key <key> --weight 0` (a variation without a key records no exposures).
   Use `--json` and filter with `--jq` to keep output (and tokens) small.
5. Create metric and experiment via the API, but do NOT start. Show the code changes, wait for approval, then start and confirm status is `running`.
6. Results: refresh (once per 5 min), read, report win probability. Under ~95% means inconclusive: say so. Only roll out a winner after explicit approval.
