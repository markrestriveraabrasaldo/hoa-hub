# Part 4 of the Visual design page: three directions that try not to look generic.
# exec'd from gen.py after theme.py.

DP = "#173B2D"; DCREAM = "#F7F4EC"; DINK = "#1B211D"; DMUT = "#5E6259"; DLINE = "#D5CFBF"; DGOLD = "#E3BE62"; DBRASS = "#8A6A1F"
D_GREEN = "#1F6B3A"; D_AMBER = "#8A6200"; D_RED = "#A33A1E"; D_BLUE = "#1F4499"

def ddoc(title, root, w, h, fonts, family):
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
<link href="https://fonts.googleapis.com/css2?{fonts}&display=swap" rel="stylesheet">
<style>
body{{margin:0;font-family:{family};color:{DINK}}}
*{{box-sizing:border-box}}
h1,h2,h3,p{{margin:0}}
</style>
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

def qr2(size, color=DINK):
    rnd = random.Random(7)
    n = 21
    rects = []
    def finder(x0, y0):
        for y in range(7):
            for x in range(7):
                if x in (0, 6) or y in (0, 6) or (2 <= x <= 4 and 2 <= y <= 4): rects.append((x0 + x, y0 + y))
    finder(0, 0); finder(14, 0); finder(0, 14)
    for y in range(n):
        for x in range(n):
            if (x < 8 and y < 8) or (x > 12 and y < 8) or (x < 8 and y > 12): continue
            if rnd.random() < 0.45: rects.append((x, y))
    r = "".join(f'<rect x="{x}" y="{y}" width="1" height="1"/>' for x, y in rects)
    return f'<svg role="img" aria-label="QR code" width="{size}" height="{size}" viewBox="0 0 {n} {n}" style="display:block;fill:{color};flex-shrink:0" shape-rendering="crispEdges">{r}</svg>'

def dframe(inner, bg=DCREAM):
    return f'<div style="width:376px;height:756px;flex-shrink:0;border-radius:40px;border:8px solid #1B1D1F;overflow:hidden;display:flex;flex-direction:column;background:{bg};position:relative">{inner}</div>'

DTABS = [("Home", I_HOME), ("Passes", I_PASS), ("Bills", I_BILL), ("Map", I_MAP), ("Account", I_USER)]

def dsheet(code, name, idea, fonts_label, phones, changed, risk, fonts, family, file):
    lis = "".join(f'<li style="margin:0 0 8px">{x}</li>' for x in changed)
    side = f'''<div style="width:240px;flex-shrink:0;display:flex;flex-direction:column;gap:18px;font-family:'Barlow',system-ui,sans-serif">
<div style="display:flex;flex-direction:column;gap:8px"><span style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:{D_GREEN}">What is different</span><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.45;color:{DINK}">{lis}</ul></div>
<div style="display:flex;flex-direction:column;gap:8px"><span style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:{D_RED}">Risk</span><span style="font-size:14px;line-height:1.45;color:{DINK}">{risk}</span></div>
<div style="display:flex;flex-direction:column;gap:4px;border-top:1px solid {DLINE};padding-top:14px"><span style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:{DMUT}">Type</span><span style="font-size:14px;color:{DINK}">{fonts_label}</span></div>
</div>'''
    root = f'''<div style="width:1120px;height:980px;background:#FFFFFF;padding:36px;display:flex;flex-direction:column;gap:22px;overflow:hidden">
<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:{DMUT}">Direction {code}</span><h1 style="font-size:40px;font-weight:800;letter-spacing:-.01em;color:{DP};line-height:1.05">{name}</h1><p style="font-size:16px;color:{DMUT};max-width:760px;line-height:1.4">{idea}</p></div>
<div style="display:flex;gap:28px;align-items:flex-start">{phones[0]}{phones[1]}{side}</div>
</div>'''
    put(file, ddoc("Direction " + code + ": " + name, root, 1120, 980, fonts + "&family=Barlow:wght@400;500;600;700", family))

