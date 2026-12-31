import { useState, type FormEvent } from 'react';
import Audit, { type AuditLeadSummary } from './Audit';
import { MODES, type Mode } from './engine';

const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

type PlanId = 'recovery-15' | 'batch-2499' | 'weekly-4999' | 'agency-9999' | 'demo-15';

const PLANS: { id: PlanId; label: string; short: string }[] = [
  { id: 'recovery-15', label: 'Done-For-You Claim Recovery (₹0 upfront · 15% launch fee on credits won)', short: '15% Success Fee (₹0 upfront)' },
  { id: 'weekly-4999', label: 'Weekly Managed Desk — Single Brand (₹4,999/mo · Amazon/Flipkart/Blinkit/Zepto)', short: 'Weekly Brand Desk (₹4,999/mo)' },
  { id: 'batch-2499', label: 'Fixed-Fee 90-Day Batch Audit & Ticket Packet (₹2,499 flat)', short: 'Fixed 90-Day Audit (₹2,499)' },
  { id: 'agency-9999', label: 'Agency / CA Multi-Store Desk (₹9,999/mo · up to 5 stores)', short: 'Agency 5-Store Desk (₹9,999/mo)' },
  { id: 'demo-15', label: 'Free 15-Min Live Screen-Share Audit (test 1 settlement file)', short: 'Free 15-Min Check' },
];

type GuidePlatform = 'amazon' | 'flipkart' | 'qc';

const EXPORT_GUIDE: Record<GuidePlatform, { label: string; steps: [string, string][] }> = {
  amazon: {
    label: 'Amazon India (Seller Central)',
    steps: [
      ['Lost Returns & Reimbursements', 'Reports → Fulfillment / Returns → Seller-Fulfilled Returns Report (CSV) + Payments → Date Range Reports → Generate Transaction (CSV)'],
      ['Fee & Weight-Slab Audit', 'Payments → Date Range Reports → Transaction (select Unified Transaction CSV) + your SKU Commission/Shipping Rate Card'],
      ['Deadline Reminder', 'SAFE-T claims typically allow 15 days from return delivery/refund intimation; check FBA Reimbursement reports for lost FBA stock.'],
    ],
  },
  flipkart: {
    label: 'Flipkart (Seller Hub)',
    steps: [
      ['Lost-in-Transit Returns (SPF)', 'Orders → Returns → Completed / In-Transit Returns export + Payments → Previous Payments / Settlements Excel export'],
      ['Fee & Weight-Slab Audit', 'Payments → All Payments Export (.xlsx/.csv) + your SKU Commission & Shipping Rate Card'],
      ['Deadline Reminder', 'Flipkart SPF allows up to 120 days for Lost-in-Transit / Return Not Received (damaged/wrong items are 14 days + require photos).'],
    ],
  },
  qc: {
    label: 'Blinkit / Zepto / Instamart',
    steps: [
      ['Dispatched PO Sheet', 'Your internal dispatch/invoice CSV listing PO Number, SKU/EAN, Dispatched Qty, Unit Landing Price, and Dispatch Date'],
      ['Platform GRN / Payout File', 'Platform vendor portal GRN / Reconciliation payout sheet listing PO Number, SKU/EAN, Accepted Qty, and Deductions'],
      ['Audit Tip', 'Verify GRN billing cycle cutoff before disputing POs dispatched within the last 3–5 days.'],
    ],
  },
};

