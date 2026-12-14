// Adds hand-written pages that don't live in the Obsidian vault (practice exams and essay tools) to Walker's Law Library.
//
//   node lawlibrary-extras.mjs          apply to the library that is already built
//   (build-lawlibrary.mjs calls applyExtras() after every vault build)
//
// Sources live in tools/lawlibrary-extras/<course>/. The file's extension says what it is:
//
// <slug>.txt  a multiple-choice practice exam:
//
//   title: Practice Exam 1
//   intro: One paragraph shown above the questions.
//   ===
//   topic: Offer and acceptance
//   Question stem. A blank line starts a new paragraph.
//   A) Wrong choice
//   = Why it is wrong. (A leading "Correct." or "Incorrect." is dropped; the page adds the label.)
//   B*) Right choice (the * marks the answer)
//   = Why it is right.
//   ===
//   ...next question
//
// <slug>.essays  an essay question generator (a deck of essay prompts, one shown at a time):
//
//   title: Essay Question Generator
//   intro: One paragraph shown above the generator.
//   (optional) description: the page's meta description; sub: the line under "Your prompt will appear here";
//   always: the "Every answer also" checklist, items separated by ;
//   ===
//   name: The Food Truck Lease
//   time: 45 minutes
//   areas: Formation; Statute of frauds; Remedies
//   Fact paragraph. A blank line starts a new paragraph.
//   > Quoted contract language (a run of > lines is one quoted paragraph)
//   ? The call of the question (one line per question asked)
//   ---
//   # First issue a strong answer covers
//   - A point to hit (a line that doesn't start with "- " continues the point above)
//   # Next issue
//   - ...
//   ! The bottom line a strong answer reaches.
//   ===
//   ...next prompt
//
// <slug>.flow.json  an interactive flowchart: { title, intro, start, phases: [{ id, name }], nodes: [...] }.
//   Each node: { id, phase, type: start|step|decision|end, title (short, drawn in the chart), heading?, ask?,
//   body: [paragraphs; "- " lines become bullets], write?, next? | branches?: [{ label, to }], side? }.
//   Nodes are drawn top to bottom in order. A "side" node sits to the right of the main node above it and
//   must lead to the next main node. Any other jump is drawn down (or up) the left margin.
//
// *text* renders as italics. Every page becomes a note in the course's ring (JOIN_RING below, else its own
// "Practice Exams" ring); the reader (lawlibrary/app.js) makes them interactive.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'lawlibrary-extras');
const GROUP = 'Practice Exams';
// Courses whose extras join an existing orbit ring instead of getting their own (key = the vault folder of that ring).
// Contracts: the innermost, gold (citrine) ring, next to the study guides.
const JOIN_RING = { contracts: 'Formal Notes/Study Guides', property: 'Formal Notes/Study Guides', torts: 'Formal Notes/Study Guides' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const inline = (s) => esc(s).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
const LETTERS = 'ABCDEFGH';
const readHead = (raw) => {
  const head = {};
  for (const line of raw.split('\n')) { const m = /^(\w+):\s*(.*)$/.exec(line); if (m) head[m[1]] = m[2].trim(); }
  return head;
};
const moreLinks = (siblings) => siblings.length
  ? `<h2 id="more-practice">More practice</h2><ul>${siblings.map((s) => `<li><a class="wl" data-note="${s.id}" href="/lawlibrary/${s.id}/">${esc(s.title)}</a></li>`).join('')}</ul>`
  : '';

// ---------- practice exams ----------
export function parseExam(src, file = 'exam') {
  const [headRaw, ...blocks] = src.replace(/\r\n?/g, '\n').split(/^===\s*$/m);
  const head = readHead(headRaw);
  const questions = blocks.map((b) => b.trim()).filter(Boolean).map((b, qi) => {
    const q = { topic: '', stem: [], options: [] };
    let cur = null, para = [];
    const endPara = () => { if (para.length) { q.stem.push(para.join(' ')); para = []; } };
    for (const line of b.split('\n')) {
      let m;
      if (!q.options.length && (m = /^topic:\s*(.*)$/.exec(line))) { q.topic = m[1].trim(); continue; }
      if ((m = /^([A-H])(\*?)\)\s*(.*)$/.exec(line))) { endPara(); cur = { text: m[3].trim(), right: !!m[2], why: '' }; q.options.push(cur); continue; }
      if ((m = /^=\s*(.*)$/.exec(line)) && cur) { cur.why += (cur.why ? ' ' : '') + m[1].trim(); continue; }
      if (cur) { if (line.trim()) cur.why ? (cur.why += ' ' + line.trim()) : (cur.text += ' ' + line.trim()); continue; }
      if (!line.trim()) endPara(); else para.push(line.trim());
    }
    endPara();
    const where = `${file} question ${qi + 1}`;
    if (!q.stem.length) throw new Error(`${where}: no stem`);
    if (q.options.length < 2) throw new Error(`${where}: fewer than two choices`);
    if (q.options.filter((o) => o.right).length !== 1) throw new Error(`${where}: mark exactly one answer with *`);
    for (const o of q.options) if (!o.why) throw new Error(`${where}: choice "${o.text.slice(0, 30)}" has no explanation`);
    // the page adds its own "Correct." / "Incorrect." label
    for (const o of q.options) o.why = o.why.replace(/^(Correct|Incorrect)\.\s*/, '');
    return q;
  });
  if (!head.title) throw new Error(`${file}: missing "title:"`);
  return { kind: 'exam', title: head.title, intro: head.intro || '', description: head.description || '', questions };
}

