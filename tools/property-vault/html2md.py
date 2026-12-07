"""One-off: turn the already-built Property note bodies (lawlibrary/data/notes/property/*.html) back into
Obsidian Markdown so they can sit in the vault next to the new Property notes and rebuild with them.

    py -I html2md.py <site>/lawlibrary <vault>/Law School/Property
"""
import html, json, os, re, sys
from html.parser import HTMLParser

LIB, DEST = sys.argv[1], sys.argv[2]
man = json.load(open(os.path.join(LIB, 'data', 'manifest.json'), encoding='utf-8'))
title_of = {n['id']: n['title'] for n in man['notes']}


class MD(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.lists, self.cell, self.row, self.rows, self.link, self.att = [], [], None, None, None, None, None
        self.buf = ''

    def w(self, s):
        if self.cell is not None: self.cell += s
        else: self.buf += s

    def flush(self, sep='\n\n'):
        t = self.buf.strip('\n')
        if t.strip(): self.out.append(t)
        self.buf = ''

    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag in ('h1', 'h2', 'h3', 'h4'): self.flush(); self.buf = '#' * int(tag[1]) + ' '
        elif tag == 'p': self.flush() if not self.lists else None
        elif tag in ('ul', 'ol'):
            if not self.lists: self.flush()
            self.lists.append([tag, 0])
        elif tag == 'li':
            kind = self.lists[-1]
            kind[1] += 1
            ind = ''.join(' ' * (len(f'{k[1]}.') + 1 if k[0] == 'ol' else 2) for k in self.lists[:-1])
            mark = f'{kind[1]}.' if kind[0] == 'ol' else '-'
            self.buf += ('\n' if self.buf else '') + f'{ind}{mark} '
        elif tag == 'strong': self.w('**')
        elif tag == 'em': self.w('*')
        elif tag == 'code': self.w('`')
        elif tag == 'hr': self.flush(); self.out.append('---')
        elif tag == 'blockquote': self.flush(); self.buf = '> '
        elif tag == 'a' and 'wl' in a.get('class', ''): self.link = [a.get('data-note'), '']
        elif tag == 'span' and a.get('class') == 'att': self.att = [a.get('title'), '']
        elif tag == 'table': self.flush(); self.rows = []
        elif tag == 'tr': self.row = []
        elif tag in ('td', 'th'): self.cell = ''
        elif tag == 'br': self.w(' ')

    def handle_endtag(self, tag):
        if tag in ('h1', 'h2', 'h3', 'h4'): self.flush()
        elif tag == 'p' and not self.lists: self.flush()
        elif tag in ('ul', 'ol'):
            self.lists.pop()
            if not self.lists: self.flush()
        elif tag == 'strong': self.w('**')
        elif tag == 'em': self.w('*')
        elif tag == 'code': self.w('`')
        elif tag == 'blockquote': self.flush()
        elif tag == 'a' and self.link:
            nid, label = self.link; self.link = None
            t = title_of.get(nid, label)
            self.w(f'[[{t}]]' if t == label else f'[[{t}\\|{label}]]' if self.cell is not None else f'[[{t}|{label}]]')
        elif tag == 'span' and self.att:
            f, label = self.att; self.att = None
            self.w(f'[[{f}|{label}]]' if self.cell is None else f'[[{f}\\|{label}]]')
        elif tag in ('td', 'th'): self.row.append(self.cell.strip().replace('\n', ' ')); self.cell = None
        elif tag == 'tr': self.rows.append(self.row)
        elif tag == 'table':
            r = self.rows
            lines = ['| ' + ' | '.join(r[0]) + ' |', '|' + ':---|' * len(r[0])] + ['| ' + ' | '.join(x) + ' |' for x in r[1:]]
            self.out.append('\n'.join(lines)); self.rows = None

    def handle_data(self, d):
        if self.link is not None: self.link[1] += d; return
        if self.att is not None: self.att[1] += d; return
        if self.lists and not d.strip(): return
        if self.cell is None and not self.lists and not self.buf and not d.strip(): return
        self.w(d.replace('\n', ' ') if self.lists or self.cell is not None else d)


for n in man['notes']:
    if n['course'] != 'property': continue
    src = open(os.path.join(LIB, 'data', 'notes', 'property', n['slug'] + '.html'), encoding='utf-8').read()
    p = MD(); p.feed(src); p.flush()
    body = '\n\n'.join(p.out).strip() + '\n'
    fm = ['---', f'tags: [{", ".join(n["tags"])}]']
    if n['aliases']: fm.append(f'aliases: [{", ".join(n["aliases"])}]')
    for k, v in n['meta'].items(): fm.append(f'{k}: {v}')
    fm.append('---')
    folder = n['folder']
    if n['slug'] == 'property-final-exam-outline': continue      # replaced by the new Study Guides outline
    if folder == 'Notes': folder = 'Formal Notes/Class Notes'     # same ring as Contracts' class notes
    out = os.path.join(DEST, *folder.split('/')) if folder else DEST
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, n['title'].replace(':', ' -') + '.md'), 'w', encoding='utf-8', newline='\n').write('\n'.join(fm) + '\n\n' + body)
    print(folder or '(root)', '/', n['title'])
