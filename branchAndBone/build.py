#!/usr/bin/env python3
"""build.py -- scenes + stories -> a finished site in site/ (or --out DIR), ready to view or publish.
usage: python build.py [site.yaml] [--out site]           build every page in site.yaml
       python build.py [site.yaml] --scene ps2 [--out preview/ps2]   one scene alone, for testing it
(pip install jinja2 markdown pyyaml)

LAYOUT (paths relative to the folder holding site.yaml)
  site.yaml               the pages of the site (see below)
  story.yaml, ...         a story = a title and an ordered list of scenes
  scenes/<id>/scene.yaml  one scene: layout, media, steps ... (everything a scene in a story could hold)
  scenes/<id>/text/       its text, scenes/<id>/media/ its pictures and videos (source/ for raw inputs, if any)
  background/             deep-dive pages (no tab), reached from a scene's `more:` link
  engine/                 template.html.j2, story.css, story.js and the scene scripts (*-scene.js)
  stage/                  the shared molecule library (stage/*.js, stage/pdb/)

A story lists its scenes by folder name, in order:
    scenes:
      - title
      - leavenworth
      - {scene: ps2, mode: scroll}   # a scene with a setting changed for this story
      - {layout: reading, id: aside, steps: [{text: text/aside.md}]}   # or a scene written out in full
The folder name is the scene's id (its #anchor). Inside a scene, paths (text:, img:, video:, poster:, a molecule's
structure:, <img src> in its text files) are looked up in the scene's folder first, then in the site folder, so a
scene can use its own media/x.jpg or the shared stage/pdb/1s5l.pdb.

site.yaml:
    tabs:                       # the main stories: one tab each, in this order; the first is index.html
      - story.yaml
      - backstory.yaml
    background:                 # deep-dive pages, no tab
      - background/oec.yaml
A background entry is either a .yaml story or one bare .html / .md text file, which becomes a plain reading page
titled from its first heading. A scene links to one with `more: oec-furtherDiscussion` or
`more: {page: oec-furtherDiscussion, label: "Further discussion", at: some-scene}` (the page id is the file's `id:`,
or its file name without its extension). The page gets a "back" link to the scene that sent the reader there, and
optionally a lead-in from that scene: `lede: "Some context."`, `lede: {label: "Why this matters", text: "..."}`, or
`claim: "..."` (a lede labelled "The claim"; a page's own top-level `lede:` / `claim:` takes precedence).

Text files may be .md (converted) or .html (used as is). Missing files are reported, and a scene whose media is
missing falls back to its 'fallback' CSS background, so the story always builds. The output folder holds the pages,
the engine files, stage/, and copies of exactly the media the pages use; it is rebuilt from scratch every time."""
import argparse, os, re, shutil, sys
from pathlib import Path
import yaml, markdown
from jinja2 import Environment, FileSystemLoader
from markupsafe import Markup, escape

TEXT_SUFFIXES = ('.html', '.htm', '.md')
MARKER = '.built-by-build.py'          # only a folder carrying this is ever emptied by the build


def lede_of(v, label=None):
    """A lead-in for the top of a background page: a string, or {label:, text:}; None when there is none."""
    if not v: return None
    if isinstance(v, dict): return {'label': v.get('label'), 'text': str(v.get('text', ''))}
    return {'label': label, 'text': str(v)}


def text_page(path, root):
    """A bare text file as a one-scene reading page, titled from its first heading."""
    if not path.exists(): sys.exit(f'build.py: {path} is listed in the site file but does not exist')
    raw = path.read_text(encoding='utf-8')
    m = re.search(r'<h[1-6][^>]*>(.*?)</h[1-6]>', raw, re.S | re.I) or re.search(r'^#+\s*(.+)$', raw, re.M)
    title = re.sub(r'<[^>]+>', '', m.group(1)).strip() if m else path.stem
    return {'title': title, 'id': path.stem,
            'scenes': [{'layout': 'reading', 'id': 'text', '_base': path.parent, 'steps': [{'text': path.name}]}]}


