# Visual design page: placement rules, six color themes, scorecard.
# exec'd from gen.py, so it shares ico(), I_* icons, put(), boards, order, notes.

VF = "'Plus Jakarta Sans',Inter,system-ui,sans-serif"
V_INK = "#1B1D1F"; V_MUT = "#5F6368"; V_LINE = "#DEDEDA"

def _lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def _rgb(h):
    h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]
def _lum(h):
    r, g, b = [_lin(x) for x in _rgb(h)]; return .2126 * r + .7152 * g + .0722 * b
def contrast(a, b):
    x, y = sorted([_lum(a), _lum(b)], reverse=True); return (x + .05) / (y + .05)
def _lab(h):
    r, g, b = [_lin(x) for x in _rgb(h)]
    X = (.4124 * r + .3576 * g + .1805 * b) / .95047; Y = .2126 * r + .7152 * g + .0722 * b; Z = (.0193 * r + .1192 * g + .9505 * b) / 1.08883
    f = lambda t: t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    return (116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z)))
def delta(a, b):
    return sum((x - y) ** 2 for x, y in zip(_lab(a), _lab(b))) ** .5
def apart(a, b):
    d = delta(a, b)
    return ("Too close", "over") if d < 25 else (("Close", "due") if d < 45 else ("Clear", "paid"))

# status colors are the same in every theme
S_PAID = "#1E7A45"; S_PEND = "#B7791F"; S_OVER = "#B93A26"
ST = {  # fg, bg, icon
    "paid": ("#1F6B3A", "#E3F2E7", I_CHECK), "due": ("#7A5A00", "#FBF1D6", I_CLOCK),
    "over": ("#9A3B12", "#FBE9E0", I_WARN), "gray": ("#4A4A46", "#ECECE9", None), "info": ("#1F4499", "#E7EDFA", None),
}
MAPC = {"paid": "#6FBF8E", "due": "#F0C75A", "over": "#E5806F", "none": "#E6E6E1"}

THEMES = [
    dict(id="A", file="T1-Forest.dc.html", name="Forest", mood="Calm and residential. This is the forest green you had in mind.",
         p="#1E5A3C", pd="#143F2A", tint="#E2EEE6", bg="#F4F6F2", text="#18221C", mut="#56635B", line="#D6DED6", accent=None,
         good=["Green reads as nature, growth and harmony, which suits a village.", "White text on it is very easy to read.", "Cool, light surfaces keep long lists and tables clean."],
         bad=["It sits very close to the green we use for Paid and Valid pass. A Pay button and a Paid tag can look related.", "To live with that, status always needs an icon and a word, and Paid stays a light tag."]),
    dict(id="B", file="T2-Pine.dc.html", name="Pine and brass", mood="A deeper green on warm cream, with a brass detail. More premium.",
         p="#173B2D", pd="#0E271D", tint="#E7ECE3", bg="#F7F4EC", text="#1B211D", mut="#5E6259", line="#DDD8CA", accent="#A9822F",
         good=["Still your forest idea, but dark enough that Paid green reads as its own thing.", "Warm cream surfaces feel like home. Warm neutrals are replacing cool grey in 2026 property branding.", "Strongest contrast of the green options."],
         bad=["Can feel like a private club or resort, less like an everyday tool.", "Brass is for the logo and small details only. It is too light for text.", "Dark headers make the app feel heavier."]),
    dict(id="C", file="T3-Lagoon.dc.html", name="Lagoon", mood="A green-blue. Keeps the fresh feel and steps away from Paid green.",
         p="#0E6168", pd="#094449", tint="#DDEFEF", bg="#F2F6F6", text="#16211F", mut="#55656A", line="#D3DEDE", accent=None,
         good=["Still feels natural, like water and trees.", "Further from Paid green than Forest, and nowhere near amber or red.", "Looks fresh on both phone and desktop."],
         bad=["Teal is common in health and finance apps, so it is less distinctive.", "Cooler and less homey than a true green.", "Still in the green family, so it is close to Paid, not clear of it."]),
    dict(id="D", file="T4-Harbor.dc.html", name="Harbor", mood="Navy. The classic trust color, and every status stands clear of it.",
         p="#1F3F7A", pd="#152C57", tint="#E3EAF7", bg="#F4F5F8", text="#181C24", mut="#596074", line="#D7DBE5", accent=None,
         good=["Blue signals trust and stability. It is the most used color in property brands.", "Paid, In review and Overdue are all clearly different from it.", "Safe for money screens."],
         bad=["The most common choice, so the least memorable.", "Can read as a bank or a corporate portal.", "Close to the plain blue already in the wireframes."]),
    dict(id="E", file="T5-Clay.dc.html", name="Clay", mood="Terracotta, like roof tiles and brick. The warmest option.",
         p="#A84B2A", pd="#7D3620", tint="#F8E6DD", bg="#F8F4EF", text="#231A16", mut="#6B5D55", line="#E3D9CF", accent=None,
         good=["Warm, friendly and the most distinctive of the six.", "Earthy tones are on trend for property brands."],
         bad=["Too close to Overdue red. A Pay button looks like a warning.", "Also near the amber we use for In review.", "Lowest white-text contrast of the six. It still passes.", "I would keep this as an accent at most."]),
    dict(id="F", file="T6-Ink.dc.html", name="Ink", mood="A near-black brand. The status colors do all the talking.",
         p="#20262B", pd="#111518", tint="#E8EAEB", bg="#F5F5F3", text="#1B1D1F", mut="#5F6368", line="#D9D9D5", accent=None,
         good=["Highest contrast, which should help guards in sunlight at the gate.", "Map and status colors stand out the most.", "Will not date."],
         bad=["Least warmth and identity. It needs a strong logo to feel like a community.", "Can read as a generic tech app."]),
]

