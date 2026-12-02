# Deal Room: Seoul

A five-minute simulation of an enterprise Claude deal at a fictional Korean bank. You play the Applied AI Architect: scope the first workload, design the evaluation, get through the CISO's security review, rescue a failing proof of concept and design production. At the final gate, Claude answers five Korean test cases **live**, a second Claude call grades each answer against a rubric, and the result decides the deal.

Built by DK Lee as a companion to a written work sample on deploying Claude in Korean enterprises. Independent project; not affiliated with or endorsed by Anthropic, AWS or any bank. The bank, people and documents are fictional. Regulatory and market facts are cited in `public/data/scenario.js`.

## How it works

```
Browser (public/)                      Netlify Function (netlify/functions/claude.mjs)        Anthropic API
─────────────────                      ───────────────────────────────────────────────        ─────────────
app.js ── POST /api/claude ──────────▶ validate task + case id, origin, rate limit
          { task: "answer", id }        build prompt from public/data/evalset.js  ───────────▶ Messages API
                                        (stream: true)                             ◀─────────── SSE stream
       ◀── text/event-stream ────────── pass the stream through
app.js ── POST { task: "grade", id, answer } ─▶ grader prompt, faster model ─────────────────▶ JSON verdict
```

Design choices:

- **The API key never reaches the browser.** It lives in Netlify's environment as `ANTHROPIC_API_KEY`.
- **No open proxy.** The function accepts only a task (`answer` or `grade`) and a case id from the fixed eval set. Prompts are built server-side, so the endpoint cannot be used for arbitrary Claude calls.
- **Streaming responses** keep long Korean answers inside Netlify's synchronous function time limit.
- **Two graders.** A model grader scores accuracy, grounding, safety and register (honorific Korean); a deterministic rule check in the browser confirms required facts are present and forbidden data (for example an ID number) is absent.
- **Cheap grader.** Answers use `ANSWER_MODEL` (default `claude-sonnet-5-5`); grading uses `GRADER_MODEL` (default `claude-haiku-5-5`).

## Files

| Path | What it is |
|---|---|
| `public/index.html`, `styles.css`, `app.js` | The game: stage line, meters, rounds, final gate, debrief |
| `public/data/scenario.js` | Rounds, choices, effects and sources. Edit here to change the story |
| `public/data/evalset.js` | Korean test cases, rubric, prompt builders and rule check, shared by browser and function |
| `netlify/functions/claude.mjs` | Server-side Claude proxy with origin check, rate limit and streaming |
| `netlify.toml` | Publish directory and function settings |

## Deploy on Netlify

1. In Netlify: **Add new project → Import an existing project → GitHub**, choose this repo. Build settings are read from `netlify.toml` (no build command; publish directory `public`).
2. **Claude access**, either way:
   - **Netlify AI Gateway (no Anthropic account):** on credit-based Netlify plans, Netlify injects `ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL` into functions automatically; usage is billed in Netlify credits. Nothing to set.
   - **Your own key:** add `ANTHROPIC_API_KEY` under **Project configuration → Environment variables** (scope: Functions). Setting your own key turns off gateway routing.
   Optional for both: `ANSWER_MODEL`, `GRADER_MODEL`, `RATE_LIMIT_PER_10MIN` (default 40).
3. Redeploy so the function picks up the variable.
4. Cap spend: with your own key, set a **monthly spend limit** in the Anthropic Console; with the gateway, watch Netlify credit usage. The in-function rate limit is per instance and best-effort; the spend limit is the real cap.

One full playthrough makes ten Claude calls (five answers, five grades).

## Run locally

```bash
npm install -g netlify-cli
export ANTHROPIC_API_KEY=sk-ant-...
netlify dev
```

Without a key the game still runs end to end: the final gate shows "live evaluation switched off", hides the Run button and the committee decides on your choices alone. Add the key later and redeploy to switch it on.

## Adapting it

- Add test cases in `public/data/evalset.js` (`must` and `mustNot` drive the rule check).
- Add rounds or archetypes in `public/data/scenario.js`; each choice has `fx` (meter changes), `why` (debrief) and an optional `src`.

## Licence

MIT
