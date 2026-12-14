"""Generate the Torts hub notes (Case Briefs, Formal Notes, Plain English,
the Law Library index, and the course hub's navigation) from the vault itself,
so every list stays in step with the notes that exist.

Run: py -I tools/torts-vault/make_hubs.py
"""
import os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Law School', 'Torts')

# (topic outline, the class topics (slide decks) that cover it)
UNITS = [
    ('Unit 1 - Intentional torts to the person', [
        ('Battery', 'Topics 1-2'),
        ('Assault', 'Topic 3'),
        ('Intent', 'Topics 4-5'),
        ('False Imprisonment', 'Topic 7'),
        ('Respondeat Superior and Vicarious Liability', 'Topics 7, 9'),
        ('Intentional Infliction of Emotional Distress', 'Topic 8'),
    ]),
    ('Unit 2 - Property torts and defenses to intentional torts', [
        ('Trespass to Land', 'Topic 9'),
        ('Trespass to Chattels and Conversion', 'Topic 9'),
        ('Consent', 'Topic 10'),
        ('Self-Defense, Defense of Others and Defense of Property', 'Topic 10'),
        ('Necessity', 'Topic 10'),
    ]),
    ('Unit 3 - Negligence: duty', [
        ('Elements of Negligence', 'Topic 11'),
        ('Duty of Care and the No-Duty-to-Rescue Rule', 'Topic 12'),
        ('Special Relationships and Common Carriers', 'Topic 13'),
        ('Premises Liability', 'Topic 13'),
    ]),
    ('Unit 4 - Negligence: breach', [
        ('The Reasonable Person Standard', 'Topic 14'),
        ('Negligence Per Se', 'Topic 15'),
        ('Res Ipsa Loquitur', 'Topic 15'),
    ]),
    ('Unit 5 - Negligence: causation', [
        ('Factual Causation', 'Topic 16'),
        ('Proximate Causation', 'Topic 17'),
    ]),
    ('Unit 6 - Defenses, limits on recovery, and damages', [
        ('Comparative and Contributory Fault', 'Topic 18'),
        ('Assumption of the Risk', 'Topic 19'),
        ('Limitations, Immunities and Caps', 'Topic 20'),
        ('Damages', 'Topic 21'),
    ]),
    ('Unit 7 - Strict liability', [
        ('Strict Liability for Animals and Abnormally Dangerous Activities', 'Topic 22'),
        ('Products Liability', 'Topic 23'),
    ]),
]
TOPICS = [t for _, ts in UNITS for t in ts]
STUDY = [
    ('Torts Final Exam Outline', 'the whole course as an exam checklist, element by element, in Prof. Bishop\'s frameworks'),
    ('Torts Study Guide (Long)', 'full narrative review, unit by unit'),
    ('Torts Essentials (Short)', 'the one-sitting refresher: every tort, every element, every defense'),
    ('Torts Law Library (Index)', 'citations, courts, class topics and topic outlines for every case'),
]


def read(path):
    with open(path, encoding='utf8') as f:
        return f.read()


def front(text):
    m = re.match(r'---\n(.*?)\n---\n', text, re.S)
    meta = {}
    if m:
        for line in m.group(1).splitlines():
            if ':' in line:
                k, v = line.split(':', 1)
                meta[k.strip()] = v.strip()
    return meta


def write(rel, text):
    path = os.path.join(ROOT, rel + '.md')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        f.write(text.rstrip() + '\n')
    print('wrote', rel)


def callout_line(text, label):
    m = re.search(r'^> \*\*' + re.escape(label) + r':\*\*\s*(.+)$', text, re.M)
    return m.group(1).strip() if m else ''


def summary_first(text):
    m = re.search(r'^> \[!summary\][^\n]*\n> (.+)$', text, re.M)
    return m.group(1).strip() if m else ''


# ---------- gather ----------
briefs = []
bdir = os.path.join(ROOT, 'Case Briefs')
for fn in sorted(os.listdir(bdir)):
    if not fn.endswith('.md') or fn == 'Case Briefs.md':
        continue
    t = read(os.path.join(bdir, fn))
    meta = front(t)
    topic = re.search(r'\*\*Topic:\*\* \[\[([^\]|]+)', t)
    briefs.append({
        'title': fn[:-3],
        'meta': meta,
        'one': callout_line(t, 'One line'),
        'topic': topic.group(1) if topic else '',
        'coverage': meta.get('coverage', ''),
    })

