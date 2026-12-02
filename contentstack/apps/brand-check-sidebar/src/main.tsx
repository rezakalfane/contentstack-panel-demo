import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import ContentstackAppSDK from "@contentstack/app-sdk";
import { runChecks, type Check, type EntryLike } from "./checks";

const COLOR = { pass: "#1a7f4b", warn: "#b26a00", fail: "#c0392b" } as const;
const MARK = { pass: "OK", warn: "CHECK", fail: "FIX" } as const;

function App() {
  const [state, setState] = useState<{ checks: Check[]; stage?: string; locale?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let off: (() => void) | undefined;
    ContentstackAppSDK.init().then((sdk: any) => {
      const sidebar = sdk.location?.SidebarWidget;
      if (!sidebar) { setError("Not opened in the Entry Sidebar location (SDK location missing)."); return; }
      const read = () => {
        const data = (sidebar.entry?.getData?.() ?? {}) as Record<string, any>;
        const e: EntryLike = { locale: data.locale ?? sidebar.entry?.locale, title: data.title, kicker: data.kicker, summary: data.summary, body: typeof data.body === "string" ? data.body : "" };
        setState({ checks: runChecks(e), locale: e.locale, stage: data?._workflow?.workflow_stage?.name ?? data?._workflow?.name });
        sidebar.frame?.updateHeight?.();
      };
      read();
      sidebar.entry?.onSave?.(read);
      sidebar.entry?.onChange?.(read);
      off = () => {};
    }).catch((e: unknown) => setError(String(e)));
    return () => off?.();
  }, []);

  if (error) return <p style={{ color: COLOR.fail, font: "13px system-ui" }}>{error}</p>;
  if (!state) return <p style={{ font: "13px system-ui" }}>Loading entry...</p>;
  return (
    <div style={{ font: "13px/1.4 system-ui", padding: 4 }}>
      <p style={{ margin: "0 0 8px", color: "#555" }}>Workflow stage: <b>{state.stage ?? "not exposed by the SDK"}</b>{state.locale ? ` · ${state.locale}` : ""}</p>
      {state.checks.map((c) => (
        <div key={c.id} style={{ padding: "6px 0", borderTop: "1px solid #e6e6e6" }}>
          <span style={{ color: COLOR[c.level], fontWeight: 700, marginRight: 6 }}>{MARK[c.level]}</span>{c.label}
          <div style={{ color: "#666", marginLeft: 0 }}>{c.detail}</div>
        </div>
      ))}
      <p style={{ margin: "10px 0 0", color: "#888", fontSize: 11 }}>Plain rules, no AI. Read-only: this app never edits or publishes.</p>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
