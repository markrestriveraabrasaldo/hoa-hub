"""Turn the canvas files (*.dc.html) that gen.py writes into plain HTML pages.

usage: python3 export_html.py <canvas folder> <output folder>
"""
import os, re, sys, json
SRC, OUT = sys.argv[1], sys.argv[2]
SETS = {"SP-": "site-plan", "PP-": "paper-pass", "PT-": "plain-talk"}
def target(name):
    """source file name -> (folder, file)"""
    base = name.replace(".dc.html", ".html")
    for pre, folder in SETS.items():
        if name.startswith(pre):
            return folder, base[len(pre):]
    if re.match(r"(T\d|D\d)-", name):
        return "visual", base
    return "wireframe", base
def conv(name, html):
    folder, _ = target(name)
    m = re.search(r"data-props='([^']*)'", html)
    size = json.loads(m.group(1))["$preview"]
    html = html.replace('<script src="./support.js"></script>\n', '')
    html = re.sub(r'<script type="text/x-dc".*?</script>\n', '', html, flags=re.S)
    hel = re.search(r"<helmet>\n(.*?)</helmet>\n", html, flags=re.S)
    html = html.replace(hel.group(0), "")
    html = html.replace("<x-dc>\n", "").replace("</x-dc>\n", "")
    head = '<meta name="viewport" content="width=device-width,initial-scale=1">\n' + hel.group(1)
    html = html.replace("</head>", head + "</head>")
    # conditionals: keep the branch the canvas shows first
    def scif(m):
        return m.group(2) if m.group(1).strip() == "true" else ""
    html = re.sub(r'<sc-if value="{{[^}]*}}" hint-placeholder-val="{{([^}]*)}}">(.*?)</sc-if>', scif, html, flags=re.S)
    html = html.replace('disabled="{{ true }}"', "disabled")
    html = re.sub(r' (?:value|onChange|checked)="{{[^}]*}}"', "", html)
    html = html.replace("{{ doneLabel }}", "0 of 2 done")
    assert "{{" not in html and "sc-if" not in html, name
    def href(m):
        f2, b2 = target(m.group(1))
        rest = m.group(2) or ""
        return 'href="%s%s%s"' % ("" if f2 == folder else "../" + f2 + "/", b2, rest)
    html = re.sub(r'href="([A-Za-z0-9-]+\.dc\.html)(#[a-z]+)?"', lambda m: href(m) if os.path.exists(os.path.join(SRC, m.group(1))) else m.group(0), html)
    html = re.sub(r'href="([^"]*\.dc\.html[^"]*)"', lambda m: (_ for _ in ()).throw(Exception(name + " " + m.group(0))), html)
    return html, size
index = {}
for name in sorted(os.listdir(SRC)):
    if not name.endswith(".dc.html"): continue
    html, size = conv(name, open(os.path.join(SRC, name)).read())
    folder, base = target(name)
    os.makedirs(os.path.join(OUT, folder), exist_ok=True)
    open(os.path.join(OUT, folder, base), "w").write(html)
    t = re.search(r"<title>(.*?)</title>", html).group(1)
    index.setdefault(folder, []).append((base, t, size["width"], size["height"]))
# gallery page that links every screen
NAMES = {"site-plan": "Direction 1: Site plan", "paper-pass": "Direction 2: Paper pass", "plain-talk": "Direction 3: Plain talk",
         "wireframe": "Wireframes (no theme)", "visual": "Placement rules, color themes and direction sheets"}
h = ['<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>hoa-hub design reference</title>',
     '<style>body{margin:0;padding:32px;font:16px/1.5 system-ui,sans-serif;color:#1B211D;background:#F7F4EC}h1{margin:0 0 4px;font-size:28px}h2{margin:32px 0 8px;font-size:18px}p{margin:0 0 8px;color:#5E6259;max-width:70ch}ul{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:2px 24px}a{color:#173B2D}small{color:#5E6259}</style></head><body>',
     "<h1>hoa-hub design reference</h1><p>Every screen as a plain HTML page. Phone screens are drawn at 390 × 844, so open them in a narrow window or in the browser's phone view. Admin screens are drawn at 1280 wide and fold down to one column under 760px. Buttons link to the next screen of the same set.</p>"]
for k in NAMES:
    h.append(f"<h2>{NAMES[k]}</h2><ul>")
    for base, t, w, hh in index.get(k, []):
        h.append(f'<li><a href="{k}/{base}">{base[:-5]}</a> <small>{t}</small></li>')
    h.append("</ul>")
h.append("</body></html>\n")
open(os.path.join(OUT, "index.html"), "w").write("\n".join(h))
if os.environ.get("INDEX_JSON"):
    json.dump(index, open(os.path.join(OUT, "index.json"), "w"), indent=1)
print({k: len(v) for k, v in index.items()})