class Site:
    def __init__(self, root):
        self.root = root
        self.used = set()                       # site-relative paths of every local file the pages use
        self.md = markdown.Markdown(extensions=['nl2br'])

    # ---- paths ----
    def find(self, ref, *bases):
        """A file reference -> its path relative to the site folder, looked up in each base folder, then the site
        folder. URLs come back unchanged; a file found nowhere comes back as None."""
        if not ref or re.match(r'^(https?:|data:|rcsb:|//|#|mailto:)', ref): return ref
        for b in (*bases, self.root):
            p = (b / ref).resolve()
            if p.is_file():
                try: rel = p.relative_to(self.root).as_posix()
                except ValueError: continue          # outside the site folder: not publishable
                self.used.add(rel)
                return rel
        return None

    def media(self, ref, base, where):
        found = self.find(ref, base)
        if found is None: print(f'  MISSING media: {ref} ({where})')
        return found

    def text(self, ref, base, where):
        """A text file's contents, with its relative src/href/poster links pointed at where the files really are."""
        rel = self.find(ref, base)
        if rel is None:
            print(f'  MISSING text: {ref} ({where})'); return f'<p><em>missing text: {ref}</em></p>'
        p = self.root / rel
        raw = p.read_text(encoding='utf-8')
        html = self.md.reset().convert(raw) if p.suffix == '.md' else raw

        def relink(m):
            found = self.find(m.group(3), p.parent, base)
            return m.group(0) if not found or found == m.group(3) else f'{m.group(1)}={m.group(2)}{found}{m.group(2)}'
        return re.sub(r'\b(src|href|poster)=(["\'])([^"\'#?]+)\2', relink, html)

    # ---- scenes and stories ----
    def scene(self, entry, base, where):
        """A story's scene entry -> the scene dict, remembering the folder its paths are relative to."""
        if isinstance(entry, str): entry = {'scene': entry}
        if 'scene' not in entry:
            sc = dict(entry); sc.setdefault('_base', base); return sc
        name = entry['scene']
        folder = self.root / 'scenes' / name
        f = folder / 'scene.yaml'
        if not f.exists(): sys.exit(f'build.py: {where} lists scene "{name}", but there is no {f.relative_to(self.root)}')
        sc = yaml.safe_load(f.read_text(encoding='utf-8')) or {}
        sc.update({k: v for k, v in entry.items() if k != 'scene'})       # a story's own settings for this scene win
        sc['id'] = entry.get('id', name)
        sc['_base'] = folder
        return sc

    def load(self, source, first, background=False):
        """A story (a .yaml file, a bare text file, or a dict) -> everything the template needs."""
        if isinstance(source, dict):
            story, path = dict(source), self.root / 'story'
            base = self.root
        else:
            path = Path(source).resolve()
            story = text_page(path, self.root) if path.suffix in TEXT_SUFFIXES else yaml.safe_load(open(path, encoding='utf-8'))
            base = path.parent
        story.setdefault('output', 'index.html' if first else path.stem + '.html')
        story.setdefault('tab', story.get('title', path.stem))
        story.setdefault('id', path.stem)
        story['background'] = background
        story['lede'] = lede_of(story.get('lede')) or lede_of(story.get('claim'), 'The claim')
        where_story = path.name
        story['scenes'] = [self.scene(e, base, where_story) for e in story.get('scenes') or []]
        ids = [sc.get('id') for sc in story['scenes'] if sc.get('id')]
        dup = {i for i in ids if ids.count(i) > 1}
        if dup: sys.exit(f'build.py: {where_story} uses the scene id(s) {", ".join(sorted(dup))} more than once')

        for i, sc in enumerate(story['scenes']):
            sc.setdefault('id', f'scene{i + 1}')
            b = sc.pop('_base')
            where = f'{where_story}, scene "{sc["id"]}"'
            sc['style'] = '--fallback: %s' % sc.get('fallback', '#1f2d26')
            for key in ('lead', 'trail', 'gap'):
                if key in sc:
                    sc['style'] += '; --%s: %svh' % (key, sc[key])
            raw = sc.get('media') or {}
            sc['medias'] = raw if isinstance(raw, list) else [raw]      # a scene may hold one item or a list
            for m in sc['medias']:
                m.setdefault('alt', '')
                if m.get('tableau'):                  # a stage of pictures: same pinned-stage plumbing as the molecules
                    m['ngl'] = {'kind': 'tableau', **m.pop('tableau')}
                    for it in m['ngl'].get('items', []):
                        if it.get('img'):
                            found = self.media(it['img'], b, f'{where}, item "{it.get("id")}" shows a placeholder box')
                            if found: it['img'] = found
                if m.get('ngl') and isinstance(m['ngl'].get('structure'), str):
                    found = self.media(m['ngl']['structure'], b, f'{where}, molecule')
                    if found: m['ngl']['structure'] = found
                if m.get('poster'):
                    m['poster'] = self.media(m['poster'], b, f'{where}, poster') or m['poster']
                m['ok'] = bool(m.get('youtube') or m.get('ngl'))
                for key in ('video', 'img'):
                    if m.get(key):
                        found = self.media(m[key], b, f'{where} uses its fallback background')
                        if found: m[key] = found; m['ok'] = True
            sc['has_ngl'] = any(m.get('ngl') for m in sc['medias'])
            sc['stepper'] = sc.get('mode') == 'stepper' and sc.get('layout') == 'overlay'   # mode: stepper -> Back / Next buttons
            for s in sc.get('steps') or []:
                s['html'] = self.text(s['text'], b, where)
        kinds = [(m['ngl'].get('kind') or 'molecule') for sc in story['scenes'] for m in sc['medias'] if m.get('ngl')]
        story['uses_stage'] = bool(kinds)                                  # any pinned stage at all
        story['uses_ngl'] = any(k in ('molecule', 'etc', 'parts') for k in kinds)   # only these need the NGL library itself
        story['uses_etc'] = 'etc' in kinds
        story['uses_tableau'] = 'tableau' in kinds
        story['uses_parts'] = 'parts' in kinds
        return story