# =====================================================================
# Direction 1: Site plan
# =====================================================================
MONO1 = "'IBM Plex Mono',ui-monospace,monospace"
def plan(vh, show_route=True):
    lw, lh = 36.5, 40
    out = f'<rect x="0" y="0" width="360" height="{vh}" fill="#EFEBDD"/>'
    # faint drafting grid
    for gx in range(0, 361, 20): out += f'<path d="M{gx} 0V{vh}" stroke="{DP}" stroke-width=".4" opacity=".10"/>'
    for gy in range(0, vh + 1, 20): out += f'<path d="M0 {gy}H360" stroke="{DP}" stroke-width=".4" opacity=".10"/>'
    n = 1
    rows = [54, 94, 162, 202]
    for ri, y in enumerate(rows):
        if y + lh > vh: continue
        for side in (0, 1):
            for c in range(4):
                x = (20 if side == 0 else 194) + c * lw
                mine = (ri == 1 and side == 1 and c == 1)
                fill = DP if mine else "#FBF9F2"
                out += f'<rect x="{x}" y="{y}" width="{lw}" height="{lh}" fill="{fill}" stroke="{DP}" stroke-width="1"/>'
                tc = "#FFFFFF" if mine else DP
                label = "14" if mine else str(n if n < 14 else n + 1)
                out += f'<text x="{x + lw / 2}" y="{y + lh / 2 + 3.5}" text-anchor="middle" font-family="{MONO1}" font-size="{11 if mine else 8.5}" font-weight="{700 if mine else 400}" fill="{tc}" opacity="{1 if mine else .65}">{label}</text>'
                n += 1
    out += f'<text x="20" y="150" font-family="{MONO1}" font-size="8" letter-spacing="2" fill="{DP}" opacity=".8">NARRA ST</text>'
    out += f'<text x="174" y="120" font-family="{MONO1}" font-size="8" letter-spacing="2" fill="{DP}" opacity=".8" transform="rotate(-90 174 120)">ACACIA AVE</text>'
    # gate
    out += f'<rect x="160" y="30" width="8" height="8" fill="{DP}"/><rect x="192" y="30" width="8" height="8" fill="{DP}"/><path d="M168 34H192" stroke="{DP}" stroke-width="2" stroke-dasharray="3 3"/>'
    out += f'<text x="206" y="37" font-family="{MONO1}" font-size="8.5" font-weight="600" letter-spacing="1.5" fill="{DP}">NORTH GATE</text>'
    if show_route:
        out += f'<path d="M180 40V147H249V136" fill="none" stroke="{DBRASS}" stroke-width="2.5" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="180" cy="40" r="3.5" fill="{DBRASS}"/>'
    # north arrow
    out += f'<g transform="translate(334 34)"><circle r="13" fill="none" stroke="{DP}" stroke-width="1"/><path d="M0 -9L4.5 6L0 3L-4.5 6Z" fill="{DP}"/><text y="-16" text-anchor="middle" font-family="{MONO1}" font-size="8" font-weight="600" fill="{DP}">N</text></g>'
    return f'<svg viewBox="0 0 360 {vh}" role="img" aria-label="Site plan with your lot marked" style="display:block;width:100%;flex-shrink:0">{out}</svg>'

def cell(label, value, flex=1, mono=False, border=True):
    b = f"border-left:1px solid {DINK};" if border else ""
    ff = f"font-family:{MONO1};font-size:17px;font-weight:600" if mono else "font-size:19px;font-weight:700"
    return f'<span style="flex:{flex};{b}padding:7px 10px;display:flex;flex-direction:column;gap:1px;min-width:0"><span style="font-family:{MONO1};font-size:9px;letter-spacing:.12em;color:{DMUT}">{label}</span><span style="{ff};color:{DINK};white-space:nowrap">{value}</span></span>'

def stamp1(text, col, icon):
    return f'<span style="display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 7px;border:1.5px solid {col};color:{col};font-family:{MONO1};font-size:10.5px;font-weight:600;letter-spacing:.06em;white-space:nowrap">{ico(icon, 12, col)}{text}</span>'

