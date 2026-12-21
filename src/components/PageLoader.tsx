"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import logoMark from "../../public/logo-mark.png";

/**
 * Real market data: eight USD/CAD 15-minute bid candles from 27 Dec 2017,
 * starting 21:00 UTC (open, high, low, close), built from the HistData ticks.
 * A bull flag: a rally, a short pullback, then a push to new highs.
 */
const CANDLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [1.26412, 1.26443, 1.26410, 1.26437],
  [1.26435, 1.26492, 1.26425, 1.26481],
  [1.26480, 1.26567, 1.26456, 1.26563],
  [1.26565, 1.26567, 1.26498, 1.26522],
  [1.26527, 1.26544, 1.26455, 1.26471],
  [1.26467, 1.26509, 1.26466, 1.26507],
  [1.26507, 1.26546, 1.26506, 1.26546],
  [1.26544, 1.26583, 1.26531, 1.26583],
];
const SLOT = 14;
const BODY = 7;
const CHART_W = SLOT * CANDLES.length;
const CHART_H = 52;
const LOW = Math.min(...CANDLES.map((candle) => candle[2]));
const HIGH = Math.max(...CANDLES.map((candle) => candle[1]));
const y = (price: number) => 1 + ((HIGH - price) / (HIGH - LOW)) * (CHART_H - 2);

function RealCandles() {
  return (
    <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} width={CHART_W} height={CHART_H} className="mx-auto mt-6 block" aria-hidden="true">
      {CANDLES.map(([open, high, low, close], index) => {
        const x = index * SLOT + SLOT / 2;
        const top = y(Math.max(open, close));
        return (
          <g
            key={index}
            className={`page-loader-candle ${close >= open ? "text-brand-400" : "text-loss"}`}
            style={{ animationDelay: `${index * 120}ms` }}
          >
            <line x1={x} x2={x} y1={y(high)} y2={y(low)} stroke="currentColor" strokeWidth={1} opacity={0.7} />
            <rect x={x - BODY / 2} y={top} width={BODY} height={Math.max(2, y(Math.min(open, close)) - top)} rx={1} fill="currentColor" />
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

        <RealCandles />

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