def read_site(site_file):
    """-> (root folder, [main story files], [background files])"""
    first = Path(site_file).resolve()
    data = yaml.safe_load(open(first, encoding='utf-8'))
    root = first.parent
    if isinstance(data, dict) and ('tabs' in data or 'background' in data):     # a site manifest
        return root, data, [root / f for f in data.get('tabs', [])], [root / f for f in data.get('background', [])]
    return root, {}, [first], []                                                   # a single story file


def link_pages(stories):
    """Resolve every scene's `more:` to a link, and tell each target page who sent the reader (for its back link)."""
    pages = {}
    for s in stories:
        if s['id'] in pages: sys.exit(f'build.py: two pages have the id "{s["id"]}" (set `id:` in one of them)')
        pages[s['id']] = s
    for s in stories:
        for sc in s['scenes']:
            more = sc.get('more')
            if not more: continue
            more = {'page': more} if isinstance(more, str) else dict(more)
            target = pages.get(more.get('page'))
            if not target:
                sys.exit(f'build.py: scene "{sc["id"]}" in {s["output"]} links to unknown page "{more.get("page")}" '
                         f'(background pages must be listed in site.yaml; known: {", ".join(pages)})')
            sc['more'] = {'href': target['output'] + ('#' + more['at'] if more.get('at') else ''),
                          'label': more.get('label') or 'Go deeper'}
            target.setdefault('referrers', []).append(
                {'href': f'{s["output"]}#{sc["id"]}', 'label': s['tab'],
                 'lede': lede_of(sc.get('lede')) or lede_of(sc.get('claim'), 'The claim')})
    for s in stories:
        refs = s.get('referrers', [])
        if s['background'] and not refs:
            print(f'  NOTE: background page "{s["id"]}" ({s["output"]}) is not linked from any scene')
        if refs:
            s['back'] = {'href': refs[0]['href'], 'label': f'Back to {refs[0]["label"]}'}
            s['lede'] = s['lede'] or refs[0]['lede']


def prepare_out(out, root):
    """Empty the output folder, but only one this script made (or a new one), never the site folder itself."""
    if out.resolve() == root.resolve() or root.resolve().is_relative_to(out.resolve()):
        sys.exit(f'build.py: refusing to build into {out}: it holds the sources')
    if out.exists():
        if not (out / MARKER).exists() and any(out.iterdir()):
            sys.exit(f'build.py: {out} already exists and was not made by build.py; choose another --out')
        shutil.rmtree(out)
    out.mkdir(parents=True)
    (out / MARKER).write_text('This folder is rebuilt from scratch by build.py; edit the sources, not these files.\n')


def place(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    try: os.link(src, dst)                     # a hard link: instant, no extra disk space
    except OSError: shutil.copy2(src, dst)


def main():
    ap = argparse.ArgumentParser(description='Build the story site from its scenes.')
    ap.add_argument('site', nargs='?', default='site.yaml')
    ap.add_argument('--out', help='output folder (default: site, or preview/<scene> with --scene)')
    ap.add_argument('--scene', help='build just this scene (a folder in scenes/) as a one-page preview')
    args = ap.parse_args()

    root, manifest, tab_files, background_files = read_site(args.site)
    site = Site(root)
    out = (root / (args.out or (f'preview/{args.scene}' if args.scene else 'site'))).resolve()
    title = manifest.get('site') or 'Story'
    if args.scene:
        tab_sources = [{'title': f'{title}: {args.scene} (preview)', 'tab': args.scene, 'id': 'preview',
                        'output': 'index.html', 'scenes': [args.scene]}]
    else:
        tab_sources = tab_files
    stories = [site.load(f, i == 0) for i, f in enumerate(tab_sources)]
    stories += [site.load(f, False, background=True) for f in background_files]
    link_pages(stories)

    prepare_out(out, root)
    tabs = [{'label': s['tab'], 'href': s['output']} for s in stories if not s['background']]
    engine = root / 'engine'
    env = Environment(loader=FileSystemLoader(str(engine)), autoescape=True)
    # |br: escape the text, then turn each newline into <br>, so headings and notes can have line breaks
    env.filters['br'] = lambda s: Markup(escape(s).replace('\n', Markup('<br>')))
    template = env.get_template('template.html.j2')
    for s in stories:
        (out / s['output']).write_text(template.render(**s, tabs=tabs, current=s['output']), encoding='utf-8')
        print(f'wrote {out.relative_to(root)}/{s["output"]} ({len(s["scenes"])} scenes{", background" if s["background"] else ""})')

    # the engine (css + js) beside the pages, the molecule library, and every file the pages use
    for f in sorted(engine.iterdir()):
        if f.is_file() and f.suffix in ('.css', '.js'): place(f, out / f.name)
    if (root / 'stage').is_dir():
        for f in (root / 'stage').rglob('*'):
            if f.is_file(): place(f, out / f.relative_to(root))
    for rel in sorted(site.used):
        if not rel.startswith('stage/') and Path(rel).suffix not in TEXT_SUFFIXES:   # text is already in the pages
            place(root / rel, out / rel)
    n = sum(1 for f in out.rglob('*') if f.is_file())
    print(f'{out.relative_to(root)}/: {n} files')


if __name__ == '__main__':
    main()