def logrow1(time, io, name, sub, status, col):
    return f'<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid {DLINE}"><span style="width:64px;flex-shrink:0;font-family:{MONO1};font-size:11px;color:{DMUT};line-height:1.3">{time}<br><b style="color:{DINK}">{io}</b></span><span style="flex:1;min-width:0;display:flex;flex-direction:column"><span style="font-size:16px;font-weight:700;color:{DINK}">{name}</span><span style="font-size:13px;color:{DMUT}">{sub}</span></span><span style="font-family:{MONO1};font-size:10.5px;font-weight:600;letter-spacing:.04em;color:{col};text-align:right">{status}</span></div>'

def d1_home():
    tabs = ""
    for i, (label, icon) in enumerate(DTABS):
        on = i == 0
        tabs += f'<span style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border-top:3px solid {DP if on else "transparent"};color:{DP if on else DMUT};font-size:11.5px;font-weight:{700 if on else 500}">{ico(icon, 19, "currentColor")}{label}</span>'
    return dframe(f'''
<div style="flex-shrink:0;height:44px;display:flex;align-items:center;padding:0 14px 0 16px;background:#FBF9F2;border-bottom:1.5px solid {DINK}"><span style="flex:1;font-size:14px;font-weight:700;letter-spacing:.1em;color:{DP}">GREENFIELD VILLAGE</span>{ico(I_BELL, 22, DINK)}</div>
<div style="flex-shrink:0">{plan(214)}</div>
<div style="flex-shrink:0;display:flex;border-top:1.5px solid {DINK};border-bottom:1.5px solid {DINK};background:#FBF9F2">{cell("RESIDENT", "Ana Reyes", 2.2, border=False)}{cell("PHASE", "02", 1, True)}{cell("LOT", "14", 1, True)}</div>
<div style="flex:1;min-height:0;padding:12px 16px 0;display:flex;flex-direction:column;gap:10px">
<div style="display:flex;align-items:flex-end;gap:10px"><span style="flex:1;display:flex;flex-direction:column"><span style="font-family:{MONO1};font-size:10px;letter-spacing:.12em;color:{DMUT}">DUES · DECEMBER 2026</span><span style="font-size:38px;font-weight:700;line-height:1.05;color:{DINK};font-variant-numeric:tabular-nums">₱1,500.00</span></span><span style="display:flex;flex-direction:column;align-items:flex-end;gap:7px;padding-bottom:5px">{stamp1("DUE DEC 15", D_AMBER, I_CLOCK)}<span style="font-size:15px;font-weight:700;color:{DP};border-bottom:2px solid {DP}">Pay dues</span></span></div>
<div style="display:flex;flex-direction:column"><div style="display:flex;justify-content:space-between;align-items:baseline;padding-bottom:6px"><span style="font-family:{MONO1};font-size:10px;letter-spacing:.12em;color:{DMUT}">GATE LOG · TODAY</span><span style="font-size:13px;font-weight:700;color:{DP}">See all</span></div>
{logrow1("2:14 PM", "IN", "Juan Cruz +1", "Guest · North Gate", "INSIDE", D_BLUE)}
{logrow1("DEC 12", "—", "BuildRight crew", "Construction", "NEEDS<br>APPROVAL", D_AMBER)}
{logrow1("1:20 PM", "OUT", "Lalamove rider", "Delivery · North Gate", "LEFT", DMUT)}
</div></div>
<div style="flex-shrink:0;padding:10px 16px 12px"><span style="display:flex;align-items:center;justify-content:center;gap:8px;height:52px;border-radius:4px;background:{DP};color:#FFFFFF;font-size:17px;font-weight:700;letter-spacing:.02em">{ico(I_PLUS, 20, "#FFFFFF")}New gate pass</span></div>
<div style="flex-shrink:0;height:60px;display:flex;background:#FBF9F2;border-top:1px solid {DINK}">{tabs}</div>''', "#F7F4EC")