export function renderExam(exam, siblings = []) {
  const n = exam.questions.length;
  const out = [];
  out.push(`<div class="callout c-question"><div class="callout-t">How this works</div><div class="callout-b">`
    + (exam.intro ? `<p>${inline(exam.intro)}</p>` : '')
    + `<p>${n} multiple-choice questions. Click a choice to lock it in: it turns <strong>green</strong> if it is right or <strong>red</strong> if it is wrong, the correct answer is highlighted, and an explanation appears under every choice. Your answers are saved in this browser until you reset.</p></div></div>`);
  out.push(`<div class="mcq-bar" data-total="${n}"><span class="mcq-score">0 / ${n} answered · 0 correct</span><button type="button" class="mcq-reset">Reset exam</button></div>`);
  exam.questions.forEach((q, i) => {
    const ans = q.options.findIndex((o) => o.right);
    out.push(`<section class="mcq" id="q${i + 1}" data-answer="${ans}">`
      + `<div class="mcq-h"><span class="mcq-n">Question ${i + 1}</span>${q.topic ? `<span class="mcq-topic">${inline(q.topic)}</span>` : ''}</div>`
      + `<div class="mcq-stem">${q.stem.map((p) => `<p>${inline(p)}</p>`).join('')}</div>`
      + `<ol class="mcq-opts">${q.options.map((o, k) => `<li class="mcq-opt"><button type="button" class="mcq-btn" data-i="${k}"><span class="mcq-l">${LETTERS[k]}</span><span class="mcq-t">${inline(o.text)}</span></button>`
        + `<div class="mcq-why"><strong>${o.right ? 'Correct.' : 'Incorrect.'}</strong> ${inline(o.why)}</div></li>`).join('')}</ol>`
      + `</section>`);
  });
  out.push(`<div class="mcq-done" hidden></div>`);
  out.push(moreLinks(siblings));
  return out.join('\n') + '\n';
}

