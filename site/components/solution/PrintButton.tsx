"use client";
export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="rounded-full bg-ameth px-4 py-1.5 font-semibold text-ink hover:bg-ameth-light">Print / Save as PDF</button>;
}
