"""Split a batch file of notes into vault Markdown files.

    py -I split.py batch.txt [more.txt ...]

Each note in a batch starts with a line "@@@ <path inside Law School/Property, no .md>" and runs to the next one.
"""
import os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Law School', 'Property')
for batch in sys.argv[1:]:
    text = open(batch, encoding='utf-8').read().replace('\r\n', '\n')
    for chunk in text.split('\n@@@ ')[0:]:
        chunk = chunk[4:] if chunk.startswith('@@@ ') else chunk
        if not chunk.strip(): continue
        head, _, body = chunk.partition('\n')
        path = os.path.join(ROOT, *head.strip().split('/')) + '.md'
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'w', encoding='utf-8', newline='\n').write(body.strip() + '\n')
        print('wrote', head.strip())