V_CSS = """
body{margin:0;font-family:VF;color:#1B1D1F}
*{box-sizing:border-box}
h1,h2,h3,p{margin:0}
""".replace("VF", VF)

def vdoc(title, root, w, h):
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
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>{V_CSS}</style>
</helmet>
{root}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''

def vtag(text, kind, icon=True):
    fg, bg, ic = ST[kind]
    i = ico(ic, 13, fg) if (ic and icon) else ""
    return f'<span style="display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 9px;border-radius:12px;background:{bg};color:{fg};font-size:12px;font-weight:700;white-space:nowrap">{i}{text}</span>'

def eyebrow(t, c=V_MUT):
    return f'<span style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:{c}">{t}</span>'

def vcard(inner, t, pad=16, gap=10, extra=""):
    return f'<div style="background:#FFFFFF;border:1px solid {t["line"]};border-radius:16px;padding:{pad}px;display:flex;flex-direction:column;gap:{gap}px;{extra}">{inner}</div>'

# ---------- test 1: member Home on a phone ----------
def phone_mock(t):
    p, tx, mu = t["p"], t["text"], t["mut"]
    mark = t["accent"] or "#FFFFFF"
    tabs = ""
    for label, icon, on in [("Home", I_HOME, True), ("Passes", I_PASS, False), ("Bills", I_BILL, False), ("Map", I_MAP, False), ("Account", I_USER, False)]:
        col = p if on else mu
        pill = f'background:{t["tint"]};' if on else ""
        tabs += f'<span style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:{col};font-size:11px;font-weight:{700 if on else 500}"><span style="display:flex;align-items:center;justify-content:center;width:52px;height:28px;border-radius:14px;{pill}">{ico(icon, 20, col)}</span>{label}</span>'
    def vrow(name, sub, tg):
        return f'<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid {t["line"]}"><span style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:0"><span style="font-size:14px;font-weight:700;color:{tx}">{name}</span><span style="font-size:12px;color:{mu}">{sub}</span></span>{tg}</div>'
    return f'''<div style="width:376px;height:716px;flex-shrink:0;border-radius:40px;border:8px solid #1B1D1F;overflow:hidden;display:flex;flex-direction:column;background:{t["bg"]}">
<div style="flex-shrink:0;background:{p};color:#FFFFFF;padding:22px 18px 58px;display:flex;flex-direction:column;gap:16px">
<div style="display:flex;align-items:center;gap:8px"><span style="width:26px;height:26px;border-radius:8px;background:{mark};display:flex;align-items:center;justify-content:center">{ico(I_HOME, 15, p)}</span><span style="font-size:13px;font-weight:700;flex:1">Greenfield Village</span>{ico(I_BELL, 22, "#FFFFFF")}</div>
<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:24px;font-weight:800;letter-spacing:-.01em">Hi, Ana</span><span style="font-size:13px;opacity:.82">Phase 2, Lot 14</span></div>
</div>
<div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;padding:0 16px;margin-top:-40px">
<div style="background:#FFFFFF;border:1px solid {t["line"]};border-radius:16px;padding:14px 16px;display:flex;align-items:center;gap:12px;box-shadow:0 6px 18px rgba(20,30,25,.08)"><span style="display:flex;flex-direction:column;gap:2px;flex:1"><span style="font-size:12px;color:{mu};font-weight:600">December dues</span><span style="font-size:24px;font-weight:800;color:{tx};font-variant-numeric:tabular-nums">₱1,500.00</span><span style="font-size:13px;font-weight:700;color:{p}">Pay dues ›</span></span>{vtag("Due Dec 15", "due")}</div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">
<span style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:14px;background:#FFFFFF;border:1px solid {t["line"]};font-size:13px;font-weight:700;color:{tx}"><span style="width:34px;height:34px;border-radius:10px;background:{t["tint"]};display:flex;align-items:center;justify-content:center">{ico(I_MAP, 18, p)}</span>Find a place</span>
<span style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:14px;background:#FFFFFF;border:1px solid {t["line"]};font-size:13px;font-weight:700;color:{tx}"><span style="width:34px;height:34px;border-radius:10px;background:{t["tint"]};display:flex;align-items:center;justify-content:center">{ico(I_PASS, 18, p)}</span>All passes</span>
</div>
<div style="background:#FFFFFF;border:1px solid {t["line"]};border-radius:16px;padding:14px 16px 6px;display:flex;flex-direction:column"><div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px">{eyebrow("Today’s visitors", mu)}<span style="font-size:12px;font-weight:700;color:{p}">See all</span></div>
{vrow("Juan Cruz + 1", "Guest · in at 2:14 PM, North Gate", vtag("Inside", "info"))}
{vrow("BuildRight crew", "Construction · starts Dec 12", vtag("Needs approval", "due"))}
{vrow("Lalamove rider", "Delivery · out at 1:20 PM", vtag("Left", "gray"))}
</div>
</div>
<div style="flex-shrink:0;padding:12px 16px;background:{t["bg"]}"><span style="display:flex;align-items:center;justify-content:center;gap:8px;height:52px;border-radius:14px;background:{p};color:#FFFFFF;font-size:15px;font-weight:700">{ico(I_PLUS, 20, "#FFFFFF")}New gate pass</span></div>
<div style="flex-shrink:0;height:66px;display:flex;background:#FFFFFF;border-top:1px solid {t["line"]}">{tabs}</div>
</div>'''

