"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import logoMark from "../../public/logo-mark.png";

/**
 * Real market data: AUD/USD 15-minute bid candles, 22 Sep 2017 07:00–14:00 UTC
 * (open, high, low, close), built from the HistData ticks. They print left to
 * right like a replay, then the chart clears and starts again.
 */
const CANDLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.79324,0.79447,0.79312,0.79434],
  [0.79436,0.79454,0.79304,0.79375],
  [0.79377,0.79409,0.79343,0.79367],
  [0.79366,0.79459,0.79326,0.79453],
  [0.79456,0.79468,0.79355,0.79386],
  [0.79386,0.79514,0.79376,0.79497],
  [0.79500,0.79547,0.79484,0.79498],
  [0.79497,0.79545,0.79488,0.79527],
  [0.79531,0.79548,0.79505,0.79537],
  [0.79537,0.79546,0.79494,0.79506],
  [0.79506,0.79506,0.79436,0.79439],
  [0.79438,0.79444,0.79386,0.79404],
  [0.79403,0.79481,0.79393,0.79477],
  [0.79478,0.79612,0.79469,0.79602],
  [0.79599,0.79694,0.79594,0.79655],
  [0.79653,0.79728,0.79650,0.79725],
  [0.79726,0.79757,0.79652,0.79667],
  [0.79667,0.79694,0.79654,0.79658],
  [0.79655,0.79683,0.79638,0.79655],
  [0.79655,0.79694,0.79645,0.79688],
  [0.79690,0.79696,0.79633,0.79687],
  [0.79686,0.79693,0.79627,0.79689],
  [0.79688,0.79728,0.79679,0.79699],
  [0.79698,0.79737,0.79662,0.79664],
  [0.79663,0.79698,0.79645,0.79679],
  [0.79677,0.79726,0.79677,0.79714],
  [0.79715,0.79715,0.79632,0.79697],
  [0.79699,0.79734,0.79695,0.79723],
];
const CHART_W = 308;
const CHART_H = 64;
const SLOT = CHART_W / CANDLES.length;
const LOW = Math.min(...CANDLES.map((candle) => candle[2]));
const HIGH = Math.max(...CANDLES.map((candle) => candle[1]));
const y = (price: number) => 2 + ((HIGH - price) / (HIGH - LOW)) * (CHART_H - 4);
/** Seconds between one candle printing and the next. */
const PRINT_STEP = 0.11;

function ReplayCandles() {
  return (
    <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="mt-6 h-16 w-full" aria-hidden="true">
      {CANDLES.map(([open, high, low, close], index) => {
        const x = index * SLOT + SLOT / 2;
        const up = close >= open;
        const top = y(Math.max(open, close));
        const bodyH = Math.max(1, y(Math.min(open, close)) - top);
        return (
          <g
            key={index}
            className={`page-loader-candle ${up ? "text-brand-400" : "text-loss"}`}
            style={{ animationDelay: `${(index * PRINT_STEP).toFixed(2)}s` }}
          >
            <line x1={x} x2={x} y1={y(high)} y2={y(low)} stroke="currentColor" strokeWidth={1} opacity={0.75} />
            <rect x={x - SLOT * 0.32} y={top} width={SLOT * 0.64} height={bodyH} rx={1} fill="currentColor" />
          </g>
        );
      })}
    </svg>
  );
}

const MARKET_QUOTES = [
  "Trade the plan, not the noise.",
  "Patience is a position too.",
  "Risk first. Opportunity second.",
  "Preparation turns volatility into perspective.",
  "Consistency begins where impulse ends.",
  "Capital preserved is opportunity retained.",
  "The best decisions begin with a clear process.",
  "One disciplined setup is worth more than a hundred forced trades.",
] as const;

export function PageLoader({ message = "Loading…" }: { message?: string }) {
  const [quoteIndex, setQuoteIndex] = useState(0);

  useEffect(() => {
    setQuoteIndex(Math.floor(Math.random() * MARKET_QUOTES.length));
    const interval = window.setInterval(() => {
      setQuoteIndex((current) => {
        const offset = 1 + Math.floor(Math.random() * (MARKET_QUOTES.length - 1));
        return (current + offset) % MARKET_QUOTES.length;
      });
    }, 4200);
    return () => {
      window.clearInterval(interval);
    };
  }, []);

  return (
    <main
      className="page-loader fixed inset-0 z-[9999] grid min-h-[100dvh] place-items-center overflow-hidden bg-surface-950 p-6 text-slate-100"
      aria-label="Loading page"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="page-loader-grid pointer-events-none absolute inset-0 bg-grid-faint bg-[size:48px_48px] opacity-30" />
      <div className="page-loader-glow pointer-events-none absolute inset-0 bg-radial-brand" />

      <div className="page-loader-panel relative flex w-full max-w-[24rem] -translate-y-8 flex-col items-center rounded-3xl border border-white/10 bg-surface-900/75 px-6 py-8 text-center shadow-2xl backdrop-blur-xl sm:-translate-y-10 sm:px-8">
        <div className="page-loader-mark relative mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-brand-400/30 bg-surface-800 shadow-glow">
          <span className="absolute -inset-2 rounded-[1.35rem] border border-brand-400/10" />
          <Image
            src={logoMark}
            alt=""
            priority
            className="relative h-10 w-10 object-contain"
          />
        </div>

        <p className="page-loader-brand text-[11px] font-semibold uppercase tracking-[0.3em] text-brand-300">
          ForexTestLab
        </p>

        <ReplayCandles />

        <div className="page-loader-track mt-6 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div className="page-loader-progress h-full w-2/5 rounded-full bg-gradient-to-r from-brand-500 via-brand-300 to-accent-400" />
        </div>
        <p className="page-loader-message mt-3 text-xs font-medium text-slate-400">{message}</p>

        <div className="page-loader-footer mt-6 w-full border-t border-white/10 pt-5" aria-hidden="true">
          <blockquote
            key={quoteIndex}
            className="page-loader-quote min-h-10 text-sm font-medium leading-5 text-slate-300"
          >
            “{MARKET_QUOTES[quoteIndex]}”
          </blockquote>
          <p className="page-loader-caption mt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-300/70">
            Market mindset
          </p>
        </div>
      </div>
    </main>
  );
}
