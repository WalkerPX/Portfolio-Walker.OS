"""Generate the Property hub notes (Case Briefs, Formal Notes, Plain English,
the Law Library index, and the course hub's navigation) from the vault itself,
so every list stays in step with the notes that exist.

Run: py -I tools/property-vault/make_hubs.py
"""
import os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Law School', 'Property')

UNITS = [
    ('Unit 1 - Acquisition of property', [
        ('Discovery and Capture', 'Week 1', 'ch. 1'),
        ('Finders', 'Week 1', 'ch. 2.A'),
        ('Adverse Possession', 'Weeks 1-2', 'ch. 2.B'),
        ('Gifts', 'Week 2', 'ch. 2.C'),
    ]),
    ('Unit 2 - Estates, future interests, concurrent and marital ownership', [
        ('Present Estates and Defeasible Fees', 'Weeks 2-3', 'ch. 4'),
        ('Future Interests', 'Week 3', 'ch. 5'),
        ('Trusts', 'Week 3', 'ch. 5'),
        ('Concurrent Ownership', 'Week 4', 'ch. 6'),
        ('Marital Property', 'Week 4', 'ch. 6'),
    ]),
    ('Unit 3 - Landlord and tenant', [
        ('Leasehold Tenancies', 'Week 5', 'ch. 7'),
        ('Fair Housing and Tenant Selection', 'Week 5', 'ch. 7'),
        ('Assignment and Sublease', 'Week 6', 'ch. 7'),
        ('Tenant Default and Landlord Remedies', 'Week 6', 'ch. 7'),
        ('Landlord Duties - Quiet Enjoyment and Habitability', 'Weeks 6-7', 'ch. 7'),
    ]),
    ('Unit 4 - Real estate transactions', [
        ('Land Sale Contracts', 'Weeks 7-8', 'ch. 8'),
        ("Seller's Duty to Disclose", 'Weeks 7-8', 'ch. 8'),
        ('Deeds - Warranties and Delivery', 'Weeks 8, 10', 'ch. 8'),
        ('Recording Acts and Title Assurance', 'Weeks 8, 10', 'ch. 9'),
        ('Mortgages and Foreclosure', 'Week 10', 'ch. 8'),
    ]),
    ('Unit 5 - Servitudes', [
        ('Easements - Types and Creation', 'Week 11', 'ch. 11'),
        ('Easements - Scope, Transfer and Termination', 'Week 11', 'ch. 11'),
        ('Real Covenants and Equitable Servitudes', 'Week 12', 'ch. 11'),
        ('Common Interest Communities', 'Week 13', 'ch. 11'),
    ]),
    ('Unit 6 - Land use regulation', [
        ('Zoning', 'Week 13', 'ch. 12'),
        ('Exclusionary Zoning', 'Week 14', 'ch. 12'),
        ('Takings and Eminent Domain', 'Week 14', 'ch. 14'),
    ]),
]
TOPICS = [t for _, ts in UNITS for t in ts]
STUDY = [
    ('Property Final Exam Outline', 'the whole course as an exam checklist, in Prof. Mitchell\'s frameworks'),
    ('Property Study Guide (Long)', 'full narrative review, unit by unit'),
    ('Property Essentials (Short)', 'the one-sitting refresher, built to fit your one page of notes'),
    ('Property Law Library (Index)', 'citations, courts, weeks and casebook chapters for every case'),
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


def reading(text):
    m = re.search(r'reading (pp\. [0-9][^.\n;)]*)', text)
    return m.group(1).replace('–', '-') if m else ''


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
for t in TOPICS:
    p = os.path.join(ROOT, 'Formal Notes', 'Topic Outlines', t[0] + '.md')
    if not os.path.exists(p):
        sys.exit('missing outline: ' + t[0])
    outlines[t[0]] = read(p)

plain = {}
for t in TOPICS:
    p = os.path.join(ROOT, 'Plain English', t[0] + ' (Plain English).md')
    if not os.path.exists(p):
        sys.exit('missing plain-English note: ' + t[0])
    plain[t[0]] = read(p)

cdir = os.path.join(ROOT, 'Formal Notes', 'Class Notes')
classnotes = sorted(fn[:-3] for fn in os.listdir(cdir) if fn.endswith('.md'))


def week_key(title):
    m = re.search(r'\(Weeks? (\d+)', title)
    return int(m.group(1)) if m else 99


by_week = {}
for c in classnotes:
    by_week.setdefault(week_key(c), []).append(c)

by_topic = {}
for b in briefs:
    by_topic.setdefault(b['topic'], []).append(b)
unplaced = [b for b in briefs if b['topic'] not in outlines]
if unplaced:
    sys.exit('briefs with no topic outline: ' + ', '.join(b['title'] for b in unplaced))

nb, nt, nc = len(briefs), len(TOPICS), len(classnotes)

# ---------- Case Briefs hub ----------
out = ['---', 'tags: [law/property, index]', 'aliases: [Property Case Briefs, Property Cases]', '---', '',
       '> [!summary] All %d Property case briefs' % nb,
       '> Grouped by unit and topic, with a one-line takeaway for each. Every brief follows the same layout: Quick reference, Overview, Parties, Facts, Issue, Holding, Reasoning, Rule, Why It Matters, Sources.',
       '', '↑ [[Property]] · Also: [[Formal Notes]] · [[Plain English]] · [[Property Law Library (Index)]]', '']
for unit, ts in UNITS:
    out.append('## ' + unit.replace(' - ', ': ', 1))
    out.append('')
    for name, wk, ch in ts:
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
out += ['---', '', '## Connections', '',
        '- **Up:** [[Property]] · [[Formal Notes]] · [[Plain English]]']
write('Case Briefs/Case Briefs', '\n'.join(out))

# ---------- Formal Notes hub ----------
out = ['---', 'tags: [law/property, index]', 'aliases: [Property Formal Notes]', '---', '',
       '> [!summary] Law-school-level notes for Property (Mitchell, Fall 2026)',
       '> **Topic Outlines:** one doctrinal outline per topic, with rules, elements, Prof. Mitchell\'s frameworks, cases and exam angles.',
       '> **Class Notes:** the weekly note sheets built from the slides and the Dukeminier reading.',
       '> **Study Guides:** the final exam outline, the long study guide, the one-page essentials, the law library index, six 50-question practice exams, the problem-solving flowchart and the hypo generator.',
       '> Each outline links to its related topics, its class notes and its Plain English version.',
       '', '↑ [[Property]] · Also: [[Case Briefs]] · [[Plain English]]', '',
       '## Study guides', '']
for s, d in STUDY:
    out.append('- [[%s]]: %s' % (s, d))
out += ['', '## Topic outlines', '']
for unit, ts in UNITS:
    out.append('### ' + unit.replace(' - ', ': ', 1))
    out.append('')
    for name, wk, ch in ts:
        rp = reading(outlines[name])
        extra = ' · ' + rp if rp else ''
        out.append('- [[%s]]: %s · Dukeminier %s%s' % (name, wk, ch, extra))
    out.append('')
out += ['## Class notes by week', '']
for w in sorted(by_week):
    out.append('### Week %d' % w if w != 99 else '### Other')
    out.append('')
    for c in by_week[w]:
        out.append('- [[%s]]' % c)
    out.append('')
out += ['---', '', '## Connections', '', '- **Up:** [[Property]] · [[Case Briefs]] · [[Plain English]]']
write('Formal Notes/Formal Notes', '\n'.join(out))

# ---------- Plain English hub ----------
out = ['---', 'tags: [law/property, index, plain-english]', 'aliases: [Property Plain English]', '---', '',
       '> [!summary] Property, explained for someone who has never been to law school',
       '> Each note gives the short version, the rules in everyday words, and an everyday example, then links to the formal outline and the cases.',
       '', '↑ [[Property]] · Also: [[Formal Notes]] · [[Case Briefs]]', '']
for unit, ts in UNITS:
    out.append('## ' + unit.replace(' - ', ': ', 1))
    out.append('')
    for name, wk, ch in ts:
        out.append('- [[%s (Plain English)]]: %s' % (name, summary_first(plain[name])))
    out.append('')
out += ['---', '', '## Connections', '', '- **Up:** [[Property]] · [[Formal Notes]] · [[Case Briefs]]']
write('Plain English/Plain English', '\n'.join(out))

# ---------- Law Library index ----------
out = ['---', 'tags: [law/property, index, study-guide]', 'aliases: [Property Case Index, Property Citations]', 'type: study-guide', '---', '',
       '> [!summary] Every Property case at a glance',
       '> %d briefs: citation, court, year, the week it was covered, the Dukeminier chapter, and the topic outline it belongs to. Use it to find a case fast or to check a citation.' % nb,
       '', '↑ [[Formal Notes]] · [[Case Briefs]] · [[Property]]', '']
for unit, ts in UNITS:
    rows = [b for name, _, _ in ts for b in by_topic.get(name, [])]
    if not rows:
        continue
    out.append('## ' + unit.replace(' - ', ': ', 1))
    out.append('')
    out.append('| Case | Citation | Court | Week | Casebook | Topic |')
    out.append('|:---|:---|:---|:---|:---|:---|')
    for b in sorted(rows, key=lambda b: (int(b['meta'].get('week', '99')), b['title'])):
        m = b['meta']
        out.append('| [[%s]] | %s | %s | %s | %s | [[%s]] |' % (
            b['title'], m.get('citation', ''), m.get('court', ''), m.get('week', ''),
            m.get('casebook', ''), b['topic']))
    out.append('')
out += ['## Topic outlines and readings', '', '| Topic | Week | Dukeminier | Reading |', '|:---|:---|:---|:---|']
for name, wk, ch in TOPICS:
    out.append('| [[%s]] | %s | %s | %s |' % (name, wk, ch, reading(outlines[name])))
out += ['', '---', '', '## Connections', '',
        '- **Study guides:** [[Property Final Exam Outline]] · [[Property Study Guide (Long)]] · [[Property Essentials (Short)]]',
        '- **Up:** [[Formal Notes]] · [[Case Briefs]] · [[Property]]']
write('Formal Notes/Study Guides/Property Law Library (Index)', '\n'.join(out))

# ---------- course hub ----------
hub_path = os.path.join(ROOT, 'Property.md')
hub = read(hub_path)
cut = hub.find('## Units and topics')
if cut < 0:
    cut = hub.find('## Topic notes')
head = hub[:cut].rstrip() if cut > 0 else hub.rstrip()
if '## Start here' in head:  # re-run: drop the generated block, keep the attachment sections
    a, b = head.find('## Start here'), head.find('## Slides')
    head = head[:a].rstrip() + '\n\n' + head[b:] if b > a else head[:a].rstrip()
fm_end = head.find('\n---\n', 4) + 5
fm, rest = head[:fm_end], head[fm_end:].strip()
start = ['', '## Start here', '',
         '> [!summary] Property · Prof. Jennifer Mitchell · Law D509 · Fall 2026',
         '> **Final exam:** Thursday, Dec. 10 at 1 pm. About 50 multiple-choice questions, closed book, one 8.5 x 11 page of notes (front and back).',
         '> Six units: acquisition; estates and concurrent ownership; landlord and tenant; real estate transactions; servitudes; land use.',
         '',
         'Three ways into the course:',
         '',
         '- [[Case Briefs]]: all %d case briefs, grouped by unit and topic, with a one-line takeaway for each.' % nb,
         '- [[Formal Notes]]: law-school-level material: %d topic outlines, %d weekly class notes, and the study guides, practice exams and exam outline.' % (nt, nc),
         '- [[Plain English]]: the same course explained for someone who has never been to law school.',
         '',
         'Exam prep: [[Property Final Exam Outline]] · [[Property Essentials (Short)]] · [[Property Study Guide (Long)]] · [[Property Law Library (Index)]]',
         '']
units = ['## Units and topics', '']
for unit, ts in UNITS:
    units.append('### ' + unit.replace(' - ', ': ', 1))
    units.append('')
    for name, wk, ch in ts:
        n = len(by_topic.get(name, []))
        units.append('- [[%s]] (%s; Dukeminier %s)%s · [[%s (Plain English)|plain English]]' % (
            name, wk, ch, ' · %d case%s' % (n, '' if n == 1 else 's') if n else '', name))
    units.append('')
weeks = ['## Class notes by week', '',
         '%d class-note sheets (in Formal Notes › Class Notes), named by topic and the syllabus week it was covered.' % nc, '']
for w in sorted(by_week):
    weeks.append('### Week %d' % w)
    weeks.append('')
    for c in by_week[w]:
        weeks.append('- [[%s]]' % c)
    weeks.append('')
text = fm + '\n'.join(start) + '\n' + rest + '\n\n' + '\n'.join(units) + '\n' + '\n'.join(weeks)
with open(hub_path, 'w', encoding='utf8', newline='\n') as f:
    f.write(text.rstrip() + '\n')
print('wrote Property (hub)')