outlines = {}
for name, _ in TOPICS:
    p = os.path.join(ROOT, 'Formal Notes', 'Topic Outlines', name + '.md')
    if not os.path.exists(p):
        sys.exit('missing outline: ' + name)
    outlines[name] = read(p)

plain = {}
for name, _ in TOPICS:
    p = os.path.join(ROOT, 'Plain English', name + ' (Plain English).md')
    if not os.path.exists(p):
        sys.exit('missing plain-English note: ' + name)
    plain[name] = read(p)

cdir = os.path.join(ROOT, 'Formal Notes', 'Class Notes')
classnotes = [fn[:-3] for fn in os.listdir(cdir) if fn.endswith('.md')]


def topic_key(title):
    m = re.search(r'\(Topic (\d+)', title)
    return int(m.group(1)) if m else 99


classnotes.sort(key=lambda c: (topic_key(c), c))

by_topic = {}
for b in briefs:
    by_topic.setdefault(b['topic'], []).append(b)
unplaced = [b for b in briefs if b['topic'] not in outlines]
if unplaced:
    sys.exit('briefs with no topic outline: ' + ', '.join(b['title'] for b in unplaced))

nb, nt, nc = len(briefs), len(TOPICS), len(classnotes)
unit_title = lambda u: u.replace(' - ', ': ', 1)

# ---------- Case Briefs hub ----------
out = ['---', 'tags: [law/torts, index]', 'aliases: [Torts Case Briefs, Torts Cases]', '---', '',
       '> [!summary] All %d Torts case briefs' % nb,
       '> Every case Prof. Bishop put in the slides, grouped by unit and topic, with a one-line takeaway for each. Every brief follows the same layout: Quick reference, Overview, Parties, Facts, Issue, Holding, Reasoning, Rule, Why It Matters, Sources.',
       '', '↑ [[Torts]] · Also: [[Formal Notes]] · [[Plain English]] · [[Torts Law Library (Index)]]', '']
for unit, ts in UNITS:
    if not any(by_topic.get(name) for name, _ in ts):
        continue
    out.append('## ' + unit_title(unit))
    out.append('')
    for name, _ in ts:
        bs = by_topic.get(name, [])
        if not bs:
            continue
        out.append('### [[%s]]' % name)
        out.append('')
        for b in sorted(bs, key=lambda b: (b['meta'].get('year', '9999'), b['title'])):
            cite = b['meta'].get('citation', '')
            cov = b['coverage'].split(' (')[0]
            tag = ' *(%s)*' % cov if cov and cov != 'principal case' else ''
            cite = ' (%s)' % cite if cite else ''
            out.append('- [[%s]]%s%s: %s' % (b['title'], tag, cite, b['one']))
        out.append('')
