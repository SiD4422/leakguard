import { useState, type FormEvent } from 'react';
import Audit from './Audit';
import { MODES, type Mode } from './engine';

const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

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
              <button type="button" className="btn px-5 py-2.5" onClick={() => jump('lead')}>
                Request free 90-day manual audit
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
              <Audit mode={m} />
            </div>
          ))}
        </section>

        <Lead />

        <Faq />
      </main>

      <Footer />
    </div>
  );
}

const FAQS: [string, string][] = [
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
    'Click "Copy claim email draft" or attach the exported CSV inside Flipkart Seller Hub (Payments → SPF / Help Center), Amazon Seller Central (Manage SAFE-T Claims / Seller Support), or your quick-commerce reconciliation portal.',
  ],
];

function Faq() {
  return (
    <section id="faq" className="mt-12 space-y-3 print:hidden">
      <h2 className="text-xl font-bold text-slate-900">Frequently asked questions</h2>
      <div className="grid gap-4 md:grid-cols-3">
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
          <button type="button" className="hover:underline cursor-pointer" onClick={() => jump('faq')}>
            FAQ
          </button>
          {email && (
            <a href={`mailto:${email}`} className="text-emerald-800 hover:underline">
              {email}
            </a>
          )}
          {wa && (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="text-emerald-800 hover:underline">
              WhatsApp
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}

function Lead() {
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [brand, setBrand] = useState('');
  const [orders, setOrders] = useState('');
  const [platforms, setPlatforms] = useState('');
  const [contact, setContact] = useState('');

  const summaryText = `Free 90-Day Audit Request\nBrand: ${brand}\nMonthly orders: ${orders}\nPlatforms: ${platforms}\nContact: ${contact}`;
  const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/[^\d]/g, '');
  const leadEmail = (import.meta.env.VITE_LEAD_EMAIL ?? '').trim();
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(summaryText)}`
    : '';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const id = import.meta.env.VITE_FORMSPREE_ID;
    const mail = import.meta.env.VITE_LEAD_EMAIL;

    if (id) {
      setSending(true);
      try {
        const res = await fetch(`https://formspree.io/f/${id}`, {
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
    } else if (mail) {
      window.location.href = `mailto:${mail}?subject=${encodeURIComponent('Free 90-day LeakGuard audit')}&body=${encodeURIComponent(summaryText)}`;
      setMsg('Opened your email app—click send, or copy the request text below.');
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
      <h2 className="text-xl font-bold text-slate-900">Want us to run a free 90-day audit for you?</h2>
      <p className="mt-1 text-sm text-slate-600">
        No marketplace login required—just exported CSVs. We highlight every unclaimed Order ID within 24 hours.
      </p>

      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input
          name="Brand name"
          placeholder="Brand name"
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
        <input
          name="Platforms used"
          placeholder="Platforms (Amazon, Flipkart, Blinkit…)"
          value={platforms}
          onChange={e => setPlatforms(e.target.value)}
          required
        />
        <input
          name="Email or WhatsApp"
          placeholder="Email or WhatsApp number"
          value={contact}
          onChange={e => setContact(e.target.value)}
          required
        />

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button type="submit" className="btn go" disabled={sending}>
            {sending ? 'Sending…' : 'Request free audit'}
          </button>
          {whatsappHref && (
            <a href={whatsappHref} target="_blank" rel="noreferrer" className="btn">
              Send on WhatsApp
            </a>
          )}
          {leadEmail && (
            <a
              href={`mailto:${leadEmail}?subject=${encodeURIComponent('Free 90-day LeakGuard audit')}&body=${encodeURIComponent(summaryText)}`}
              className="btn"
            >
              Email {leadEmail}
            </a>
          )}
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
