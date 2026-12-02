import { INSPECTOR_ENABLED, inspectorStateWithActivity } from "@/lib/inspector/state";
import { currentPreviewQuery } from "@/lib/request";

/** Rendered by each page (pages always re-render on navigation), so the Experience Inspector gets the state resolved
 * for the current request. Demo mode only; nothing is rendered for normal visitors or in Live Preview. */
export async function InspectorStateScript() {
  if (!INSPECTOR_ENABLED || new URLSearchParams(await currentPreviewQuery()).get("live_preview")) return null;
  const state = await inspectorStateWithActivity();
  return <script type="application/json" data-inspector-state dangerouslySetInnerHTML={{ __html: JSON.stringify(state).replace(/</g, "\\u003c") }} />;
}
