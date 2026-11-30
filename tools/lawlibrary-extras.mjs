// Adds hand-written pages that don't live in the Obsidian vault (the practice exams) to Walker's Law Library.
//
//   node lawlibrary-extras.mjs          apply to the library that is already built
//   (build-lawlibrary.mjs calls applyExtras() after every vault build)
//
// Sources: tools/lawlibrary-extras/<course>/<slug>.txt, one practice exam per file:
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
// *text* renders as italics (use it for case names). Each exam becomes a note in the course's
// ring (JOIN_RING below, else its own "Practice Exams" ring); the reader (lawlibrary/app.js) makes the choices clickable.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'lawlibrary-extras');
const GROUP = 'Practice Exams';
// Courses whose exams join an existing orbit ring instead of getting their own (key = the vault folder of that ring).
// Contracts: the innermost, gold (citrine) ring, next to the study guides.
const JOIN_RING = { contracts: 'Formal Notes/Study Guides' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const inline = (s) => esc(s).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
const LETTERS = 'ABCDEFGH';

export function parseExam(src, file = 'exam') {
  const [headRaw, ...blocks] = src.replace(/\r\n?/g, '\n').split(/^===\s*$/m);
  const head = {};
  for (const line of headRaw.split('\n')) { const m = /^(\w+):\s*(.*)$/.exec(line); if (m) head[m[1]] = m[2].trim(); }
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
  return { title: head.title, intro: head.intro || '', questions };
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
  if (siblings.length) out.push(`<h2 id="more-practice">More practice</h2><ul>${siblings.map((s) => `<li><a class="wl" data-note="${s.id}" href="/lawlibrary/${s.id}/">${esc(s.title)}</a></li>`).join('')}</ul>`);
  return out.join('\n') + '\n';
}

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
    const exams = fs.readdirSync(dir).filter((f) => f.endsWith('.txt')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((f) => ({ slug: f.slice(0, -4), ...parseExam(fs.readFileSync(path.join(dir, f), 'utf8'), f) }));
    const ids = exams.map((e) => `${courseId}/${e.slug}`);
    // idempotent: drop what an earlier run added
    manifest.notes = manifest.notes.filter((n) => !(n.course === courseId && n.folder === GROUP));
    course.groups = course.groups.filter((g) => g.key !== GROUP);
    for (const g of course.groups) g.notes = g.notes.filter((x) => !ids.includes(x));
    for (const e of exams) {
      const id = `${courseId}/${e.slug}`;
      const siblings = exams.filter((x) => x !== e).map((x) => ({ id: `${courseId}/${x.slug}`, title: x.title }));
      const html = renderExam(e, siblings);
      fs.mkdirSync(path.join(OUT, 'data', 'notes', courseId), { recursive: true });
      fs.writeFileSync(path.join(OUT, 'data', 'notes', courseId, `${e.slug}.html`), html);
      const topics = [...new Set(e.questions.map((q) => q.topic).filter(Boolean))];
      manifest.notes.push({
        id, course: courseId, slug: e.slug, title: e.title, folder: GROUP,
        aliases: [], tags: [`law/${courseId}`, 'practice-exam'],
        meta: { type: 'practice exam', coverage: `${e.questions.length} multiple-choice questions` },
        words: html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
        links: siblings.map((s) => s.id).sort(),
      });
      const pdir = path.join(OUT, courseId, e.slug);
      fs.mkdirSync(pdir, { recursive: true });
      fs.writeFileSync(path.join(pdir, 'index.html'), page(`${e.title} · Walker's Law Library`, `${course.name} practice exam: ${e.questions.length} multiple-choice questions on ${topics.length} topics.`));
      added.push(`${id} (${e.questions.length} questions)`);
    }
    const host = course.groups.find((g) => g.key === JOIN_RING[courseId]);
    if (exams.length && host) host.notes.push(...ids);
    else if (exams.length) course.groups.push({ name: GROUP, key: GROUP, notes: ids });
    course.count = manifest.notes.filter((n) => n.course === courseId).length;
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  return added;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const added = applyExtras(path.resolve(HERE, '..', 'lawlibrary'));
  console.log(`Law Library extras: ${added.length ? added.join(', ') : 'none'}`);
}