export default function App() {
  const [tab, setTab] = useState<Mode>('lost');
  const [guideTab, setGuideTab] = useState<GuidePlatform>('amazon');
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('recovery-15');
  const [auditSummary, setAuditSummary] = useState<AuditLeadSummary | null>(null);

  const choosePlan = (plan: PlanId, summary?: AuditLeadSummary) => {
    setSelectedPlan(plan);
    if (summary) setAuditSummary(summary);
    jump('lead');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <nav className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-sm font-bold text-white">
              LG
            </span>
            <span className="text-base font-bold tracking-tight">LeakGuard</span>
            <span className="hidden rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 sm:inline-block">
              100% Private · Runs in Browser
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs sm:text-sm">
            <button
              type="button"
              className="hidden whitespace-nowrap px-2.5 py-1.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer sm:inline-block"
              onClick={() => jump('guide')}
            >
              Export guide
            </button>
            <button
              type="button"
              className="hidden whitespace-nowrap px-2.5 py-1.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer md:inline-block"
              onClick={() => jump('scope')}
            >
              What it catches
            </button>
            <button
              type="button"
              className="hidden whitespace-nowrap px-2.5 py-1.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer md:inline-block"
              onClick={() => jump('pricing')}
            >
              Pricing
            </button>
            <button
              type="button"
              className="hidden whitespace-nowrap px-2.5 py-1.5 font-medium text-slate-600 hover:text-slate-900 cursor-pointer md:inline-block"
              onClick={() => jump('faq')}
            >
              FAQ
            </button>
            <button
              type="button"
              className="btn go whitespace-nowrap px-3.5 py-1.5 text-xs sm:text-sm"
              onClick={() => jump('tool')}
            >
              Open auditor
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        {/* Hero: Copy + Illustrative Sample Audit Card */}
        <header className="grid gap-8 py-10 md:py-12 lg:grid-cols-12 lg:items-center print:hidden">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
              {['Amazon India', 'Flipkart Seller Hub', 'Blinkit', 'Zepto', 'Instamart'].map(ch => (
                <span key={ch} className="rounded-full border border-slate-200 bg-white px-3 py-1">
                  {ch}
                </span>
              ))}
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 md:text-5xl">
              Recover lost returns, fee overcharges &amp; short-GRN payouts
            </h1>
            <p className="max-w-2xl text-base text-slate-600 md:text-lg">
              Export your settlement, returns, or GRN sheets and find unclaimed Order IDs in seconds—before marketplace
              claim windows expire. Zero server uploads.
            </p>

            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn go px-5 py-2.5" onClick={() => jump('tool')}>
                Run free browser audit
              </button>
              <button type="button" className="btn px-5 py-2.5" onClick={() => jump('pricing')}>
                ₹0-upfront recovery plans
              </button>
            </div>
          </div>

          {/* Illustrative Sample Output Card */}
          <aside className="card p-4 lg:col-span-5 tabular-nums">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Illustrative sample output
              </span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                Mock Preview
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[11px] text-slate-500">Orders scanned</p>
                <p className="text-base font-bold text-slate-900">1,420</p>
              </div>
              <div className="rounded-lg bg-emerald-50 p-2.5">
                <p className="text-[11px] text-emerald-800">Claimable</p>
                <p className="text-base font-bold text-emerald-800">₹42,850</p>
              </div>
              <div className="rounded-lg bg-red-50 p-2.5">
                <p className="text-[11px] text-red-800">Urgent &lt;15d</p>
                <p className="text-base font-bold text-red-700">₹11,400</p>
              </div>
            </div>

            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              {[
                ['ORD-88412', 'Lost in transit · No SAFE-T credit', '₹1,499', '8d left'],
                ['ORD-88904', 'Weight-slab overcharge (18% GST)', '₹48', '24d left'],
                ['PO-4410', 'Blinkit GRN 6 units short', '₹5,400', '14d left'],
              ].map(([id, issue, amt, left]) => (
                <li key={id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{id}</p>
                    <p className="truncate text-slate-500">{issue}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold text-emerald-700">{amt}</p>
                    <p className="text-[11px] text-red-700">{left}</p>
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              Sample preview only—upload your exported CSVs below to calculate your exact numbers.
            </p>
          </aside>
        </header>

        {/* 30-Second Export Guide */}
        <section id="guide" className="card mb-6 p-4 sm:p-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Where to export your files (30-second guide)</h2>
              <p className="text-xs text-slate-500">
                Menu labels can vary slightly by seller tier; upload raw CSV or Excel exports without editing.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(EXPORT_GUIDE) as GuidePlatform[]).map(k => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setGuideTab(k)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    guideTab === k
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {EXPORT_GUIDE[k].label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {EXPORT_GUIDE[guideTab].steps.map(([title, path]) => (
              <div key={title} className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs font-bold text-slate-800">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{path}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Transparency / Scope Box */}
        <section id="scope" className="mb-8 grid gap-4 md:grid-cols-2 print:hidden">
          <div className="card border-emerald-200 bg-emerald-50/40 p-4">
            <h2 className="text-sm font-bold text-emerald-950">Provable purely from your spreadsheets</h2>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
              <li>Refund debited on lost-in-transit / unreturned orders (Flipkart 120d / Amazon FBA gaps)</li>
              <li>Partial reimbursement shortfalls &amp; missing payout settlements</li>
              <li>Commission or shipping weight-slab overcharges vs. SKU rate card (18% GST-aware)</li>
              <li>Quick-commerce PO vs. GRN quantity shortages, penalties &amp; missing GRN rows</li>
            </ul>
          </div>
          <div className="card border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-900">What still needs warehouse proof</h2>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
              <li>
                Damaged, wrong-item, or empty-box claims (Amazon SAFE-T 15d / Flipkart SPF 14d) require your
                packing/unboxing photos or videos.
              </li>
              <li>Shiprocket physical weight disputes (7 working days) require box-on-scale photos with AWB visible.</li>
              <li>Always verify the latest claim policy window inside your seller portal before filing.</li>
            </ul>
          </div>
        </section>

        {/* Audit Workspace */}
        <section id="tool" className="space-y-5 py-2">
          <div role="tablist" className="flex flex-wrap gap-2 print:hidden">
            {(Object.keys(MODES) as Mode[]).map(m => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={tab === m}
                className={`btn ${
                  tab === m ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800' : ''
                }`}
                onClick={() => setTab(m)}
              >
                {MODES[m].name}
              </button>
            ))}
          </div>

          <h2 className="hidden text-xl font-bold print:block">
            LeakGuard: {MODES[tab].name} Summary ({new Date().toLocaleDateString('en-IN')})
          </h2>

          {(Object.keys(MODES) as Mode[]).map(m => (
            <div key={m} hidden={m !== tab}>
              <Audit mode={m} onRequestRecovery={summary => choosePlan('recovery-15', summary)} />
            </div>
          ))}
        </section>

        <Pricing onSelectPlan={plan => choosePlan(plan)} />

        <Lead
          selectedPlan={selectedPlan}
          onChangePlan={setSelectedPlan}
          auditSummary={auditSummary}
        />

        <Faq />
      </main>

      <Footer />
    </div>
  );
}

const FAQS: [string, string][] = [
  [
    'Do I pay upfront, or share Seller Central passwords?',
    'No. On the 15% launch recovery plan you pay ₹0 upfront and pay only after claims are approved and credited back. All audits run on exported CSV/Excel files or live screen-share — we never ask for marketplace login credentials.',
  ],
  [
    'Do you upload or store my financial spreadsheets?',
    'No. CSV and Excel parsing plus all payout math run inside your browser Web Worker. Production builds enforce a Content-Security-Policy blocking outbound uploads to external servers (only the optional lead form submits to Formspree if configured).',
  ],
  [
    'What if my Amazon, Flipkart, or Blinkit export has different column names?',
    'The column mapper auto-detects common headers and shows a live 3-row preview so you can adjust dropdowns once and save a reusable preset in your browser.',
  ],
  [
    'How do I file claims after exporting the LeakGuard CSV?',
    'Click "Copy ticket" on any row or "Copy claim email draft" and attach the exported CSV inside Flipkart Seller Hub (Payments → SPF / Help Center), Amazon Seller Central (Manage SAFE-T Claims / Seller Support), or your quick-commerce reconciliation portal.',
  ],
];

function Pricing({ onSelectPlan }: { onSelectPlan: (plan: PlanId) => void }) {
  const [monthlyOrders, setMonthlyOrders] = useState(2500);
  const [aov, setAov] = useState(650);

  const gmv = monthlyOrders * aov;
  const lowLeak = Math.round(gmv * 0.005);
  const highLeak = Math.round(gmv * 0.012);
  const lowKeep = Math.round(lowLeak * 0.85);
  const highKeep = Math.round(highLeak * 0.85);

  return (
    <section id="pricing" className="mt-12 space-y-6 print:hidden">
      <div className="space-y-1">
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Introductory India Launch Pricing</p>
        <h2 className="text-2xl font-bold text-slate-950">Simple pricing — pay only when real money comes back</h2>
        <p className="text-sm text-slate-600">
          Keep the client-side browser auditor free forever, or let us audit every export, prep exact ticket packets,
          and chase deadlines before payouts expire.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card flex flex-col justify-between p-5">
          <div className="space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">DIY Software</p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">Browser Auditor</h3>
              <p className="mt-2 text-3xl font-extrabold text-slate-950">₹0</p>
              <p className="text-xs text-slate-500">Free forever · 100% local in your browser</p>
            </div>
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
              <li>Unlimited CSV / Excel scans (Amazon, Flipkart, Blinkit, Zepto)</li>
              <li>18% GST fee checks + long-format transaction pivoting</li>
              <li>Export formula-safe CSV + 1-click Copy ticket per Order / PO</li>
              <li>Saved browser column presets across payouts</li>
            </ul>
          </div>
          <button type="button" className="btn mt-5 w-full" onClick={() => jump('tool')}>
            Run free browser audit
          </button>
        </div>

        <div className="card relative flex flex-col justify-between border-2 border-emerald-700 p-5 shadow-sm">
          <span className="absolute -top-3 left-5 rounded-full bg-emerald-700 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
            Zero-Risk · Most Popular
          </span>
          <div className="space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Done-For-You Recovery</p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">Claim Filing &amp; Recovery</h3>
              <p className="mt-2 text-3xl font-extrabold text-slate-950">
                ₹0 <span className="text-base font-semibold text-slate-600">upfront</span>
              </p>
              <p className="text-xs font-medium text-emerald-800">
                15% launch fee only on payouts credited · or ₹2,499 flat 90-day batch
              </p>
            </div>
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
              <li>15-min screen-share or raw export batch audit (no Seller Central passwords)</li>
              <li>We clean messy headers, spot missing GRNs, and verify evidence gaps</li>
              <li>Ready-to-submit SAFE-T, SPF &amp; PO dispute packets delivered in 24h</li>
              <li>Zero charge if zero recoverable discrepancies exist</li>
            </ul>
          </div>
          <button type="button" className="btn go mt-5 w-full" onClick={() => onSelectPlan('recovery-15')}>
            Start ₹0-upfront recovery
          </button>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div className="space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Single Brand · Agencies Too</p>
              <h3 className="mt-1 text-lg font-bold text-slate-900">Weekly Managed Desk</h3>
              <p className="mt-2 text-3xl font-extrabold text-slate-950">
                ₹4,999 <span className="text-base font-semibold text-slate-600">/ month</span>
              </p>
              <p className="text-xs text-slate-500">1 brand across channels (Agencies up to 5 stores: ₹9,999/mo)</p>
            </div>
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
              <li>Weekly PO vs. GRN, debit-note &amp; weight-slab reconciliation</li>
              <li>Catch claims before 14d / 15d / 30d marketplace deadlines expire</li>
              <li>Multi-brand workstation pack available for CAs &amp; agencies</li>
              <li>Priority WhatsApp ticket desk + monthly recovery ledger</li>
            </ul>
          </div>
          <button type="button" className="btn mt-5 w-full" onClick={() => onSelectPlan('weekly-4999')}>
            Book weekly audit desk
          </button>
        </div>
      </div>

      {/* Honest Illustrative Leakage Estimator */}
      <div className="grid gap-5 rounded-xl border border-slate-800 bg-slate-900 p-5 text-white shadow-xs lg:grid-cols-12 lg:items-center">
        <div className="space-y-3 lg:col-span-7">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-400">
            Monthly Leakage &amp; Net-Keep Estimator
          </p>
          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <label className="grid gap-1.5">
              <span className="flex justify-between font-medium text-slate-200">
                <span>Monthly orders</span>
                <strong className="tabular-nums text-white">{monthlyOrders.toLocaleString('en-IN')}</strong>
              </span>
              <input
                type="range"
                min={500}
                max={20000}
                step={250}
                value={monthlyOrders}
                onChange={e => setMonthlyOrders(+e.target.value)}
                className="accent-emerald-400"
              />
            </label>
            <label className="grid gap-1.5">
              <span className="flex justify-between font-medium text-slate-200">
                <span>Average order value</span>
                <strong className="tabular-nums text-white">₹{aov.toLocaleString('en-IN')}</strong>
              </span>
              <input
                type="range"
                min={300}
                max={2500}
                step={50}
                value={aov}
                onChange={e => setAov(+e.target.value)}
                className="accent-emerald-400"
              />
            </label>
          </div>
          <p className="text-[11px] text-slate-400">
            Illustrative planning range assuming 0.5%–1.2% typical unreimbursed return/overcharge leakage on ₹
            {gmv.toLocaleString('en-IN')}/mo GMV — upload your own exports above for exact ₹ numbers.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-800/80 p-4 tabular-nums lg:col-span-5">
          <div>
            <p className="text-[11px] text-slate-400">Illustrative monthly leakage</p>
            <p className="mt-1 text-base font-bold text-amber-300">
              ₹{lowLeak.toLocaleString('en-IN')} – ₹{highLeak.toLocaleString('en-IN')}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">You keep (85% after fee)</p>
            <p className="mt-1 text-base font-bold text-emerald-400">
              ₹{lowKeep.toLocaleString('en-IN')} – ₹{highKeep.toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="mt-12 space-y-3 print:hidden">
      <h2 className="text-xl font-bold text-slate-900">Frequently asked questions</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {FAQS.map(([q, a]) => (
          <div key={q} className="card p-4">
            <h3 className="text-sm font-bold text-slate-900">{q}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{a}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  const email = (import.meta.env.VITE_LEAD_EMAIL ?? '').trim();
  const wa = (import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/[^\d]/g, '');

  return (
    <footer className="border-t border-slate-200 bg-white py-8 text-xs text-slate-600 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xl space-y-1.5">
          <p className="font-bold text-slate-900">LeakGuard · Client-Side Marketplace Payout Auditor</p>
          <p className="leading-relaxed text-slate-500">
            Independent software tool — not affiliated with, sponsored by, or endorsed by Amazon, Flipkart, Blinkit,
            Zepto, or Swiggy. Default claim windows (14d, 15d, 30d, 120d) are user-editable references; always verify
            current marketplace terms before filing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-medium text-slate-700">
          <button type="button" className="hover:underline cursor-pointer" onClick={() => jump('guide')}>
            Export guide
          </button>
          <button type="button" className="hover:underline cursor-pointer" onClick={() => jump('tool')}>
            Auditor
          </button>
          <button type="button" className="hover:underline cursor-pointer" onClick={() => jump('pricing')}>
            Pricing
          </button>
          <button type="button" className="hover:underline cursor-pointer" onClick={() => jump('faq')}>
            FAQ
          </button>
          {email && (
            <a href={`mailto:${email}`} className="text-emerald-800 hover:underline">
              {email}
            </a>
          )}
          {wa && (
            <a
              href={`https://wa.me/${wa}?text=${encodeURIComponent('[LeakGuard] Hi, I want to inquire about payout recovery.')}`}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-800 hover:underline"
            >
              WhatsApp
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}

function Lead({
  selectedPlan,
  onChangePlan,
  auditSummary,
}: {
  selectedPlan: PlanId;
  onChangePlan: (plan: PlanId) => void;
  auditSummary: AuditLeadSummary | null;
}) {
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [brand, setBrand] = useState('');
  const [orders, setOrders] = useState('');
  const [platforms, setPlatforms] = useState('');
  const [contact, setContact] = useState('');

  const planObj = PLANS.find(p => p.id === selectedPlan) ?? PLANS[0];
  const auditLine =
    auditSummary && !auditSummary.isDemo
      ? `\nBrowser audit (${MODES[auditSummary.mode].name}): ${auditSummary.claimableInr} claimable across ${auditSummary.flagged} items (Urgent <15d: ${auditSummary.urgentInr})`
      : '';
  const summaryText = `[LeakGuard] Audit & Recovery Request\nPlan: ${planObj.short}\nBrand: ${brand}\nMonthly orders: ${orders}\nPlatforms: ${platforms}\nContact: ${contact}${auditLine}`;
  const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/[^\d]/g, '');
  const leadEmail = (import.meta.env.VITE_LEAD_EMAIL ?? '').trim();
  const formspreeId = (import.meta.env.VITE_FORMSPREE_ID ?? '').trim();
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(summaryText)}`
    : '';

  const togglePlatformChip = (ch: string) => {
    const items = platforms
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const exists = items.some(s => s.toLowerCase() === ch.toLowerCase());
    const next = exists ? items.filter(s => s.toLowerCase() !== ch.toLowerCase()) : [...items, ch];
    setPlatforms(next.join(', '));
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);

    if (formspreeId) {
      setSending(true);
      try {
        const res = await fetch(`https://formspree.io/f/${formspreeId}`, {
          method: 'POST',
          body: data,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error();
        form.reset();
        setBrand('');
        setOrders('');
        setPlatforms('');
        setContact('');
        setMsg('Request received. We will follow up with audit instructions.');
      } catch {
        setMsg('Could not send over Formspree. Copy the request below or message on WhatsApp.');
      }
      setSending(false);
    } else if (leadEmail) {
      window.location.href = `mailto:${leadEmail}?subject=${encodeURIComponent(`[LeakGuard] ${planObj.short}`)}&body=${encodeURIComponent(summaryText)}`;
      setMsg('Opened your email app—click send, or use WhatsApp / Copy request text below.');
    } else {
      try {
        await navigator.clipboard.writeText(summaryText);
        setMsg('Audit request copied to your clipboard! Paste it into your reply email or WhatsApp.');
      } catch {
        setMsg('Select and share your details directly via reply email or WhatsApp.');
      }
    }
  }

  const copyDetails = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setMsg('Copied request details to clipboard.');
    } catch {
      setMsg('Copy failed—please copy the fields manually.');
    }
  };

  return (
    <section id="lead" className="card mt-12 max-w-2xl p-6 print:hidden">
      <h2 className="text-xl font-bold text-slate-900">Book your ₹0-upfront audit or weekly desk</h2>
      <p className="mt-1 text-sm text-slate-600">
        No marketplace login required—just exported CSVs or a 15-min live screen share. We verify every claimable Order
        ID and deliver filing-ready tickets within 24 hours.
      </p>

      {auditSummary && !auditSummary.isDemo && (
        <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-950">
          Attached browser summary: <strong>{auditSummary.claimableInr}</strong> claimable across{' '}
          <strong>{auditSummary.flagged}</strong> items (Urgent &lt;15d: {auditSummary.urgentInr}). Raw spreadsheets stay
          strictly inside your browser.
        </p>
      )}

      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-xs font-medium text-slate-700 sm:col-span-2">
          Choose option / plan
          <select name="Plan" value={selectedPlan} onChange={e => onChangePlan(e.target.value as PlanId)}>
            {PLANS.map(p => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <input
          name="Brand name"
          placeholder="Brand or agency name"
          value={brand}
          onChange={e => setBrand(e.target.value)}
          required
        />
        <input
          name="Monthly orders"
          placeholder="Monthly orders (e.g. 2500)"
          type="number"
          min={0}
          value={orders}
          onChange={e => setOrders(e.target.value)}
          required
        />

        <div className="space-y-1.5 sm:col-span-2">
          <input
            name="Platforms used"
            placeholder="Platforms (Amazon, Flipkart, Blinkit, Zepto…)"
            value={platforms}
            onChange={e => setPlatforms(e.target.value)}
            className="w-full"
            required
          />
          <div className="flex flex-wrap gap-1.5">
            {['Amazon', 'Flipkart', 'Blinkit', 'Zepto', 'Instamart'].map(ch => {
              const selected = platforms
                .split(',')
                .some(s => s.trim().toLowerCase() === ch.toLowerCase());
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => togglePlatformChip(ch)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                    selected
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {selected ? `✓ ${ch}` : `+ ${ch}`}
                </button>
              );
            })}
          </div>
        </div>

        <input
          name="Email or WhatsApp"
          placeholder="Email or WhatsApp number"
          value={contact}
          onChange={e => setContact(e.target.value)}
          className="sm:col-span-2"
          required
        />

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          {whatsappHref && (
            <a href={whatsappHref} target="_blank" rel="noreferrer" className="btn go">
              Send on WhatsApp
            </a>
          )}
          <button type="submit" className={whatsappHref ? 'btn' : 'btn go'} disabled={sending}>
            {sending
              ? 'Sending…'
              : formspreeId
                ? 'Request audit'
                : leadEmail
                  ? `Email ${leadEmail}`
                  : 'Copy request details'}
          </button>
          <button type="button" className="btn" onClick={copyDetails}>
            Copy request text
          </button>
        </div>

        {msg && (
          <p role="status" className="text-xs font-medium text-emerald-800 sm:col-span-2">
            {msg}
          </p>
        )}
      </form>
    </section>
  );
}
