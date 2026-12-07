# Builds the Master Development Log (HTML for Drive's Google Docs conversion) from the repo's markdown records,
# so the Google Doc and the repository say the same thing.
import re, sys, markdown, datetime
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'
def lists_ok(t):
    # Python-Markdown needs a blank line before a list that follows a paragraph line (CommonMark does not); add it
    return re.sub(r'^((?![ \t]*([-*]|\d+\.) )(?!#)(?!\|)\S.*)\n(?=([-*]|\d+\.) )', r'\1\n\n', t, flags=re.M)
def md(path, drop_title=True, shift=1):
    t = lists_ok(open(R + path, encoding='utf-8').read())
    if drop_title: t = re.sub(r'\A# .*\n', '', t)
    # demote headings so each file sits under its section heading
    t = re.sub(r'^(#{1,5}) ', lambda m: '#' * min(6, len(m.group(1)) + shift) + ' ', t, flags=re.M)
    return markdown.markdown(t, extensions=['tables'])
def section(md_text): return markdown.markdown(lists_ok(md_text), extensions=['tables'])
# The dashboard ends at the first '\n---\n' (a bare '---' also matches the table's separator row).
dl = open(R + 'DEVELOPMENT_LOG.md', encoding='utf-8').read()
def part(text, start, end=None):
    i = text.index(start); j = text.index(end, i + 1) if end else len(text); return text[i:j]
links = part(dl, '## Links', '## Dashboard'); dash = part(dl, '## Dashboard', '\n---\n'); hist = part(dl, '## Session —', '## Phase tables'); phases = part(dl, '## Phase tables')
arch = open(R + 'ARCHITECTURE.md', encoding='utf-8').read()
registry = part(arch, '## 7. Master System Registry'); arch_main = part(arch, '## 1. Runtime shape', '## 7. Master System Registry')
demote = lambda t, n=1: re.sub(r'^(#{1,5}) ', lambda m: '#' * min(6, len(m.group(1)) + n) + ' ', t, flags=re.M)
now = datetime.datetime.now(datetime.timezone.utc).strftime('%B %-d, %Y, %H:%M UTC')
html = f"""<html><head><meta charset="utf-8"></head><body>
<h1>VITA — Master Development Log, Patch History &amp; Technical Progress</h1>
<p><i>Permanent record of the VITA browser prototype. It does not replace the concept document. Mirrors the repository files
README.md, DEVELOPMENT_LOG.md, CHANGELOG.md, KNOWN_ISSUES.md, ARCHITECTURE.md, TEST_RESULTS.md and ROADMAP.md; if the two ever disagree, the repository is the record.
Last synchronised: {now}.</i></p>
<h1>1. Project information and links</h1>
<p>VITA is a grounded life-simulation sandbox set in Port Sterling. This log covers the browser prototype (Three.js r160), the playable reference for the design. The production game is planned in Unreal Engine 5 as a separate project.</p>
{section(demote(links, 0).replace('## Links', ''))}
<p>Branches: <b>main</b> = stable production (the published build), <b>develop</b> = development. Only verified links are listed; nothing here is a placeholder.</p>
<h1>2. Active dashboard</h1>
{section(dash.replace('## Dashboard', ''))}
<h1>3. Chronological history</h1>
<p>Newest first. Failed attempts are recorded. Information that could not be recovered is marked [missing] rather than reconstructed.</p>
{section(demote(hist, 0))}
<h2>Phase tables (preserved from PROGRESS.md)</h2>
{section(demote(phases.replace('## Phase tables (from PROGRESS.md, preserved)', ''), 0))}
<h1>4. Patch history</h1>
{md('CHANGELOG.md')}
<h1>5. Master System Registry</h1>
{section(registry.replace('## 7. Master System Registry', ''))}
<h1>6. Master Bug Tracker</h1>
{md('KNOWN_ISSUES.md')}
<h1>7. Technical Architecture Record</h1>
{section(demote(arch_main, 0))}
<h1>8. Testing and QA record</h1>
{md('TEST_RESULTS.md')}
<h1>9. Roadmap</h1>
{md('ROADMAP.md')}
<h1>10. Maintenance protocol</h1>
{md('CLAUDE.md')}
</body></html>"""
open(sys.argv[1] if len(sys.argv) > 1 else 'devlog.html', 'w', encoding='utf-8').write(html)
print(len(html))