# ---------- test 2: dues map ----------
def map_test(t):
    lots = ["paid", "paid", "due", "paid", "over", "paid", "paid",
            "paid", "over", "paid", "paid", "none", "paid", "due",
            "paid", "paid", "paid", "due", "paid", "paid", "over"]
    cells = ""
    w, h, g = 70, 40, 6
    for i, s in enumerate(lots):
        c, r = i % 7, i // 7
        x = 10 + c * (w + g); y = 10 + r * (h + g) + (16 if r >= 1 else 0) + (16 if r >= 2 else 0)
        sel = i == 9
        stroke = f'stroke="{t["p"]}" stroke-width="3.5"' if sel else 'stroke="#FFFFFF" stroke-width="1"'
        cells += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5" fill="{MAPC[s]}" {stroke}/>'
        if sel:
            cells += f'<circle cx="{x + w / 2}" cy="{y + h / 2}" r="9" fill="{t["p"]}"/><circle cx="{x + w / 2}" cy="{y + h / 2}" r="3.5" fill="#FFFFFF"/>'
        else:
            cells += f'<text x="{x + w / 2}" y="{y + h / 2 + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="#2A2A28" opacity=".7">{i + 8}</text>'
    svg = f'<svg viewBox="0 0 548 190" role="img" aria-label="Sample dues map" style="width:100%;display:block;border-radius:10px;background:#EEF0EC">{cells}</svg>'
    legend = vtag("Paid", "paid") + vtag("In review", "due") + vtag("Overdue", "over") + vtag("No bill", "gray")
    you = f'<span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:{t["p"]}"><span style="width:12px;height:12px;border-radius:6px;background:{t["p"]}"></span>Selected lot</span>'
    return vcard(f'<div style="display:flex;justify-content:space-between;align-items:center">{eyebrow("Test 2 · Dues map")}{you}</div>{svg}<div style="display:flex;gap:8px;flex-wrap:wrap">{legend}</div>', t)

