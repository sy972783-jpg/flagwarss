#!/usr/bin/env node
// ExperimentPilot: plain English -> reviewed A/B experiment in Flagsmith.
// Safety rules: nothing is created or started without a typed "y"; warehouse is checked first;
// any failure stops and prints the exact error (no guessing, no workarounds).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const ENV = process.env.FLAGSMITH_ENV_KEY;
const KEY = process.env.FLAGSMITH_API_KEY; // organisation/Management API key
const BASE = (process.env.FLAGSMITH_API_URL ?? 'https://api.flagsmith.com') + '/api/v1';
const MODEL = process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5';
const STATE = '.pilot-state.json';
const rl = readline.createInterface({ input: stdin, output: stdout });

const die = (msg, detail) => { console.error('\n✖ ' + msg); if (detail) console.error(String(detail).slice(0, 1500)); process.exit(1); };
const approve = async (q) => {
  try {
    return (await rl.question(`\n${q} [y/N] `)).trim().toLowerCase() === 'y';
  } catch {
    return false;
  }
};
const findAll = (o, pred, out = []) => { if (o && typeof o === 'object') { if (pred(o)) out.push(o); Object.values(o).forEach((v) => findAll(v, pred, out)); } return out; };

async function api(method, path, body) {
  const res = await fetch(`${BASE}/${path}`, {
    method,
    headers: { Authorization: `Api-Key ${KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) die(`${method} ${path} -> HTTP ${res.status}`, text);
  return text ? JSON.parse(text) : null;
}

function cli(...args) {
  try {
    const cmdArgs = process.platform === 'win32'
      ? args.map((a) => (/\s|"/.test(String(a)) ? `"${String(a).replace(/"/g, '\\"')}"` : a))
      : args;
    return execFileSync('flagsmith', cmdArgs, { encoding: 'utf8', shell: process.platform === 'win32' });
  } catch (e) {
    die(`flagsmith ${args.join(' ')} failed`, e.stderr?.toString() || e.message);
  }
}

async function callLLM(system, user) {
  // Any OpenAI-compatible provider (Groq, Gemini, OpenRouter...) via LLM_* vars; Anthropic as fallback.
  if (process.env.LLM_API_KEY) {
    const base = (process.env.LLM_BASE_URL ?? 'https://api.groq.com/openai/v1').replace(/\/$/, '');
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.LLM_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.LLM_MODEL ?? 'openai/gpt-oss-120b', temperature: 0.2,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
    });
    const data = await res.json();
    if (!res.ok) die('LLM API error (check LLM_BASE_URL / LLM_MODEL / key)', JSON.stringify(data));
    return data.choices?.[0]?.message?.content ?? '';
  }
  if (!process.env.ANTHROPIC_API_KEY) die('Set LLM_API_KEY (free: Groq/Gemini/OpenRouter) or ANTHROPIC_API_KEY.');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 600, system, messages: [{ role: 'user', content: user }] }),
  });
  const data = await res.json();
  if (!res.ok) die('Claude API error', JSON.stringify(data));
  return data.content.map((c) => c.text ?? '').join('');
}

async function makePlan(request) {
  const system = `You design one A/B experiment with exactly 2 versions (control + one variation).
Return ONLY JSON: {"flag":"snake_case","control_value":"str","variation_key":"str","variation_value":"str",
"hypothesis":"one sentence with an expected direction","metric_name":"str","event":"snake_case_event",
"baseline_rate":0.05,"expected_relative_lift":0.1}. Pick a metric that fires early in a visit.`;
  const raw = await callLLM(system, request);
  const m = raw.match(/\{[\s\S]*\}/);
  let p; try { p = JSON.parse(m ? m[0] : raw); } catch { die('Planner returned non-JSON', raw); }
  const slug = /^[a-z][a-z0-9_]*$/;
  if (!slug.test(p.flag) || !slug.test(p.event)) die('Plan has invalid flag/event name (must be snake_case)', JSON.stringify(p));
  if (!(p.baseline_rate > 0.001 && p.baseline_rate < 0.9) || !(p.expected_relative_lift > 0)) die('Plan has implausible numbers', JSON.stringify(p));
  if (p.control_value === p.variation_value) die('Control and variation must differ', JSON.stringify(p));
  return p;
}

