"""Rebuild only the Property course of Walker's Law Library, without the rest of the Obsidian vault.

    py -I tools/property-vault/build-property.py [path-to-node]

build-lawlibrary.mjs rebuilds the whole library from the full vault (on the Mac). This script runs that same
builder on tools/property-vault/Law School (Property only) inside a scratch copy of the site, then copies just
the Property output back: data/notes/property/, lawlibrary/property/ and the Property entries of manifest.json.
Every other course is left exactly as it is. Once these notes are in the real vault, the normal
`npm run lawlibrary` produces the same Property pages.
"""
import json, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
SITE = os.path.dirname(TOOLS)
LIB = os.path.join(SITE, 'lawlibrary')
VAULT = os.path.join(HERE, 'Law School')
NODE = sys.argv[1] if len(sys.argv) > 1 else shutil.which('node') or r'C:\Program Files\Adobe\Adobe Photoshop 2027\node.exe'
COURSE = 'property'

tmp = tempfile.mkdtemp(prefix='lawlib-')
try:
    t_tools = os.path.join(tmp, 'tools')
    os.makedirs(os.path.join(t_tools, 'lawlibrary-extras'))
    for f in ('build-lawlibrary.mjs', 'lawlibrary-extras.mjs', 'package.json'):
        shutil.copy(os.path.join(TOOLS, f), t_tools)
    shutil.copytree(os.path.join(TOOLS, 'node_modules'), os.path.join(t_tools, 'node_modules'))
    src_extras = os.path.join(TOOLS, 'lawlibrary-extras', COURSE)
    if os.path.isdir(src_extras):
        shutil.copytree(src_extras, os.path.join(t_tools, 'lawlibrary-extras', COURSE))
    os.makedirs(os.path.join(tmp, 'lawlibrary'))
    shutil.copy(os.path.join(LIB, 'index.html'), os.path.join(tmp, 'lawlibrary', 'index.html'))

    r = subprocess.run([NODE, os.path.join(t_tools, 'build-lawlibrary.mjs'), VAULT], capture_output=True, text=True, encoding='utf-8')
    print(r.stdout.strip()); print(r.stderr.strip())
    if r.returncode: sys.exit(r.returncode)

    new = json.load(open(os.path.join(tmp, 'lawlibrary', 'data', 'manifest.json'), encoding='utf-8'))
    man_path = os.path.join(LIB, 'data', 'manifest.json')
    man = json.load(open(man_path, encoding='utf-8'))
    nc = next(c for c in new['courses'] if c['id'] == COURSE)
    oc = next(c for c in man['courses'] if c['id'] == COURSE)
    for k in ('hub', 'groups', 'count'):
        oc[k] = nc[k]
    oc['attachments'] = max(oc.get('attachments', 0), nc.get('attachments', 0))   # the PDFs/slides live only in the real vault
    man['notes'] = [n for n in man['notes'] if n['course'] != COURSE] + [n for n in new['notes'] if n['course'] == COURSE]
    man['generated'] = new['generated']
    with open(man_path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(man, f, ensure_ascii=False, separators=(',', ':'))

    for sub in (os.path.join('data', 'notes', COURSE), COURSE):
        shutil.rmtree(os.path.join(LIB, sub), ignore_errors=True)
        shutil.copytree(os.path.join(tmp, 'lawlibrary', sub), os.path.join(LIB, sub))
    print(f'Merged {COURSE}: {oc["count"]} notes in {len(oc["groups"])} rings into {man_path}')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
