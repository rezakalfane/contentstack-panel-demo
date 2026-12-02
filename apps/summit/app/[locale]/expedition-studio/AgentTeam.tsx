// "Who does what": a plain-language description of every agent in the Expedition Studio, next to its live configuration and run history.
// The role texts are documentation of the design (the agents' instructions); versions, tools and run counts come from the snapshot.
type Agent = { title: string; version: number; active: boolean; tools: { name: string; type: string }[] };
type Exec = { agent: string; status: string };

const ROLES: Record<string, { step: string; role: string; gets: string; does: string; makes: string; never: string }> = {
  "Expedition Orchestrator": {
    step: "Coordinates",
    role: "The project lead. It runs the others in the right order and keeps the record.",
    gets: "The expedition brief (an entry in Contentstack): region, season, audience, theme, languages.",
    does: "Plans the mission, sends research and gear out in parallel, hands the results to the storyteller, asks the guardian to review, allows at most two revision rounds, and localizes only after a PASS. Writes its plan, the guardian's verdict and the final status into the brief.",
    makes: "An execution plan and a final status: PASS, FAIL or NEEDS_REVISION.",
    never: "Publishes or approves anything. Localizes a story the guardian has not passed.",
  },
  "Nature Researcher": {
    step: "1 · Research",
    role: "The fact-finder. It turns official park pages into sourced findings.",
    gets: "The brief and approved reference text taken from the park's official pages (the pages were extracted by a script outside Agent OS).",
    does: "Selects the relevant facts about habitats, wildlife, conservation and visitor rules. Every finding names its source page and says whether it is about Vanoise or a national rule. Anything the sources do not support is listed separately.",
    makes: "A list of sourced findings plus a list of claims it could not support.",
    never: "Invents species, numbers, regulations, trail conditions or weather.",
  },
  "Gear Specialist": {
    step: "1 · Gear",
    role: "The product expert. It matches real SUMMIT products to the trip.",
    gets: "The brief. Reads the product entries from Contentstack.",
    does: "Recommends products using only what is recorded: name, entry, price, gear type, capacity, activities. Leaves out gear that needs a rule it cannot source (the tent) and lists every missing specification.",
    makes: "Recommendations, exclusions with reasons, and a gap list.",
    never: "Invents specifications, prices or benefits.",
  },
  "Nature Storyteller": {
    step: "2 · Write",
    role: "The writer. It turns research and gear into an editorial story in SUMMIT's voice.",
    gets: "The brief, the researcher's findings and the gear report; on a revision, the guardian's issues.",
    does: "Writes one draft story in Contentstack (calm, concrete, field-guide tone, ending with a Sources section). When the guardian finds problems it revises the same entry instead of creating a new one.",
    makes: "A draft story entry, unpublished.",
    never: "Adds facts that are not in the findings, describes a product beyond its recorded fields, or touches any other entry.",
  },
  "Conservation Guardian": {
    step: "3 · Review",
    role: "The reviewer. It checks the story before anyone else sees it.",
    gets: "The story entry and the approved facts.",
    does: "Checks the story sentence by sentence against the facts, and for wildlife disturbance, environmental impact, unsafe advice, product claims and leftover tool markers. Defaults to FAIL when in doubt. On a PASS it moves the story to the Brand Check stage.",
    makes: "A verdict (PASS or FAIL), the number of sentences checked and a list of issues with severity.",
    never: "Edits the story, approves it, or publishes it.",
  },
  "Localization Specialist": {
    step: "4 · Translate",
    role: "The translator. It prepares the French and German editions.",
    gets: "A story that passed the review.",
    does: "Creates the fr-fr and de-de versions in natural editorial language, keeping place names, species, product names, prices, numbers and source links unchanged, and moves the story to the Review stage.",
    makes: "Localized draft entries, unpublished.",
    never: "Adds or removes facts, approves, or publishes.",
  },
};

const STATUS: Record<string, string> = { success: "ok", failed: "failed", blocked: "blocked" };

export function AgentTeam({ agents, executions }: { agents: Agent[]; executions: Exec[] }) {
  const order = ["Expedition Orchestrator", "Nature Researcher", "Gear Specialist", "Nature Storyteller", "Conservation Guardian", "Localization Specialist"];
  return (
    <div>
      <div className="xs-team">
        {order.map((name) => {
          const r = ROLES[name];
          const a = agents.find((x) => x.title === name);
          const runs = executions.filter((e) => e.agent === name);
          const last = runs.length ? runs[runs.length - 1].status : "none";
          return (
            <article key={name} className="xs-agent">
              <div className="xs-agent-top"><span className="xs-step">{r.step}</span><span className={`xs-pill xs-${last === "none" ? "none" : last}`}>{last === "none" ? "not run" : `last run ${STATUS[last] ?? last}`}</span></div>
              <h3>{name}</h3>
              <p className="xs-role">{r.role}</p>
              <dl>
                <dt>Receives</dt><dd>{r.gets}</dd>
                <dt>Does</dt><dd>{r.does}</dd>
                <dt>Produces</dt><dd>{r.makes}</dd>
                <dt>Never</dt><dd>{r.never}</dd>
              </dl>
              <p className="xs-small">{a ? `V${a.version} · ${runs.filter((e) => e.status === "success").length} of ${runs.length} runs ok · tools: ${a.tools.map((t) => t.name).join(", ")}` : ""}</p>
            </article>
          );
        })}
        <article className="xs-agent xs-human">
          <div className="xs-agent-top"><span className="xs-step">5 · Decide</span><span className="xs-pill">human</span></div>
          <h3>Human editor</h3>
          <p className="xs-role">The only one who can approve. No agent has permission to approve or publish.</p>
          <dl>
            <dt>Receives</dt><dd>Story drafts in en-us, fr-fr and de-de, at the Review stage in Contentstack.</dd>
            <dt>Does</dt><dd>Reads the drafts and the guardian's report, then moves the story to Approved or sends it back. Publishing is a separate, manual step.</dd>
          </dl>
        </article>
      </div>
    </div>
  );
}