async function create(request, visitorsPerDay) {
  if (!ENV || !KEY) die('Set FLAGSMITH_ENV_KEY and FLAGSMITH_API_KEY in .env');
  const wh = await api('GET', `environments/${ENV}/warehouse-connections/`);
  const whList = Array.isArray(wh) ? wh : wh?.results ?? [];
  if (!whList.length) die('No warehouse connected, so results would never arrive.', 'Connect one: https://docs.flagsmith.com/experimentation/connect-a-warehouse');

  const p = await makePlan(request);
  const delta = p.baseline_rate * p.expected_relative_lift;
  const perArm = Math.ceil((16 * p.baseline_rate * (1 - p.baseline_rate)) / (delta * delta)); // ~80% power, alpha 0.05 rule of thumb
  const days = Math.ceil((perArm * 2) / visitorsPerDay);
  console.log('\n=== PROPOSED EXPERIMENT (nothing created yet) ===');
  console.log(JSON.stringify(p, null, 2));
  console.log(`\nSample size check: ~${perArm} visitors per version, ~${perArm * 2} total.`);
  console.log(`At ${visitorsPerDay} visitors/day that is ~${days} day(s).` + (days > 4 ? '  ⚠ Longer than the 4-day hackathon window: expect an inconclusive result.' : ''));
  if (!(await approve('Create the flag, metric and experiment (NOT started)?'))) die('Cancelled by you. Nothing was created.');

  cli('feature', 'create', p.flag, '--value', p.control_value, '--enabled');
  cli('feature', 'variant', 'add', p.flag, '--value', p.variation_value, '--key', p.variation_key, '--weight', '0');
  const feat = JSON.parse(cli('feature', 'get', p.flag, '--json'));
  const flagId = feat.id;
  const opt = findAll(feat, (o) => o.id !== undefined && (o.key === p.variation_key || o.string_value === p.variation_value))[0];
  if (!flagId || !opt) die('Could not find flag id / variation id in CLI output. Paste this to me:', JSON.stringify(feat));

  const metric = await api('POST', `environments/${ENV}/experiment-metrics/`, {
    name: p.metric_name, aggregation: 'occurrence', direction: 'up', definition: { version: 1, event: p.event },
  });
  const exp = await api('POST', `environments/${ENV}/experiments/`, {
    feature: flagId, name: `${p.flag} experiment`, hypothesis: p.hypothesis,
    metrics: [{ metric: metric.id, expected_direction: 'increase' }],
    experiment_rollout: {
      enabled: true, rollout_percentage: 100,
      feature_state_value: { type: 'string', value: p.control_value },
      multivariate_feature_state_values: [{ multivariate_feature_option: opt.id, percentage_allocation: 50 }],
    },
  });
  writeFileSync(STATE, JSON.stringify({ experimentId: exp.id, plan: p, projectId: feat.project }, null, 2));
  console.log(`\n✔ Created experiment #${exp.id} (not started).`);
  console.log(`Make sure your app sends the event "${p.event}" and reads flag "${p.flag}" before starting.`);

  if (await approve('Start the experiment now? This LOCKS the flag and turns the rollout on.')) {
    await api('POST', `environments/${ENV}/experiments/${exp.id}/start/`);
    const st = await api('GET', `environments/${ENV}/experiments/${exp.id}/`);
    console.log(`✔ Status: ${st.status} ${st.status === 'running' ? '' : '⚠ expected "running"'}`);
  } else console.log('Left unstarted. Start it later from the dashboard.');
}

async function results() {
  if (!existsSync(STATE)) die('No .pilot-state.json. Run "create" first.');
  const s = JSON.parse(readFileSync(STATE, 'utf8'));
  const r = await fetch(`${BASE}/environments/${ENV}/experiments/${s.experimentId}/results/refresh/`, { method: 'POST', headers: { Authorization: `Api-Key ${KEY}` } });
  if (r.status === 429) console.log('Refresh allowed once per 5 minutes; reading the last results instead.');
  else if (!r.ok) die(`refresh -> HTTP ${r.status}`, await r.text());
  const out = await api('GET', `environments/${ENV}/experiments/${s.experimentId}/results/`);
  const probs = findAll(out, (o) => Object.keys(o).some((k) => /prob/i.test(k)));
  console.log(JSON.stringify(probs.length ? probs : out, null, 2).slice(0, 3000));
  const m = out?.results?.payload?.metrics?.[0]?.variants ?? {};
  const hasData = Object.values(m).some((v) => (v.n ?? 0) > 0);
  if (!hasData) { console.log('\nNo exposures recorded yet. Wait ~1 min after traffic and run results again.'); return; }
  const anyConv = Object.values(m).some((v) => (v.sum ?? 0) > 0);
  if (!anyConv) { console.log('\nEXPOSURES RECORDED, BUT 0 CONVERSIONS: check the event name, and that clicks come after the exposure.'); return; }
  const best = probs.flatMap((o) => Object.entries(o).filter(([k, v]) => /prob/i.test(k) && typeof v === 'number')).sort((a, b) => b[1] - a[1])[0];
  if (best && (best[1] >= 0.95 || (best[1] > 1 && best[1] >= 95))) console.log('\nRecommendation: a version looks like a clear winner. Roll it out via the dashboard after you review the numbers above.');
  else console.log('\nRecommendation: INCONCLUSIVE. Keep running or gather more traffic. Do not ship yet.');
}

const [cmd, ...rest] = process.argv.slice(2);
const vIdx = rest.indexOf('--visitors');
let visitors = vIdx >= 0 ? Number(rest.splice(vIdx, 2)[1]) : 500;
if (vIdx < 0 && process.env.npm_config_visitors && /^\d+$/.test(rest.at(-1) ?? '')) {
  visitors = Number(rest.pop());
}
if (cmd === 'create') await create(rest.join(' '), visitors);
else if (cmd === 'results') await results();
else console.log('Usage:\n  npm run pilot -- create "test annual-first pricing" --visitors 500\n  npm run pilot -- results');
rl.close();