import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

import { PINE_TRADEMARK_NOTICE, TRIAL_SIGN_UP_PATH } from "@/lib/site";

const PINE_FEATURES = [
  "Runs Pine Script\u2122 v6 strategies and indicators.",
  "Pine Editor docked beside the replay chart, with script inputs and colours you can change.",
  "Indicators draw on the chart as you replay, including other markets and lower timeframes through request.security().",
  "Strategy tests on years of history on 15m, 1h, 4h and daily charts.",
  "On 33 markets, real ticks decide where stops, targets and orders fill inside each candle.",
  "An AI assistant writes, edits and fixes scripts, and explains your test results.",
] as const;

const PINE_SAMPLE = [
  ["c", "//@version=6"],
  ["k", 'strategy("EMA cross", overlay = true)'],
  ["p", "fast = ta.ema(close, 20)"],
  ["p", "slow = ta.ema(close, 50)"],
  ["k", "if ta.crossover(fast, slow)"],
  ["p", '    strategy.entry("Long", strategy.long)'],
  ["k", "if ta.crossunder(fast, slow)"],
  ["p", '    strategy.close("Long")'],
] as const;

function PinePreview() {
  return <div className="overflow-hidden rounded-2xl border border-white/10 bg-surface-950/80 shadow-[0_30px_80px_-50px_rgba(45,212,191,.45)]">
    <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5"><span className="text-xs font-semibold text-white">Pine Editor</span><span className="rounded-full bg-brand-400/15 px-2 py-0.5 text-[10px] font-semibold text-brand-300">v6</span></div>
    <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-6">{PINE_SAMPLE.map(([kind, line], index) => <div key={index} className="flex gap-4"><span className="w-4 shrink-0 select-none text-right text-slate-600">{index + 1}</span><span className={kind === "c" ? "text-slate-500" : kind === "k" ? "text-brand-300" : "text-slate-200"}>{line}</span></div>)}</pre>
    <div className="grid grid-cols-3 gap-px border-t border-white/10 bg-white/10 text-center">{[["Trades", "148"], ["Win rate", "44%"], ["Profit factor", "1.38"]].map(([label, value]) => <div key={label} className="bg-surface-950 px-3 py-3"><p className="text-[10px] uppercase tracking-[.14em] text-slate-500">{label}</p><p className="mt-1 font-mono text-sm text-white">{value}</p></div>)}</div>
    <p className="border-t border-white/10 px-4 py-2 text-[10px] text-slate-500">Example script and results for illustration only.</p>
  </div>;
}

/** Pine Script section shared by the homepage and the Features page. */
export function PineShowcase() {
  return <section id="pine-script" className="scroll-mt-24 border-t border-white/10 py-16 sm:py-24"><div className="container-page grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-brand-300">Pine Script&trade; in Strategy Lab</p><h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">Bring your Pine scripts. Test them on real history.</h2><p className="mt-4 max-w-xl text-base leading-7 text-slate-400">Paste a strategy or indicator you wrote or are allowed to use. Run it on the replay chart, test it across years of data, and read the results beside your manual sessions.</p><ul className="mt-5 space-y-2.5">{PINE_FEATURES.map((item) => <li key={item} className="flex gap-2.5 text-sm leading-6 text-slate-300"><Check size={15} className="mt-1 shrink-0 text-brand-300" aria-hidden />{item}</li>)}</ul><div className="mt-7 flex flex-wrap gap-3"><Link href={TRIAL_SIGN_UP_PATH} className="btn-primary">Try it free <ArrowRight size={16} aria-hidden /></Link><Link href="/pricing" className="btn-secondary">Compare plans</Link></div><p className="mt-5 text-xs text-slate-500">{PINE_TRADEMARK_NOTICE}</p></div>
        <PinePreview />
      </div></section>;
}
