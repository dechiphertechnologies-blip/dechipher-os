"use client";
import dynamic from "next/dynamic";

/** The income and expenditure chart, drawn in the browser only: it needs the browser to measure and draw anyway,
 *  and keeping the chart library out of the server keeps the app within Cloudflare's Workers size limit. */
export const IncomeExpenseChart = dynamic(() => import("./charts").then((m) => m.IncomeExpenseChart), {
  ssr: false,
  loading: () => <div className="h-[258px] animate-pulse rounded-lg bg-surface" aria-hidden />,
});