def d1_pass():
    return dframe(f'''
<div style="flex-shrink:0;height:52px;display:flex;align-items:center;gap:8px;padding:0 12px;border-bottom:1.5px solid {DINK};background:#FBF9F2">{ico(I_BACK, 22, DINK)}<span style="font-size:18px;font-weight:700;flex:1">Gate pass</span>{stamp1("VALID", D_GREEN, I_CHECK)}</div>
<div style="flex-shrink:0;border-bottom:1.5px solid {DINK}">{plan(160)}</div>
<div style="flex-shrink:0;display:flex;border-bottom:1px solid {DINK};background:#FBF9F2">{cell("VISITOR", "Juan Cruz +1", 2, border=False)}{cell("PEOPLE", "02", 1, True)}</div>
<div style="flex-shrink:0;display:flex;border-bottom:1.5px solid {DINK};background:#FBF9F2">{cell("VALID", "Today 2:00–8:00 PM", 2, border=False)}{cell("GATE", "North", 1)}</div>
<div style="flex:1;min-height:0;padding:18px 16px 0;display:flex;flex-direction:column;gap:16px">
<div style="display:flex;gap:16px;align-items:center"><div style="padding:8px;background:#FFFFFF;border:1.5px solid {DINK}">{qr2(136)}</div><div style="display:flex;flex-direction:column;gap:6px"><span style="font-family:{MONO1};font-size:10px;letter-spacing:.12em;color:{DMUT}">BACKUP CODE</span><span style="font-family:{MONO1};font-size:21px;font-weight:600;color:{DINK};line-height:1.15">K7Q2<br>M9XD</span><span style="font-size:13px;color:{DMUT};line-height:1.35">The guard scans this at North Gate.</span></div></div>
<div style="display:flex;gap:22px;font-size:15px;font-weight:700"><span style="color:{DP};border-bottom:2px solid {DP}">Change pass</span><span style="color:{D_RED};border-bottom:2px solid {D_RED}">Cancel pass</span></div>
<span style="font-size:13px;color:{DMUT};line-height:1.4">The dashed line is the route your visitor follows from the gate to your lot.</span>
</div>
<div style="flex-shrink:0;padding:10px 16px 18px"><span style="display:flex;align-items:center;justify-content:center;gap:8px;height:52px;border-radius:4px;background:{DP};color:#FFFFFF;font-size:17px;font-weight:700;letter-spacing:.02em">{ico(I_SHARE, 20, "#FFFFFF")}Share link</span></div>''', "#F7F4EC")

dsheet("1", "Site plan", "The subdivision plan is the brand. Home opens on the drawing of your village with your lot filled in, and every screen borrows from a surveyor’s sheet: ruled cells, lot numbers, a north arrow.",
       "Barlow Semi Condensed, the look of road and gate signs, with IBM Plex Mono for lot numbers and times.",
       [d1_home(), d1_pass()],
       ["The first thing you see is your own village, not a colored banner.", "No cards. Ruled lines and cells, like the title block on a plan.", "Icons only in the tabs and on status.", "The pass shows the route from the gate to the lot.", "Statuses look like inked stamps, not soft pills."],
       "It depends on each HOA having a traced map. The Map PRD covers that, but Home needs a fallback for an HOA whose map is not published yet.",
       "family=Barlow+Semi+Condensed:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600;700", "'Barlow Semi Condensed','Barlow',system-ui,sans-serif", "D1-SitePlan.dc.html")

# =====================================================================
# Direction 2: Paper pass
# =====================================================================
MONO2 = "'DM Mono',ui-monospace,monospace"
MANILA = "#EDE6D3"
def leader(a, b, bold=False):
    w = 800 if bold else 500
    return f'<div style="display:flex;align-items:baseline;gap:6px;font-size:{17 if bold else 15}px;font-weight:{w};color:{DINK}"><span>{a}</span><span style="flex:1;border-bottom:2px dotted #B9B19C;transform:translateY(-3px)"></span><span style="font-family:{MONO2};font-weight:500;font-size:{18 if bold else 15}px">{b}</span></div>'

def zigzag(w=328, col="#FFFFFF"):
    pts = "0,0 "
    x = 0
    while x < w:
        pts += f"{x + 6},7 {x + 12},0 "; x += 12
    return f'<svg viewBox="0 0 {w} 7" preserveAspectRatio="none" style="display:block;width:100%;height:7px"><polygon points="{pts}" fill="{col}"/></svg>'