out += ['## Cited in the slides only for a rule', '',
        'These names appear in the slides only as the source of a quoted rule or definition, with no facts to brief. The rule is in the topic outline shown.', '',
        '- *Ledbetter v. Ross*, 725 N.E.2d 120 (Ind. Ct. App. 2000): Indiana\'s IIED elements, and the requirements are "rigorous." [[Intentional Infliction of Emotional Distress]]',
        '- *Paragon Family Restaurant v. Bartolini*, 799 N.E.2d 1048 (Ind. 2003): Indiana\'s "natural and probable consequence" test for proximate cause. [[Proximate Causation]]',
        '- *Jacobs-Peterson v. United States*, 219 F. Supp. 3d 1091 (D. Utah 2016): only the general nature of the harm must be foreseeable. [[Proximate Causation]]',
        '- *Willis v. Westerfield*, 839 N.E.2d 1179 (Ind. 2006): the three prerequisites for Indiana\'s sudden emergency instruction. [[The Reasonable Person Standard]]',
        '- *CSX Transportation, Inc. v. McBride*, 564 U.S. 685 (2011): "Injuries have countless causes, and not all should give rise to legal liability." [[Proximate Causation]]',
        '- *Vesely v. Sager*, *Bernhard v. Harrah\'s Club* and *Coulter v. Superior Court*: the California dram-shop cases that Civil Code § 1714 abrogated. [[Comparative and Contributory Fault]]',
        '- *Campbell v. State*, 284 N.E.2d 733 (Ind. 1972): the Indiana Supreme Court abolishes the State\'s common-law sovereign immunity. [[Limitations, Immunities and Caps]]',
        '- *Peavler v. Board of Commissioners of Monroe County*, 528 N.E.2d 40 (Ind. 1988): the planning/operational test for discretionary-function immunity. [[Limitations, Immunities and Caps]]',
        '- *Barnes v. Barnes*, *Vaughan v. Vaughan* and *Smith v. Smith*: the Indiana parental-immunity line quoted in [[Cooley v. Hosier]]. [[Limitations, Immunities and Caps]]',
        '- *Lindsey v. DeGroot*, 898 N.E.2d 1251 (Ind. Ct. App. 2009): nuisance is measured by ordinary sensibilities, tastes and habits. [[Products Liability]]',
        '- *Vandermark v. Ford Motor Co.*, 61 Cal. 2d 256 (1964): strict liability reaches retailers; quoted in [[Garcia v. Halsett]]. [[Products Liability]]',
        '- *Abourezk*: the D.C. airline case that [[Sousanis v. Northwest Airlines]] distinguished. [[False Imprisonment]]',
        '']
out += ['---', '', '## Connections', '',
        '- **Up:** [[Torts]] · [[Formal Notes]] · [[Plain English]]']
write('Case Briefs/Case Briefs', '\n'.join(out))

# ---------- Formal Notes hub ----------
out = ['---', 'tags: [law/torts, index]', 'aliases: [Torts Formal Notes]', '---', '',
       '> [!summary] Law-school-level notes for Torts (Bishop, Fall 2026)',
       '> **Topic Outlines:** one doctrinal outline per topic, with the elements, the Restatement and Indiana rules, Prof. Bishop\'s checklists, the cases and exam angles.',
       '> **Class Notes:** one note sheet per class topic, built from the slides and speaker notes.',
       '> **Study Guides:** the final exam outline, the long study guide, the short essentials, the law library index, six 50-question practice exams, the essay flowchart and the hypo generator.',
       '> Each outline links to its related topics, its class notes and its Plain English version.',
       '', '↑ [[Torts]] · Also: [[Case Briefs]] · [[Plain English]]', '',
       '## Study guides', '']
for s, d in STUDY:
    out.append('- [[%s]]: %s' % (s, d))
out += ['', '## Topic outlines', '']
for unit, ts in UNITS:
    out.append('### ' + unit_title(unit))
    out.append('')
    for name, tp in ts:
        out.append('- [[%s]]: %s' % (name, tp))
    out.append('')
out += ['## Class notes by topic', '']
for c in classnotes:
    out.append('- [[%s]]' % c)
out += ['', '---', '', '## Connections', '', '- **Up:** [[Torts]] · [[Case Briefs]] · [[Plain English]]']
write('Formal Notes/Formal Notes', '\n'.join(out))

# ---------- Plain English hub ----------
out = ['---', 'tags: [law/torts, index, plain-english]', 'aliases: [Torts Plain English]', '---', '',
       '> [!summary] Torts, explained for someone who has never been to law school',
       '> Each note gives the short version, the rules in everyday words, and an everyday example, then links to the formal outline and the cases.',
       '', '↑ [[Torts]] · Also: [[Formal Notes]] · [[Case Briefs]]', '']
for unit, ts in UNITS:
    out.append('## ' + unit_title(unit))
    out.append('')
    for name, _ in ts:
        out.append('- [[%s (Plain English)]]: %s' % (name, summary_first(plain[name])))
    out.append('')
out += ['---', '', '## Connections', '', '- **Up:** [[Torts]] · [[Formal Notes]] · [[Case Briefs]]']
write('Plain English/Plain English', '\n'.join(out))