# ---------- test 3: gate results ----------
def gate_test(t):
    def res(col, icon, title, sub, button):
        return f'<div style="flex:1;border:1px solid {t["line"]};border-radius:14px;overflow:hidden;display:flex;flex-direction:column;background:#FFFFFF"><div style="background:{col};color:#FFFFFF;padding:14px;display:flex;align-items:center;gap:10px">{ico(icon, 26, "#FFFFFF")}<span style="display:flex;flex-direction:column"><span style="font-size:16px;font-weight:800">{title}</span><span style="font-size:12px;opacity:.9">{sub}</span></span></div><div style="padding:12px">{button}</div></div>'
    b1 = f'<span style="display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;background:{t["p"]};color:#FFFFFF;font-size:14px;font-weight:700">Check in</span>'
    b2 = f'<span style="display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;background:#FFFFFF;border:1.5px solid {t["p"]};color:{t["p"]};font-size:14px;font-weight:700">Scan another</span>'
    return vcard(f'{eyebrow("Test 3 · Guard scan results")}<div style="display:flex;gap:12px">{res(S_PAID, I_CHECK, "Valid pass", "Juan Cruz + 1 · Guest", b1)}{res(S_OVER, I_WARN, "Wrong gate", "This pass is for South Gate", b2)}</div>', t)

# ---------- test 4: admin on the web ----------
def admin_test(t):
    dark = t["id"] in ("B", "F")
    sbg = t["pd"] if dark else "#FFFFFF"; sfg = "#FFFFFF" if dark else t["text"]
    abg = "rgba(255,255,255,.14)" if dark else t["tint"]; afg = "#FFFFFF" if dark else t["p"]
    items = ""
    for label, icon, on in [("Dashboard", I_HOME, False), ("Payments", I_BILL, True), ("Gate passes", I_PASS, False), ("Map", I_MAP, False)]:
        st = f"background:{abg};color:{afg};font-weight:700" if on else f"color:{sfg};opacity:{.78 if dark else .85};font-weight:500"
        items += f'<span style="display:flex;align-items:center;gap:8px;height:32px;padding:0 8px;border-radius:8px;font-size:12px;{st}">{ico(icon, 15, "currentColor")}{label}</span>'
    side = f'<div style="width:138px;flex-shrink:0;background:{sbg};border-right:1px solid {t["line"]};padding:12px 8px;display:flex;flex-direction:column;gap:4px">{items}</div>'
    def tile(n, label):
        return f'<span style="flex:1;display:flex;flex-direction:column;padding:8px 10px;border-radius:10px;background:#FFFFFF;border:1px solid {t["line"]}"><span style="font-size:18px;font-weight:800;color:{t["text"]};font-variant-numeric:tabular-nums">{n}</span><span style="font-size:11px;color:{t["mut"]}">{label}</span></span>'
    rowx = f'<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:#FFFFFF;border:1px solid {t["line"]};font-size:12px"><span style="flex:1;display:flex;flex-direction:column"><b style="color:{t["text"]}">Maria Lim · Lot 14</b><span style="color:{t["mut"]};font-variant-numeric:tabular-nums">₱1,500.00 · GCash</span></span>{vtag("In review", "due")}<span style="display:flex;align-items:center;height:30px;padding:0 12px;border-radius:8px;background:{t["p"]};color:#FFFFFF;font-weight:700">Approve</span></div>'
    main = f'<div style="flex:1;min-width:0;background:{t["bg"]};padding:12px;display:flex;flex-direction:column;gap:8px"><span style="font-size:15px;font-weight:800;color:{t["text"]}">Payments</span><div style="display:flex;gap:8px">{tile(5, "To review")}{tile(41, "Paid this month")}{tile(3, "Overdue")}</div>{rowx}</div>'
    return vcard(f'{eyebrow("Test 4 · Admin on the web")}<div style="display:flex;border:1px solid {t["line"]};border-radius:12px;overflow:hidden">{side}{main}</div>', t)

# ---------- numbers ----------
def aa(r, need=4.5):
    return vtag("Passes", "paid") if r >= need else vtag("Fails", "over")
def numbers(t):
    def line(label, val, tg):
        return f'<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid {t["line"]};font-size:13px"><span style="flex:1;color:{t["text"]}">{label}</span><span style="font-weight:700;font-variant-numeric:tabular-nums;color:{t["text"]}">{val}</span><span style="width:84px;flex-shrink:0;display:flex;justify-content:flex-end">{tg}</span></div>'
    r1 = contrast("#FFFFFF", t["p"]); r2 = contrast(t["p"], t["bg"]); r3 = contrast(t["mut"], t["bg"])
    out = line("White text on the brand color", f"{r1:.1f} : 1", aa(r1)) + line("Brand color as text on the background", f"{r2:.1f} : 1", aa(r2)) + line("Grey helper text on the background", f"{r3:.1f} : 1", aa(r3))
    for label, c in [("Brand next to Paid green", S_PAID), ("Brand next to In review amber", S_PEND), ("Brand next to Overdue red", S_OVER)]:
        w, k = apart(t["p"], c)
        out += line(label, "", vtag(w, k, icon=False))
    return vcard(f'{eyebrow("Checks · text needs 4.5 : 1 or more")}<div style="display:flex;flex-direction:column">{out}</div>', t, gap=6)

