# Pricing Page Experiment (Flagsmith Experimentation)

**Hypothesis:** Showing the *annual* plan by default will increase checkout clicks by at least 10% vs showing *monthly* first.

- Flag: `pricing_default_plan` (multivariate). Control value `monthly`; variation key `annual`.
- Primary metric: `checkout_clicked` (occurrence, direction up)
- Secondary metric: `annual_checkout_clicked`
- Traffic: 100% enrolled, 50/50 split
- Traffic in the results is **simulated** by `simulate.mjs` (conversion rates 4.5% vs 5.5%).

## Run
1. `cp .env.example .env` and add your environment key
2. `npm install`
3. `npm run dev` (open the app; "Simulate new visitor" resets identity)
4. Start the experiment in Flagsmith (see below), then `npm run simulate`
5. After ~1 min, refresh results on the experiment page

## Flagsmith setup
Requires a connected warehouse: https://docs.flagsmith.com/experimentation/connect-a-warehouse
Create the flag, both metrics and the experiment from the dashboard, or paste Flagsmith's agent prompt into Claude Code:
https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent
Every variation needs a **key**, otherwise no exposures are recorded.
