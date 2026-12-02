"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface TrendPoint { label: string; value: number | null }

export function TrendChart({ data, name }: { data: TrendPoint[]; name: string }) {
  return (
    <div className="h-[170px] w-full" role="img" aria-label={`${name} over time: ${data.map((d) => `${d.label} ${d.value ?? "n/a"}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <defs>
            <linearGradient id="trend" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#6C5CE7" stopOpacity={0.22} />
              <stop offset="1" stopColor="#6C5CE7" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#EDF1F7" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#647696" }} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#647696" }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={{ fontSize: 12, borderRadius: 4, borderColor: "#DDE3EE" }} />
          <Area type="monotone" dataKey="value" name={name} stroke="#6C5CE7" strokeWidth={2.5} fill="url(#trend)" dot={{ r: 3, fill: "#6C5CE7" }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
