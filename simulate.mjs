// Simulates N visitors. Each gets an experiment flag (records an exposure)
// and some "click checkout" based on the variant's conversion rate.
import * as mod from '@flagsmith/nodejs';
const Flagsmith = mod.Flagsmith ?? mod.default;

const FLAG = 'annual_first_pricing_test';
const USERS = Number(process.env.USERS ?? 16000);
// Realistic, modest difference (+~22% relative). Say in your README that this is simulated.
const RATE = { monthly: 0.2, annual: 0.25 };

const flagsmith = new Flagsmith({
  environmentKey: process.env.FLAGSMITH_ENV_KEY,
  enableEvents: true,
});

const seen = { monthly: 0, annual: 0 };
const clicks = { monthly: 0, annual: 0 };

for (let i = 0; i < USERS; i++) {
  if (i % 500 === 0) console.log(`${i}/${USERS}`);
  const id = `sim_${i}_${Math.random().toString(36).slice(2, 8)}`;
  const flags = await flagsmith.getIdentityFlags(id);
  const flag = flags.getFlag(FLAG);
  if (i < 5) console.log(JSON.stringify(flag));
  const v = flag.value === 'annual_first' ? 'annual' : 'monthly';
  seen[v]++;
  if (flag.experiment?.inExperiment) {
    await flagsmith.trackExposureEvent(FLAG, { identifier: id, value: flag.variant });
  }
  if (Math.random() < RATE[v]) {
    clicks[v]++;
    await new Promise((r) => setTimeout(r, 50)); // 50ms is enough to ensure conversion ts > exposure ts
    await flagsmith.trackEvent('checkout_button_click', { identifier: id });
    // ~60% of annual-view clickers pick annual, ~15% of monthly-view clickers do
    if (Math.random() < (v === 'annual' ? 0.6 : 0.15)) {
      await flagsmith.trackEvent('annual_checkout_clicked', { identifier: id });
    }
  }
}

await flagsmith.close(); // flush buffered events before exit
console.log({ seen, clicks });
console.log('Wait ~1 min, then refresh results in the Flagsmith dashboard.');
