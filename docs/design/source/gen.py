import json, os, random, sys

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

ACC = "#2B59C3"; TXT = "#1E1E1C"; MUT = "#5F5F5A"; LINE = "#D4D4CF"; BG = "#F5F5F3"
TAGS = {
    "due": ("#7A5A00", "#FBF1D6"), "paid": ("#1F6B3A", "#E3F2E7"), "over": ("#9A3B12", "#FBE9E0"),
    "wait": ("#5A3E9A", "#EFEAFB"), "info": ("#1F4499", "#E7EDFA"), "gray": ("#4A4A46", "#ECECE9"),
}
SKIN = os.environ.get("SKIN", "")
_PINE = "#173B2D"
SK = {
    "siteplan": dict(prefix="SP-", extra="sp.py", ACC=_PINE, TXT="#1B211D", MUT="#5E6259", LINE="#1B211D", BG="#F7F4EC",
        fonts="family=Barlow+Semi+Condensed:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600",
        family="'Barlow Semi Condensed',system-ui,sans-serif;font-size:16px", mono="'IBM Plex Mono',ui-monospace,monospace",
        tags={"due": "#8A6200", "paid": "#1F6B3A", "over": "#A33A1E", "wait": "#24508F", "info": _PINE, "gray": "#5E6259"},
        pre=[('fill="#FFFFFF" stroke="#B9B9B3"', 'fill="#FBF9F2" stroke="#173B2D"')],
        colors=[("background:#FFFFFF", "background:#FBF9F2"), ("#E7EDFA", "#E4EADF"), ("#1F3A7A", _PINE), ("#1F4499", _PINE), ("#DCE5F8", _PINE),
                ("#5A3E9A", "#24508F"), ("#EFEAFB", "#E6ECF4"), ("#ECECE9", "#D5CFBF"), ("#E8E8E4", "#E9E4D6"), ("#BDBDB7", "#6F6E64"), ("#EEEEEA", "#EFEBDD"),
                ("#5F5F5A", "#5E6259"), ("#B9B9B3", _PINE), ("#D4D4CF", "#1B211D"), ("#F7F7F5", "#F3EFE3"), ("#E9E4F5", "#E4EADF"), ("#8B7BB8", _PINE), ("#3E2F6B", _PINE),
                ("#EFEFEC", "#E9E4D6"), ("#DADAD6", "#DDD7C6")],
        rad={"12": "0", "16": "0", "14": "0", "10": "4", "8": "2", "6": "2", "5": "2", "20": "0", "22": "0", "28": "0", "11": "0"},
        upper="text-transform:uppercase;font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:10.5px;letter-spacing:.12em;font-weight:500"),
    "paper": dict(prefix="PP-", extra="pp.py", ACC=_PINE, TXT="#1B211D", MUT="#5E5A4C", LINE="#CFC8B4", BG="#EDE6D3",
        fonts="family=Archivo:wght@400;500;600;700;800&family=DM+Mono:wght@400;500",
        family="'Archivo',system-ui,sans-serif", mono="'DM Mono',ui-monospace,monospace",
        tags={"due": "#8A6200", "paid": "#1F6B3A", "over": "#A33A1E", "wait": "#24508F", "info": _PINE, "gray": "#5E5A4C"},
        pre=[('fill="#FFFFFF" stroke="#B9B9B3"', 'fill="#FFFFFF" stroke="#8C8672"')],
        colors=[("#E7EDFA", "#E2E8DC"), ("#1F3A7A", _PINE), ("#1F4499", _PINE), ("#DCE5F8", _PINE),
                ("#5A3E9A", "#24508F"), ("#EFEAFB", "#E3E8EF"), ("#ECECE9", "#DDD6C2"), ("#E8E8E4", "#DDD6C2"), ("#BDBDB7", "#8C8672"), ("#EEEEEA", "#E4DCC6"),
                ("#5F5F5A", "#5E5A4C"), ("#B9B9B3", "#8C8672"), ("#D4D4CF", "#CFC8B4"), ("#F7F7F5", "#EFE9D9"), ("#E9E4F5", "#E2E8DC"), ("#8B7BB8", _PINE), ("#3E2F6B", _PINE),
                ("#EFEFEC", "#DDD6C2"), ("#DADAD6", "#D2CAB3")],
        rad={"12": "0", "16": "0", "14": "0", "10": "4", "8": "3", "6": "2", "5": "2"},
        upper="text-transform:uppercase;font-size:10.5px;letter-spacing:.14em;font-weight:800"),
    "talk": dict(prefix="PT-", extra="pt.py", ACC=_PINE, TXT="#1B211D", MUT="#5E6259", LINE="#D5CFBF", BG="#F7F4EC",
        fonts="family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,600;12..96,700;12..96,800",
        family="'Bricolage Grotesque',system-ui,sans-serif", mono="'Bricolage Grotesque',system-ui,sans-serif",
        tags={"due": "#8A6200", "paid": "#1F6B3A", "over": "#A33A1E", "wait": "#24508F", "info": _PINE, "gray": "#5E6259"},
        pre=[('fill="#FFFFFF" stroke="#B9B9B3"', 'fill="#FFFDF8" stroke="#B9B3A0"')],
        colors=[("background:#FFFFFF", "background:#FFFDF8"), ("#E7EDFA", "#E4EADF"), ("#1F3A7A", _PINE), ("#1F4499", _PINE), ("#DCE5F8", _PINE),
                ("#5A3E9A", "#24508F"), ("#EFEAFB", "#E6ECF4"), ("#ECECE9", "#D5CFBF"), ("#E8E8E4", "#E9E4D6"), ("#BDBDB7", "#A8A493"), ("#EEEEEA", "#EDE9DC"),
                ("#5F5F5A", "#5E6259"), ("#B9B9B3", "#B9B3A0"), ("#D4D4CF", "#D5CFBF"), ("#F7F7F5", "#F3EFE3"), ("#E9E4F5", "#E4EADF"), ("#8B7BB8", _PINE), ("#3E2F6B", _PINE),
                ("#EFEFEC", "#E9E4D6"), ("#DADAD6", "#DDD7C6")],
        rad={"12": "18", "16": "18", "14": "18", "10": "14", "8": "12"},
        upper="text-transform:none;font-size:14px;font-weight:700"),
}
MONO = "'IBM Plex Mono',ui-monospace,monospace"
if SKIN:
    _c = SK[SKIN]
    ACC = _c["ACC"]; TXT = _c["TXT"]; MUT = _c["MUT"]; LINE = _c["LINE"]; BG = _c["BG"]; MONO = _c["mono"]
    TAGS = {k: (v, "") for k, v in _c["tags"].items()}

import re as _re
def skin_post(html):
    c = SK[SKIN]; h = html
    h = h.replace("family=Inter:wght@400;500;600;700", c["fonts"])
    h = h.replace("font-family:Inter,system-ui,sans-serif", "font-family:" + c["family"])
    if "h1" in KIT:
        h = h.replace('<h1 style="margin:0;font-size:24px;text-align:center">', '<h1 style="' + KIT["h1"] + '">')
    if SKIN == "talk":
        h = h.replace("font-size:15px;line-height:1.45;color:#5E6259;text-align:center", "font-size:19px;line-height:1.35;color:#1B211D;text-align:left")
    if SKIN in ("paper", "talk"):
        h = h.replace("padding:12px 16px 16px;background:#FFFFFF;border-top:1px solid " + c["LINE"], "padding:12px 16px 16px;background:" + c["BG"])
    for a, b in c["pre"] + c["colors"]:
        h = h.replace(a, b)
    h = _re.sub(r"border-radius:(\d+)px", lambda m: "border-radius:%spx" % c["rad"].get(m.group(1), m.group(1)), h)
    h = h.replace("letter-spacing:.04em;", "")
    if c["upper"] not in h:
        h = h.replace("text-transform:uppercase", c["upper"])
    h = _re.sub(r'href="((?!SP-|PP-|PT-)[A-Z][A-Za-z0-9-]*\.dc\.html)', 'href="' + c["prefix"] + r'\1', h)
    return h