def rubber(text, col, rot, icon=None):
    i = ico(icon, 15, col) if icon else ""
    return f'<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border:2.5px solid {col};border-radius:4px;color:{col};font-size:13px;font-weight:800;letter-spacing:.08em;transform:rotate({rot}deg);white-space:nowrap;opacity:.92">{i}{text}</span>'

def stub(time, io, name, sub, status, col):
    notch = lambda pos: f'<span style="position:absolute;left:67px;{pos}:-6px;width:12px;height:12px;border-radius:6px;background:{MANILA}"></span>'
    return f'<div style="position:relative;display:flex;align-items:stretch;background:#FFFFFF;box-shadow:0 1px 0 rgba(0,0,0,.08)">{notch("top")}{notch("bottom")}<span style="width:73px;flex-shrink:0;padding:13px 0 13px 12px;font-family:{MONO2};font-size:11px;color:{DMUT};line-height:1.35;border-right:2px dashed #CFC8B4">{time}<br><b style="color:{DINK};font-weight:500;font-size:13px">{io}</b></span><span style="flex:1;min-width:0;padding:12px 12px;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:800;color:{DINK}">{name}</span><span style="font-size:12.5px;color:{DMUT}">{sub}</span></span><span style="align-self:center;padding-right:12px;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:{col};text-align:right">{status}</span></div>'

def d2_home():
    tabs = ""
    for i, (label, icon) in enumerate(DTABS):
        on = i == 0
        st = f"background:{DP};color:#FFFFFF;" if on else f"color:{DINK};"
        tabs += f'<span style="flex:1;margin:7px 3px;border-radius:4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;{st}font-size:11px;font-weight:{800 if on else 600}">{ico(icon, 18, "currentColor")}{label}</span>'
    return dframe(f'''
<div style="flex-shrink:0;padding:24px 16px 18px;display:flex;flex-direction:column;gap:4px"><div style="display:flex;align-items:center"><span style="flex:1;font-size:11px;font-weight:800;letter-spacing:.14em;color:{DP}">GREENFIELD VILLAGE HOA</span>{ico(I_BELL, 22, DINK)}</div><span style="font-size:34px;font-weight:800;letter-spacing:-.02em;line-height:1.1;color:{DINK}">Friday, Dec 11</span><span style="font-size:14px;color:{DMUT}">Ana Reyes · Phase 2, Lot 14</span></div>
<div style="flex:1;min-height:0;padding:0 16px;display:flex;flex-direction:column;gap:22px">
<div style="position:relative;filter:drop-shadow(0 2px 3px rgba(40,30,10,.14))"><div style="background:#FFFFFF;padding:14px 14px 12px;display:flex;flex-direction:column;gap:9px"><span style="font-size:10.5px;font-weight:800;letter-spacing:.14em;color:{DMUT}">STATEMENT OF DUES</span>{leader("December dues", "₱1,500.00")}{leader("Paid", "₱0.00")}<div style="border-top:1.5px solid {DINK};padding-top:8px">{leader("You owe", "₱1,500.00", True)}</div><span style="align-self:flex-start;margin-top:2px;font-size:15px;font-weight:800;color:{DP};border-bottom:2.5px solid {DP}">Pay dues</span></div>{zigzag()}<span style="position:absolute;right:10px;bottom:16px">{rubber("DUE DEC 15", D_AMBER, -7, I_CLOCK)}</span></div>
<div style="display:flex;flex-direction:column;gap:7px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:10.5px;font-weight:800;letter-spacing:.14em;color:{DMUT}">TODAY AT THE GATE</span><span style="font-size:13px;font-weight:800;color:{DP}">See all</span></div>
{stub("2:14 PM", "IN", "Juan Cruz +1", "Guest · North Gate", "Inside", D_BLUE)}
{stub("Dec 12", "—", "BuildRight crew", "Construction", "Needs<br>approval", D_AMBER)}
{stub("1:20 PM", "OUT", "Lalamove rider", "Delivery · North Gate", "Left", DMUT)}
</div></div>
<div style="flex-shrink:0;padding:10px 16px 10px"><span style="display:flex;align-items:center;justify-content:center;gap:8px;height:52px;border-radius:4px;background:{DINK};color:#FFFFFF;font-size:16px;font-weight:800">{ico(I_PLUS, 20, "#FFFFFF")}New gate pass</span></div>
<div style="flex-shrink:0;height:62px;display:flex;padding:0 4px;background:#FFFFFF;border-top:1px solid #CFC8B4">{tabs}</div>''', MANILA)

