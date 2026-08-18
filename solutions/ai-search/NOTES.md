# AI-enhanced product search

`GET /products/search?q=` — Node `http` server. Catalogue categories are **Electronics / Audio / Accessories** only. No live Anthropic call in this submit (`complete` injected; missing key → keyword fallback). `npm test` is the evidence.

## Prompt + schema

Prompt (`buildExtractPrompt`): allowed categories listed **exactly**; if the user says a theme not in the list, `category` must be null and the word goes in `keywords`. Prices like “under a hundred bucks” → `maxPriceGbp: 100`.

JSON schema:

```
{ "category": string|null, "maxPriceGbp": number|null, "keywords": string[] }
```

`additionalProperties: false`. Parse strips markdown fences. Invalid JSON throws into fallback.

## LLM down / invalid JSON

Never 500 for extract failure. `searchProducts` catch → `keywordFallback` (tokens + regex/“hundred” price). Endpoint still 200 `{ products, meta }`. Unhandled errors in the HTTP wrapper still 200 with empty list (`safe_empty`) so the search UI does not crash.

Logging (`meta` + `logger.info`): raw prompt, raw LLM, extracted filters, relaxation, SQL-shaped string.

## Failure class (req 5) — not a generic try/catch

Query: **"something under a hundred bucks for gaming"**

Naive extractor (and many models) return `{ category: "gaming", maxPriceGbp: 100, keywords: ["gaming"] }`.

**Before:** `AND category = 'gaming'` → **0 rows**. Pulse Gaming Headset (£79, **Audio**) and Console Controller Grip (**Accessories**) exist but are invisible because `"gaming"` is not a catalogue category.

**After:** `relaxUnknownCategory` — if `category` ∉ `{Electronics, Audio, Accessories}`, **drop the equality filter** and append that token to `keywords`. Keep `maxPriceGbp`. Result includes Pulse Gaming Headset and Controller Grip; Mechanical Keyboard (£120) stays out.

This is **filter relaxation for unknown enum**, not “catch LLM error”. A valid JSON payload can still be wrong against the catalogue.

Prompt also instructs the model not to invent categories; the relaxer is the safety net when it does.

## Fallback vs relaxation

| Event | Path |
|---|---|
| LLM timeout / 429 / bad JSON | keyword fallback (no structured category) |
| Valid JSON, unknown category | keep price + keywords, demote category |
| LLM omitted | same as timeout |

Keep LLM off the critical path: search still works with `complete` throwing.