def doc(title, root, w, h, logic=None):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
body{{margin:0;font-family:Inter,system-ui,sans-serif;color:{TXT}}}
a{{color:{ACC}}}a:hover{{color:#1F4499}}
@media (max-width:760px){{.wf-side{{flex-basis:100%!important;border-right:0!important;border-bottom:1px solid #D4D4CF;padding:12px 16px!important;gap:8px!important}}.wf-side nav{{flex-direction:row!important;overflow-x:auto}}.wf-side nav a{{white-space:nowrap}}.wf-foot{{display:none!important}}.wf-main{{padding:20px 16px!important}}.wf-main h1{{font-size:22px!important}}}}
*{{box-sizing:border-box}}
select{{-webkit-appearance:none;appearance:none;padding-right:38px!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%235F5F5A' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 14px center!important;background-size:12px 8px!important;text-overflow:ellipsis}}main{{scrollbar-width:none}}main::-webkit-scrollbar{{display:none}}
</style>
</helmet>
{root}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
{logic or "class Component extends DCLogic {\nrenderVals() { return {}; }\n}"}
</script>
</body>
</html>
'''

# ---------- small pieces ----------
def ico(path, size=22, color="currentColor"):
    return f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 24 24" style="fill:none;stroke:{color};stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0">{path}</svg>'

I_HOME = '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'
I_BILL = '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'
I_PASS = '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 6v12" stroke-dasharray="2 2"/><path d="M12 10h5M12 14h3"/>'
I_MAP = '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'
I_BACK = '<path d="M15 5l-7 7 7 7"/>'
I_SCAN = '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M4 12h16"/>'
I_LIST = '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'
I_CHECK = '<path d="M5 12l5 5 9-10"/>'
I_CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
I_WARN = '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'
I_UP = '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'
I_SHARE = '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'
I_WIFI = '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><path d="M3 3l18 18"/>'
I_PHONE = '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a1 1 0 0 1-1 1A17 17 0 0 1 4 5a1 1 0 0 1 1-1z"/>'
I_PLUS = '<path d="M12 5v14M5 12h14"/>'
I_MINUS = '<path d="M5 12h14"/>'
I_BELL = '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>'
I_USER = '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
I_CHEV = '<path d="M9 5l7 7-7 7"/>'

def tag(text, kind="gray"):
    fg, bg = TAGS[kind]
    if SKIN == "paper":
        ic = {"paid": I_CHECK, "due": I_CLOCK, "over": I_WARN, "wait": I_CLOCK}.get(kind)
        i = ico(ic, 12, fg) if ic else ""
        return f'<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border:2px solid {fg};border-radius:3px;color:{fg};font-size:10.5px;font-weight:800;letter-spacing:.08em;transform:rotate(-3deg);white-space:nowrap">{i}{text.upper() if "<" not in text else text}</span>'
    if SKIN == "talk":
        return f'<span style="display:inline-flex;align-items:center;gap:6px;color:{fg};font-size:14px;font-weight:700;white-space:nowrap"><span style="width:9px;height:9px;background:{fg};flex-shrink:0"></span>{text}</span>'
    if SKIN:
        ic = {"paid": I_CHECK, "due": I_CLOCK, "over": I_WARN, "wait": I_CLOCK}.get(kind)
        i = ico(ic, 12, fg) if ic else ""
        return f'<span style="display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 7px;border:1.5px solid {fg};color:{fg};font-family:{MONO};font-size:10.5px;font-weight:600;letter-spacing:.06em;white-space:nowrap">{i}<span style="text-transform:uppercase;font-size:10.5px;letter-spacing:.06em;font-weight:600">{text}</span></span>'
    return f'<span style="display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;background:{bg};color:{fg};font-size:12px;font-weight:600;white-space:nowrap">{text}</span>'

def card(inner, gap=8, pad=16, extra=""):
    if SKIN == "paper":
        return f'<div style="background:#FFFFFF;padding:{pad}px;display:flex;flex-direction:column;gap:{gap}px;box-shadow:0 1px 0 rgba(40,30,10,.10),0 2px 5px rgba(40,30,10,.10);{extra}">{inner}</div>'
    if SKIN == "talk":
        return f'<div style="border-top:1.5px solid {LINE};padding:14px 0 2px;display:flex;flex-direction:column;gap:{gap}px;{extra}">{inner}</div>'
    return f'<div style="background:#FFFFFF;border:1px solid {LINE};border-radius:12px;padding:{pad}px;display:flex;flex-direction:column;gap:{gap}px;{extra}">{inner}</div>'

def btn(text, href=None, kind="primary", icon=None, h=48):
    if kind == "primary":
        st = f"background:{ACC};color:#FFFFFF;border:1px solid {ACC}"
    elif kind == "danger":
        st = f"background:#FFFFFF;color:#9A3B12;border:1px solid #E2B9A6"
    elif kind == "ghost":
        st = f"background:transparent;color:{ACC};border:1px solid transparent"
    else:
        st = f"background:#FFFFFF;color:{TXT};border:1px solid #BDBDB7"
    ic = ico(icon, 20) if icon else ""
    if SKIN in ("paper", "talk") and kind == "primary":
        st = f"background:{TXT};color:#FFFFFF;border:1px solid {TXT}"
    if SKIN == "talk":
        st += f";border-radius:{h // 2}px;font-size:16px;font-weight:700"
    base = f"display:flex;align-items:center;justify-content:center;gap:8px;min-height:{h}px;padding:0 16px;border-radius:10px;text-decoration:none;font-weight:600;font-size:15px;font-family:inherit;{st}"
    if href:
        return f'<a href="{href}" style="{base}">{ic}{text}</a>'
    return f'<button type="button" style="{base};cursor:pointer;width:100%">{ic}{text}</button>'

def field(label, ph="", hint="", kind="input", opts=None):
    inp = f"height:44px;border:1px solid #BDBDB7;border-radius:8px;padding:0 12px;font:inherit;font-size:15px;color:{TXT};background:#FFFFFF;width:100%"
    if kind == "select":
        o = "".join(f"<option>{x}</option>" for x in opts)
        ctl = f'<select style="{inp}">{o}</select>'
    elif kind == "area":
        ctl = f'<textarea placeholder="{ph}" style="{inp};height:72px;padding:10px 12px;resize:none"></textarea>'
    else:
        ctl = f'<input placeholder="{ph}" style="{inp}">'
    h = f'<span style="font-size:12px;font-weight:400;color:{MUT}">{hint}</span>' if hint else ""
    return f'<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;color:{TXT}">{label}{ctl}{h}</label>'

def seg(items, active=0):
    cells = ""
    for i, x in enumerate(items):
        on = i == active
        st = f"background:#FFFFFF;color:{TXT};box-shadow:0 1px 2px rgba(0,0,0,.12)" if on else f"background:transparent;color:{MUT}"
        cells += f'<button type="button" style="flex:1;height:36px;border:0;border-radius:8px;font:inherit;font-size:14px;font-weight:600;{st}">{x}</button>'
    return f'<div style="display:flex;gap:4px;padding:4px;background:#E8E8E4;border-radius:10px">{cells}</div>'

def kv(rows):
    out = ""
    if SKIN == "paper":
        for k, v in rows:
            out += f'<div style="display:flex;align-items:baseline;gap:6px;font-size:14px;line-height:20px"><span style="color:{MUT}">{k}</span><span style="flex:1;border-bottom:2px dotted #B9B19C;transform:translateY(-3px)"></span><span style="font-weight:600;text-align:right">{v}</span></div>'
        return f'<div style="display:flex;flex-direction:column;gap:8px">{out}</div>'
    for k, v in rows:
        out += f'<div style="display:flex;justify-content:space-between;gap:12px;font-size:14px;line-height:20px"><span style="color:{MUT}">{k}</span><span style="font-weight:600;text-align:right">{v}</span></div>'
    return f'<div style="display:flex;flex-direction:column;gap:8px">{out}</div>'

def h2(t):
    if SKIN == "paper":
        return f'<div style="font-size:10.5px;font-weight:800;letter-spacing:.14em;color:{MUT}">{t.upper() if "<" not in t else t}</div>'
    if SKIN == "talk":
        return f'<div style="font-size:21px;font-weight:800;letter-spacing:-.01em;line-height:1.15;color:{TXT}">{t}</div>'
    if SKIN:
        return f'<div style="font-family:{MONO};font-size:10.5px;font-weight:500;letter-spacing:.12em;color:{MUT}"><span style="text-transform:none">{t.upper() if "<" not in t else t}</span></div>'
    return f'<div style="font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:{MUT}">{t}</div>'

def p(t, size=14, color=MUT, extra=""):
    return f'<p style="margin:0;font-size:{size}px;line-height:1.45;color:{color};{extra}">{t}</p>'

def row_item(title, sub, right="", href=None):
    inner = f'<span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span style="font-size:15px;font-weight:600;color:{TXT}">{title}</span><span style="font-size:13px;color:{MUT}">{sub}</span></span>{right}'
    st = f"display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid #ECECE9;text-decoration:none"
    if href:
        return f'<a href="{href}" style="{st}">{inner}</a>'
    return f'<div style="{st}">{inner}</div>'

# ---------- QR and map illustrations ----------
def qr(size=168):
    rnd = random.Random(7)
    n = 21; c = size / n
    rects = []
    def finder(x0, y0):
        for y in range(7):
            for x in range(7):
                on = x in (0, 6) or y in (0, 6) or (2 <= x <= 4 and 2 <= y <= 4)
                if on: rects.append((x0 + x, y0 + y))
    finder(0, 0); finder(14, 0); finder(0, 14)
    for y in range(n):
        for x in range(n):
            if (x < 8 and y < 8) or (x > 12 and y < 8) or (x < 8 and y > 12): continue
            if rnd.random() < 0.45: rects.append((x, y))
    r = "".join(f'<rect x="{x}" y="{y}" width="1" height="1"/>' for x, y in rects)
    return f'<svg role="img" aria-label="QR code for this pass" width="{size}" height="{size}" viewBox="0 0 {n} {n}" style="display:block;fill:{TXT}" shape-rendering="crispEdges">{r}</svg>'

LOT_W = 38; LOT_G = 3; X0 = 32
ROWS = [(16, 1), (104, 9), (172, 17), (260, 25)]
def lot_xy(num):
    for y, start in ROWS:
        if start <= num < start + 8:
            return X0 + (num - start) * (LOT_W + LOT_G), y
    return None

DUES = {}
_states = ["paid"] * 14 + ["due"] * 7 + ["part"] * 3 + ["over"] * 4 + ["none"] * 2
_r = random.Random(3); _r.shuffle(_states)
for i, n in enumerate([n for n in range(1, 33) if n not in (31, 32)]):
    DUES[n] = _states[i % len(_states)]
DUES[14] = "due"; DUES[22] = "over"

def map_svg(height=330, home=None, route=None, dues=False, places=True, dim=False, highlight=None, untraced=(), overlap=None, plan=False, label="Map of the subdivision", vb=None):
    fills = {"paid": "#CFE8D6", "due": "#F6E7B8", "part": "#F2B98F", "over": "#D9704F", "none": "#DADAD6"}
    parts = []
    parts.append('<defs><pattern id="stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#D9704F"/><path d="M0 0v6" stroke="#8E3A1F" stroke-width="2"/></pattern><pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#F2B98F"/><circle cx="3" cy="3" r="1.1" fill="#9A4F1F"/></pattern></defs>')
    parts.append(f'<rect x="0" y="0" width="364" height="330" fill="#EEEEEA"/>')
    if SKIN == "siteplan":
        parts.append("".join(f'<path d="M{g} 0V330" stroke="#173B2D" stroke-width=".4" opacity=".10"/>' for g in range(4, 365, 20)) + "".join(f'<path d="M0 {g}H364" stroke="#173B2D" stroke-width=".4" opacity=".10"/>' for g in range(10, 331, 20)))
    if plan:
        parts.append('<rect x="20" y="8" width="340" height="318" fill="none" stroke="#7A7A74" stroke-dasharray="6 4" stroke-width="1.5"/><text x="300" y="322" font-size="8" fill="#5F5F5A">plan image 60%</text>')
    road = "#FFFFFF"
    for y in (80, 236):
        parts.append(f'<rect x="0" y="{y}" width="364" height="20" fill="{road}"/>')
    parts.append(f'<rect x="0" y="0" width="24" height="330" fill="{road}"/>')
    parts.append(f'<rect x="0" y="164" width="364" height="8" fill="{road}"/>')
    parts.append('<text x="300" y="94" font-size="9" fill="#5F5F5A">Acacia St</text><text x="200" y="250" font-size="9" fill="#5F5F5A">Narra St</text>')
    for y, start in ROWS:
        for i in range(8):
            n = start + i
            if n in (31, 32): continue
            x = X0 + i * (LOT_W + LOT_G)
            if n in untraced:
                parts.append(f'<rect x="{x}" y="{y}" width="{LOT_W}" height="60" fill="none" stroke="#9A9A94" stroke-dasharray="3 3"/>')
                continue
            fill = "#FFFFFF"; stroke = "#B9B9B3"; sw = 1
            if dues:
                st = DUES.get(n, "none")
                fill = "url(#stripes)" if st == "over" else "url(#dots)" if st == "part" else fills[st]
            if dim: fill = "#F7F7F5"
            if n == home or n == highlight:
                fill = "#DCE5F8"; stroke = ACC; sw = 2.5
            if n == overlap:
                stroke = "#B3261E"; sw = 2.5
            parts.append(f'<rect x="{x}" y="{y}" width="{LOT_W}" height="60" rx="2" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
            tc = "#FFFFFF" if dues and DUES.get(n) == "over" and n != highlight else TXT
            if SKIN and (n == home or n == highlight): tc = "#FFFFFF"
            parts.append(f'<text x="{x + LOT_W/2}" y="{y + 34}" font-size="10" font-weight="600" text-anchor="middle" fill="{tc}">{n}</text>')
    if overlap:
        x, y = lot_xy(overlap)
        parts.append(f'<rect x="{x + 22}" y="{y + 6}" width="{LOT_W}" height="50" fill="rgba(179,38,30,.15)" stroke="#B3261E" stroke-width="2" stroke-dasharray="4 2"/>')
    if places:
        # clubhouse and pool in place of lots 31, 32
        parts.append(f'<rect x="{X0 + 6*41}" y="260" width="79" height="60" rx="4" fill="#E9E4F5" stroke="#8B7BB8"/><text x="{X0 + 6*41 + 39}" y="294" font-size="9" font-weight="600" text-anchor="middle" fill="#3E2F6B">Clubhouse</text>')
        parts.append(f'<circle cx="12" cy="318" r="9" fill="{TXT}"/><text x="12" y="321" font-size="8" font-weight="700" text-anchor="middle" fill="#FFFFFF">G</text><text x="26" y="326" font-size="9" font-weight="600" fill="{TXT}">North Gate</text>')
    if route:
        pts = " ".join(f"{a},{b}" for a, b in route)
        parts.append(f'<polyline points="{pts}" fill="none" stroke="{ACC}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 7"/>')
    if home:
        x, y = lot_xy(home)
        parts.append(f'<g><rect x="{x - 14}" y="{y - 14}" width="66" height="18" rx="9" fill="{ACC}"/><text x="{x + 19}" y="{y - 2}" font-size="9" font-weight="700" text-anchor="middle" fill="#FFFFFF">Your home</text></g>')
    if SKIN == "siteplan":
        parts.append('<g transform="translate(352 246)"><path d="M0 -8L4.5 6L0 3L-4.5 6Z" fill="#173B2D"/><text x="-9" y="3" text-anchor="end" font-size="8" font-weight="600" fill="#173B2D">N</text></g>')
    body = "".join(parts)
    if SKIN and SKIN != "siteplan":
        if vb:
            return f'<svg role="img" aria-label="{label}" viewBox="{vb}" style="display:block;width:100%">{body}</svg>'
    elif SKIN:
        body = body.replace('stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 7"', 'stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="5 4"').replace(f'stroke="{ACC}" stroke-width="2.5" stroke-linecap', 'stroke="#8A6A1F" stroke-width="2.5" stroke-linecap').replace('rx="9" fill', 'rx="0" fill')
        if vb:
            return f'<svg role="img" aria-label="{label}" viewBox="{vb}" style="display:block;width:100%;font-family:{MONO}">{body}</svg>'
        return f'<svg role="img" aria-label="{label}" viewBox="0 0 364 330" preserveAspectRatio="xMidYMid meet" style="display:block;width:100%;height:{height}px;font-family:{MONO}">{body}</svg>'
    return f'<svg role="img" aria-label="{label}" viewBox="0 0 364 330" preserveAspectRatio="xMidYMid meet" style="display:block;width:100%;height:{height}px">{body}</svg>'

ROUTE14 = [(12, 306), (12, 90), (256, 90), (256, 104)]

# ---------- phone shell ----------
MEMBER_NAV = [("Home", "M04-Home.dc.html", I_HOME), ("Passes", "M09-Passes.dc.html", I_PASS), ("Bills", "M06-Bills.dc.html", I_BILL), ("Map", "M05-Map.dc.html", I_MAP), ("Account", "M13-Account.dc.html", I_USER)]
GUARD_NAV = [("Scan", "S01-Scan.dc.html", I_SCAN), ("Today", "S01-Scan.dc.html#today", I_LIST), ("Find lot", "S06-FindLot.dc.html", I_MAP)]

def nav(items, active):
    cells = ""
    for label, href, icon in items:
        on = label == active
        col = ACC if on else MUT
        if SKIN == "paper":
            st = f"background:{ACC};color:#FFFFFF;" if on else f"color:{TXT};"
            cells += f'<a href="{href}" style="flex:1;margin:7px 3px;border-radius:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-decoration:none;{st}font-size:11px;font-weight:{800 if on else 600}">{ico(icon, 20, "currentColor")}{label}</a>'
            continue
        if SKIN == "talk":
            cells += f'<a href="{href}" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-decoration:none;color:{TXT if on else MUT};font-size:12px;font-weight:{800 if on else 500}">{ico(icon, 20, "currentColor")}<span style="border-bottom:2.5px solid {TXT if on else "transparent"};padding-bottom:1px">{label}</span></a>'
            continue
        if SKIN:
            cells += f'<a href="{href}" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-decoration:none;border-top:3px solid {ACC if on else "transparent"};color:{col};font-size:12px;font-weight:{700 if on else 500}">{ico(icon, 20, col)}{label}</a>'
            continue
        cells += f'<a href="{href}" style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-decoration:none;color:{col};font-size:11px;font-weight:{700 if on else 500}">{ico(icon, 22, col)}{label}</a>'
    return f'<nav aria-label="Main" style="height:64px;flex-shrink:0;display:flex;background:#FFFFFF;border-top:1px solid {LINE}">{cells}</nav>'

def topbar(title, back=None, sub=None, dark=False, right=""):
    bg = TXT if dark else "#FFFFFF"; fg = "#FFFFFF" if dark else TXT; sc = "#C9C9C4" if dark else MUT
    b = f'<a href="{back}" aria-label="Back" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin-left:-10px;color:{fg}">{ico(I_BACK, 24, fg)}</a>' if back else ""
    s = f'<span style="font-size:12px;color:{sc};font-weight:500">{sub}</span>' if sub else ""
    if SKIN == "talk":
        s = f'<span style="font-size:13px;color:{sc};font-weight:500">{sub}</span>' if sub else ""
        return f'<header style="flex-shrink:0;display:flex;align-items:center;gap:6px;min-height:64px;padding:10px 16px {10 if dark else 6}px;background:{TXT if dark else BG}">{b}<span style="display:flex;flex-direction:column;flex:1;min-width:0"><span style="font-size:30px;font-weight:800;letter-spacing:-.03em;line-height:1.05;color:{fg}">{title}</span>{s}</span>{right}</header>'
    return f'<header style="flex-shrink:0;display:flex;align-items:center;gap:6px;min-height:60px;padding:8px 16px;background:{bg};border-bottom:1px solid {LINE}">{b}<span style="display:flex;flex-direction:column;flex:1;min-width:0"><span style="font-size:17px;font-weight:700;color:{fg}">{title}</span>{s}</span>{right}</header>'

def phone(title, header, content, navbar="", footer="", bg=BG, logic=None):
    f = f'<div style="flex-shrink:0;display:flex;flex-direction:column;gap:8px;padding:12px 16px 16px;background:#FFFFFF;border-top:1px solid {LINE}">{footer}</div>' if footer else ""
    root = f'''<div style="width:390px;height:844px;display:flex;flex-direction:column;background:{bg};overflow:hidden">
{header}
<main style="flex:1;min-height:0;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:16px">
{content}
</main>
{f}{navbar}
</div>'''
    return doc(title, root, 390, 844, logic)

FILES = {}
def put(name, html):
    if SKIN:
        if name == "Main.dc.html": return
        html = skin_post(html)
        FILES[name] = html
        with open(os.path.join(OUT, SK[SKIN]["prefix"] + name), "w") as fh:
            fh.write(html)
        return
    FILES[name] = html
    with open(os.path.join(OUT, name), "w") as fh:
        fh.write(html)

def note_box(t):
    return f'<div style="display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:10px;background:#E7EDFA;color:#1F3A7A;font-size:13px;line-height:1.45">{ico(I_CLOCK, 18, "#1F3A7A")}<span>{t}</span></div>'

def warn_box(t):
    return f'<div style="display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:10px;background:#FBE9E0;color:#7A2E0E;font-size:13px;line-height:1.45">{ico(I_WARN, 18, "#7A2E0E")}<span>{t}</span></div>'

def proto(t, href):
    return f'<a href="{href}" style="align-self:center;font-size:12px;color:{MUT};text-decoration:underline">Prototype: {t}</a>'

def big_icon(icon, fg, bg):
    return f'<div style="width:72px;height:72px;border-radius:36px;background:{bg};display:flex;align-items:center;justify-content:center;align-self:center">{ico(icon, 36, fg)}</div>'

G_ICON = '<span aria-hidden="true" style="width:20px;height:20px;border-radius:10px;border:2px solid #5F5F5A;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#5F5F5A">G</span>'

def google_btn(text):
    return f'<button type="button" style="display:flex;align-items:center;justify-content:center;gap:10px;height:48px;flex-shrink:0;border-radius:10px;border:1px solid #BDBDB7;background:#FFFFFF;font:inherit;font-size:15px;font-weight:600;color:{TXT}">{G_ICON}{text}</button>'

def divider_or():
    return f'<div style="display:flex;align-items:center;gap:12px;font-size:12px;color:{MUT}"><span style="flex:1;height:1px;background:{LINE}"></span>or<span style="flex:1;height:1px;background:{LINE}"></span></div>'

def logo():
    return f'<div style="display:flex;align-items:center;gap:12px"><div style="width:48px;height:48px;border-radius:12px;background:#E8E8E4;border:1px dashed #9A9A94;display:flex;align-items:center;justify-content:center;font-size:10px;color:{MUT}">LOGO</div><div style="display:flex;flex-direction:column"><span style="font-size:18px;font-weight:700">Greenfield Village</span><span style="font-size:13px;color:{MUT}">on hoa-hub</span></div></div>'

def result_banner(kind, title, sub):
    if SKIN and "banner" in KIT: return KIT["banner"](kind, title, sub)
    bg, fg, ic = ("#E3F2E7", "#14522B", I_CHECK) if kind == "ok" else ("#FBE9E0", "#7A2E0E", I_WARN)
    return f'<div style="display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:12px;background:{bg};color:{fg}">{ico(ic, 28, fg)}<span style="display:flex;flex-direction:column"><span style="font-size:18px;font-weight:700">{title}</span><span style="font-size:13px">{sub}</span></span></div>'

KIT = {}
if SKIN:
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kit.py")).read())

# =============== MEMBER ===============
put("M01-Join.dc.html", phone("Join your HOA", topbar("Join Greenfield Village", sub="Request to join"), f'''
{logo()}
{p("Your HOA admin approves every new member before you can see your household's bills, passes or map.")}
{google_btn("Continue with Google")}
{divider_or()}
{field("Full name", "Ana Reyes")}
{field("Email", "you@example.com")}
{field("Password", "At least 10 characters", "Common passwords like password123 are not allowed.")}
{field("Mobile number (optional)", "0917 000 0000")}
{field("Your lot", kind="select", opts=["Phase 2, Lot 14", "Phase 2, Lot 15", "Phase 3, Lot 1"], hint="Pick from your HOA's lot list. Can't find it? Ask your admin.")}
<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:13px;font-weight:600">I am the</span>{seg(["Owner", "Tenant"], 0)}</div>
''', footer=btn("Request to join", "M14-VerifyEmail.dc.html") + f'<a href="M03-SignIn.dc.html" style="align-self:center;font-size:14px">Already have an account? Sign in</a>'))

put("M02-Pending.dc.html", phone("Waiting for approval", topbar("Request sent"), f'''
<div style="height:24px"></div>
{big_icon(I_CLOCK, "#5A3E9A", "#EFEAFB")}
<h1 style="margin:0;font-size:24px;text-align:center">Waiting for your admin</h1>
{p("Greenfield's HOA admin will check your request against the lot list. We'll email you as soon as you're approved.", 15, MUT, "text-align:center")}
{card(kv([("Lot", "Phase 2, Lot 14"), ("You are the", "Owner"), ("Requested", "Dec 11, 2026"), ("Status", tag("Pending", "wait"))]))}
{note_box("Requests that aren't answered expire after 30 days. Your admin gets a reminder after 3 days.")}
{proto("admin approves, go to Home", "M04-Home.dc.html")}
''', footer=btn("Back to sign in", "M03-SignIn.dc.html", "secondary")))

put("M03-SignIn.dc.html", phone("Sign in", topbar("Sign in"), f'''
{logo()}
{google_btn("Sign in with Google")}
{divider_or()}
{field("Email", "you@example.com")}
{field("Password", "Your password")}
<a href="M15-ForgotPassword.dc.html" style="font-size:14px;align-self:flex-end">Forgot password?</a>
{p("After 5 wrong tries you'll wait 15 minutes, and we'll email you.", 13)}
''', footer=btn("Sign in", "M04-Home.dc.html") + f'<a href="M01-Join.dc.html" style="align-self:center;font-size:14px">New here? Use your HOA’s join link</a>'))

bell = f'<a href="M12-Notifications.dc.html" aria-label="Notifications" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:22px;color:{TXT}">{ico(I_BELL, 24, TXT)}</a>'
tile = lambda href, icon, t: f'<a href="{href}" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 4px;border-radius:12px;background:#FFFFFF;border:1px solid {LINE};text-decoration:none;color:{TXT};font-size:13px;font-weight:600">{ico(icon, 24, ACC)}{t}</a>'
home = f'''
{btn("New gate pass", "M10-NewPass.dc.html", "primary", I_PLUS, 52)}
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">{tile("M07-Pay.dc.html", I_BILL, "Pay dues")}{tile("M05-Map.dc.html", I_MAP, "Find a place")}{tile("M09-Passes.dc.html", I_PASS, "All passes")}</div>
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center">{h2("Today's visitors")}<a href="M09-Passes.dc.html" style="font-size:13px;font-weight:600">See all</a></div>""" + row_item("Juan Cruz + 1", "Guest · checked in 2:14 PM, North Gate", tag("Inside", "info"), "M11-PassReady.dc.html") + row_item("BuildRight crew", "Construction · starts Dec 12", tag("Needs approval", "wait"), "M09-Passes.dc.html"), 4)}
<a href="M06-Bills.dc.html" style="display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:12px;background:#FFFFFF;border:1px solid {LINE};text-decoration:none;color:{TXT}">{ico(I_BILL, 24, MUT)}<span style="display:flex;flex-direction:column;flex:1"><span style="font-size:13px;color:{MUT}">December dues</span><span style="font-size:20px;font-weight:700">₱1,500.00</span></span>{tag("Due Dec 15", "due")}{ico(I_CHEV, 20, MUT)}</a>
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center">{h2("Recent")}<a href="M12-Notifications.dc.html" style="font-size:13px;font-weight:600">See all</a></div>""" + row_item("Payment approved", "₱1,500.00 · November dues · Nov 8") + row_item("Road repair assessment added", "₱500.00 · one-off charge · Oct 1"), 4)}
'''
put("M04-Home.dc.html", phone("Home", topbar("Hi, Ana", sub="Greenfield Village · Phase 2, Lot 14", right=bell), home, nav(MEMBER_NAV, "Home")))

def notif(icon, fg, bg, title, sub, href, unread=False):
    if "notif" in KIT: return KIT["notif"](icon, fg, bg, title, sub, href, unread)
    dot = f'<span aria-label="New" style="width:10px;height:10px;border-radius:5px;background:{ACC};flex-shrink:0"></span>' if unread else ""
    return f'<a href="{href}" style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid #ECECE9;text-decoration:none;color:{TXT}"><span style="width:40px;height:40px;border-radius:20px;background:{bg};display:flex;align-items:center;justify-content:center;flex-shrink:0">{ico(icon, 20, fg)}</span><span style="display:flex;flex-direction:column;gap:2px;flex:1"><span style="font-size:15px;font-weight:{700 if unread else 600}">{title}</span><span style="font-size:13px;color:{MUT}">{sub}</span></span>{dot}</a>'
put("M12-Notifications.dc.html", phone("Notifications", topbar("Notifications", back="M04-Home.dc.html", ), f'''
{card(h2("Today") + notif(I_PASS, "#1F4499", "#E7EDFA", "Juan Cruz checked in", "North Gate · 2:14 PM · 2 people", "M11-PassReady.dc.html") + notif(I_PASS, "#5A3E9A", "#EFEAFB", "BuildRight crew is waiting for approval", "Your admin reviews construction passes", "M09-Passes.dc.html") + notif(I_CHECK, "#1F6B3A", "#E3F2E7", "Lalamove rider checked out", "North Gate · 1:20 PM", "M09-Passes.dc.html"), 0, 16, "padding-top:12px")}
{card(h2("Earlier") + notif(I_BILL, "#1F6B3A", "#E3F2E7", "Payment approved", "₱1,500.00 · November dues · Nov 8", "M06-Bills.dc.html") + notif(I_WARN, "#9A3B12", "#FBE9E0", "Rico Santos was refused at the gate", "Name didn't match the ID · Nov 6", "M09-Passes.dc.html") + notif(I_BILL, "#7A5A00", "#FBF1D6", "New charge: road repair", "₱500.00 one-off · Oct 1", "M06-Bills.dc.html"), 0, 16, "padding-top:12px")}
{p("We also email you each of these.", 13, MUT, "text-align:center")}
'''))

def menu(items):
    out = ""
    for t, sub, href in items:
        s = f'<span style="font-size:13px;color:{MUT}">{sub}</span>' if sub else ""
        out += f'<a href="{href}" style="display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 0;border-top:1px solid #ECECE9;text-decoration:none;color:{TXT}"><span style="display:flex;flex-direction:column;gap:2px;flex:1"><span style="font-size:15px;font-weight:600">{t}</span>{s}</span>{ico(I_CHEV, 20, MUT)}</a>'
    return out
put("M13-Account.dc.html", phone("Account", topbar("Account"), f'''
{card(f"""<div style="display:flex;gap:14px;align-items:center"><div style="width:56px;height:56px;border-radius:28px;background:#E7EDFA;color:#1F4499;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700">AR</div><div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:18px;font-weight:700">Ana Reyes</span><span style="font-size:13px;color:{MUT}">ana@example.com</span><span style="font-size:13px;color:{MUT}">Phase 2, Lot 14 · Owner</span></div></div>""")}
{card(h2("My account") + menu([("Change password", "Signs you out on your other devices", "M16-NewPassword.dc.html")]), 0, 16, "padding-top:12px")}
{card(h2("Greenfield Village") + menu([("How to pay dues", "GCash, bank and cash details", "M07-Pay.dc.html")]), 0, 16, "padding-top:12px")}
{p("Moving out or changing lots? Your HOA admin updates your lot.", 13)}
{btn("Sign out", "M03-SignIn.dc.html", "danger")}
''', nav(MEMBER_NAV, "Account")))

zoom = f'<div style="position:absolute;right:12px;top:12px;display:flex;flex-direction:column;gap:6px"><button type="button" aria-label="Zoom in" style="width:44px;height:44px;border-radius:10px;border:1px solid {LINE};background:#FFFFFF;display:flex;align-items:center;justify-content:center">{ico(I_PLUS, 20, TXT)}</button><button type="button" aria-label="Zoom out" style="width:44px;height:44px;border-radius:10px;border:1px solid {LINE};background:#FFFFFF;display:flex;align-items:center;justify-content:center">{ico(I_MINUS, 20, TXT)}</button></div>'
put("M05-Map.dc.html", phone("Map", topbar("Map", sub="Greenfield Village"), f'''
<div style="position:relative;margin:-16px -16px 0;background:#EEEEEA">{map_svg(430, home=14, label="Map with lots, roads, the North Gate and the clubhouse. Your home is Lot 14.")}{zoom}</div>
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:18px;font-weight:700">Lot 14</span>{tag("Your home", "info")}</div>
{p("Phase 2 · Acacia St")}
<a href="M06-Bills.dc.html" style="font-size:14px;font-weight:600">View my bills</a>""")}
{p("Tap any lot to see its number and street. Tap a place for its photo, hours and note. Other lots never show who lives there.", 13)}
''', nav(MEMBER_NAV, "Map")))

put("M06-Bills.dc.html", phone("Bills", topbar("Bills", sub="Phase 2, Lot 14"), f'''
{card(f"""<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">
<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:13px;color:{MUT}">Balance</span><span style="font-size:24px;font-weight:700">₱1,500.00</span></div>
<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:13px;color:{MUT}">Credit</span><span style="font-size:24px;font-weight:700">₱0.00</span></div></div>
{btn("Submit a payment", "M07-Pay.dc.html")}
<button type="button" style="align-self:center;border:0;background:transparent;font:inherit;font-size:14px;font-weight:600;color:{ACC};min-height:40px">Ask for my credit back</button>""")}
{seg(["Bills", "Payments"], 0)}
{card(row_item("December dues", "₱1,500.00 · due Dec 15", tag("Due", "due")) + row_item("November dues", "₱1,500.00 · paid Nov 8", tag("Paid", "paid")) + row_item("Road repair assessment", "₱500.00 · one-off · paid Oct 20", tag("Paid", "paid")) + row_item("October dues", "₱1,500.00 · paid Oct 9", tag("Paid", "paid")), 0, 16, "padding-top:4px")}
{p("Money you pay goes to the oldest unpaid bill first. Extra becomes credit.", 13)}
''', nav(MEMBER_NAV, "Bills")))

upload = f'<button type="button" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:18px;border:1.5px dashed #9A9A94;border-radius:10px;background:#FFFFFF;font:inherit;color:{TXT}">{ico(I_UP, 24, ACC)}<span style="font-size:14px;font-weight:600">Add receipt photo</span><span style="font-size:12px;color:{MUT}">JPG, PNG or PDF, up to 10 MB</span></button>'
radio = lambda t, on: f'<label style="display:flex;align-items:center;gap:10px;min-height:44px;font-size:14px"><input type="radio" name="extra" {"checked readOnly" if on else "readOnly"} style="width:20px;height:20px;margin:0">{t}</label>'
put("M07-Pay.dc.html", phone("Submit payment", topbar("Submit payment", back="M06-Bills.dc.html"), f'''
{card(h2("1. Pay Greenfield outside the app") + kv([("GCash", "0917 *** 1234 · Greenfield HOA"), ("BPI", "1234-5678-90"), ("Cash", "Admin office, Mon–Sat")]), 10)}
{h2("2. Tell us what you paid")}
{field("Amount paid", "₱1,500.00", "Owed now: ₱1,500.00")}
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">{field("Date paid", "Dec 11, 2026")}{field("Method", kind="select", opts=["GCash", "Bank transfer", "Cash"])}</div>
{h2("3. Proof: one is enough")}
{upload}
{divider_or()}
{field("Reference number", "e.g. 1029 3847 5561")}
<div style="display:flex;flex-direction:column"><span style="font-size:13px;font-weight:600">If you paid more than you owe</span>{radio("Keep it as credit", True)}{radio("Refund me", False)}</div>
''', footer=btn("Send for review", "M08-Submitted.dc.html")))

put("M08-Submitted.dc.html", phone("Payment sent", topbar("Payment sent", back="M06-Bills.dc.html"), f'''
<div style="height:16px"></div>
{big_icon(I_CHECK, "#1F6B3A", "#E3F2E7")}
<h1 style="margin:0;font-size:24px;text-align:center">Sent for review</h1>
{p("Your admin will check it against Greenfield's GCash or bank records. We'll email you when it's approved.", 15, MUT, "text-align:center")}
{card(kv([("Amount", "₱1,500.00"), ("Method", "GCash"), ("Reference", "1029 3847 5561"), ("Status", tag("Waiting for review", "wait"))]))}
{note_box("You can edit or cancel this payment until an admin reviews it.")}
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">{btn("Edit", "M07-Pay.dc.html", "secondary")}{btn("Cancel payment", None, "danger")}</div>
''', footer=btn("Back to bills", "M06-Bills.dc.html", "secondary")))

put("M09-Passes.dc.html", phone("Gate passes", topbar("Gate passes", sub="2 of 20 active passes", right=f'<a href="M10-NewPass.dc.html" style="display:flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:10px;background:{ACC};color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600">{ico(I_PLUS, 18, "#FFFFFF")}New</a>'), f'''
{seg(["Active", "History"], 0)}
{card(row_item("Juan Cruz", "Guest · 2 people · Today 2:00–8:00 PM", tag("Valid", "paid"), "M11-PassReady.dc.html") + row_item("BuildRight crew", "Construction · 4 people · Dec 12–16", tag("Needs approval", "wait")) + row_item("Lalamove rider", "Delivery · 1 person · Today", tag("Checked in", "info")), 0, 16, "padding-top:4px")}
{p("Construction passes wait for your admin's approval. Guest, delivery and service passes work right away.", 13)}
''', nav(MEMBER_NAV, "Passes")))

chip = lambda t, on: f'<button type="button" style="height:40px;padding:0 14px;border-radius:20px;font:inherit;font-size:14px;font-weight:600;{"background:#E7EDFA;color:#1F4499;border:1.5px solid " + ACC if on else "background:#FFFFFF;color:" + TXT + ";border:1px solid #BDBDB7"}">{t}</button>'
stepper = f'<div style="display:flex;align-items:center;gap:12px"><button type="button" aria-label="Fewer people" style="width:44px;height:44px;border-radius:10px;border:1px solid #BDBDB7;background:#FFFFFF;display:flex;align-items:center;justify-content:center">{ico(I_MINUS, 20, TXT)}</button><span style="font-size:18px;font-weight:700;min-width:24px;text-align:center">2</span><button type="button" aria-label="More people" style="width:44px;height:44px;border-radius:10px;border:1px solid #BDBDB7;background:#FFFFFF;display:flex;align-items:center;justify-content:center">{ico(I_PLUS, 20, TXT)}</button></div>'
put("M10-NewPass.dc.html", phone("New gate pass", topbar("New gate pass", back="M09-Passes.dc.html", sub="For Phase 2, Lot 14"), f'''
{field("Visitor's name", "As it appears on their ID")}
<div style="display:flex;flex-direction:column;gap:8px"><span style="font-size:13px;font-weight:600">Type</span><div style="display:flex;flex-wrap:wrap;gap:8px">{chip("Guest", True)}{chip("Delivery", False)}{chip("Service", False)}{chip("Construction", False)}</div><span style="font-size:12px;color:{MUT}">Construction passes wait for admin approval.</span></div>
{field("Note (optional)", "e.g. Birthday visit")}
<div style="display:flex;justify-content:space-between;align-items:center"><span style="display:flex;flex-direction:column"><span style="font-size:13px;font-weight:600">Number of people</span><span style="font-size:12px;color:{MUT}">Guards check an ID for each one</span></span>{stepper}</div>
{field("Plate number (optional)", "ABC 1234")}
<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:13px;font-weight:600">Visit</span>{seg(["One visit", "Multi-day (up to 7)"], 0)}</div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">{field("Starts", "Today, 2:00 PM")}{field("Ends", "Today, 8:00 PM")}</div>
''', footer=btn("Create pass", "M11-PassReady.dc.html")))

put("M11-PassReady.dc.html", phone("Pass ready", topbar("Pass for Juan Cruz", back="M09-Passes.dc.html", sub="Guest · Phase 2, Lot 14"), f'''
{card(f"""<div style="align-self:center;padding:8px;background:#FFFFFF">{qr(176)}</div>
<div style="text-align:center;display:flex;flex-direction:column;gap:2px"><span style="font-size:12px;color:{MUT}">Backup code</span><span style="font-size:22px;font-weight:700;letter-spacing:.12em">K7Q2-M9XD</span></div>
{kv([("Valid", "Today 2:00–8:00 PM"), ("People", "2"), ("Status", tag("Valid", "paid"))])}""", 12)}
{card(h2("Visit") + row_item("Created", "Dec 11, 1:40 PM", ico(I_CHECK, 20, "#1F6B3A")) + row_item("Checked in", "Not yet") + row_item("Checked out", "Not yet"), 0)}
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">{btn("Change pass", "M10-NewPass.dc.html", "secondary")}{btn("Cancel pass", None, "danger")}</div>
{p("Before check-in you can change the times, people and note. After check-in you can only add people.", 12)}
''', footer=btn("Share link", None, "primary", I_SHARE) + p("Send it by Messenger, Viber or SMS. The link shows the QR and a map to your lot.", 12, MUT, "text-align:center") + f'<a href="V01-VisitorPass.dc.html" style="align-self:center;font-size:14px">Preview what the visitor sees</a>'))

# =============== VISITOR & SECURITY ===============
put("V01-VisitorPass.dc.html", phone("Visitor gate pass", topbar("Gate pass", sub="Greenfield Village · no sign-in needed"), f'''
<h1 style="margin:0;font-size:22px">Hi Juan, show this at the gate</h1>
{card(f"""<div style="display:flex;gap:16px;align-items:center"><div style="flex-shrink:0">{qr(120)}</div>
<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:{MUT}">Backup code</span><span style="font-size:18px;font-weight:700;letter-spacing:.1em">K7Q2-M9XD</span><span style="font-size:13px;color:{MUT}">Today 2:00–8:00 PM<br>2 people</span></div></div>""")}
{warn_box("Bring a valid ID for every person. The guard checks each one.")}
{card(f"""{h2("How to get there")}{p("Use the <b style='color:#1E1E1C'>North Gate</b> on Mabini Ave, then follow Acacia St to Lot 14.", 14)}
<div style="margin:0 -16px -16px;border-top:1px solid {LINE};border-radius:0 0 12px 12px;overflow:hidden">{map_svg(240, highlight=14, route=ROUTE14, dim=True, places=True, label="Route from the North Gate to Lot 14")}</div>""")}
{p("This page stops working when the pass ends or is cancelled.", 12, MUT, "text-align:center")}
'''))
guard_top = lambda t, sub: topbar(t, sub=sub, dark=True)
put("S01-Scan.dc.html", phone("Scan a pass", guard_top("North Gate", "On duty · Pedro"), f'''
<a href="S02-Valid.dc.html" aria-label="Camera viewfinder. Prototype: tap to simulate a scan" style="position:relative;display:flex;align-items:center;justify-content:center;height:300px;margin:-16px -16px 0;background:#2A2A28;text-decoration:none">
<div style="width:200px;height:200px;border:3px solid #FFFFFF;border-radius:16px;opacity:.9"></div>
<span style="position:absolute;bottom:16px;left:0;right:0;text-align:center;color:#FFFFFF;font-size:14px;font-weight:500">Point at the visitor's QR code</span></a>
{btn("Type backup code", None, "secondary")}
<div id="today" style="display:flex;flex-direction:column;gap:8px">{h2("Today at North Gate · 18 in, 11 out")}
{card(row_item("Juan Cruz + 1", "Guest · Lot 14 · in 2:14 PM", btn("Check out", None, "secondary", h=40).replace("width:100%", "width:auto")) + row_item("Lalamove rider", "Delivery · Lot 9 · in 1:05 PM, out 1:20 PM", tag("Out", "gray")) + row_item("Rico Santos", "Service · Lot 22 · refused 11:40 AM", tag("Refused", "over")), 0, 16, "padding-top:4px")}</div>
<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">{proto("wrong gate", "S03-WrongGate.dc.html")}{proto("no connection", "S05-Offline.dc.html")}</div>
''', nav(GUARD_NAV, "Scan")))

def idrow(n):
    inp = f"height:44px;border:1px solid #BDBDB7;border-radius:8px;padding:0 12px;font:inherit;font-size:15px;color:{TXT};background:#FFFFFF;width:100%"
    opts = '<option value="">Choose ID type</option>' + "".join(f'<option value="{o}">{o}</option>' for o in ["Driver's license", "National ID", "Passport", "Company ID", "Other"])
    return f'''<div style="display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid {LINE};border-radius:10px;background:#FFFFFF">
<span style="font-size:14px;font-weight:700">Person {n}</span>
<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600">ID type<select value="{{{{ t{n} }}}}" onChange="{{{{ setT{n} }}}}" style="{inp}">{opts}</select></label>
<label style="display:flex;align-items:center;gap:10px;min-height:44px;font-size:14px"><input type="checkbox" checked="{{{{ m{n} }}}}" onChange="{{{{ toggleM{n} }}}}" style="width:22px;height:22px;margin:0">Name on ID matches the pass</label></div>'''
S02_LOGIC = """class Component extends DCLogic {
constructor(props) { super(props); this.state = { t1: '', t2: '', m1: false, m2: false }; }
renderVals() {
const s = this.state;
const done = [1, 2].filter((i) => s['t' + i] && s['m' + i]).length;
return {
t1: s.t1, t2: s.t2, m1: s.m1, m2: s.m2,
setT1: (e) => this.setState({ t1: e.target.value }),
setT2: (e) => this.setState({ t2: e.target.value }),
toggleM1: () => this.setState({ m1: !s.m1 }),
toggleM2: () => this.setState({ m2: !s.m2 }),
doneLabel: done + ' of 2 done',
ready: done === 2,
notReady: done !== 2
};
}
}"""
s02_footer = f'''<sc-if value="{{{{ ready }}}}" hint-placeholder-val="{{{{ false }}}}">{btn("Check in 2 people", "S04-CheckedIn.dc.html", "primary", I_CHECK)}</sc-if>
<sc-if value="{{{{ notReady }}}}" hint-placeholder-val="{{{{ true }}}}"><button type="button" disabled="{{{{ true }}}}" style="display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;border-radius:10px;border:1px solid #D4D4CF;background:#ECECE9;color:#6B6B66;font:inherit;font-size:15px;font-weight:600">Check in · tick every ID first</button></sc-if>
{btn("Refuse entry", None, "danger")}'''
put("S02-Valid.dc.html", phone("Pass is valid", guard_top("North Gate", "On duty · Pedro"), f'''
{result_banner("ok", "Valid at this gate", "Until today 8:00 PM")}
{card(kv([("Visitor", "Juan Cruz"), ("Purpose", "Guest · Birthday visit"), ("People", "2"), ("Plate", "ABC 1234"), ("Going to", "Greenfield · Phase 2, Lot 14")]))}
<div style="display:flex;justify-content:space-between;align-items:center">{h2("ID check")}<sc-if value="{{{{ ready }}}}" hint-placeholder-val="{{{{ false }}}}">{tag("All IDs checked", "paid")}</sc-if><sc-if value="{{{{ notReady }}}}" hint-placeholder-val="{{{{ true }}}}"><span style="display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;background:#FBF1D6;color:#7A5A00;font-size:12px;font-weight:600">{{{{ doneLabel }}}}</span></sc-if></div>
{idrow(1)}{idrow(2)}
{p("Pick the ID type and tick the name match for each person. We save the ID type only, never the number or a photo.", 13)}
<a href="S04-CheckedIn.dc.html" style="font-size:14px;font-weight:600">Show Lot 14 on the map</a>
''', footer=s02_footer, logic=S02_LOGIC))

put("S03-WrongGate.dc.html", phone("Wrong gate", guard_top("North Gate", "On duty · Pedro"), f'''
{result_banner("bad", "Wrong gate", "Send them to the South Gate")}
{card(kv([("Visitor", "Maria Lopez"), ("Purpose", "Delivery"), ("Going to", "Westwood · Phase 6, Lot 3"), ("Use", "South Gate, Dao Rd")]))}
{p("This gate only covers Phase 4 and Phase 5. The visitor's link already shows the South Gate route.", 14)}
''', footer=btn("Scan next", "S01-Scan.dc.html")))

put("S04-CheckedIn.dc.html", phone("Checked in", guard_top("North Gate", "On duty · Pedro"), f'''
{result_banner("ok", "Checked in 2:14 PM", "Juan Cruz + 1 · 2 IDs checked")}
{card(f"""{h2("Route to Phase 2, Lot 14")}<div style="margin:0 -16px -16px;border-top:1px solid {LINE};overflow:hidden;border-radius:0 0 12px 12px">{map_svg(300, highlight=14, route=ROUTE14, label="Route from the North Gate to Lot 14")}</div>""")}
{p("The resident has been notified. Check the visitor out when they leave.", 14)}
''', footer=btn("Scan next", "S01-Scan.dc.html")))

put("S05-Offline.dc.html", phone("No connection", guard_top("North Gate", "On duty · Pedro"), f'''
<div style="height:16px"></div>
{big_icon(I_WIFI, "#7A2E0E", "#FBE9E0")}
<h1 style="margin:0;font-size:24px;text-align:center">No connection</h1>
{p("Passes can't be checked right now. Call the resident to confirm the visitor, then write the visit in the paper logbook.", 15, MUT, "text-align:center")}
{note_box("Your HOA admin will enter logbook visits into hoa-hub later.")}
''', footer=btn("Open gate contact list", None, "primary", I_PHONE) + btn("Try again", "S01-Scan.dc.html", "secondary")))

# =============== ADMIN (web pages) ===============
ADMIN_NAV = [("Dashboard", "A01-Dashboard.dc.html", I_HOME, ""), ("Join requests", "A02-JoinRequests.dc.html", I_LIST, "3"), ("Payments", "A03-Payments.dc.html", I_BILL, "5"), ("Gate passes", "A04-GatePasses.dc.html", I_PASS, "1"), ("Map", "A05-MapDues.dc.html", I_MAP, "")]

ADMIN_FOOT = f'''<div class="wf-foot" style="margin-top:auto;display:flex;flex-direction:column;gap:2px;font-size:14px"><a href="A07-LotsMembers.dc.html" style="min-height:36px;display:flex;align-items:center;padding:0 12px;color:{MUT};text-decoration:none">Lots and members</a><a href="A08-GuardsGates.dc.html" style="min-height:36px;display:flex;align-items:center;padding:0 12px;color:{MUT};text-decoration:none">Guards and gates</a><a href="A09-Settings.dc.html" style="min-height:36px;display:flex;align-items:center;padding:0 12px;color:{MUT};text-decoration:none">Settings and audit trail</a></div>'''
def admin(title, active, heading, sub, body, actions="", navlist=None, org="Greenfield Village", who="HOA Admin · Ana", foot=None, banner=""):
    items = ""
    for label, href, icon, badge in (navlist or ADMIN_NAV):
        on = label == active
        if "side_item" in KIT:
            items += KIT["side_item"](label, href, icon, badge, on); continue
        b = f'<span style="margin-left:auto;min-width:22px;height:22px;padding:0 7px;border-radius:11px;background:{ACC if on else "#E8E8E4"};color:{"#FFFFFF" if on else TXT};font-size:12px;font-weight:700;display:inline-flex;align-items:center;justify-content:center">{badge}</span>' if badge else ""
        items += f'<a href="{href}" style="display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600;{"background:#E7EDFA;color:#1F4499" if on else "color:" + TXT}">{ico(icon, 20)}{label}{b}</a>'
    orgblock = KIT["side_org"](org, who) if "side_org" in KIT else f'''<div style="display:flex;align-items:center;gap:10px"><div style="width:36px;height:36px;border-radius:8px;background:#E8E8E4;border:1px dashed #9A9A94"></div><span style="display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">{org}</span><span style="font-size:12px;color:{MUT}">{who}</span></span></div>'''
    sidestyle = KIT.get("side_style", f"background:#FFFFFF;border-right:1px solid {LINE}")
    headblock = KIT["heading"](heading, sub) if "heading" in KIT else f'<div style="display:flex;flex-direction:column;gap:4px"><h1 style="margin:0;font-size:26px">{heading}</h1><span style="font-size:14px;color:{MUT}">{sub}</span></div>'
    side = f'''<aside class="wf-side" style="flex:1 1 220px;display:flex;flex-direction:column;gap:16px;padding:20px 16px;{sidestyle}">
{orgblock}
<nav aria-label="Admin" style="display:flex;flex-direction:column;gap:2px">{items}</nav>
{foot if foot is not None else ADMIN_FOOT}
</aside>'''
    main = f'''<main class="wf-main" style="flex:999 1 560px;min-width:0;padding:28px 32px;display:flex;flex-direction:column;gap:20px">
<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between">{headblock}<div style="display:flex;gap:8px;flex-wrap:wrap">{actions}</div></div>
{body}
</main>'''
    root = f'<div style="width:100%;min-height:800px;display:flex;flex-direction:column;background:{BG}">{banner}<div style="flex:1;display:flex;flex-wrap:wrap">{side}{main}</div></div>'
    return doc(title, root, 1280, 800)

def sbtn(text, href=None, kind="primary", icon=None):
    return btn(text, href, kind, icon, 40).replace("width:100%", "width:auto;white-space:nowrap").replace("padding:0 16px;", "padding:0 16px;white-space:nowrap;").replace("font-size:15px", "font-size:14px")

def stat(n, label, href, kind):
    if "stat" in KIT: return KIT["stat"](n, label, href, kind)
    fg, bg = TAGS[kind]
    return f'<a href="{href}" style="display:flex;flex-direction:column;gap:6px;padding:18px;border-radius:12px;background:#FFFFFF;border:1px solid {LINE};text-decoration:none;color:{TXT}"><span style="font-size:30px;font-weight:700">{n}</span><span style="font-size:14px;color:{MUT}">{label}</span><span style="align-self:flex-start">{tag("Review", kind)}</span></a>'

def table(headers, rows):
    if "table" in KIT: return KIT["table"](headers, rows)
    th = "".join(f'<th style="text-align:left;padding:10px 12px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:{MUT};border-bottom:1px solid {LINE};white-space:nowrap">{h}</th>' for h in headers)
    trs = ""
    for r in rows:
        trs += "<tr>" + "".join(f'<td style="padding:12px;font-size:14px;border-bottom:1px solid #ECECE9;vertical-align:middle">{c}</td>' for c in r) + "</tr>"
    return f'<div style="overflow-x:auto;background:#FFFFFF;border:1px solid {LINE};border-radius:12px"><table style="width:100%;border-collapse:collapse;min-width:600px"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>'

put("A01-Dashboard.dc.html", admin("Admin dashboard", "Dashboard", "Good afternoon, Ana", "Here's what needs you today", f'''
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
{stat(3, "Join requests waiting", "A02-JoinRequests.dc.html", "wait")}
{stat(5, "Payments to review", "A03-Payments.dc.html", "due")}
{stat(1, "Construction pass to approve", "A04-GatePasses.dc.html", "info")}
{stat(4, "Lots overdue", "A05-MapDues.dc.html", "over")}
</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px">
{card(h2("Oldest first") + row_item("Ben Santos wants to join", "Phase 3, Lot 31 · tenant · 3 days ago, reminder sent", tag("Join", "wait"), "A02-JoinRequests.dc.html") + row_item("₱3,000.00 from Lot 22", "GCash · submitted yesterday", tag("Payment", "due"), "A03-Payments.dc.html") + row_item("Lot 9 asks for ₱200.00 credit back", "Refund request · today", tag("Refund", "due"), "A11-LotBills.dc.html") + row_item("BuildRight crew for Lot 14", "Construction · Dec 12–16 · 4 people", tag("Pass", "info"), "A04-GatePasses.dc.html"), 4)}
{card(h2("Gate log · latest") + row_item("Juan Cruz + 1 checked in", "North Gate · Lot 14 · 2:14 PM", tag("Inside", "info"), "A04-GatePasses.dc.html") + row_item("Rico Santos refused", "North Gate · Lot 22 · name doesn't match · 11:40 AM", tag("Refused", "over"), "A04-GatePasses.dc.html"), 4)}
</div>
''', sbtn("Invite guard or admin", None, "secondary")))

put("A02-JoinRequests.dc.html", admin("Join requests", "Join requests", "Join requests", "Check each person against your owner list before approving. They see nothing until you do.", f'''
{table(["Name", "Lot", "Owner or tenant", "Requested", "Check", ""], [
 ["<b>Ana Reyes</b><br><span style='color:#5F5F5A;font-size:13px'>ana@example.com</span>", "Phase 2, Lot 14", "Owner", "Today", tag("Lot already has 2 members", "due"), f'<div style="display:flex;gap:8px;justify-content:flex-end">{sbtn("Approve")}{sbtn("Reject", None, "danger")}</div>'],
 ["<b>Ben Santos</b><br><span style='color:#5F5F5A;font-size:13px'>ben@example.com</span>", "Phase 3, Lot 31", "Tenant", "3 days ago", tag("Reminder sent", "gray"), f'<div style="display:flex;gap:8px;justify-content:flex-end">{sbtn("Approve")}{sbtn("Reject", None, "danger")}</div>'],
 ["<b>Carla Uy</b><br><span style='color:#5F5F5A;font-size:13px'>carla@example.com</span>", "Phase 1, Lot 4", "Owner", "5 days ago", "", f'<div style="display:flex;gap:8px;justify-content:flex-end">{sbtn("Approve")}{sbtn("Reject", None, "danger")}</div>'],
])}
{note_box("Requests expire after 30 days. If two admins act at once, the first decision counts.")}
<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span style="font-size:14px;color:{MUT}">Join link:</span><code style="font-size:14px;padding:6px 10px;background:#FFFFFF;border:1px solid {LINE};border-radius:6px">hoahub.app/join/greenfield</code>{sbtn("Copy link", None, "secondary")}{sbtn("Replace link", None, "secondary")}</div>
''', sbtn("Invite guard or admin", None, "secondary")))

queue = "".join(
    f'<a href="A03-Payments.dc.html" style="display:flex;justify-content:space-between;gap:8px;padding:12px;border-radius:8px;text-decoration:none;color:{TXT};{"background:#E7EDFA;border:1px solid " + ACC if i == 0 else "border:1px solid transparent"}"><span style="display:flex;flex-direction:column;gap:2px"><b style="font-size:14px">{lot}</b><span style="font-size:13px;color:{MUT}">{sub}</span></span><b style="font-size:14px">{amt}</b></a>'
    for i, (lot, sub, amt) in enumerate([("Lot 22", "GCash · yesterday", "₱3,000.00"), ("Lot 14", "GCash · today", "₱1,500.00"), ("Lot 9", "Bank · today", "₱1,500.00"), ("Lot 3", "Cash · today", "₱1,000.00"), ("Lot 27", "GCash · today", "₱1,500.00")]))
put("A03-Payments.dc.html", admin("Review payments", "Payments", "Payments to review", "Check each one against your own GCash or bank records before you approve.", f'''
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
<div style="flex:1 1 260px;display:flex;flex-direction:column;gap:4px;padding:8px;background:#FFFFFF;border:1px solid {LINE};border-radius:12px">{queue}</div>
<div style="flex:3 1 480px;min-width:0;display:flex;flex-direction:column;gap:16px">
{warn_box("This receipt looks like one used on Oct 3 for Lot 22. Check before approving.")}
<div style="display:flex;flex-wrap:wrap;gap:16px">
<div style="flex:1 1 220px;height:300px;align-self:flex-start;border-radius:12px;background:#E8E8E4;border:1px dashed #9A9A94;display:flex;align-items:center;justify-content:center;color:{MUT};font-size:14px">Receipt photo</div>
<div style="flex:1 1 280px;display:flex;flex-direction:column;gap:14px">
{card(kv([("Lot", "Phase 3, Lot 22"), ("Submitted by", "Maria Lim (owner)"), ("Amount typed", "₱3,000.00"), ("Method", "GCash"), ("Date paid", "Dec 10, 2026"), ("Reference", "—")]))}
{field("Amount received", "₱3,000.00", "Goes to the oldest unpaid bill first.")}
{field("Reference number", "Type it from the photo", "Required before approving. The photo is deleted after approval.")}
</div></div>
<div style="display:flex;gap:8px;flex-wrap:wrap">{sbtn("Approve", None, "primary", I_CHECK)}{sbtn("Reject with reason", None, "danger")}</div>
</div></div>
''', sbtn("Add charge", None, "secondary") + sbtn("Download CSV", None, "secondary")))

put("A04-GatePasses.dc.html", admin("Gate passes and log", "Gate passes", "Gate passes", "Approve construction passes and see every visit to your lots", f'''
{card(f"""<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between"><span style="display:flex;flex-direction:column;gap:4px"><span style="display:flex;gap:8px;align-items:center"><b style="font-size:16px">BuildRight crew</b>{tag("Construction", "info")}</span><span style="font-size:14px;color:{MUT}">Lot 14 · Ana Reyes · Dec 12–16, one entry a day · 4 people · plate NBC 4521 · Kitchen renovation</span></span><span style="display:flex;gap:8px">{sbtn("Approve")}{sbtn("Reject", None, "danger")}</span></div>""")}
<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">{h2("Gate log · today")}{sbtn("Add logbook visit", None, "secondary")}</div>
{table(["Visitor", "Type", "Lot", "Gate", "In", "Out", "Guard", "Status"], [
 ["Juan Cruz + 1", "Guest", "14", "North", "2:14 PM", "—", "Pedro", tag("Inside", "info")],
 ["Lalamove rider", "Delivery", "9", "North", "1:05 PM", "1:20 PM", "Pedro", tag("Out", "gray")],
 ["Rico Santos", "Service", "22", "North", "—", "—", "Pedro", tag("Refused: name doesn't match", "over")],
 ["Lito Garcia", "Guest", "3", "North", "9:30 AM", "11:00 AM", "Logbook", tag("From logbook", "wait")],
])}
''', sbtn("Pass settings", None, "secondary")))

legend_item = lambda sw, t: f'<span style="display:flex;align-items:center;gap:8px;font-size:13px"><span style="width:18px;height:14px;border-radius:3px;border:1px solid #9A9A94;{sw}"></span>{t}</span>'
legend = (legend_item("background:#CFE8D6", "Paid up") + legend_item("background:#F6E7B8", "Due") + legend_item("background:radial-gradient(circle,#9A4F1F 1.1px,#F2B98F 1.3px) 0 0/6px 6px", "Partly paid") + legend_item("background:repeating-linear-gradient(45deg,#D9704F 0 3px,#8E3A1F 3px 5px)", "Overdue") + legend_item("background:#DADAD6", "No bills"))
put("A05-MapDues.dc.html", admin("Map dues view", "Map", "Map", "Dues view · colors refresh when you open or reload the map", f'''
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
<div style="flex:3 1 520px;min-width:0;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="width:260px">{seg(["Map", "Dues view"], 1)}</div><div style="display:flex;gap:14px;flex-wrap:wrap">{legend}</div></div>
<div style="background:#FFFFFF;border:1px solid {LINE};border-radius:12px;overflow:hidden">{map_svg(500, dues=True, highlight=22, label="Dues view: lots colored by payment status. Lot 22 is selected.")}</div>
</div>
<div style="flex:1 1 260px;display:flex;flex-direction:column;gap:12px">
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">Lot 22</b>{tag("Overdue", "over")}</div>{p("Phase 3 · Narra St")}{kv([("Balance", "₱3,000.00"), ("Oldest unpaid", "November dues")])}{h2("Members")}{row_item("Maria Lim", "Owner · approved Jun 2")}{row_item("Leo Lim", "Owner · approved Jun 2")}<a href="A11-LotBills.dc.html" style="font-size:14px;font-weight:600">Open Lot 22's bills</a>""")}
</div></div>
''', sbtn("Edit map", "A06-MapEditor.dc.html", "secondary")))

tool = lambda t, on=False: f'<button type="button" style="display:flex;align-items:center;min-height:40px;padding:0 12px;border-radius:8px;font:inherit;font-size:14px;font-weight:600;text-align:left;{"background:#E7EDFA;color:#1F4499;border:1.5px solid " + ACC if on else "background:#FFFFFF;color:" + TXT + ";border:1px solid " + LINE}">{t}</button>'
put("A06-MapEditor.dc.html", admin("Map editor", "Map", "Edit map", "Draft · members still see the version published Dec 9", f'''
{note_box("You're editing. Other admins can only view until you publish or leave (the lock ends after 15 minutes idle).")}
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
<div style="flex:0 1 180px;display:flex;flex-direction:column;gap:6px">{h2("Tools")}{tool("Select")}{tool("Trace lot", True)}{tool("Drop pin")}{tool("Add place")}{tool("Draw road")}{tool("Plan image")}
</div>
<div style="flex:3 1 420px;min-width:0;background:#FFFFFF;border:1px solid {LINE};border-radius:12px;overflow:hidden">{map_svg(480, plan=True, untraced=(5, 6, 7, 8, 26, 27), overlap=9, label="Map draft over the plan image. Six lots not traced yet, Lot 9 overlaps Lot 10.")}</div>
<div style="flex:1 1 220px;display:flex;flex-direction:column;gap:12px">
{warn_box("Lot 9 overlaps Lot 10. Fix it before publishing.")}
{card(h2("Not on map (6)") + p("Lots 5, 6, 7, 8, 26, 27") , 6)}
{card(h2("Versions") + row_item("v4 · published Dec 9", "by Ana", sbtn("Restore", None, "secondary")) + row_item("v3 · published Nov 2", "by hoa-hub support", sbtn("Restore", None, "secondary")), 4)}
</div></div>
''', sbtn("Publish", None, "primary")))


# =============== HOA ADMIN ON PHONE (PWA) ===============
I_MORE = '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
AP_NAV = [("Home", "AP1-Dashboard.dc.html", I_HOME), ("Requests", "AP2-JoinRequests.dc.html", I_LIST), ("Payments", "AP3-Payment.dc.html", I_BILL), ("Gate", "AP4-Gate.dc.html", I_PASS), ("More", "AP5-More.dc.html", I_MORE)]
ap_top = lambda t, sub="Greenfield Village · HOA Admin", back=None: topbar(t, sub=sub, back=back)
def apbtns(a, b):
    return f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">{a}{b}</div>'
put("AP1-Dashboard.dc.html", phone("Admin home on phone", ap_top("Good afternoon, Ana"), f'''
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
{stat(3, "Join requests", "AP2-JoinRequests.dc.html", "wait")}{stat(5, "Payments to review", "AP3-Payment.dc.html", "due")}
{stat(1, "Construction pass", "AP4-Gate.dc.html", "info")}{stat(4, "Lots overdue", "AP5-More.dc.html", "over")}
</div>
{card(h2("Gate log · latest") + row_item("Juan Cruz + 1 checked in", "North Gate · Lot 14 · 2:14 PM", tag("Inside", "info"), "AP4-Gate.dc.html") + row_item("Rico Santos refused", "North Gate · Lot 22 · 11:40 AM", tag("Refused", "over"), "AP4-Gate.dc.html"), 4)}
''', nav(AP_NAV, "Home")))

def req_card(name, lot, kind, when, warn=""):
    w = f'<div style="align-self:flex-start">{tag(warn, "due")}</div>' if warn else ""
    return card(f'''<div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:16px">{name}</b><span style="font-size:13px;color:{MUT}">{when}</span></div>
<span style="font-size:14px;color:{MUT}">{lot} · {kind}</span>{w}{apbtns(btn("Approve", None, "primary", h=44), btn("Reject", None, "danger", h=44))}''', 10)
put("AP2-JoinRequests.dc.html", phone("Join requests on phone", ap_top("Join requests", "3 waiting · check against your owner list"), f'''
{req_card("Ana Reyes", "Phase 2, Lot 14", "Owner", "Today", "Lot already has 2 members")}
{req_card("Ben Santos", "Phase 3, Lot 31", "Tenant", "3 days ago", "Reminder sent")}
{req_card("Carla Uy", "Phase 1, Lot 4", "Owner", "5 days ago")}
''', nav(AP_NAV, "Requests")))

put("AP3-Payment.dc.html", phone("Review a payment on phone", ap_top("Lot 22 · ₱3,000.00", "Payment 1 of 5 · GCash", back="AP1-Dashboard.dc.html"), f'''
{warn_box("This receipt looks like one used on Oct 3 for Lot 22. Check before approving.")}
<div style="height:220px;border-radius:12px;background:#E8E8E4;border:1px dashed #9A9A94;display:flex;align-items:center;justify-content:center;color:{MUT};font-size:14px">Receipt photo (tap to zoom)</div>
{card(kv([("Submitted by", "Maria Lim (owner)"), ("Amount typed", "₱3,000.00"), ("Date paid", "Dec 10, 2026")]))}
{field("Amount received", "₱3,000.00", "Check your GCash or bank records first.")}
{field("Reference number", "Type it from the photo", "Required before approving.")}
''', nav(AP_NAV, "Payments"), footer=apbtns(btn("Approve", None, "primary", I_CHECK), btn("Reject", None, "danger"))))

put("AP4-Gate.dc.html", phone("Gate passes on phone", ap_top("Gate passes"), f'''
{seg(["Approvals (1)", "Gate log"], 0)}
{card(f"""<div style="display:flex;gap:8px;align-items:center"><b style="font-size:16px">BuildRight crew</b>{tag("Construction", "info")}</div>{p("Lot 14 · Ana Reyes · Dec 12–16, one entry a day · 4 people · plate NBC 4521 · Kitchen renovation", 14)}{apbtns(btn("Approve", None, "primary", h=44), btn("Reject", None, "danger", h=44))}""", 10)}
{h2("Gate log · today")}
{card(row_item("Juan Cruz + 1", "Guest · Lot 14 · North · in 2:14 PM", tag("Inside", "info")) + row_item("Rico Santos", "Service · Lot 22 · name doesn't match", tag("Refused", "over")) + row_item("Lito Garcia", "Guest · Lot 3 · 9:30–11:00 AM", tag("From logbook", "wait")), 0, 16, "padding-top:4px")}
{btn("Add logbook visit", None, "secondary")}
''', nav(AP_NAV, "Gate")))

def menu_links(items):
    out = ""
    for t, sub, href in items:
        s2 = f'<span style="font-size:13px;color:{MUT}">{sub}</span>' if sub else ""
        out += f'<a href="{href}" style="display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 0;border-top:1px solid #ECECE9;text-decoration:none;color:{TXT}"><span style="display:flex;flex-direction:column;gap:2px;flex:1"><span style="font-size:15px;font-weight:600">{t}</span>{s2}</span>{ico(I_CHEV, 20, MUT)}</a>'
    return out
put("AP5-More.dc.html", phone("More admin pages on phone", ap_top("More"), f'''
{card(h2("Greenfield Village") + menu_links([("Map and dues view", "Lot colors by payment status", "A05-MapDues.dc.html"), ("Lots and members", "Lot list, owners and tenants, pass limits", "A07-LotsMembers.dc.html"), ("Guards and gates", "Invite guards and admins, gate areas", "A08-GuardsGates.dc.html"), ("Settings and audit trail", "Dues, payment details, pass approvals", "A09-Settings.dc.html")]), 0, 16, "padding-top:12px")}
{btn("Sign out", None, "danger")}
''', nav(AP_NAV, "More")))

# =============== PRODUCT OWNER (web) ===============
I_BUILD = '<path d="M4 21V5l8-3 8 3v16"/><path d="M9 21v-5h6v5M8 9h2M14 9h2M8 13h2M14 13h2"/>'
I_TREE = '<path d="M12 3v6M6 15v-3h12v3"/><rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="15" width="6" height="5" rx="1"/><rect x="15" y="15" width="6" height="5" rx="1"/>'
PO_NAV = [("HOAs", "P01-HOAs.dc.html", I_BUILD, "3"), ("Estates and areas", "P04-Estates.dc.html", I_TREE, "")]
PO_FOOT = f'<div class="wf-foot" style="margin-top:auto;font-size:12px;color:{MUT};line-height:1.45;padding:0 12px">Product Owner accounts are created by the hoa-hub team. There is no sign-up page.</div>'
lambda_h920 = lambda html: html.replace('"height":800}', '"height":920}').replace("min-height:800px", "min-height:920px")
def po(title, active, heading, sub, body, actions="", banner=""):
    return admin(title, active, heading, sub, body, actions, navlist=PO_NAV, org="hoa-hub", who="Product Owner · Sam", foot=PO_FOOT, banner=banner)
SUPPORT_BANNER = f'<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:10px 24px;background:#5A3E9A;color:#FFFFFF;font-size:14px"><span><b>Support view · Greenfield Village.</b> Read-only. Everything you open is recorded in Greenfield’s audit trail.</span><a href="P03-HOA.dc.html" style="color:#FFFFFF;font-weight:600">Exit support view</a></div>'
MAP_BANNER = f'<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:10px 24px;background:#5A3E9A;color:#FFFFFF;font-size:14px"><span><b>Editing Greenfield Village’s map as hoa-hub support.</b> Greenfield’s admins will see “edited by hoa-hub support”.</span><a href="P03-HOA.dc.html" style="color:#FFFFFF;font-weight:600">Exit</a></div>'

put("P01-HOAs.dc.html", po("HOAs", "HOAs", "HOAs", "Every HOA on hoa-hub", f'''
{table(["HOA", "Areas it owns", "HOA Admins", "Time zone", ""], [
 ["<b>Greenfield Village</b>", "Greenfield Village (no estate)", "Ana Reyes", "Asia/Manila", '<a href="P03-HOA.dc.html" style="font-weight:600">Open</a>'],
 ["<b>Westwood HOA</b>", "Greenwoods Estate › Westwood", "Liza Tan", "Asia/Manila", '<a href="P03-HOA.dc.html" style="font-weight:600">Open</a>'],
 ["<b>WC-3A</b>", "Greenwoods Estate › WC Village 3 › Phase 3A", tag("Invite pending", "wait"), "Asia/Manila", '<a href="P03-HOA.dc.html" style="font-weight:600">Open</a>'],
])}
''', sbtn("Create HOA", "P02-CreateHOA.dc.html", "primary", I_PLUS)))

put("P02-CreateHOA.dc.html", lambda_h920(po("Create HOA", "HOAs", "Create an HOA", "Then invite its first HOA Admin", f'''
<div style="max-width:560px;display:flex;flex-direction:column;gap:16px">
{card(h2("HOA") + field("HOA name", "e.g. Greenfield Village") + field("Join link", "hoahub.app/join/greenfield", "Residents use this link to request to join. The HOA Admin can replace it later.") + field("Time zone", kind="select", opts=["Asia/Manila", "Asia/Singapore"], hint="Bills on the 1st and overdue dates follow this time zone.") + field("Areas it owns", kind="select", opts=["Choose a village or phase", "Greenfield Village (no estate)", "Greenwoods Estate › Westwood"], hint="Set up estates, villages and phases in Estates and areas."), 14)}
{card(h2("First HOA Admin") + field("Full name", "e.g. Ana Reyes") + field("Email", "admin@example.com", "We email them an invite. The link lasts 7 days."), 14)}
<div style="display:flex;gap:8px;flex-wrap:wrap">{sbtn("Create HOA and send invite", "P03-HOA.dc.html")}{sbtn("Cancel", "P01-HOAs.dc.html", "secondary")}</div>
</div>
''')))

put("P03-HOA.dc.html", po("HOA details", "HOAs", "Greenfield Village", "Created Jun 1, 2026 · Asia/Manila · hoahub.app/join/greenfield", f'''
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px">
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center">{h2("HOA Admins")}{sbtn("Appoint admin", None, "secondary")}</div>""" + row_item("Ana Reyes", "ana@example.com · active", tag("Only admin", "due")) + p("The last HOA Admin can't be removed. Appoint another admin first.", 13), 6)}
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center">{h2("Areas it owns")}<a href="P04-Estates.dc.html" style="font-size:14px;font-weight:600">Edit in Estates and areas</a></div>""" + row_item("Greenfield Village", "Village · no estate") + row_item("Phase 1, Phase 2, Phase 3", "Phases inside the village"), 6)}
{card(h2("Support") + p("Read-only access to members, payments and gate data. Every view is recorded in this HOA’s audit trail.", 14) + f'<div style="display:flex;gap:8px;flex-wrap:wrap">{sbtn("Open support view", "P05-Support.dc.html", "secondary")}{sbtn("Edit map as support", "P06-MapSupport.dc.html", "secondary")}</div>', 10)}
{card(h2("Audit trail · Product Owner actions") + row_item("Sam opened Lot 22 payments", "Support view · Dec 10, 3:02 PM") + row_item("Sam published map v3", "Edited by hoa-hub support · Nov 2") + row_item("Sam invited Ana Reyes", "First HOA Admin · Jun 1"), 4)}
</div>
'''))

put("P04-Estates.dc.html", po("Estates and areas", "Estates and areas", "Estates and areas", "Estate › Village › Phase. Each village or phase belongs to at most one HOA.", f'''
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
<div style="flex:3 1 640px;min-width:0;display:flex;flex-direction:column;gap:12px">
{warn_box("Phase 3A is already owned by WC-3A. Unlink it there first.")}
{table(["Area", "Type", "Owned by HOA", ""], [
 ["<b>Greenwoods Estate</b>", "Estate", "—", sbtn("Add village", None, "secondary")],
 ["<span style='padding-left:20px'>Westwood</span>", "Village", "Westwood HOA", sbtn("Add phase", None, "secondary")],
 ["<span style='padding-left:40px'>Phase 4, 5, 6, 7</span>", "Phases", "Westwood HOA", ""],
 ["<span style='padding-left:20px'>WC Village 3</span>", "Village", "—", sbtn("Add phase", None, "secondary")],
 ["<span style='padding-left:40px'>Phase 3A</span>", "Phase", "WC-3A", sbtn("Change HOA", None, "secondary")],
 ["<span style='padding-left:40px'>Phase 3B</span>", "Phase", tag("Not linked", "gray"), sbtn("Link HOA", None, "primary")],
 ["<b>Greenfield Village</b>", "Village · no estate", "Greenfield Village", sbtn("Add phase", None, "secondary")],
])}
</div>
<div style="flex:1 1 260px;display:flex;flex-direction:column;gap:12px">
{card(h2("Greenwoods Estate · Estate Admins") + row_item("No Estate Admin yet", "Outer gates appear once the estate association joins") + sbtn("Invite first Estate Admin", None, "primary"), 8)}
{p("Estate Admins and HOA Admins manage their own gates and guards. Every change here is recorded in the audit trail.", 13)}
</div></div>
''', sbtn("New estate", None, "secondary", I_PLUS) + sbtn("New village", None, "primary", I_PLUS)))

put("P05-Support.dc.html", po("Support view", "HOAs", "Greenfield Village · Lot 22", "Support view · read-only", f'''
<div style="display:flex;gap:8px;flex-wrap:wrap">{tag("Members", "info")}{tag("Payments", "gray")}{tag("Gate log", "gray")}</div>
{table(["Member", "Lot", "Owner or tenant", "Status", ""], [
 ["<b>Maria Lim</b><br><span style='color:#5F5F5A;font-size:13px'>maria@example.com</span>", "Phase 3, Lot 22", "Owner", tag("Active", "paid"), ""],
 ["<b>Leo Lim</b><br><span style='color:#5F5F5A;font-size:13px'>leo@example.com</span>", "Phase 3, Lot 22", "Owner", tag("Active", "paid"), ""],
 ["<b>Former resident</b>", "Phase 3, Lot 22", "Tenant", tag("Removed", "gray"), sbtn("Erase details", None, "danger")],
])}
{p("Product Owners can't approve, remove or change anything here. Erasing a removed person’s name, email and phone is the one exception.", 13)}
''', banner=SUPPORT_BANNER))

put("P06-MapSupport.dc.html", po("Map editing as support", "HOAs", "Greenfield Village · Edit map", "Draft · members still see the version published Dec 9", f'''
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
<div style="flex:0 1 180px;display:flex;flex-direction:column;gap:6px">{h2("Tools")}{tool("Select")}{tool("Trace lot", True)}{tool("Drop pin")}{tool("Add place")}{tool("Draw road")}{tool("Plan image")}</div>
<div style="flex:3 1 420px;min-width:0;background:#FFFFFF;border:1px solid {LINE};border-radius:12px;overflow:hidden">{map_svg(480, plan=True, untraced=(5, 6, 7, 8, 26, 27), label="Greenfield's map draft over the plan image the HOA sent. Six lots not traced yet.")}</div>
<div style="flex:1 1 220px;display:flex;flex-direction:column;gap:12px">
{card(h2("Not on map (6)") + p("Lots 5, 6, 7, 8, 26, 27"), 6)}
{note_box("If a Greenfield admin is editing, you can only view until they publish or leave.")}
</div></div>
''', sbtn("Publish as support", None, "primary"), banner=MAP_BANNER))

# =============== PRD COVERAGE ADDITIONS ===============
put("M14-VerifyEmail.dc.html", phone("Verify your email", topbar("Check your email"), f'''
<div style="height:16px"></div>
{big_icon(I_CHECK, "#1F4499", "#E7EDFA")}
<h1 style="margin:0;font-size:24px;text-align:center">Verify your email</h1>
{p("We sent a link to ana@example.com. Open it to finish your request to join Greenfield Village. The link lasts 24 hours.", 15, MUT, "text-align:center")}
{warn_box("Email not arriving? We couldn't send it right now. Try again in a few minutes.")}
{btn("Resend email", None, "secondary")}
{p("You can resend once a minute.", 12, MUT, "text-align:center")}
{proto("email verified, go to Waiting for approval", "M02-Pending.dc.html")}
'''))

put("M15-ForgotPassword.dc.html", phone("Forgot password", topbar("Forgot password", back="M03-SignIn.dc.html"), f'''
{p("Type the email you signed up with. We'll send a link to set a new password.", 15)}
{field("Email", "you@example.com")}
{note_box("If that email has an account, the link is on its way. It works once and lasts 1 hour.")}
{proto("open the reset link", "M16-NewPassword.dc.html")}
''', footer=btn("Send reset link")))

put("M16-NewPassword.dc.html", phone("Set a new password", topbar("Set a new password", back="M03-SignIn.dc.html"), f'''
{field("New password", "At least 10 characters", "Common passwords like password123 are not allowed.")}
{field("Type it again", "")}
{note_box("Changing your password signs you out on your other devices.")}
''', footer=btn("Save password", "M03-SignIn.dc.html")))

gate_opt = lambda t, sub, on: f'<label style="display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 14px;border-radius:10px;background:#FFFFFF;{"border:2px solid " + ACC if on else "border:1px solid " + LINE}"><input type="radio" name="gate" {"checked readOnly" if on else "readOnly"} style="width:20px;height:20px;margin:0"><span style="display:flex;flex-direction:column"><span style="font-size:15px;font-weight:600">{t}</span><span style="font-size:13px;color:{MUT}">{sub}</span></span></label>'
put("S00-ChooseGate.dc.html", phone("Choose your gate", topbar("Choose your gate", sub="Pedro · Security", dark=True), f'''
{p("Pick the gate you're on duty at. You can only scan passes there.", 15)}
{gate_opt("North Gate", "Covers Phase 4 and Phase 5", True)}
{gate_opt("South Gate", "Covers Phase 6 and Phase 7", False)}
{p("Only gates your admin assigned you to are listed.", 13)}
''', footer=btn("Go on duty", "S01-Scan.dc.html")))

put("S06-FindLot.dc.html", phone("Find a lot", topbar("Find a lot", sub="North Gate", dark=True), f'''
<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600">Lot number<input placeholder="e.g. 14" style="height:48px;border:1px solid #BDBDB7;border-radius:10px;padding:0 14px;font:inherit;font-size:16px;background:#FFFFFF"></label>
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">Phase 2, Lot 14</b><span style="font-size:13px;color:{MUT}">Acacia St</span></div><div style="margin:0 -16px -16px;border-top:1px solid {LINE};overflow:hidden;border-radius:0 0 12px 12px">{map_svg(360, highlight=14, route=ROUTE14, label="Route from the North Gate to Lot 14")}</div>""")}
{p("Route from this gate. No resident names are shown.", 13)}
''', nav(GUARD_NAV, "Find lot")))

# ---------- HOA Admin: lots and members ----------
put("A07-LotsMembers.dc.html", admin("Lots and members", "", "Lots and members", "Your HOA's lot list, who belongs to each lot, and pass limits", f'''
<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
<div style="flex:1 1 240px;display:flex;flex-direction:column;gap:8px">
<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600">Search lots<input placeholder="Lot number or phase" style="height:40px;border:1px solid #BDBDB7;border-radius:8px;padding:0 12px;font:inherit;background:#FFFFFF"></label>
{card(row_item("Phase 3, Lot 22", "2 members · area Phase 3") + row_item("Phase 3, Lot 21", "1 member · area Phase 3") + row_item("Phase 3, Lot 20", "No members") + row_item("Phase 3, Lot 19", "Retired lot", tag("Retired", "gray")), 0, 16, "padding-top:4px")}
<div style="display:flex;gap:8px;flex-wrap:wrap">{sbtn("Add lot", None, "secondary", I_PLUS)}{sbtn("Rename", None, "secondary")}{sbtn("Retire", None, "secondary")}</div>
</div>
<div style="flex:3 1 620px;min-width:0;display:flex;flex-direction:column;gap:16px">
<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><b style="font-size:20px">Phase 3, Lot 22</b><a href="A11-LotBills.dc.html" style="font-size:14px;font-weight:600">Open bills</a></div>
{table(["Member", "Owner or tenant", "Status", ""], [
 ["<b>Maria Lim</b><br><span style='color:#5F5F5A;font-size:13px'>maria@example.com · 0917 000 0000</span>", field("", kind="select", opts=["Owner", "Tenant"]), tag("Active", "paid"), sbtn("Remove", None, "danger")],
 ["<b>Leo Lim</b><br><span style='color:#5F5F5A;font-size:13px'>leo@example.com</span>", field("", kind="select", opts=["Owner", "Tenant"]), tag("Active", "paid"), sbtn("Remove", None, "danger")],
 ["<b>Paolo Reyes</b><br><span style='color:#5F5F5A;font-size:13px'>Removed Sep 2</span>", "Tenant", tag("Removed", "gray"), sbtn("Erase details", None, "danger")],
])}
{p("Removing someone signs them out everywhere at once and locks the account. You can erase a removed person's name, email and phone on request.", 13)}
{card(h2("Gate passes for this lot") + f'<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end"><div style="width:200px">{field("Active pass limit", "20")}</div>{sbtn("Save limit", None, "secondary")}</div>' + p("Raise it for a party. Default is 20.", 13), 10)}
</div></div>
'''))

# ---------- HOA Admin: guards and gates ----------
put("A08-GuardsGates.dc.html", admin("Guards and gates", "", "Guards and gates", "Invite guards and admins, choose what each gate covers, and assign guards", f'''
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px">
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center">{h2("Gates")}{sbtn("Add gate", None, "secondary", I_PLUS)}</div>""" + row_item("North Gate", "Covers Phase 4, Phase 5 · guards: Pedro, Ramon", sbtn("Edit", None, "secondary")) + row_item("South Gate", "Covers Phase 6, Phase 7 · guards: Ramon", sbtn("Edit", None, "secondary")) + p("A gate can only cover areas your HOA owns. Gates shared with other HOAs belong to the estate.", 13), 6)}
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center">{h2("Guards and admins")}</div>""" + row_item("Pedro Cruz", "Security · North Gate", sbtn("Remove", None, "danger")) + row_item("Ramon Diaz", "Security · North Gate, South Gate", sbtn("Remove", None, "danger")) + row_item("Joy Santos", "Security · invite sent, expires in 6 days", tag("Invited", "wait")) + row_item("Ana Reyes", "HOA Admin · you", tag("Admin", "info")), 6)}
{card(h2("Invite someone") + field("Email", "guard@example.com") + field("Role", kind="select", opts=["Security", "HOA Admin"]) + field("Gates (Security only)", kind="select", opts=["North Gate", "South Gate", "North and South Gate"]) + f'<div>{sbtn("Send invite")}</div>' + p("Invite links last 7 days and work once.", 13), 12)}
</div>
'''))

# ---------- HOA Admin: settings and audit trail ----------
DIS = 'disabled="{{ true }}"'
sw = lambda t, on, locked=False: f'<label style="display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;font-size:14px"><span>{t}</span><input type="checkbox" {"checked" if on else ""} {DIS if locked else ""} readOnly style="width:22px;height:22px;margin:0"></label>'
put("A09-Settings.dc.html", admin("Settings and audit trail", "", "Settings and audit trail", "Every change here is recorded in the audit trail", f'''
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px">
{card(h2("Dues") + field("Monthly dues", "₱1,500.00", "Applies from the next bill. Bills already created don't change.") + field("Currency", kind="select", opts=["PHP"]) + sw("Allow partial payments", True), 12)}
{card(h2("Where members pay") + field("GCash", "0917 *** 1234 · Greenfield HOA") + field("Bank account", "BPI 1234-5678-90") + field("Cash", "Admin office, Mon–Sat") + f'<div>{sbtn("Save", None, "secondary")}</div>', 12)}
{card(h2("Gate pass approval") + p("Pass types that wait for your approval:", 13) + sw("Construction (always on)", True, True) + sw("Service", False) + sw("Delivery", False) + sw("Guest", False), 4)}
{card(h2("Join link") + p("hoahub.app/join/greenfield", 14, TXT) + f'<div>{sbtn("Replace link", None, "secondary")}</div>' + p("Replacing it stops the old link from working.", 13), 8)}
</div>
{card(h2("Audit trail · newest first") + row_item("Ana approved Ben Santos", "Join request · Lot 31 · today 1:02 PM") + row_item("Ana approved ₱1,500.00 for Lot 14", "Payment · Dec 8") + row_item("Ana changed monthly dues to ₱1,500.00", "Settings · Dec 1") + row_item("hoa-hub support opened Lot 22 payments", "Support view · Dec 10") + p("Audit entries can't be changed or deleted.", 13), 4)}
'''))

# ---------- HOA Admin: one lot's bills ----------
put("A11-LotBills.dc.html", admin("Lot bills", "Payments", "Phase 3, Lot 22 · bills", "Balance ₱3,000.00 · Credit ₱0.00 · worked out from the history below", f'''
<div style="display:flex;flex-direction:column;gap:16px">
<div style="display:flex;flex-direction:column;gap:12px">
{table(["Date", "Item", "Amount", "Status", ""], [
 ["Dec 1", "December dues", "₱1,500.00", tag("Due", "due"), ""],
 ["Nov 1", "November dues", "₱1,500.00", tag("Overdue", "over"), ""],
 ["Oct 20", "Payment · GCash · ref 7781 2290", "₱1,500.00", tag("Approved", "paid"), sbtn("Reverse", None, "danger")],
 ["Oct 1", "Road repair assessment", "₱500.00", tag("Paid", "paid"), ""],
])}
{p("Approved payments can't be edited or deleted. Reversing one needs a reason, and both entries stay in the history.", 13)}
</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;align-items:start">
{card(h2("Record a payment") + field("Amount", "₱1,500.00") + field("Method", kind="select", opts=["Cash", "GCash", "Bank transfer"]) + field("Reference", "CASH") + field("Note", "Paid at the office") + f'<div>{sbtn("Record as approved")}</div>', 10)}
{card(h2("Add a charge") + field("Description", "e.g. Penalty") + field("Amount", "₱500.00") + field("Due date", "Dec 31, 2026") + field("Apply to", kind="select", opts=["This lot", "All lots"]) + f'<div>{sbtn("Add charge", None, "secondary")}</div>', 10)}
{card(h2("Custom monthly amount") + field("Amount", "₱1,800.00") + field("Starting", kind="select", opts=["January 2027"]) + f'<div>{sbtn("Save", None, "secondary")}</div>', 10)}
{card(h2("Refund request") + p("No request. When a member asks for credit back, record the refund you sent with its amount, method and reference number. It can't be more than the credit.", 13), 6)}
</div></div>
''', sbtn("Download CSV", None, "secondary")))

# ---------- Estate Admin ----------
E_NAV = [("Gates and guards", "E01-EstateGates.dc.html", I_PASS, ""), ("Gate log", "E02-EstateLog.dc.html", I_LIST, "")]
def estate(title, active, heading, sub, body, actions=""):
    return admin(title, active, heading, sub, body, actions, navlist=E_NAV, org="Greenwoods Estate", who="Estate Admin · Rosa", foot=f'<div class="wf-foot" style="margin-top:auto;font-size:12px;color:{MUT};line-height:1.45;padding:0 12px">Estate Admins see only the estate\'s gates. No HOA members, dues or maps.</div>')
put("E01-EstateGates.dc.html", estate("Estate gates and guards", "Gates and guards", "Gates and guards", "Outer gates and gates shared by several HOAs", f'''
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px">
{card(f"""<div style="display:flex;justify-content:space-between;align-items:center">{h2("Estate gates")}{sbtn("Add gate", None, "secondary", I_PLUS)}</div>""" + row_item("East Outer Gate", "Covers all of Greenwoods Estate · guards: Nilo, Ben", sbtn("Edit", None, "secondary")) + row_item("WC Shared Gate", "Covers WC Village 3 (Phase 3A, 3B) · guards: Ben", sbtn("Edit", None, "secondary")), 6)}
{card(h2("Guards") + row_item("Nilo Garcia", "East Outer Gate", sbtn("Remove", None, "danger")) + row_item("Ben Aquino", "East Outer Gate, WC Shared Gate", sbtn("Remove", None, "danger")) + field("Invite a guard", "guard@example.com") + f'<div>{sbtn("Send invite")}</div>', 8)}
</div>
{p("Village gates belong to each HOA and are managed by its HOA Admins.", 13)}
'''))
put("E02-EstateLog.dc.html", estate("Outer gate log", "Gate log", "Gate log", "Visits at the estate's gates only", f'''
{table(["Visitor", "Purpose", "Going to", "Gate", "In", "Out", "Guard"], [
 ["Juan Cruz + 1", "Guest", "Westwood, Lot 14", "East Outer", "2:09 PM", "—", "Nilo"],
 ["Lalamove rider", "Delivery", "WC Village 3, Lot 9", "East Outer", "1:01 PM", "1:24 PM", "Nilo"],
 ["Ana Cruz", "Service", "WC Village 3, Lot 2", "WC Shared", "11:20 AM", "11:35 AM", "Ben"],
])}
'''))

# =============== FLOW DIAGRAM ===============
CW, CH, GAP = 184, 76, 48
ROLE_BG = {"Member": "#FFFFFF", "Admin": "#E7EDFA", "Security": "#FDF0E1", "Visitor": "#E9F4EC", "System": "#EFEFEC"}
ROLE_BD = {"Member": "#BDBDB7", "Admin": "#8FA6DA", "Security": "#D9B98F", "Visitor": "#9CC7A8", "System": "#BDBDB7"}
journeys = [
    ("Join and sign in", [("Open the HOA's join link", "Member"), ("Sign up and pick a lot", "Member"), ("Waiting for approval", "Member"), ("Approve the request", "Admin"), ("Home", "Member")]),
    ("Pay dues", [("Bill created on the 1st", "System"), ("See bill and balance", "Member"), ("Pay by GCash, bank or cash", "Member"), ("Send proof: photo or ref no.", "Member"), ("Check records and approve", "Admin"), ("Balance and credit update", "Member")]),
    ("Gate pass", [("Create a pass", "Member"), ("Approve (construction only)", "Admin"), ("Share the link", "Member"), ("Open link: QR and route", "Visitor"), ("Scan and check every ID", "Security"), ("Check in, later check out", "Security"), ("Notified of the visit", "Member")]),
    ("Map", [("Upload plan image (optional)", "Admin"), ("Trace lots, pins and roads", "Admin"), ("Publish the draft", "Admin"), ("See map and Your home", "Member"), ("Dues view by lot color", "Admin")]),
]
el_arrows, el_cards, el_labels = [], [], []
aid = 0
el_labels.append('<div style="position:absolute;left:64px;top:56px;font-size:36px;font-weight:700">HOA hub · app flow</div>')
el_labels.append(f'<div style="position:absolute;left:64px;top:108px;width:900px;font-size:16px;line-height:24px;color:{MUT}">Four journeys from the Auth, Manual Payment, Map and Gate Pass PRDs. Each card names who does the step.</div>')
lx = 64
for role in ["Member", "Admin", "Security", "Visitor", "System"]:
    el_labels.append(f'<div style="position:absolute;left:{lx}px;top:152px;height:32px;padding:0 12px;display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;background:{ROLE_BG[role]};border:1px solid {ROLE_BD[role]};border-radius:16px">{role}</div>')
    lx += 32 + 9 * len(role) + 40
ytop = 232
for jt, steps in journeys:
    el_labels.append(f'<div style="position:absolute;left:64px;top:{ytop}px;font-size:20px;font-weight:700">{jt}</div>')
    cy = ytop + 44
    for i, (label, role) in enumerate(steps):
        x = 64 + i * (CW + GAP)
        el_cards.append(f'<div style="position:absolute;left:{x}px;top:{cy}px;width:{CW}px;height:{CH}px;box-sizing:border-box;padding:8px 12px;display:flex;align-items:center;justify-content:center;text-align:center;background:{ROLE_BG[role]};border:1px solid {ROLE_BD[role]};border-radius:10px;font-size:15px;line-height:20px"><span><b>{label}</b><br><span style="font-size:12px;color:{MUT}">{role}</span></span></div>')
        if i < len(steps) - 1:
            aid += 1
            ax = x + CW; ay = cy + CH // 2; n = GAP - 1
            nxt = steps[i + 1][0]
            el_arrows.append(f'<svg role="img" aria-label="From {label} to {nxt}" width="{n}" height="8" viewBox="0 0 {n} 8" preserveAspectRatio="none" style="position: absolute; left: {ax}px; top: {ay - 4}px; width: {n}px; height: 8px; overflow: visible; fill: none; stroke: #8a8378; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round"><defs><marker id="dc-arrow-head-filled-{aid}" orient="auto" markerWidth="5" markerHeight="5" refX="2" refY="2" overflow="visible"><path d="M0 0 L4 2 L0 4 Z" fill="#8a8378" stroke="none" style="stroke: none; fill: #8a8378; fill: context-stroke"/></marker></defs><path d="M 0 4 L {n - 4} 4" marker-end="url(#dc-arrow-head-filled-{aid})"></path></svg>')
    ytop += 44 + CH + 72
FW = 64 + 7 * CW + 6 * GAP + 64
FH = ytop - 72 + 64
flow_root = f'<div style="position:relative;width:{FW}px;height:{FH}px;background:#FFFFFF;font-family:Inter,system-ui,sans-serif;color:{TXT}">\n' + "\n".join(el_arrows + el_cards + el_labels) + "\n</div>"
put("Main.dc.html", doc("HOA hub app flow", flow_root, FW, FH))
print("flow", FW, FH)

# =============== canvas.json ===============
boards = {"Main.dc.html": {"x": 0, "y": 0, "w": FW, "h": FH, "title": "App flow", "page": "flow"}}
order = ["Main.dc.html"]
notes = {}
def row(page, files, y, w, h, gap=80, interactive=True, expand=None):
    for i, (f, t) in enumerate(files):
        e = {"x": i * (w + gap), "y": y, "w": w, "h": h, "title": t, "page": page}
        if interactive: e["is_interactive"] = True
        if expand: e["expand"] = expand
        boards[f] = e; order.append(f)
member_rows = [
    ("Join and sign in", [("M01-Join.dc.html", "Join (sign up)"), ("M02-Pending.dc.html", "Waiting for approval"), ("M03-SignIn.dc.html", "Sign in"), ("M04-Home.dc.html", "Home"), ("M05-Map.dc.html", "Map")]),
    ("Dues", [("M06-Bills.dc.html", "Bills"), ("M07-Pay.dc.html", "Submit payment"), ("M08-Submitted.dc.html", "Payment sent")]),
    ("Gate passes", [("M09-Passes.dc.html", "Passes"), ("M10-NewPass.dc.html", "New pass"), ("M11-PassReady.dc.html", "Pass ready to share")]),
    ("Notifications and account", [("M12-Notifications.dc.html", "Notifications"), ("M13-Account.dc.html", "Account")]),
    ("Email and password", [("M14-VerifyEmail.dc.html", "Verify email"), ("M15-ForgotPassword.dc.html", "Forgot password"), ("M16-NewPassword.dc.html", "Set a new password")]),
]
y = 0
for i, (t, fs) in enumerate(member_rows):
    notes[f"member-t{i}"] = {"x": 0, "y": y - 260, "text": t, "kind": "title1", "maxW": 2270, "page": "member"}
    row("member", fs, y, 390, 844)
    y += 844 + 400
notes["member-q"] = {"x": 2440, "y": 0, "w": 360, "text": "Navigation (rev 3, PRD scope only):\n• 5 tabs: Home, Passes, Bills, Map, Account. Material and Apple both advise 3 to 5 top-level tabs.\n• Passes come before Bills because visitors happen daily and dues monthly.\n• Notifications open from the bell on Home.\n• Account holds only what the Auth and Payment PRDs cover: password, Google sign-in, how to pay, erase my details, sign out.", "fill": "orange", "page": "member"}
gate_rows = [
    ("Visitor (no account)", [("V01-VisitorPass.dc.html", "Visitor's pass link")]),
    ("Security at the gate", [("S00-ChooseGate.dc.html", "Choose on-duty gate"), ("S01-Scan.dc.html", "Scan"), ("S02-Valid.dc.html", "Valid pass and ID check"), ("S03-WrongGate.dc.html", "Wrong gate"), ("S04-CheckedIn.dc.html", "Checked in"), ("S05-Offline.dc.html", "No connection"), ("S06-FindLot.dc.html", "Find a lot")]),
]
y = 0
for i, (t, fs) in enumerate(gate_rows):
    notes[f"gate-t{i}"] = {"x": 0, "y": y - 260, "text": t, "kind": "title1", "maxW": 2270, "page": "gate"}
    row("gate", fs, y, 390, 844)
    y += 844 + 400
notes["gate-q"] = {"x": 560, "y": 0, "w": 380, "text": "Gate (rev 4, PRD scope only):\n• Guards sign in, then choose their on-duty gate from the gates they are assigned to.\n• Check in stays locked until every person has an ID type and a ticked name match (try it in Play).\n• Find lot gives a route from the gate, with no resident names.\n• Estate outer gates use these same screens.", "fill": "orange", "page": "gate"}
admin_rows = [
    ("HOA Admin (web)", [("A01-Dashboard.dc.html", "Dashboard"), ("A02-JoinRequests.dc.html", "Join requests"), ("A03-Payments.dc.html", "Review payments")]),
    ("", [("A04-GatePasses.dc.html", "Gate passes and log"), ("A05-MapDues.dc.html", "Map: dues view"), ("A06-MapEditor.dc.html", "Map editor")]),
    ("", [("A07-LotsMembers.dc.html", "Lots and members"), ("A08-GuardsGates.dc.html", "Guards and gates"), ("A09-Settings.dc.html", "Settings and audit trail")]),
    ("", [("A11-LotBills.dc.html", "Lot bills: charges, cash, reversals, refunds")]),
]
ap_files = [("AP1-Dashboard.dc.html", "Phone: Home"), ("AP2-JoinRequests.dc.html", "Phone: Join requests"), ("AP3-Payment.dc.html", "Phone: Review payment"), ("AP4-Gate.dc.html", "Phone: Gate passes"), ("AP5-More.dc.html", "Phone: More")]
y = 0
for i, (t, fs) in enumerate(admin_rows):
    if t:
        notes[f"admin-t{i}"] = {"x": 0, "y": y - 260, "text": t, "kind": "title1", "maxW": 4000, "page": "admin"}
    row("admin", fs, y, 1280, 800, expand="fill")
    y += 800 + 160
notes["admin-t-phone"] = {"x": 0, "y": 3980, "text": "HOA Admin on phone (same web app, PWA)", "kind": "title1", "maxW": 4000, "page": "admin"}
row("admin", ap_files, 4240, 390, 844)
notes["admin-q"] = {"x": 4080, "y": 0, "w": 360, "text": "Admin (rev 3):\n• hoa-hub is one web app (PWA). Wide screens get the side menu; phones get 5 bottom tabs: Home, Requests, Payments, Gate, More.\n• Tables become cards on phones.\n• Lots and members, Guards and gates, Settings and audit trail, and Lot bills cover the rest of the Auth, Payment and Gate Pass admin requirements.", "fill": "orange", "page": "admin"}
po_rows = [("Product Owner (web)", [("P01-HOAs.dc.html", "HOAs"), ("P02-CreateHOA.dc.html", "Create HOA and invite first admin"), ("P03-HOA.dc.html", "HOA details")]),
           ("", [("P04-Estates.dc.html", "Estates and areas"), ("P05-Support.dc.html", "Support view (read-only, audited)"), ("P06-MapSupport.dc.html", "Edit map as support")])]
y = 0
for i, (t, fs) in enumerate(po_rows):
    if t:
        notes[f"po-t{i}"] = {"x": 0, "y": y - 260, "text": t, "kind": "title1", "maxW": 4000, "page": "po"}
    row("po", fs, y, 1280, 800, expand="fill")
    y += 920 + 200
boards["P02-CreateHOA.dc.html"]["h"] = 920
notes["estate-t0"] = {"x": 0, "y": -260, "text": "Estate Admin (web)", "kind": "title1", "maxW": 2640, "page": "estate"}
row("estate", [("E01-EstateGates.dc.html", "Estate gates and guards"), ("E02-EstateLog.dc.html", "Outer gate log")], 0, 1280, 800, expand="fill")
notes["po-q"] = {"x": 4080, "y": 0, "w": 360, "text": "Product Owner, from the PRDs only:\n• Auth: create an HOA, invite its first admin, appoint an admin when the last one leaves, audited read-only support view, erase a removed person's details.\n• Payment: set the HOA's time zone; read-only payments in support view.\n• Map: edit and publish any HOA's map as support.\n• Gate Pass: estates, villages and phases, link HOAs to areas, invite the first Estate Admin.\n• Estate Admin screens aren't drawn yet.", "fill": "orange", "page": "po"}


HOVR = {"A08-GuardsGates.dc.html": 900, "A09-Settings.dc.html": 1200, "A11-LotBills.dc.html": 1000}
for f, h in HOVR.items():
    boards[f]["h"] = h
    html = FILES[f].replace('"height":800}', '"height":%d}' % h).replace("min-height:800px", "min-height:%dpx" % h)
    put(f, html)
boards["A11-LotBills.dc.html"]["y"] = 1920 + 1200 + 200
notes["admin-t-phone"]["y"] = 3320 + 1000 + 260
for f in ["AP1-Dashboard.dc.html", "AP2-JoinRequests.dc.html", "AP3-Payment.dc.html", "AP4-Gate.dc.html", "AP5-More.dc.html"]:
    boards[f]["y"] = 3320 + 1000 + 520

HERE = os.path.dirname(os.path.abspath(__file__))
if SKIN:
    exec(open(os.path.join(HERE, SK[SKIN]["extra"])).read())
    with open(os.environ["SKIN_OUT"], "w") as fh:
        json.dump({"boards": boards, "order": order, "notes": notes}, fh)
else:
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "theme.py")).read())
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "dirs.py")).read())

    # ----- Site plan design: re-run this script with the skin and stack every role on one page -----
    import subprocess, tempfile
    _NOTE = {
        "siteplan": "Site plan design (rev 1):\n• Every wireframe screen, restyled: Pine green, cream paper, ruled cells, stamp-style statuses, signage type with mono numbers.\n• Maps are drawn as a site plan with a grid and north arrow.\n• Home and Pass ready are hand-finished. The rest use the shared pieces.\n• Same content and links as the wireframes. Press Play on any phone screen to click through.",
        "paper": "Paper pass design (rev 1):\n• Every wireframe screen, restyled: manila background, white paper sheets, rubber-stamp statuses, dotted leaders, black ink buttons.\n• Home and Pass ready are hand-finished: the dues statement with a torn edge and the ticket.\n• The rest use the shared pieces.\n• Same content and links as the wireframes.",
        "talk": "Plain talk design (rev 1):\n• Every wireframe screen, restyled: big friendly type, no boxes, ruled sections, statuses as plain words with a color mark, black pill buttons.\n• Home and Pass ready are hand-finished with one large sentence each.\n• The rest use the shared pieces. Dense admin tables keep a normal table.\n• Same content and links as the wireframes.",
    }
    for _skin, _page in [("siteplan", "siteplan"), ("paper", "paper"), ("talk", "talk")]:
        _pre = SK[_skin]["prefix"]
        _tmp = os.path.join(tempfile.gettempdir(), _skin + "_boards.json")
        subprocess.run([sys.executable, "-I", os.path.abspath(__file__), OUT], env=dict(os.environ, SKIN=_skin, SKIN_OUT=_tmp), check=True, stdout=subprocess.DEVNULL)
        _sp = json.load(open(_tmp))
        _oy = 0
        for _pid, _pname in [("member", "Member app"), ("gate", "Gate"), ("admin", "HOA Admin"), ("po", "Product Owner"), ("estate", "Estate Admin")]:
            _bs = {k: v for k, v in _sp["boards"].items() if v["page"] == _pid}
            _ns = {k: v for k, v in _sp["notes"].items() if v["page"] == _pid and v.get("kind") == "title1"}
            _top = min([v["y"] for v in _ns.values()] + [v["y"] - 260 for v in _bs.values()])
            _bottom = max(v["y"] + v["h"] for v in _bs.values())
            _shift = _oy - _top
            for k in _sp["order"]:
                if k in _bs:
                    v = dict(_bs[k]); v["y"] += _shift; v["page"] = _page; boards[_pre + k] = v; order.append(_pre + k)
            for k, v in sorted(_ns.items(), key=lambda kv: kv[1]["y"]):
                v = dict(v); v["y"] += _shift; v["page"] = _page
                if not v["text"].startswith(_pname): v["text"] = _pname + " · " + v["text"]
                notes[_pre.lower() + k] = v
            _oy += (_bottom - _top) + 900
        notes[_pre.lower() + "q"] = {"x": 4480, "y": 0, "w": 400, "text": _NOTE[_skin], "fill": "orange", "page": _page}

    canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-11T04:30:00Z"}, "title": "HOA hub app flow and wireframes",
              "launch": {"view": "canvas", "page": "flow"},
              "pages": [{"id": "flow", "name": "App flow"}, {"id": "member", "name": "Member app"}, {"id": "gate", "name": "Gate: visitor and security"}, {"id": "admin", "name": "HOA Admin"}, {"id": "po", "name": "Product Owner"}, {"id": "estate", "name": "Estate Admin"}, {"id": "visual", "name": "Visual design"}, {"id": "siteplan", "name": "Site plan design"}, {"id": "paper", "name": "Paper pass design"}, {"id": "talk", "name": "Plain talk design"}],
              "boards": boards, "order": order, "notes": notes, "designSystems": []}
    with open(os.path.join(OUT, "canvas.json"), "w") as fh:
        json.dump(canvas, fh, indent=1, ensure_ascii=False)
    for k, v in FILES.items():
        print(k, len(v))