def swatches(t):
    items = [("Brand", t["p"]), ("Brand dark", t["pd"]), ("Tint", t["tint"]), ("Background", t["bg"]), ("Text", t["text"])]
    if t["accent"]: items.insert(2, ("Brass", t["accent"]))
    out = ""
    for label, c in items:
        out += f'<span style="display:flex;flex-direction:column;gap:4px;font-size:11px;color:{V_MUT}"><span style="width:76px;height:48px;border-radius:10px;background:{c};border:1px solid rgba(0,0,0,.12)"></span><b style="color:{V_INK};font-size:12px">{label}</b>{c}</span>'
    return f'<div style="display:flex;gap:10px">{out}</div>'

def bullets(title, items, col):
    lis = "".join(f'<li style="margin:0 0 5px">{x}</li>' for x in items)
    return f'<div style="flex:1;display:flex;flex-direction:column;gap:8px">{eyebrow(title, col)}<ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.45;color:{V_INK}">{lis}</ul></div>'

TW, TH = 1080, 1290
def theme_sheet(t):
    root = f'''<div style="width:{TW}px;height:{TH}px;background:#FFFFFF;padding:36px;display:flex;flex-direction:column;gap:24px;overflow:hidden">
<div style="display:flex;align-items:flex-end;gap:24px"><div style="flex:1;display:flex;flex-direction:column;gap:6px">{eyebrow("Theme " + t["id"])}<h1 style="font-size:40px;font-weight:800;letter-spacing:-.02em;color:{t["p"]};line-height:1.05">{t["name"]}</h1><p style="font-size:15px;color:{V_MUT};max-width:440px">{t["mood"]}</p></div>{swatches(t)}</div>
<div style="display:flex;gap:32px;align-items:flex-start">
<div style="width:376px;flex-shrink:0;display:flex;flex-direction:column;gap:10px">{eyebrow("Test 1 · Member Home")}{phone_mock(t)}<div style="margin-top:8px">{numbers(t)}</div></div>
<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:20px">
<div style="display:flex;flex-direction:column;gap:14px;padding:16px;border-radius:20px;background:{t["bg"]}">{map_test(t)}{gate_test(t)}{admin_test(t)}</div>
<div style="display:flex;gap:24px;padding:0 4px">{bullets("Why it works", t["good"], "#1F6B3A")}{bullets("Watch out", t["bad"], "#9A3B12")}</div>
</div>
</div>
</div>'''
    return vdoc("Theme " + t["id"] + ": " + t["name"], root, TW, TH)

# ---------- placement board ----------
def pin(n, x=None, y=None):
    pos = f"position:absolute;left:{x}px;top:{y}px;" if x is not None else ""
    return f'<span style="{pos}width:26px;height:26px;border-radius:13px;background:{V_INK};color:#FFFFFF;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 0 0 3px #FFFFFF">{n}</span>'

def rule(n, title, text):
    return f'<div style="display:flex;gap:12px;align-items:flex-start">{pin(n)}<span style="display:flex;flex-direction:column;gap:2px"><b style="font-size:15px;color:{V_INK}">{title}</b><span style="font-size:13.5px;line-height:1.45;color:{V_MUT}">{text}</span></span></div>'

