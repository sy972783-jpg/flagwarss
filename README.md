# ExperimentPilot: Pricing Page A/B Test with Flagsmith

A React pricing page tested with Flagsmith Experimentation, plus an agent that sets up experiments from plain English with human approval.

**Hypothesis:** Showing the *annual* plan first will increase checkout clicks by at least 10% versus showing *monthly* first.

## Hackathon tracks
- **Track 1 (Test Something Real):** pricing page with a live A/B experiment (flag, metric, 50/50 split, results).
- **Track 2 (AI Agents and Feature Flags):** `agent/pilot.mjs` creates and reads experiments with the Flagsmith CLI and Management API, with two human approvals.
- **Track 4 (Agent Skills):** the same workflow as a skill in `flagsmith-experiment-pilot/SKILL.md`. [Keep this line only if you tested the skill in Claude Code.]
- Track 3 (self-hosting) is not covered.

## The experiment
- Flag: `annual_first_pricing_test` (multivariate). Control value `monthly_first`; one variation with key `pricing_order` and value `annual_first`.
- Primary metric: `checkout_button_click` (occurrence, direction up)
- Experiment: #1560, 50/50 split, 100% rollout
- The app also sends `annual_checkout_clicked` as an event. It is not a metric in the experiment.

## Results
- Real clicks: [Y]. Simulated visitors: [X] (`simulate.mjs`, conversion rates 4.5% monthly vs 5.5% annual).
- **The traffic is mostly simulated, so the numbers show the pipeline works. They are not a real conversion lift.**
- Win probability from Flagsmith: [P]%. Agent verdict: [clear winner / inconclusive].

## Prerequisites
- Node 20.6+
- A Flagsmith Cloud project with a **warehouse connected**: https://docs.flagsmith.com/experimentation/connect-a-warehouse
- Flagsmith CLI v2+, then `flagsmith login` and `flagsmith init --project <project> --environment <env key>`
- A Flagsmith Management API key
- An LLM key for the agent: any OpenAI-compatible provider (e.g. Groq or Gemini free tier) or Anthropic

## Run the app
1. `cp .env.example .env` and fill in the keys. Never commit `.env`.
2. `npm install`
3. `npm run dev` (use "Simulate new visitor" to reset identity)
4. Click a plan's "Get ..." button and keep the page open for about 15 seconds so events are sent.
5. Send 16,000 simulated visitors with `npm run simulate`. The default is configured in `simulate.mjs`; set `USERS` in `.env` to change it.
6. After a minute or two, check the experiment page in Flagsmith.

## ExperimentPilot (agent)
    node --env-file=.env agent/pilot.mjs create "test annual-first pricing on my pricing page" --visitors 500
    node --env-file=.env agent/pilot.mjs results

How it works:
1. An LLM turns the request into a plan (flag, versions, hypothesis, metric, baseline and expected lift).
2. The agent checks that a warehouse is connected and estimates the sample size and days needed.
3. After you type `y`, it creates the flag and variation (Flagsmith CLI), then the metric and experiment (Management API). Nothing starts yet.
4. A second `y` starts the experiment, because starting locks the flag.
5. `results` refreshes and reads results. Below 95% win probability it says inconclusive instead of picking a winner.
6. On any failure it stops and prints the exact error.

The experiment above was created this way, from the first command.

You can also set up an experiment with Flagsmith's own coding-agent prompt in Claude Code: https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent

## Known limitations
- The planner chooses flag, value and event names. They must match what the app uses, so check the plan before approving.
- Rolling out the winner is done from the Flagsmith dashboard. The agent only recommends.
- Free LLM model names change often. If you get a "model not found" error, set `LLM_MODEL` to a current model.

## Agent Skill: flagsmith-experiment-pilot (Track 4)

An Agent Skill that takes a coding agent through a whole Flagsmith experiment with the Flagsmith CLI: plan, approval, create, start, read results. It never creates, starts or rolls out anything without your explicit approval, and it stops with the exact error if a step fails.

Skill file: `skill/flagsmith-experiment-pilot/SKILL.md`

### Setup for Claude Code
1. Install the Flagsmith CLI (v2+), then log in and bind the project:

       npm install -g @flagsmith/cli
       flagsmith login
       flagsmith init --project <project> --environment <env key>

2. Connect a warehouse to the environment (required for results):
   https://docs.flagsmith.com/experimentation/connect-a-warehouse
3. Copy the skill into your project, so Claude Code can find it:

       mkdir -p .claude/skills/flagsmith-experiment-pilot
       cp skill/flagsmith-experiment-pilot/SKILL.md .claude/skills/flagsmith-experiment-pilot/SKILL.md

   To use it in every project, copy it to `~/.claude/skills/flagsmith-experiment-pilot/` instead.
4. Start Claude Code in the project folder (`claude`) and check the skill is loaded:

       What skills do you have available?

   `flagsmith-experiment-pilot` should be in the list.

### Ask something
You do not need to name the skill. Describe the test in plain words:

- "I want to A/B test whether the button text 'Start free trial' gets more clicks than 'Get started' on my pricing page, using Flagsmith."
- "Set up an experiment for annual-first vs monthly-first pricing. Success is a checkout click."
- "Check the results of my running Flagsmith experiment and tell me if there is a winner."

### What to expect
1. It asks what you want to test, what counts as success, and Cloud or local.
2. It checks the CLI version and that a warehouse is connected. If not, it stops and tells you.
3. It shows a plan (hypothesis, flag, metric, 50/50 split, rough sample size) and waits for your approval.
4. After approval it creates the flag and variation with the CLI, then the metric and experiment through the API. Nothing is started yet.
5. It shows the code changes and waits for approval, then starts the experiment and confirms the status is `running`.
6. For results it refreshes and reads them, and says "inconclusive" when win probability is under about 95%. A winner is rolled out only after you approve.

### Token use
The skill keeps CLI output small with `--json` and `--jq`. Token count for one full demo run: [T] tokens, measured with `/context` in Claude Code. [Fill in only after you measure it.]

### Notes
- Tested in Claude Code: [yes/no, date]. [Write "no" if you have not run it.]
- A new experiment needs a new flag name. A flag that already has an experiment is locked.
- Event names in your app must match the metric exactly (case-sensitive), or no conversions are counted.
