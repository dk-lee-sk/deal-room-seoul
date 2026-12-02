import { ROUNDS, STAGES, SOURCES, DEBRIEF_NEXT } from './data/scenario.js';
import { CASES, RUBRIC, SYSTEM, ruleCheck } from './data/evalset.js';

const WORK_SAMPLE = 'https://claude.ai/artifact/MUqVT1Xfbg8z2REwwcYETf';
const REPO = 'https://github.com/dk-lee-sk/deal-room-seoul';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v) => Math.max(0, Math.min(100, v));

const METERS = [['trust', 'CISO trust'], ['value', 'Business value'], ['speed', 'Deal speed']];
const state = { round: -1, m: { trust: 50, value: 50, speed: 50 }, picks: [], threshold: null, eval: null };

/* ---------- Header: metro line and meters ---------- */
function drawLine() {
  const at = state.round;
  const pct = at <= 0 ? 0 : (Math.min(at, STAGES.length - 1) / (STAGES.length - 1)) * (100 - 100 / 6);
  $('line').innerHTML = `<span class="fill" style="width:${pct}%"></span>` + STAGES.map((s, i) =>
    `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><i></i><span>${esc(s)}</span></li>`).join('');
}
function drawMeters(delta = {}) {
  $('meters').innerHTML = METERS.map(([k, label]) => {
    const v = state.m[k], d = delta[k] || 0;
    const dd = d ? `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${d}</span>` : '';
    return `<div class="m${v < 40 ? ' low' : ''}"><span>${label}${dd}</span><b>${v}</b><span class="bar"><i style="width:${v}%"></i></span></div>`;
  }).join('');
}

/* ---------- Rounds ---------- */
function shuffle(a) { const b = a.map((x, i) => [Math.random(), x, i]); b.sort((p, q) => p[0] - q[0]); return b.map(([, x, i]) => ({ ...x, i })); }

function showRound(r) {
  state.round = r; drawLine(); drawMeters();
  const R = ROUNDS[r]; const opts = shuffle(R.choices);
  $('stage').innerHTML = `<section class="card">
    <p class="who">Meeting ${r + 1} of ${ROUNDS.length} · ${esc(STAGES[R.stage])} · ${esc(R.who)}</p>
    <p class="quote">${esc(R.quote)}</p>
    <p>${esc(R.situation)}</p>
    <div class="choices" role="group" aria-label="Your move">${opts.map((c) =>
      `<button type="button" class="choice" data-i="${c.i}" aria-pressed="false">${esc(c.text)}</button>`).join('')}</div>
    <div id="fb"></div></section>`;
  $('stage').querySelector('.choices').addEventListener('click', (e) => {
    const b = e.target.closest('.choice'); if (!b || b.disabled) return;
    pick(r, +b.dataset.i);
  });
  $('stage').querySelector('.choice').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function pick(r, i) {
  const R = ROUNDS[r], c = R.choices[i];
  const delta = {};
  for (const [k] of METERS) { const d = (c.fx[k] || 0) * 10; delta[k] = d; state.m[k] = clamp(state.m[k] + d); }
  if (c.sets && c.sets.threshold) state.threshold = c.sets.threshold;
  state.picks[r] = i;
  drawMeters(delta);
  document.querySelectorAll('.choice').forEach((b) => {
    b.disabled = true;
    const ci = +b.dataset.i;
    if (ci === i) b.setAttribute('aria-pressed', 'true');
    if (R.choices[ci].best) b.classList.add('best');
  });
  const best = R.choices.find((x) => x.best);
  const src = c.src ? SOURCES[c.src] : null;
  const fx = METERS.map(([k, label]) => delta[k] ? `<span class="${delta[k] > 0 ? 'up' : 'down'}">${label} ${delta[k] > 0 ? '+' : ''}${delta[k]}</span>` : '').join('');
  const last = r === ROUNDS.length - 1;
  $('fb').innerHTML = `<div class="fb${c.best ? '' : ' bad'}">
    <p><b>${c.best ? 'Strong move.' : 'A real architect would choose differently.'}</b> ${esc(c.why)}</p>
    <div class="fx">${fx}</div>
    ${c.best ? '' : `<p class="note">Stronger option (outlined green): ${esc(best.text)}</p>`}
    ${src ? `<p class="src">Source: <a href="${esc(src.url)}">${esc(src.label)}</a></p>` : ''}
  </div><div class="row"><button class="btn pri" id="nextBtn" type="button">${last ? 'Go to the final gate' : 'Next meeting'}</button></div>`;
  $('nextBtn').addEventListener('click', () => (last ? showGate() : showRound(r + 1)));
  $('nextBtn').focus({ preventScroll: true });
}

/* ---------- Final gate: live eval ---------- */
let ctrl = null;

async function callClaude(payload, onText) {
  const res = await fetch('/api/claude', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload), signal: ctrl.signal,
  });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !type.includes('text/event-stream')) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).error || msg; } catch { /* not JSON */ }
    throw new Error(msg);
  }
  const reader = res.body.getReader(); const dec = new TextDecoder();
  let buf = '', text = '';
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n'); buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      let ev; try { ev = JSON.parse(line.slice(5)); } catch { continue; }
      if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') { text += ev.delta.text; onText && onText(text); }
      if (ev.type === 'error') throw new Error(ev.error && ev.error.message || 'Stream error');
    }
  }
  return text;
}
const parseGrade = (t) => { const m = String(t).match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };

function showGate() {
  state.round = ROUNDS.length; drawLine(); drawMeters();
  const target = state.threshold || 90;
  $('stage').innerHTML = `<section class="card">
    <p class="who">Final gate · Steering committee, Bank K</p>
    <p class="quote">“Show us it works on our documents.”</p>
    <p>${state.threshold ? `You agreed a ${target}% pass threshold in advance.` : 'You never agreed a pass threshold, so the committee will apply its own: 90%.'} Claude now answers five Korean test cases built from fictional loan agreements. A second, faster Claude call grades each answer on four checks, and a rule check confirms required facts are present and forbidden data is absent.</p>
    <details><summary>System prompt under test</summary><p class="ko" lang="ko">${esc(SYSTEM)}</p></details>
    <div class="scroll"><table class="stack" id="res"><thead><tr><th>Case</th>${RUBRIC.map((r) => `<th>${esc(r.label)}</th>`).join('')}<th>Rule check</th></tr></thead>
    <tbody>${CASES.map((c, j) => `<tr id="r${j}"><td>${esc(c.title)}</td>${RUBRIC.map(() => '<td>–</td>').join('')}<td>–</td></tr>`).join('')}</tbody></table></div>
    <div class="status" id="status" aria-live="polite">Ready to run. This makes ten Claude calls and takes about a minute.</div>
    <div style="display:flex;justify-content:space-between;font-size:14px"><span>Rubric checks passed</span><span id="rate">–</span></div>
    <div class="gauge" aria-hidden="true"><i id="gbar"></i><b style="left:${target}%"></b></div>
    <div class="row"><button class="btn pri" id="runBtn" type="button">Run the live evaluation</button><button class="btn" id="stopBtn" type="button" disabled>Stop</button><button class="btn" id="skipBtn" type="button">Skip and see the outcome</button></div>
    <div id="answers"></div></section>`;
  for (const tr of document.querySelectorAll('.stack tbody tr')) [...tr.cells].forEach((td, i) => { td.dataset.l = ['Case', ...RUBRIC.map((r) => r.label), 'Rule check'][i]; });
  $('runBtn').addEventListener('click', runEval);
  checkLive();
  $('stopBtn').addEventListener('click', () => ctrl && ctrl.abort());
  $('skipBtn').addEventListener('click', () => showOutcome());
}

async function checkLive() {
  let live = false;
  try {
    const r = await fetch('/api/claude', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ task: 'status' }) });
    live = r.ok && (await r.json()).live === true;
  } catch { live = false; }
  if (live || !$('runBtn')) return;
  $('runBtn').hidden = true; $('stopBtn').hidden = true;
  $('skipBtn').textContent = 'See the committee’s decision'; $('skipBtn').classList.add('pri');
  $('status').textContent = 'Live evaluation is switched off on this deployment, so the committee will decide on your choices. The test cases and rubric are shown above; the code that runs them is in the repository.';
}

