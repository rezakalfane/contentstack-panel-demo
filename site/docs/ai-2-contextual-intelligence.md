# AI-2: Contentstack-managed contextual intelligence

The Ask AI assistant (AI-1) now takes its page-specific welcome, suggested questions and retrieval hints from Contentstack.
The assistant itself, its panel, streaming, citations and conversation handling are unchanged. Atlas Knowledge is not modified.

## Contentstack model

| Change | Where | Kind |
|---|---|---|
| New global field `assistant_configuration` | stack | additive |
| New field `assistant` (that global field) | content type `page` (page override) | additive |
| New field `assistant` (that global field) | content type `site_settings` (global defaults, a singleton) | additive |

No content type was added (the stack is at its cap of 10), nothing was renamed or removed. The model source is `contentstack/model/_generate.py`.

`assistant_configuration` fields (all optional except that `enabled` defaults to true):

| Field | Type | Localized | Used for |
|---|---|---|---|
| `enabled` | Boolean | no | Offer the assistant on this page. `false` hides the Ask AI button there. |
| `welcome_title` | Text | yes | Heading of the welcome state. |
| `welcome_description` | Text (multiline) | yes | Intro under the heading. |
| `suggested_questions` | Text, repeating | yes | Suggested prompts. Up to 6 are shown. |
| `context_label` | Text | yes | Name of the product or topic, shown as a chip and used as the retrieval label. |
| `context_summary` | Text (multiline) | yes | One short editorial line in the welcome state. |
| `documentation_topics` | Text, repeating | yes | Retrieval hints (see below). Write them in English: the documentation is English. |
| `assistant_cta_label` | Text | yes | Optional button in the welcome state. It asks "Give me an overview of <context label>". Needs a context label. |

Three minimal `page` entries were added so the product contexts exist: `/products/personalize`, `/products/visual-editor`, `/products/automate`
(EN, FR, DE, one hero and one text block each, taxonomy `products`). They are ordinary page entries served by one route,
`app/[locale]/products/[product]/page.tsx`.

## Configuration hierarchy

```
safe application defaults        strings.ts, suggestions.ts       (lowest)
        │ overridden, field by field, by
global defaults                  site_settings.assistant
        │ overridden, field by field, by
page configuration               page.assistant                    (highest)
        ▼
resolved configuration           lib/assistant/config.ts: resolveAssistantConfig()
```

1. A page value beats the global default. A missing or empty field inherits the next layer. Lists are replaced, not merged.
2. Text is sanitised first (markup removed, control characters removed, bounded). A field that is empty afterwards counts as missing.
3. `enabled`: only a real boolean counts; a page value beats the default; nothing set means on.
4. Missing locale: Contentstack's own fallback applies (the existing Launchpad behaviour: `de-de` and `fr-fr` fall back to `en-us`). The resolver never sees a locale gap.
5. No CMS configuration (or a failed fetch): the safe defaults apply. The previous fixed suggestions remain as that last layer.
6. An empty question list never breaks the interface: it falls through to the next layer, and if a layer is missing everywhere the section is simply not drawn.

There is one source per layer and no second place to configure the same thing.

## How the page context reaches the assistant

1. Each page already fetches its own entry. A server component, `AssistantPageConfig`, resolves the configuration from that entry and the cached site settings (no extra Contentstack request) and hands it to the browser.
2. A tiny store holds the registration for the page being viewed. On a route change the new page registers and the panel updates in place; the conversation, the open panel and the scroll position are untouched.
3. Each question carries `{page, locale, pageType, product, knowledgeScope}` (validated, all derived from the URL) and an opaque `contextToken`.
4. The adapter verifies the token and appends the hint to the question (below). It never reads label or topics from the request body.

Current-page context is kept visibly apart from the earlier conversation: when the visitor moves to a page with a different context, a "Now viewing: <context>" marker is added to the transcript. Earlier messages are never edited.

## Retrieval guidance

The Ask API has no context parameter, so the only safe channel is the question text. The adapter appends one bounded parenthesis after the unchanged question:

```
How should workflow errors be handled?

(Page context: Contentstack Automate; related topics: workflows, webhooks, error handling)
```

- The question comes first and is never replaced. The hint holds no instruction, restricts nothing and is omitted when the question already names the context.
- At most 6 topics of 40 characters, plain letters, digits and basic separators only; phrases that read as instructions are dropped.
- The collection, provider, model, mode and language are fixed by the adapter as before. Atlas Knowledge's retrieval, ranking and citation checks are unchanged. There is no extra model call.
- The hint is stripped again when a conversation is restored, so a visitor never sees it in their own messages.

## Security boundaries

- CMS content is untrusted. It is sanitised on the server when resolved, rendered as text only (never HTML or Markdown), and sanitised again when the adapter verifies the token.
- The retrieval hint cannot be written by the browser. The server that rendered the page signs it (HMAC, with the adapter's secret, bound to the page and locale, or to the locale for the global defaults). A missing, forged, altered or foreign token is ignored and the question goes out with only the allowlisted product label.
- `knowledgeScope` must equal `contentstack-documentation`; the collection is a server constant. No CMS field can select a collection, a model or a provider, or reach a system prompt.
- Unknown fields in the request body (including any `contextLabel`, `topics` or `hint`) are refused.

## Editing the assistant in Contentstack

- **All pages:** open the *Site settings* entry, "Assistant defaults".
- **One page:** open the page entry, "Assistant configuration". Fill only what should differ; leave the rest empty to inherit.
- **Suggested questions:** one question per entry, written as a visitor would ask it. Change them in each locale you maintain; an unlocalised locale shows the English ones.
- **Turn the assistant off on a page:** untick "Show the assistant on this page".
- Changes show after the entry is published, with no deployment.

## Provisioning

`contentstack/assistant/provision_assistant.py` (stdlib only, dry run by default). See its docstring. It creates the global field if missing, appends
the `assistant` field to the schema the stack already has (existing and editor-added fields are sent back unchanged), and fills the field of existing
entries only where no assistant values exist, only in locales that already have a localized version. With `--publish` it publishes only entries that had no unpublished changes.
`--keys a,b` limits entry filling to some entries (used for a canary). Publishing compares the latest content with the published version's content and publishes only when they are identical apart from the new field. `contentstack/assistant/roundtrip_check.py` demonstrates an editorial round-trip (change one welcome field, publish, see it in Launchpad, restore). New product pages come from `seed.py --mode content --run`, which creates missing entries and leaves existing ones alone.
Tests: `python3 -m unittest discover -s contentstack/assistant`.

## Fallbacks

| Situation | Result |
|---|---|
| Contentstack unreachable or entry missing | Safe defaults; assistant keeps working |
| Page has no `assistant` value | Global defaults, then safe defaults |
| Token missing/invalid | Question sent with the product label only (AI-1 behaviour) |
| Page sets `enabled = false` | No Ask AI button; the conversation is kept for other pages |
| Locale not authored | Contentstack falls back to English |

## Future Personalize integration points

`assistant_configuration` is a global field, so Personalize can vary it per audience with entry variants of `page` / `site_settings` (for example a different welcome and questions for `new_partner` and `elite_partner`). The page already receives the variant-resolved entry, so no code change would be needed. Not done in AI-2 (no Personalize changes).