def placement():
    G = "#1E5A3C"; GT = "#E2EEE6"
    bar = lambda w, c="#D9DBD6", h=10: f'<span style="display:block;width:{w};height:{h}px;border-radius:{h // 2}px;background:{c}"></span>'
    skel_card = lambda h: f'<div style="background:#FFFFFF;border:1px solid #DADCD6;border-radius:12px;height:{h}px;padding:12px;display:flex;flex-direction:column;gap:8px">{bar("45%", "#B9BDB6")}{bar("80%")}{bar("62%")}</div>'
    tabs = "".join(f'<span style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px">{ico(i, 18, G if k == 0 else "#8A8F88")}{bar("26px", G if k == 0 else "#C9CCC6", 5)}</span>' for k, i in enumerate([I_HOME, I_PASS, I_BILL, I_MAP, I_USER]))
    zone = lambda top, h, col, label: f'<div style="position:absolute;left:0;right:0;top:{top}px;height:{h}px;background:{col}"></div><span style="position:absolute;right:-118px;top:{top + h / 2 - 9}px;width:106px;font-size:12px;font-weight:700;color:{V_MUT}">{label}</span>'
    ph = f'''<div style="position:relative;width:270px;height:560px;margin-right:118px">
<div style="position:absolute;inset:0;border-radius:34px;border:7px solid {V_INK};overflow:hidden;background:#F4F6F2">
{zone(0, 150, "rgba(185,58,38,.10)", "")}{zone(150, 180, "rgba(183,121,31,.10)", "")}{zone(330, 230, "rgba(30,122,69,.12)", "")}
<div style="position:relative;display:flex;flex-direction:column;height:100%">
<div style="height:52px;display:flex;align-items:center;gap:8px;padding:0 14px;background:rgba(255,255,255,.75)">{ico(I_BACK, 18, V_INK)}{bar("90px", "#9EA39B", 12)}<span style="flex:1"></span>{ico(I_BELL, 18, V_INK)}</div>
<div style="flex:1;padding:12px;display:flex;flex-direction:column;gap:10px">{skel_card(86)}{skel_card(70)}{skel_card(70)}</div>
<div style="padding:10px 12px"><span style="display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;background:{G};color:#FFFFFF;font-size:13px;font-weight:700">Main action</span></div>
<div style="height:54px;display:flex;align-items:center;background:#FFFFFF;border-top:1px solid #DADCD6">{tabs}</div>
</div></div>
<span style="position:absolute;left:284px;top:66px;width:106px;font-size:12px;font-weight:700;color:#9A3B12">Hard to reach</span>
<span style="position:absolute;left:284px;top:232px;width:106px;font-size:12px;font-weight:700;color:#7A5A00">A stretch</span>
<span style="position:absolute;left:284px;top:430px;width:106px;font-size:12px;font-weight:700;color:#1F6B3A">Easy for the thumb</span>
{pin(1, -13, 20)}{pin(2, -13, 88)}{pin(3, -13, 436)}{pin(4, -13, 500)}
</div>'''
    web = f'''<div style="position:relative;width:100%;height:250px;border-radius:14px;border:2px solid {V_INK};overflow:hidden;display:flex;background:#F4F6F2">
<div style="width:120px;background:#FFFFFF;border-right:1px solid #DADCD6;padding:14px 10px;display:flex;flex-direction:column;gap:10px">{bar("70%", "#9EA39B", 12)}<span style="display:block;height:24px;border-radius:7px;background:{GT}"></span>{bar("80%")}{bar("66%")}{bar("74%")}</div>
<div style="flex:1;padding:14px 16px;display:flex;flex-direction:column;gap:10px">
<div style="display:flex;align-items:center">{bar("100px", "#9EA39B", 16)}<span style="flex:1"></span><span style="display:flex;align-items:center;white-space:nowrap;height:30px;padding:0 12px;border-radius:8px;background:{G};color:#FFFFFF;font-size:12px;font-weight:700">Main action</span></div>
<div style="display:flex;gap:8px">{"".join(f'<span style="flex:1;height:44px;border-radius:10px;background:#FFFFFF;border:1px solid #DADCD6"></span>' for _ in range(3))}</div>
<div style="display:flex;gap:6px">{bar("70px", "#C9CCC6", 20)}{bar("70px", "#C9CCC6", 20)}</div>
<div style="flex:1;border-radius:10px;background:#FFFFFF;border:1px solid #DADCD6;padding:10px;display:flex;flex-direction:column;gap:9px">{"".join(f'<div style="display:flex;align-items:center;gap:8px">{bar("30%")}{bar("20%")}<span style="flex:1"></span><span style="display:block;width:46px;height:14px;border-radius:5px;border:1.5px solid {G}"></span></div>' for _ in range(3))}</div>
</div>
{pin(8, 46, 40)}{pin(9, 250, 14)}{pin(10, 290, 172)}
</div>'''
    mix = f'''<div style="display:flex;flex-direction:column;gap:8px"><div style="display:flex;height:34px;border-radius:10px;overflow:hidden;border:1px solid #DADCD6;font-size:12px;font-weight:700"><span style="flex:60;background:#F4F6F2;display:flex;align-items:center;padding-left:12px;color:{V_INK}">60% neutral background</span><span style="flex:30;background:#FFFFFF;border-left:1px solid #DADCD6;display:flex;align-items:center;padding-left:12px;color:{V_INK}">30% cards and menus</span><span style="flex:10;background:{G};display:flex;align-items:center;justify-content:center;color:#FFFFFF">10%</span></div><span style="font-size:13px;color:{V_MUT};line-height:1.45">The brand color is the 10%: main buttons, links and the active tab. Paid, In review and Overdue are a separate set and never count as brand color.</span></div>'''
    root = f'''<div style="width:1280px;height:910px;background:#FFFFFF;padding:40px 44px;display:flex;flex-direction:column;gap:26px;overflow:hidden">
<div style="display:flex;flex-direction:column;gap:6px">{eyebrow("Part 1")}<h1 style="font-size:38px;font-weight:800;letter-spacing:-.02em;color:{V_INK}">Where things go on the screen</h1><p style="font-size:15px;color:{V_MUT};max-width:760px">Ten placement rules from published design guidance. Every screen in every theme follows them, so we only argue about color on the next rows.</p></div>
<div style="display:flex;gap:40px;align-items:flex-start">
<div style="display:flex;flex-direction:column;gap:12px">{eyebrow("On a phone")}{ph}<span style="font-size:12px;color:{V_MUT};max-width:380px;line-height:1.45">About half of people hold their phone in one hand, and about three in four taps are made with a thumb.</span></div>
<div style="flex:1;display:flex;flex-direction:column;gap:14px">
{rule(1, "Top bar: title, back, and rare actions", "The top is the hardest place to reach. Only the title, Back and the bell live there.")}
{rule(2, "Summary before detail", "What you owe and who is coming today sit first on Home.")}
{rule(3, "One main action, in the lower part of the screen", "New gate pass, Send for review and Check in sit where the thumb rests, in the bottom 40%.")}
{rule(4, "Bottom tabs: 3 to 5 places, icon plus label", "We use five: Home, Passes, Bills, Map, Account.")}
{rule(5, "Big tap targets", "Buttons and rows are at least 44 to 48 px tall, with space between them.")}
{rule(6, "Quiet secondary actions", "Cancel pass and Remove are outlined, and sit apart from the main button.")}
{rule(7, "Status is never color alone", "Every status is a tag with a color, an icon and a word. The map has a legend.")}
</div>
<div style="width:400px;display:flex;flex-direction:column;gap:14px">{eyebrow("On a wide screen")}{web}
{rule(8, "Side menu on wide screens", "On a phone the same menu becomes the bottom tabs.")}
{rule(9, "Title top left, main action top right", "Add gate, Publish map and Create HOA sit in the same corner on every page.")}
{rule(10, "Filters above tables, row actions at the row’s end", "Approve and Reject stay beside the row they change.")}
{eyebrow("Color mix")}{mix}
</div>
</div>
<div style="border-top:1px solid {V_LINE};padding-top:14px;font-size:12px;color:{V_MUT};line-height:1.5"><b style="color:{V_INK}">Sources:</b> Smashing Magazine, The Thumb Zone (rules 1, 3 and the one-hand numbers) · UXPin, Mobile Navigation Design 2026 (rules 3, 4, 5, 8) · Vision Australia, the 60-30-10 design rule (color mix) · Red Hat design system, Using color (rule 7 and separate status colors) · Rules 2, 6, 9 and 10 are common dashboard practice and our own call.</div>
</div>'''
    return vdoc("Where things go on the screen", root, 1280, 910)