// ---------- essay question generator ----------
export function parseEssays(src, file = 'essays') {
  const [headRaw, ...blocks] = src.replace(/\r\n?/g, '\n').split(/^===\s*$/m);
  const head = readHead(headRaw);
  const prompts = blocks.map((b) => b.trim()).filter(Boolean).map((b, pi) => {
    const where = `${file} prompt ${pi + 1}`;
    const parts = b.split(/^---\s*$/m);
    if (parts.length !== 2) throw new Error(`${where}: needs exactly one "---" line between the question and its answer key`);
    const p = { name: '', time: '', areas: [], facts: [], call: [], issues: [], bottom: '' };
    let para = [], kind = 'p', started = false;
    const flush = () => { if (para.length) { p.facts.push({ kind, text: para.join(' ') }); para = []; } };
    for (const line of parts[0].split('\n')) {
      let m;
      if (!started && (m = /^(name|time|areas):\s*(.*)$/.exec(line))) {
        if (m[1] === 'areas') p.areas = m[2].split(';').map((s) => s.trim()).filter(Boolean); else p[m[1]] = m[2].trim();
        continue;
      }
      if (!line.trim()) { flush(); continue; }
      started = true;
      if ((m = /^\?\s*(.*)$/.exec(line))) { flush(); p.call.push(m[1].trim()); continue; }
      if ((m = /^>\s?(.*)$/.exec(line))) {
        if (kind !== 'q') flush();
        kind = 'q';
        if (m[1].trim()) para.push(m[1].trim()); else flush();
        continue;
      }
      if (kind === 'q') flush();
      kind = 'p';
      para.push(line.trim());
    }
    flush();
    let issue = null, point = null;
    for (const line of parts[1].split('\n')) {
      let m;
      if (!line.trim()) continue;
      if ((m = /^#\s*(.*)$/.exec(line))) { issue = { title: m[1].trim(), points: [] }; p.issues.push(issue); point = null; continue; }
      if ((m = /^!\s*(.*)$/.exec(line))) { p.bottom += (p.bottom ? ' ' : '') + m[1].trim(); point = null; continue; }
      if ((m = /^-\s*(.*)$/.exec(line))) {
        if (!issue) throw new Error(`${where}: a "- " point before any "# " issue`);
        point = m[1].trim(); issue.points.push(point); continue;
      }
      if (issue && issue.points.length) { issue.points[issue.points.length - 1] += ' ' + line.trim(); continue; }
      throw new Error(`${where}: can't place the line "${line.slice(0, 40)}"`);
    }
    if (!p.name) throw new Error(`${where}: missing "name:"`);
    if (!p.facts.length) throw new Error(`${where}: no facts`);
    if (!p.call.length) throw new Error(`${where}: no "? " call of the question`);
    if (p.issues.length < 2) throw new Error(`${where}: fewer than two issues in the answer key`);
    for (const is of p.issues) if (!is.points.length) throw new Error(`${where}: issue "${is.title}" has no points`);
    return p;
  });
  if (!head.title) throw new Error(`${file}: missing "title:"`);
  return { kind: 'essays', title: head.title, intro: head.intro || '', description: head.description || '', sub: head.sub || '',
    always: head.always ? head.always.split(';').map((x) => x.trim()).filter(Boolean) : null, prompts };
}

// What every answer needs, whatever the facts (from the course's essay-writing guide).
const ALWAYS = [
  'Open with a short bottom line that answers the question asked.',
  'For each issue: the rule, the specific facts that matter, the strongest argument for each side, which side is stronger and why.',
  'Reach a conclusion on every issue and say what it means for the parties: enforceable or not, breach or not, who may terminate, what remedy.',
  'Work any dollar figures into the remedy, subtract what was saved or already paid, and avoid double recovery.',
  'Argue in the alternative where one conclusion changes another ("If a court finds no contract, then...").',
];

export function renderEssays(deck, siblings = []) {
  const n = deck.prompts.length;
  const out = [];
  out.push(`<div class="callout c-question"><div class="callout-t">How this works</div><div class="callout-b">`
    + (deck.intro ? `<p>${inline(deck.intro)}</p>` : '')
    + `<p>Click <strong>Generate a question</strong> for a fact pattern from a deck of ${n}. Outline and write your answer first, then open <strong>What a strong answer covers</strong> to check every issue you should have hit. The deck won't repeat a prompt until you have seen them all.</p></div></div>`);
  out.push(`<div class="eg" data-total="${n}">`);
  out.push(`<div class="eg-bar"><button type="button" class="eg-gen">Generate a question</button><button type="button" class="eg-prev" disabled>&#8249; Previous</button><span class="eg-count">${n} prompts in the deck</span></div>`);
  out.push(`<div class="eg-empty"><p>Your prompt will appear here.</p><p class="eg-sub">${deck.sub ? inline(deck.sub) : 'Each one is a 45-minute practice essay in the style of the course practice essays: a realistic dispute, a call of the question, and an answer key built on the essay-writing guide.'}</p></div>`);
  deck.prompts.forEach((p, i) => {
    const facts = p.facts.map((f) => f.kind === 'q' ? `<blockquote><p>${inline(f.text)}</p></blockquote>` : `<p>${inline(f.text)}</p>`).join('');
    const issues = p.issues.map((is) => `<li><div class="eg-it">${inline(is.title)}</div><ul>${is.points.map((pt) => `<li>${inline(pt)}</li>`).join('')}</ul></li>`).join('');
    out.push(`<article class="eg-q" data-i="${i}" hidden>`
      + `<div class="eg-h"><span class="eg-name">${inline(p.name)}</span>${p.time ? `<span class="eg-time">Suggested time: ${esc(p.time)}</span>` : ''}</div>`
      + `<div class="eg-facts">${facts}</div>`
      + `<div class="eg-call">${p.call.map((c) => `<p>${inline(c)}</p>`).join('')}</div>`
      + `<details class="eg-key"><summary><span>What a strong answer covers</span><span class="eg-n">${p.issues.length} issues</span></summary>`
      + (p.areas.length ? `<div class="eg-areas">${p.areas.map((a) => `<span class="chip">${esc(a)}</span>`).join('')}</div>` : '')
      + `<ol class="eg-issues">${issues}</ol>`
      + (p.bottom ? `<div class="eg-bottom"><strong>Bottom line.</strong> ${inline(p.bottom)}</div>` : '')
      + `<div class="eg-always"><div class="eg-it">Every answer also</div><ul>${(deck.always || ALWAYS).map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>`
      + `</details></article>`);
  });
  out.push(`</div>`);
  out.push(moreLinks(siblings));
  return out.join('\n') + '\n';
}

// ---------- essay flowchart ----------
export function parseFlow(src, file = 'flow') {
  const f = JSON.parse(src);
  if (!f.title) throw new Error(`${file}: missing "title"`);
  const ids = new Set(f.nodes.map((n) => n.id));
  if (ids.size !== f.nodes.length) throw new Error(`${file}: duplicate node ids`);
  if (!ids.has(f.start)) throw new Error(`${file}: start "${f.start}" is not a node`);
  const phases = new Set((f.phases || []).map((p) => p.id));
  for (const n of f.nodes) {
    n.out = n.branches ? n.branches.map((b) => ({ label: b.label, to: b.to })) : n.next ? [{ label: '', to: n.next }] : [];
    for (const e of n.out) if (!ids.has(e.to)) throw new Error(`${file}: ${n.id} leads to unknown node "${e.to}"`);
    if (n.phase && !phases.has(n.phase)) throw new Error(`${file}: ${n.id} has unknown phase "${n.phase}"`);
    if (n.type !== 'end' && !n.out.length) throw new Error(`${file}: ${n.id} leads nowhere`);
  }
  return { kind: 'flow', ...f };
}

function wrap(text, max) {
  const lines = []; let cur = '';
  for (const w of String(text).split(/\s+/)) {
    if (cur && (cur + ' ' + w).length > max) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

// Lays the chart out top to bottom: one main column, a side column for branch outcomes, jumps down the left margin.
function flowSvg(flow) {
  const LH = 15, MX = 92, MW = 300, CX = MX + MW / 2, SX = MX + MW + 64, SW = 216, W = SX + SW + 14, GAP = 40, PHASE_H = 40;
  const phaseName = new Map((flow.phases || []).map((p) => [p.id, p.name]));
  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const rows = [], shapes = [], edges = [], labels = [];
  let y = 14, lastPhase = null, row = null;
  const mainIndex = new Map();
  for (const n of flow.nodes) {
    if (n.side) {
      if (!row || row.side) throw new Error(`flow: side node ${n.id} needs a main node above it with no other side node`);
      n.lines = wrap(n.title, 30);
      n.h = 18 + n.lines.length * LH;
      row.side = n;
      continue;
    }
    if (row) { row.h = Math.max(row.main.h, row.side ? row.side.h : 0); y = row.y + row.h + GAP; }
    if (n.phase && n.phase !== lastPhase) {
      rows.push({ phase: phaseName.get(n.phase) || n.phase, y: y - 6 });
      y += PHASE_H - 10; lastPhase = n.phase;
    }
    n.lines = wrap(n.title, n.type === 'decision' ? 24 : 40);
    n.h = n.type === 'decision' ? 52 + n.lines.length * LH : 20 + n.lines.length * LH;
    row = { main: n, side: null, y };
    mainIndex.set(n.id, rows.filter((r) => r.main).length);
    rows.push(row);
  }
  if (row) row.h = Math.max(row.main.h, row.side ? row.side.h : 0);
  const mains = rows.filter((r) => r.main);
  // geometry of every node
  for (const r of mains) {
    const m = r.main, top = r.y + (r.h - m.h) / 2;
    m.g = { x: MX, y: top, w: MW, h: m.h, cx: CX, cy: top + m.h / 2, top, bottom: top + m.h, left: MX, right: MX + MW };
    if (m.type === 'decision') { m.g.left = MX; m.g.right = MX + MW; }
    if (r.side) {
      const s = r.side, st = r.y + (r.h - s.h) / 2;
      s.g = { x: SX, y: st, w: SW, h: s.h, cx: SX + SW / 2, cy: st + s.h / 2, top: st, bottom: st + s.h, left: SX, right: SX + SW };
      s.row = r;
    }
    m.row = r;
  }
  const H = (mains.length ? mains[mains.length - 1].y + mains[mains.length - 1].h : 0) + 24;
  const nextMain = (r) => mains[mains.indexOf(r) + 1];
  const jumps = [];
  for (const n of flow.nodes) {
    for (const e of n.out) {
      const t = byId.get(e.to);
      if (n.side) {
        const nm = nextMain(n.row);
        if (!nm || nm.main !== t) throw new Error(`flow: side node ${n.id} must lead to the next main node`);
        const yb = t.g.top - 16;
        edges.push(`<path class="fc-e" d="M${n.g.cx},${n.g.bottom} V${yb} H${CX} V${t.g.top - 2}" />`);
        if (e.label) labels.push(`<text class="fc-el" x="${n.g.cx + 6}" y="${n.g.bottom + 14}">${esc(e.label)}</text>`);
        continue;
      }
      if (t.side && t.row === n.row) {
        edges.push(`<path class="fc-e" d="M${n.g.right},${n.g.cy} H${t.g.left - 2}" />`);
        if (e.label) labels.push(`<text class="fc-el" x="${(n.g.right + t.g.left) / 2}" y="${n.g.cy - 6}" text-anchor="middle">${esc(e.label)}</text>`);
        continue;
      }
      if (t.side) throw new Error(`flow: ${n.id} -> ${t.id}: a side node can only be reached from the main node beside it`);
      const nm = nextMain(n.row);
      if (nm && nm.main === t) {
        edges.push(`<path class="fc-e" d="M${CX},${n.g.bottom} V${t.g.top - 2}" />`);
        if (e.label) labels.push(`<text class="fc-el" x="${CX + 8}" y="${n.g.bottom + 15}">${esc(e.label)}</text>`);
        continue;
      }
      jumps.push({ n, t, label: e.label, lo: Math.min(n.g.cy, t.g.cy), hi: Math.max(n.g.cy, t.g.cy) });
    }
  }
  // left-margin lanes: jumps whose spans overlap get different lanes
  const lanes = [];
  jumps.sort((a, b) => (a.hi - a.lo) - (b.hi - b.lo));
  for (const j of jumps) {
    let k = 0;
    while ((lanes[k] || []).some((o) => !(j.hi < o.lo - 6 || j.lo > o.hi + 6))) k++;
    (lanes[k] = lanes[k] || []).push(j);
    const x = MX - 18 - k * 13;
    if (x < 4) throw new Error('flow: too many overlapping jumps for the left margin');
    edges.push(`<path class="fc-e fc-j" d="M${j.n.g.left},${j.n.g.cy} H${x} V${j.t.g.cy} H${j.t.g.left - 2}" />`);
    if (j.label) labels.push(`<text class="fc-el" x="${j.n.g.left - 4}" y="${j.n.g.cy - 5}" text-anchor="end">${esc(j.label)}</text>`);
  }
  const text = (n, x0) => {
    const y0 = n.g.cy - ((n.lines.length - 1) * LH) / 2 + 4.5;
    return `<text x="${x0}" y="${y0}" text-anchor="middle">${n.lines.map((l, i) => `<tspan x="${x0}" ${i ? `dy="${LH}"` : ''}>${esc(l)}</tspan>`).join('')}</text>`;
  };
  for (const r of rows) {
    if (r.phase) { labels.push(`<text class="fc-ph" x="${MX - 76}" y="${r.y + 4}">${esc(r.phase.toUpperCase())}</text><line class="fc-phl" x1="${MX - 76}" x2="${W - 14}" y1="${r.y + 12}" y2="${r.y + 12}" />`); continue; }
    for (const n of [r.main, r.side].filter(Boolean)) {
      const g = n.g;
      let shape;
      if (n.type === 'decision') shape = `<polygon points="${g.cx},${g.top} ${g.right},${g.cy} ${g.cx},${g.bottom} ${g.left},${g.cy}" />`;
      else if (n.type === 'start' || n.type === 'end') shape = `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="${g.h / 2}" />`;
      else shape = `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="6" />`;
      shapes.push(`<g class="fc-n fc-${n.type}${n.side ? ' fc-side' : ''}" data-node="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.title)}">${shape}${text(n, g.cx)}</g>`);
    }
  }
  return `<svg class="fc-svg" viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="${esc(flow.title)} chart">`
    + `<defs><marker id="fc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" /></marker></defs>`
    + `<g class="fc-edges">${edges.join('')}</g>${shapes.join('')}<g class="fc-labels">${labels.join('')}</g></svg>`;
}

export function renderFlow(flow, siblings = []) {
  const phaseName = new Map((flow.phases || []).map((p) => [p.id, p.name]));
  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const body = (lines) => {
    const out = []; let ul = [];
    const endUl = () => { if (ul.length) { out.push(`<ul>${ul.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`); ul = []; } };
    for (const l of lines || []) { if (/^- /.test(l)) ul.push(l.slice(2)); else { endUl(); out.push(`<p>${inline(l)}</p>`); } }
    endUl();
    return out.join('');
  };
  const svg = flowSvg(flow);
  const cards = flow.nodes.map((n) => {
    const go = n.out.map((e) => `<button type="button" class="fc-go${n.type === 'decision' ? '' : ' fc-go-next'}" data-to="${esc(e.to)}">${esc(e.label || 'Next')}<span class="fc-to">${esc(byId.get(e.to).title)}</span></button>`).join('');
    return `<section class="fc-card fc-c-${n.type}" data-node="${esc(n.id)}" hidden>`
      + `<div class="fc-k">${esc(phaseName.get(n.phase) || '')}</div>`
      + `<h3>${inline(n.heading || n.title)}</h3>`
      + body(n.body)
      + (n.write ? `<div class="fc-write"><div class="fc-wt">Write it like this</div><p>${inline(n.write)}</p></div>` : '')
      + (n.out.length ? `<div class="fc-ask">${n.ask ? `<p>${inline(n.ask)}</p>` : ''}<div class="fc-gos">${go}</div></div>`
        : `<div class="fc-ask"><p>That's the whole chart. Restart for the next essay, or click any box in the chart below.</p></div>`)
      + `</section>`;
  }).join('\n');
  const out = [];
  out.push(`<div class="callout c-question"><div class="callout-t">How this works</div><div class="callout-b">`
    + (flow.intro ? `<p>${inline(flow.intro)}</p>` : '')
    + `<p>Walk through it step by step below: each card says what to do and what to write, and the buttons take you to the next box. Or click any box in the full chart to jump straight to it.</p></div></div>`);
  out.push(`<div class="fc" data-start="${esc(flow.start)}">`);
  out.push(`<div class="fc-walk"><div class="fc-bar"><span class="fc-step"></span><span class="fc-btns"><button type="button" class="fc-back" disabled>&#8249; Back</button><button type="button" class="fc-restart">Restart</button></span></div>${cards}</div>`);
  out.push(`<h2 id="the-whole-chart">The whole chart</h2><p class="fc-legend"><span class="fc-key fc-key-s"></span>step <span class="fc-key fc-key-d"></span>decision <span class="fc-key fc-key-o"></span>outcome of a branch · dashed lines jump ahead or back · click a box to open it</p>`);
  out.push(`<div class="fc-map">${svg}</div>`);
  out.push(`</div>`);
  out.push(moreLinks(siblings));
  return out.join('\n') + '\n';
}

// ---------- apply ----------
const KINDS = [
  { ext: '.txt', parse: parseExam, render: renderExam, tag: 'practice-exam',
    meta: (e) => ({ type: 'practice exam', coverage: `${e.questions.length} multiple-choice questions` }),
    desc: (e, course) => e.description || `${course.name} practice exam: ${e.questions.length} multiple-choice questions on ${new Set(e.questions.map((q) => q.topic).filter(Boolean)).size} topics.`,
    count: (e) => `${e.questions.length} questions` },
  { ext: '.essays', parse: parseEssays, render: renderEssays, tag: 'essay-practice',
    meta: (e) => ({ type: 'essay question generator', coverage: `${e.prompts.length} essay prompts with answer keys` }),
    desc: (e, course) => e.description || `${course.name} essay practice: generate one of ${e.prompts.length} essay prompts and check your answer against a list of every issue to hit.`,
    count: (e) => `${e.prompts.length} prompts` },
  { ext: '.flow.json', parse: parseFlow, render: renderFlow, tag: 'essay-practice',
    meta: (e) => ({ type: 'essay flowchart', coverage: `${e.nodes.length} boxes` }),
    desc: (e, course) => e.description || `${course.name} essay flowchart: a step-by-step path through any essay question, from reading the call to the final check.`,
    count: (e) => `${e.nodes.length} boxes` },
];
const kindOf = (f) => KINDS.find((k) => f.endsWith(k.ext) && !(k.ext === '.txt' && f.endsWith('.flow.json')));

export function applyExtras(OUT) {
  if (!fs.existsSync(SRC)) return [];
  const manifestPath = path.join(OUT, 'data', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const shell = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
  const page = (title, desc) => shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(desc)}$2`);
  const added = [];
  for (const courseId of fs.readdirSync(SRC)) {
    const dir = path.join(SRC, courseId);
    if (!fs.statSync(dir).isDirectory()) continue;
    const course = manifest.courses.find((c) => c.id === courseId);
    if (!course) { console.warn(`  extras: no course "${courseId}" in the library, skipped`); continue; }
    // exams first, then the essay tools, each in name order
    const pages = fs.readdirSync(dir).filter((f) => kindOf(f))
      .sort((a, b) => KINDS.indexOf(kindOf(a)) - KINDS.indexOf(kindOf(b)) || a.localeCompare(b, undefined, { numeric: true }))
      .map((f) => { const k = kindOf(f); return { k, slug: f.slice(0, -k.ext.length), ...k.parse(fs.readFileSync(path.join(dir, f), 'utf8'), f) }; });
    const ids = pages.map((e) => `${courseId}/${e.slug}`);
    // idempotent: drop what an earlier run added
    manifest.notes = manifest.notes.filter((n) => !(n.course === courseId && n.folder === GROUP));
    course.groups = course.groups.filter((g) => g.key !== GROUP);
    for (const g of course.groups) g.notes = g.notes.filter((x) => !ids.includes(x));
    for (const e of pages) {
      const id = `${courseId}/${e.slug}`;
      const siblings = pages.filter((x) => x !== e).map((x) => ({ id: `${courseId}/${x.slug}`, title: x.title }));
      const html = e.k.render(e, siblings);
      fs.mkdirSync(path.join(OUT, 'data', 'notes', courseId), { recursive: true });
      fs.writeFileSync(path.join(OUT, 'data', 'notes', courseId, `${e.slug}.html`), html);
      manifest.notes.push({
        id, course: courseId, slug: e.slug, title: e.title, folder: GROUP,
        aliases: [], tags: [`law/${courseId}`, e.k.tag],
        meta: e.k.meta(e),
        words: html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
        links: siblings.map((s) => s.id).sort(),
      });
      const pdir = path.join(OUT, courseId, e.slug);
      fs.mkdirSync(pdir, { recursive: true });
      fs.writeFileSync(path.join(pdir, 'index.html'), page(`${e.title} · Walker's Law Library`, e.k.desc(e, course)));
      added.push(`${id} (${e.k.count(e)})`);
    }
    const host = course.groups.find((g) => g.key === JOIN_RING[courseId]);
    if (pages.length && host) host.notes.push(...ids);
    else if (pages.length) course.groups.push({ name: GROUP, key: GROUP, notes: ids });
    course.count = manifest.notes.filter((n) => n.course === courseId).length;
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  return added;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const added = applyExtras(path.resolve(HERE, '..', 'lawlibrary'));
  console.log(`Law Library extras: ${added.length ? added.join(', ') : 'none'}`);
}