def d2_pass():
    lab = lambda l, v: f'<span style="flex:1;display:flex;flex-direction:column;gap:2px"><span style="font-family:{MONO2};font-size:9.5px;letter-spacing:.12em;color:{DGOLD}">{l}</span><span style="font-size:17px;font-weight:800;color:#FFFFFF;white-space:nowrap">{v}</span></span>'
    notch = lambda side: f'<span style="position:absolute;{side}:-11px;top:-11px;width:22px;height:22px;border-radius:11px;background:{MANILA}"></span>'
    return dframe(f'''
<div style="flex-shrink:0;height:52px;display:flex;align-items:center;gap:8px;padding:0 12px">{ico(I_BACK, 22, DINK)}<span style="font-size:17px;font-weight:800;flex:1">Pass ready</span></div>
<div style="flex:1;min-height:0;padding:4px 20px 0;display:flex;flex-direction:column;gap:16px">
<div style="filter:drop-shadow(0 6px 10px rgba(40,30,10,.20));display:flex;flex-direction:column">
<div style="background:{DP};border-radius:14px 14px 0 0;padding:16px 18px 18px;display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:11px;font-weight:800;letter-spacing:.18em;color:{DGOLD}">GATE PASS</span><span style="font-family:{MONO2};font-size:11px;color:#FFFFFF;opacity:.85">GREENFIELD VILLAGE</span></div>
<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:34px;font-weight:800;letter-spacing:-.02em;line-height:1.05;color:#FFFFFF">Juan Cruz +1</span><span style="font-size:13.5px;color:#FFFFFF;opacity:.85">Guest · going to Phase 2, Lot 14</span></div>
<div style="display:flex;gap:10px">{lab("DATE", "Dec 11")}{lab("TIME", "2–8 PM")}{lab("GATE", "North")}</div></div>
<div style="position:relative;height:0;border-top:2px dashed {MANILA};background:{DP}">{notch("left")}{notch("right")}</div>
<div style="background:#FFFFFF;border-radius:0 0 14px 14px;padding:16px 18px;display:flex;align-items:center;gap:16px">{qr2(138)}<div style="flex:1;display:flex;flex-direction:column;gap:10px;align-items:flex-start"><span style="display:flex;flex-direction:column"><span style="font-family:{MONO2};font-size:9.5px;letter-spacing:.12em;color:{DMUT}">ADMIT</span><span style="font-size:40px;font-weight:800;line-height:1;color:{DINK}">2</span></span>{rubber("VALID", D_GREEN, -6, I_CHECK)}</div></div>
</div>
<div style="display:flex;flex-direction:column;gap:2px;align-items:center"><span style="font-family:{MONO2};font-size:9.5px;letter-spacing:.12em;color:{DMUT}">BACKUP CODE</span><span style="font-family:{MONO2};font-size:22px;font-weight:500;letter-spacing:.1em;color:{DINK}">K7Q2-M9XD</span></div>
<div style="display:flex;justify-content:center;gap:26px;font-size:15px;font-weight:800"><span style="color:{DP};border-bottom:2.5px solid {DP}">Change pass</span><span style="color:{D_RED};border-bottom:2.5px solid {D_RED}">Cancel pass</span></div>
</div>
<div style="flex-shrink:0;padding:10px 16px 18px;display:flex;flex-direction:column;gap:8px"><span style="display:flex;align-items:center;justify-content:center;gap:8px;height:52px;border-radius:4px;background:{DINK};color:#FFFFFF;font-size:16px;font-weight:800">{ico(I_SHARE, 20, "#FFFFFF")}Share link</span><span style="font-size:12.5px;color:{DMUT};text-align:center">Send it by Messenger, Viber or SMS.</span></div>''', MANILA)