# ---------- Law Library index ----------
out = ['---', 'tags: [law/torts, index, study-guide]', 'aliases: [Torts Case Index, Torts Citations]', 'type: study-guide', '---', '',
       '> [!summary] Every Torts case at a glance',
       '> %d briefs: citation, court, year, the class topic that covered it, and the topic outline it belongs to. Use it to find a case fast or to check a citation.' % nb,
       '', '↑ [[Formal Notes]] · [[Case Briefs]] · [[Torts]]', '']
for unit, ts in UNITS:
    rows = [b for name, _ in ts for b in by_topic.get(name, [])]
    if not rows:
        continue
    out.append('## ' + unit_title(unit))
    out.append('')
    out.append('| Case | Citation | Court | Year | Class topic | Topic outline |')
    out.append('|:---|:---|:---|:---|:---|:---|')
    for b in sorted(rows, key=lambda b: (int(b['meta'].get('week', '99')), b['title'])):
        m = b['meta']
        out.append('| [[%s]] | %s | %s | %s | %s | [[%s]] |' % (
            b['title'], m.get('citation', ''), m.get('court', ''), m.get('year', ''),
            m.get('week', ''), b['topic']))
    out.append('')
out += ['## Topic outlines and class topics', '', '| Topic | Class topics | Cases |', '|:---|:---|:---|']
for name, tp in TOPICS:
    out.append('| [[%s]] | %s | %d |' % (name, tp, len(by_topic.get(name, []))))
out += ['', '---', '', '## Connections', '',
        '- **Study guides:** [[Torts Final Exam Outline]] · [[Torts Study Guide (Long)]] · [[Torts Essentials (Short)]]',
        '- **Up:** [[Formal Notes]] · [[Case Briefs]] · [[Torts]]']
write('Formal Notes/Study Guides/Torts Law Library (Index)', '\n'.join(out))

# ---------- course hub ----------
hub_path = os.path.join(ROOT, 'Torts.md')
hub = read(hub_path)
cut = hub.find('## Start here')
head = hub[:cut].rstrip() if cut > 0 else hub.rstrip()
start = ['', '', '## Start here', '',
         '> [!summary] Torts · Prof. Lea Bishop · Fall 2026',
         '> Twenty-three class topics in seven units: intentional torts to the person; property torts and defenses; negligence duty, breach and causation; defenses, limits and damages; strict liability and products.',
         '> Prof. Bishop teaches with the Restatements, Indiana pattern jury instructions and Indiana statutes. The open casebooks are Said, *Tort Law: A 21st-Century Approach*, and Johnson, *Torts: Cases and Context*.',
         '',
         'Three ways into the course:',
         '',
         '- [[Case Briefs]]: all %d case briefs from the slides, grouped by unit and topic, with a one-line takeaway for each.' % nb,
         '- [[Formal Notes]]: law-school-level material: %d topic outlines, %d class-topic notes, and the study guides, practice exams, flowchart and hypo generator.' % (nt, nc),
         '- [[Plain English]]: the same course explained for someone who has never been to law school.',
         '',
         'Exam prep: [[Torts Final Exam Outline]] · [[Torts Essentials (Short)]] · [[Torts Study Guide (Long)]] · [[Torts Law Library (Index)]]',
         '']
units = ['## Units and topics', '']
for unit, ts in UNITS:
    units.append('### ' + unit_title(unit))
    units.append('')
    for name, tp in ts:
        n = len(by_topic.get(name, []))
        units.append('- [[%s]] (%s)%s · [[%s (Plain English)|plain English]]' % (
            name, tp, ' · %d case%s' % (n, '' if n == 1 else 's') if n else '', name))
    units.append('')
classes = ['## Class notes by topic', '',
           '%d class-topic note sheets (in Formal Notes › Class Notes), one per slide deck, numbered as on the syllabus.' % nc, '']
for c in classnotes:
    classes.append('- [[%s]]' % c)
text = head + '\n'.join(start) + '\n' + '\n'.join(units) + '\n' + '\n'.join(classes)
with open(hub_path, 'w', encoding='utf8', newline='\n') as f:
    f.write(text.rstrip() + '\n')
print('wrote Torts (hub)')