# ---------- scorecard ----------
def scorecard():
    th = lambda x, w="": f'<th style="text-align:left;padding:10px 12px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:{V_MUT};border-bottom:2px solid {V_INK};{w}">{x}</th>'
    rows = ""
    read = {"A": "Your idea. Works if we accept the Paid overlap.", "B": "My pick. Green, but clear of Paid.", "C": "Runner-up. Fresh, a little less homey.", "D": "Safest, least memorable.", "E": "Drop as a brand color. Fights with Overdue.", "F": "Best for the guard screens."}
    for t in THEMES:
        r1 = contrast("#FFFFFF", t["p"])
        cells = ""
        for c in (S_PAID, S_PEND, S_OVER):
            w, k = apart(t["p"], c)
            cells += f'<td style="padding:10px 12px">{vtag(w, k, icon=False)}</td>'
        pick = f'box-shadow:inset 4px 0 0 {t["p"]};background:#FAFAF7;' if t["id"] == "B" else ""
        rows += f'<tr style="border-bottom:1px solid {V_LINE};{pick}"><td style="padding:10px 12px"><span style="display:flex;align-items:center;gap:10px"><span style="width:30px;height:30px;border-radius:9px;background:{t["p"]}"></span><b style="font-size:15px">{t["id"]} · {t["name"]}</b></span></td><td style="padding:10px 12px;font-weight:700;font-variant-numeric:tabular-nums">{r1:.1f} : 1</td>{cells}<td style="padding:10px 12px;font-size:14px;color:{V_INK}">{read[t["id"]]}</td></tr>'
    q = lambda n, t_: f'<div style="display:flex;gap:10px;align-items:flex-start">{pin(n)}<span style="font-size:14px;line-height:1.45;color:{V_INK}">{t_}</span></div>'
    root = f'''<div style="width:1280px;height:770px;background:#FFFFFF;padding:40px 44px;display:flex;flex-direction:column;gap:22px;overflow:hidden">
<div style="display:flex;flex-direction:column;gap:6px">{eyebrow("Part 3")}<h1 style="font-size:38px;font-weight:800;letter-spacing:-.02em;color:{V_INK}">Scorecard and my pick</h1><p style="font-size:15px;color:{V_MUT};max-width:820px">The contrast numbers are calculated from the colors. The three status columns measure how far the brand color sits from each status color. They are my estimate of how easily the two get confused.</p></div>
<table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr>{th("Theme", "width:230px")}{th("White text on brand")}{th("Next to Paid")}{th("Next to In review")}{th("Next to Overdue")}{th("My read")}</tr></thead><tbody>{rows}</tbody></table>
<div style="display:flex;gap:28px">
<div style="flex:1;border-radius:16px;background:#F7F4EC;padding:20px;display:flex;flex-direction:column;gap:8px">{eyebrow("My pick", "#173B2D")}<b style="font-size:20px;color:#173B2D">B, Pine. Keep your forest idea, one shade deeper.</b><span style="font-size:14px;line-height:1.5;color:{V_INK}">A plain forest green is nearly the same color as Paid and Valid pass, and those two greens appear on almost every screen. Pine is dark enough to stay apart from them. I would take Pine’s green and try it on both the cream and the cooler Forest surfaces. Lagoon is the fallback if green still gets confused with Paid.</span></div>
<div style="flex:1;display:flex;flex-direction:column;gap:10px">{eyebrow("Questions to grill")}
{q(1, "Which two themes stay in the ring?")}
{q(2, "Filled brand header on Home, or a white header with the color only on buttons?")}
{q(3, "Warm cream surfaces (B, E) or cool light grey (A, C, D)?")}
{q(4, "Should guard screens use the brand color, or go Ink for sunlight?")}
{q(5, "hoa-hub serves many HOAs. Is this one brand for all of them? The PRDs do not mention per-HOA colors.")}
</div></div>
</div>'''
    return vdoc("Scorecard and my pick", root, 1280, 770)

