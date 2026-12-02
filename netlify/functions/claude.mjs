// Netlify Function: server-side proxy to the Claude Messages API for the final eval round.
// - The API key stays in Netlify's environment (ANTHROPIC_API_KEY); it never reaches the browser.
// - Prompts are built here from the fixed eval set, so the endpoint cannot be used as a general Claude proxy.
// - Responses are streamed (server-sent events) to stay inside the synchronous-function time limit.

import { CASES, answerPrompt, gradePrompt } from '../../public/data/evalset.js';

export const config = { path: '/api/claude' };

// On Netlify credit-based plans the AI Gateway injects ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL;
// with your own key, the base URL falls back to Anthropic's API.
const API = `${(process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '')}/v1/messages`;
const ANSWER_MODEL = process.env.ANSWER_MODEL || 'claude-sonnet-5-5';
const GRADER_MODEL = process.env.GRADER_MODEL || 'claude-haiku-5-5';
const LIMIT = Number(process.env.RATE_LIMIT_PER_10MIN || 40);

// Best-effort, per-instance rate limit. Real protection is the spend limit set in the Anthropic Console.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

function allowedOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // same-origin GET/POST from some browsers omit it
  // Same host as the request survives project renames and custom domains.
  let sameHost = false;
  try { sameHost = new URL(origin).host === new URL(req.url).host; } catch { /* malformed origin */ }
  const allowed = [process.env.URL, process.env.DEPLOY_PRIME_URL, process.env.DEPLOY_URL].filter(Boolean);
  return sameHost || allowed.includes(origin) || origin.startsWith('http://localhost');
}

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export default async (req, context) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  if (!allowedOrigin(req)) return json(403, { error: 'Origin not allowed' });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: 'Invalid JSON' }); }
  // Lets the page show a clean "live evaluation off" state when no key is configured.
  if (body.task === 'status') return json(200, { live: Boolean(process.env.ANTHROPIC_API_KEY) });
  if (!process.env.ANTHROPIC_API_KEY) return json(503, { error: 'Live evaluation is not enabled on this deployment' });
  if (limited(context.ip || 'unknown')) return json(429, { error: 'Too many runs. Try again in a few minutes.' });
  const c = CASES.find((x) => x.id === body.id);
  if (!c) return json(400, { error: 'Unknown case' });

  let p, model, maxTokens;
  if (body.task === 'answer') {
    p = answerPrompt(c); model = ANSWER_MODEL; maxTokens = 3000; // headroom: current models may think before answering
  } else if (body.task === 'grade') {
    const answer = String(body.answer || '').slice(0, 4000);
    p = gradePrompt(c, answer); model = GRADER_MODEL; maxTokens = 2000;
  } else {
    return json(400, { error: 'Unknown task' });
  }

  const upstream = await fetch(API, {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      system: p.system,
      messages: [{ role: 'user', content: p.user }],
      stream: true,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    console.error('Anthropic API error', upstream.status, detail.slice(0, 500));
    return json(502, { error: `Claude API returned ${upstream.status}` });
  }

  // Pass the server-sent event stream straight through to the browser.
  return new Response(upstream.body, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
  });
};