dsheet("2", "Paper pass", "The app looks like the paper it replaces. Dues read like a statement with a torn edge and an inked stamp, and a gate pass is a real ticket you could hand to a guard.",
       "Archivo, a sturdy form-and-receipt face, with DM Mono for amounts, times and codes.",
       [d2_home(), d2_pass()],
       ["Two shapes you remember: the receipt and the ticket.", "Statuses are rubber stamps, tilted, in one ink color each.", "Dotted leaders line up names and amounts, like a real statement.", "The main button is black ink, so green is kept for the pass itself.", "The date leads Home, because passes and dues are about today."],
       "Skeuomorphic touches can turn cute or dated if we overdo them. It needs restraint: two paper shapes at most, and plain lists everywhere else.",
       "family=Archivo:wght@400;500;600;700;800&family=DM+Mono:wght@400;500", "'Archivo',system-ui,sans-serif", "D2-PaperPass.dc.html")

# =====================================================================
# Direction 3: Plain talk
# =====================================================================
def say(dot, html):
    return f'<div style="display:flex;gap:12px;align-items:flex-start;padding:11px 0;border-top:1.5px solid {DLINE}"><span style="width:10px;height:10px;margin-top:7px;flex-shrink:0;background:{dot}"></span><span style="flex:1;font-size:16.5px;line-height:1.3;color:{DINK}">{html}</span>{ico(I_CHEV, 18, DMUT)}</div>'

def d3_home():
    tabs = ""
    for i, (label, icon) in enumerate(DTABS):
        on = i == 0
        tabs += f'<span style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:{DINK if on else DMUT};font-size:12px;font-weight:{800 if on else 500}">{ico(icon, 19, "currentColor")}<span style="border-bottom:2.5px solid {DINK if on else "transparent"};padding-bottom:1px">{label}</span></span>'
    return dframe(f'''
<div style="flex-shrink:0;background:{DP};padding:20px 20px 26px;display:flex;flex-direction:column;gap:22px">
<div style="display:flex;align-items:center;color:#FFFFFF"><span style="flex:1;font-size:13.5px;font-weight:600;opacity:.85">Greenfield Village · Phase 2, Lot 14</span>{ico(I_BELL, 22, "#FFFFFF")}</div>
<span style="font-size:46px;font-weight:800;letter-spacing:-.03em;line-height:.98;color:#FFFFFF">Ana, you owe <span style="color:{DGOLD}">₱1,500</span> by Dec&nbsp;15.</span>
<span style="align-self:flex-start;font-size:18px;font-weight:700;color:#FFFFFF;border-bottom:3px solid {DGOLD};padding-bottom:2px">Pay dues</span>
</div>
<div style="flex:1;min-height:0;padding:18px 20px 0;display:flex;flex-direction:column;gap:10px">
<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:27px;font-weight:800;letter-spacing:-.02em;color:{DINK}">3 passes today</span><span style="font-size:14px;font-weight:700;color:{DP}">See all</span></div>
<div style="display:flex;flex-direction:column">
{say(D_BLUE, "<b>Juan Cruz +1</b> is inside. In at 2:14 PM, North Gate.")}
{say(D_AMBER, "<b>BuildRight crew</b> needs approval for Dec 12.")}
{say("#9A9A92", "<b>Lalamove rider</b> left at 1:20 PM.")}
</div></div>
<div style="flex-shrink:0;padding:10px 20px 12px"><span style="display:flex;align-items:center;justify-content:space-between;height:58px;padding:0 22px;border-radius:29px;background:{DINK};color:#FFFFFF;font-size:19px;font-weight:700">New gate pass{ico(I_PLUS, 24, DGOLD)}</span></div>
<div style="flex-shrink:0;height:60px;display:flex;border-top:1.5px solid {DLINE}">{tabs}</div>''', DCREAM)

