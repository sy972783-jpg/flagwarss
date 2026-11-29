import { useState } from 'react';
import { useFlagsmith, useExperiment } from '@flagsmith/flagsmith/react';
import { getUserId } from './user.js';

const FLAG = 'annual_first_pricing_test'; // control value: "monthly", variation key: "annual"
const PLANS = [
  { name: 'Starter', monthly: 12, features: ['1 project', 'Basic analytics', 'Email support'] },
  { name: 'Pro', monthly: 29, pop: true, features: ['10 projects', 'Advanced analytics', 'Priority support'] },
  { name: 'Team', monthly: 59, features: ['Unlimited projects', 'SSO', 'Dedicated manager'] },
];

export default function App() {
  const flagsmith = useFlagsmith();
  // Evaluates the flag AND records the exposure, at the point the user sees the page.
  const flag = useExperiment(FLAG);
  const [picked, setPicked] = useState(null); // manual toggle by the visitor
  const [toast, setToast] = useState('');

  if (!flag) return <div className="wrap sub">Loading…</div>;

  const variant = flag.value === 'annual_first' ? 'annual' : 'monthly';
  const billing = picked ?? variant;

  const checkout = (plan) => {
    // Primary metric (must match the metric's event name exactly, case-sensitive)
    flagsmith.trackEvent('checkout_button_click');
    // Secondary metric: did people actually choose annual?
    if (billing === 'annual') flagsmith.trackEvent('annual_checkout_clicked');
    setToast(`Checkout started for ${plan.name} (${billing}) — demo only`);
  };

  const resetVisitor = () => {
    try { localStorage.removeItem('uid'); } catch { }
    flagsmith.flushEvents?.().finally(() => location.reload());
  };

  return (
    <div className="wrap">
      <h1>Simple pricing</h1>
      <div className="sub">Pick a plan. Cancel anytime.</div>

      <div className="toggle">
        <button className={billing === 'monthly' ? 'on' : ''} onClick={() => setPicked('monthly')}>Monthly</button>
        <button className={billing === 'annual' ? 'on' : ''} onClick={() => setPicked('annual')}>Annual · 2 months free</button>
      </div>

      <div className="grid">
        {PLANS.map((p) => {
          const price = billing === 'annual' ? Math.round((p.monthly * 10) / 12) : p.monthly;
          return (
            <div key={p.name} className={'card' + (p.pop ? ' pop' : '')}>
              <h3>{p.name}</h3>
              <div className="price">${price}<span className="note"> /mo</span></div>
              <div className="note">{billing === 'annual' ? `Billed $${p.monthly * 10} per year` : 'Billed monthly'}</div>
              <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              <button className="cta" onClick={() => checkout(p)}>Get {p.name}</button>
            </div>
          );
        })}
      </div>

      <div className="toast">{toast}</div>

      <div className="debug">
        <span>Visitor <code>{getUserId()}</code> · variant served: <code>{variant}</code></span>
        <button onClick={resetVisitor}>Simulate new visitor</button>
      </div>
    </div>
  );
}