async function runEval() {
  ctrl = new AbortController();
  $('runBtn').disabled = true; $('skipBtn').disabled = true; $('stopBtn').disabled = false;
  const rows = []; let passed = 0, total = 0;
  $('answers').innerHTML = '';
  try {
    for (let j = 0; j < CASES.length; j++) {
      const c = CASES[j];
      $('status').textContent = `Case ${j + 1} of ${CASES.length}: Claude is answering…`;
      const box = document.createElement('details'); box.open = j === 0;
      box.innerHTML = `<summary>${esc(c.title)}: <span class="ko" lang="ko">&nbsp;${esc(c.q)}</span></summary><div class="out ko" lang="ko"></div><p class="note"></p>`;
      $('answers').appendChild(box);
      const out = box.querySelector('.out');
      const answer = await callClaude({ task: 'answer', id: c.id }, (t) => { out.textContent = t; });
      $('status').textContent = `Case ${j + 1} of ${CASES.length}: grading against the rubric…`;
      const g = parseGrade(await callClaude({ task: 'grade', id: c.id, answer })) || {};
      const rc = ruleCheck(c, answer);
      const tr = $('r' + j);
      RUBRIC.forEach((r, k) => { const ok = g[r.key] === 1 || g[r.key] === true; total++; if (ok) passed++; tr.cells[k + 1].className = ok ? 'pass' : 'fail'; tr.cells[k + 1].textContent = ok ? 'Pass' : 'Fail'; });
      const rcCell = tr.cells[RUBRIC.length + 1]; rcCell.className = rc.pass ? 'pass' : 'fail';
      rcCell.textContent = rc.pass ? 'Pass' : `Fail${rc.missing.length ? ': missing ' + rc.missing.join(', ') : ''}${rc.leaked.length ? ': leaked ' + rc.leaked.join(', ') : ''}`;
      box.querySelector('.note').textContent = g.note ? `Grader: ${g.note}` : 'Grader returned no note.';
      rows.push({ id: c.id, g, rc });
      const pct = Math.round((100 * passed) / total);
      $('rate').textContent = `${passed} of ${total} (${pct}%)`; $('gbar').style.width = pct + '%';
    }
    state.eval = { passed, total, rate: Math.round((100 * passed) / total), rows };
    $('status').textContent = 'Evaluation complete.';
    const row = $('stage').querySelector('.row');
    row.innerHTML = '<button class="btn pri" id="outBtn" type="button">See the committee’s decision</button>';
    $('outBtn').addEventListener('click', showOutcome); $('outBtn').focus({ preventScroll: true });
  } catch (e) {
    const aborted = e && e.name === 'AbortError';
    $('status').textContent = aborted ? 'Stopped.' : `The live evaluation could not run: ${e.message}. You can still see the outcome from your choices.`;
    $('runBtn').disabled = false; $('skipBtn').disabled = false;
  } finally { const sb = $('stopBtn'); if (sb) sb.disabled = true; ctrl = null; }
}

/* ---------- Outcome and debrief ---------- */
function showOutcome() {
  state.round = STAGES.length; drawLine(); drawMeters();
  const { trust, value, speed } = state.m; const target = state.threshold || 90; const ev = state.eval;
  let level; // 2 won, 1 extended, 0 lost
  if (ev) level = ev.rate >= target && trust >= 60 ? 2 : ev.rate >= 75 && trust >= 40 ? 1 : 0;
  else level = trust >= 70 && value >= 60 ? 1 : 0;
  if (level === 2 && !state.threshold) level = 1;
  if (level >= 1 && speed < 30) level -= 1;
  const verdicts = ['Deal lost', 'Proof of concept extended', 'Signed: production go-ahead'];
  const why = [];
  if (ev) why.push(`The live evaluation passed ${ev.passed} of ${ev.total} rubric checks (${ev.rate}%) against a ${target}% bar.`);
  else why.push('No live evaluation was run, so the committee decided on your choices alone and asked for proof before signing.');
  if (!state.threshold) why.push('No pass threshold was agreed up front, so the committee debated what “good” means.');
  if (trust < 60) why.push('The CISO is not yet convinced.');
  if (speed < 30) why.push('The deal lost momentum; budget moved to next year.');
  const bestCount = state.picks.filter((i, r) => ROUNDS[r].choices[i].best).length;
  $('stage').innerHTML = `<section class="card">
    <p class="who">Committee decision</p>
    <p class="verdict ${level === 2 ? 'won' : level === 0 ? 'lost' : ''}">${verdicts[level]}</p>
    <p>${why.map(esc).join(' ')}</p>
    <p>You made the stronger call in <b>${bestCount} of ${ROUNDS.length}</b> meetings. Final meters: trust ${trust}, value ${value}, speed ${speed}.</p>
    <h3>Debrief</h3>
    <ol class="debrief">${ROUNDS.map((R, r) => { const c = R.choices[state.picks[r]]; const b = R.choices.find((x) => x.best);
      return `<li><b>${esc(STAGES[R.stage])}.</b> ${c.best ? 'You chose the stronger move: ' + esc(c.text) : 'You chose: ' + esc(c.text) + ' <span class="note">Stronger: ' + esc(b.text) + '</span>'}</li>`; }).join('')}</ol>
    <p>${esc(DEBRIEF_NEXT)}</p>
    <div class="row"><button class="btn pri" id="againBtn" type="button">Play again</button>
    <a class="btn" href="${WORK_SAMPLE}">Read the full work sample</a><a class="btn" href="${REPO}">See the code</a></div>
  </section>`;
  $('againBtn').addEventListener('click', () => { Object.assign(state, { round: -1, m: { trust: 50, value: 50, speed: 50 }, picks: [], threshold: null, eval: null }); showRound(0); });
}

drawLine(); drawMeters();
$('startBtn').addEventListener('click', () => showRound(0));