# ---------- write files and place boards ----------
put("T0-Placement.dc.html", placement())
for t in THEMES:
    put(t["file"], theme_sheet(t))
put("T9-Scorecard.dc.html", scorecard())

notes["visual-t0"] = {"x": 0, "y": -260, "text": "1. UI placement", "kind": "title1", "maxW": 3400, "page": "visual"}
boards["T0-Placement.dc.html"] = {"x": 0, "y": 0, "w": 1280, "h": 910, "title": "Where things go on the screen", "page": "visual"}
order.append("T0-Placement.dc.html")
ty = 910 + 460
notes["visual-t1"] = {"x": 0, "y": ty - 260, "text": "2. Color themes: the same four tests in each", "kind": "title1", "maxW": 3400, "page": "visual"}
for i, t in enumerate(THEMES):
    boards[t["file"]] = {"x": (i % 3) * (TW + 80), "y": ty + (i // 3) * (TH + 160), "w": TW, "h": TH, "title": "Theme " + t["id"] + " · " + t["name"], "page": "visual"}
    order.append(t["file"])
sy = ty + 2 * (TH + 160) + 300
notes["visual-t2"] = {"x": 0, "y": sy - 260, "text": "3. Scorecard", "kind": "title1", "maxW": 3400, "page": "visual"}
boards["T9-Scorecard.dc.html"] = {"x": 0, "y": sy, "w": 1280, "h": 770, "title": "Scorecard and my pick", "page": "visual"}
order.append("T9-Scorecard.dc.html")
notes["visual-q"] = {"x": 1360, "y": 0, "w": 380, "text": "Visual design (rev 1):\n• Layout rules come first and are the same in every theme.\n• Six themes: your forest green plus five alternatives. Each runs the same four tests: Member Home, dues map, guard scan results, admin on the web.\n• Status colors (Paid, In review, Overdue) are identical in every theme, so you can see where a brand color fights with them.\n• Screens reuse wireframe content only. Nothing new from outside the PRDs.\n• Type is Plus Jakarta Sans in all six so color is the only thing changing.", "fill": "orange", "page": "visual"}