def d3_pass():
    return dframe(f'''
<div style="flex-shrink:0;height:52px;display:flex;align-items:center;padding:0 14px">{ico(I_BACK, 24, DINK)}</div>
<div style="flex:1;min-height:0;padding:0 20px;display:flex;flex-direction:column;gap:18px">
<div style="display:flex;flex-direction:column;gap:8px"><span style="font-size:46px;font-weight:800;letter-spacing:-.03em;line-height:.98;color:{DP}">Juan Cruz +1</span><span style="font-size:21px;font-weight:500;line-height:1.25;color:{DINK}">can come in through <b>North Gate</b> today, 2:00 to 8:00 PM.</span></div>
<div style="align-self:stretch;background:{DP};border-radius:28px;padding:22px;display:flex;flex-direction:column;align-items:center;gap:14px"><div style="background:#FFFFFF;border-radius:14px;padding:14px">{qr2(176)}</div><span style="font-size:22px;font-weight:700;letter-spacing:.16em;color:#FFFFFF">K7Q2-M9XD</span></div>
<div style="display:flex;align-items:center;gap:8px;font-size:16.5px;color:{DINK}">{ico(I_CHECK, 20, D_GREEN)}<span><b style="color:{D_GREEN}">Valid.</b> 2 people, not checked in yet.</span></div>
<div style="display:flex;gap:24px;font-size:16.5px;font-weight:700"><span style="color:{DP};border-bottom:2.5px solid {DP}">Change pass</span><span style="color:{D_RED};border-bottom:2.5px solid {D_RED}">Cancel pass</span></div>
</div>
<div style="flex-shrink:0;padding:10px 20px 20px"><span style="display:flex;align-items:center;justify-content:space-between;height:58px;padding:0 22px;border-radius:29px;background:{DINK};color:#FFFFFF;font-size:19px;font-weight:700">Share link{ico(I_SHARE, 22, DGOLD)}</span></div>''', DCREAM)

dsheet("3", "Plain talk", "The app talks like a neighbor. Each screen says its one important thing as a full sentence in very large type, and almost everything else is removed.",
       "Bricolage Grotesque, a friendly face with odd, hand-cut details, used large.",
       [d3_home(), d3_pass()],
       ["One sentence carries the screen. No cards, no labels, no tiles.", "Statuses are written out in words, with a small color mark.", "Type does the work that icons and boxes did before.", "Fastest to read for older residents and in bright light.", "The lightest to build and to keep consistent."],
       "It has less room for dense data. Bills history and admin tables still need a normal, tighter layout, so this is a voice for the member app more than for the back office.",
       "family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,500;12..96,700;12..96,800", "'Bricolage Grotesque',system-ui,sans-serif", "D3-PlainTalk.dc.html")

# ---------- place on the Visual design page ----------
dy = sy + 770 + 460
notes["visual-t3"] = {"x": 0, "y": dy - 260, "text": "4. Three directions that try not to look generic (all in Pine)", "kind": "title1", "maxW": 3400, "page": "visual"}
for i, (f, tt) in enumerate([("D1-SitePlan.dc.html", "Direction 1 · Site plan"), ("D2-PaperPass.dc.html", "Direction 2 · Paper pass"), ("D3-PlainTalk.dc.html", "Direction 3 · Plain talk")]):
    boards[f] = {"x": i * (1120 + 80), "y": dy, "w": 1120, "h": 980, "title": tt, "page": "visual"}
    order.append(f)
notes["visual-q2"] = {"x": 3 * 1200 + 20, "y": dy, "w": 400, "text": "Why round 1 looked generated:\n• The same rounded white card for everything.\n• Icons in tinted squares, used as decoration.\n• Colored header with an overlapping card.\n• Uppercase mini labels and pill tags everywhere.\n• A default startup typeface.\n• Nothing that could only belong to an HOA.\n\nThese three start from HOA objects instead: the site plan, the paper pass and receipt, and plain neighborly speech.\n\nWhat would help most from you: a real subdivision plan, an HOA logo or gate photo, and one or two apps whose look you like.", "fill": "orange", "page": "visual"}
