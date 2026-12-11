# Hand-finished Paper pass screens. exec'd from gen.py when SKIN == "paper".
PINK = "#1B211D"; MANILA = BG; GOLD = "#E3BE62"

def pp_leader(a, b, bold=False):
    return f'<div style="display:flex;align-items:baseline;gap:6px;font-size:{18 if bold else 16}px;font-weight:{800 if bold else 500};color:{PINK}"><span>{a}</span><span style="flex:1;border-bottom:2px dotted #B9B19C;transform:translateY(-3px)"></span><span style="font-family:{MONO};font-weight:500;font-size:{19 if bold else 16}px">{b}</span></div>'

def pp_zigzag(w=358):
    pts = "0,0 "; x = 0
    while x < w:
        pts += f"{x + 6},7 {x + 12},0 "; x += 12
    return f'<svg viewBox="0 0 {w} 7" preserveAspectRatio="none" aria-hidden="true" style="display:block;width:100%;height:7px"><polygon points="{pts}" fill="#FFFFFF"/></svg>'

def pp_rubber(text, col, rot, icon=None, size=14):
    i = ico(icon, size + 2, col) if icon else ""
    return f'<span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border:2.5px solid {col};border-radius:4px;color:{col};font-size:{size}px;font-weight:800;letter-spacing:.08em;transform:rotate({rot}deg);white-space:nowrap;opacity:.92">{i}{text}</span>'

def pp_stub(time, io, name, sub, status, col, href):
    notch = lambda pos: f'<span style="position:absolute;left:73px;{pos}:-6px;width:12px;height:12px;border-radius:50%;background:{MANILA}"></span>'
    return f'<a href="{href}" style="position:relative;display:flex;align-items:stretch;background:#FFFFFF;box-shadow:0 1px 0 rgba(0,0,0,.08);text-decoration:none;color:{PINK}">{notch("top")}{notch("bottom")}<span style="width:79px;flex-shrink:0;padding:14px 0 14px 12px;font-family:{MONO};font-size:11.5px;color:{MUT};line-height:1.35;border-right:2px dashed #CFC8B4">{time}<br><b style="color:{PINK};font-weight:500;font-size:14px">{io}</b></span><span style="flex:1;min-width:0;padding:13px 12px;display:flex;flex-direction:column;gap:1px"><span style="font-size:16px;font-weight:800">{name}</span><span style="font-size:13px;color:{MUT}">{sub}</span></span><span style="align-self:center;padding-right:12px;font-size:11px;font-weight:800;letter-spacing:.06em;color:{col};text-align:right">{status}</span></a>'

pp_cap = lambda t, col=MUT: f'<span style="font-size:10.5px;font-weight:800;letter-spacing:.14em;color:{col}">{t}</span>'
pp_link = lambda t, href, col=ACC: f'<a href="{href}" style="font-size:16px;font-weight:800;color:{col};text-decoration:none;border-bottom:2.5px solid {col}">{t}</a>'

pp_home = f'''<div style="width:390px;height:844px;display:flex;flex-direction:column;background:{MANILA};overflow:hidden">
<header style="flex-shrink:0;padding:22px 8px 16px 16px;display:flex;flex-direction:column;gap:2px"><div style="display:flex;align-items:center"><span style="flex:1;font-size:11px;font-weight:800;letter-spacing:.14em;color:{ACC}">GREENFIELD VILLAGE HOA</span><a href="M12-Notifications.dc.html" aria-label="Notifications" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;color:{PINK}">{ico(I_BELL, 24, PINK)}</a></div><span style="font-size:36px;font-weight:800;letter-spacing:-.02em;line-height:1.1;color:{PINK}">Friday, Dec 11</span><span style="font-size:15px;color:{MUT}">Ana Reyes · Phase 2, Lot 14</span></header>
<main style="flex:1;min-height:0;overflow:auto;padding:0 16px;display:flex;flex-direction:column;gap:22px">
<div style="position:relative;filter:drop-shadow(0 2px 3px rgba(40,30,10,.14))"><div style="background:#FFFFFF;padding:16px 16px 14px;display:flex;flex-direction:column;gap:10px">{pp_cap("STATEMENT OF DUES")}{pp_leader("December dues", "₱1,500.00")}{pp_leader("Credit", "₱0.00")}<div style="border-top:1.5px solid {PINK};padding-top:9px">{pp_leader("Balance", "₱1,500.00", True)}</div><div style="display:flex;gap:20px;margin-top:2px">{pp_link("Pay dues", "M07-Pay.dc.html")}<a href="M06-Bills.dc.html" style="font-size:16px;font-weight:600;color:{MUT};text-decoration:none;border-bottom:2px solid #CFC8B4">See bills</a></div></div>{pp_zigzag()}<span style="position:absolute;right:12px;bottom:18px">{pp_rubber("DUE DEC 15", "#8A6200", -7, I_CLOCK)}</span></div>
<div style="display:flex;flex-direction:column;gap:8px"><div style="display:flex;justify-content:space-between;align-items:baseline">{pp_cap("TODAY AT THE GATE")}<a href="M09-Passes.dc.html" style="font-size:14px;font-weight:800;color:{ACC};text-decoration:none">See all</a></div>
{pp_stub("2:14 PM", "IN", "Juan Cruz + 1", "Guest · North Gate", "INSIDE", ACC, "M11-PassReady.dc.html")}
{pp_stub("Dec 12", "—", "BuildRight crew", "Construction", "NEEDS<br>APPROVAL", "#24508F", "M09-Passes.dc.html")}
{pp_stub("1:20 PM", "OUT", "Lalamove rider", "Delivery · North Gate", "LEFT", MUT, "M09-Passes.dc.html")}
</div>
</main>
<div style="flex-shrink:0;padding:10px 16px 12px">{btn("New gate pass", "M10-NewPass.dc.html", "primary", I_PLUS, 52)}</div>
{nav(MEMBER_NAV, "Home")}
</div>'''
put("M04-Home.dc.html", doc("Home", pp_home, 390, 844))

pp_lab = lambda l, v: f'<span style="flex:1;display:flex;flex-direction:column;gap:2px"><span style="font-family:{MONO};font-size:10px;letter-spacing:.12em;color:{GOLD}">{l}</span><span style="font-size:18px;font-weight:800;color:#FFFFFF;white-space:nowrap">{v}</span></span>'
pp_notch = lambda side: f'<span style="position:absolute;{side}:-11px;top:-11px;width:22px;height:22px;border-radius:50%;background:{MANILA}"></span>'
pp_pass = f'''
<div style="filter:drop-shadow(0 6px 10px rgba(40,30,10,.20));display:flex;flex-direction:column;margin:0 4px">
<div style="background:{ACC};border-radius:13px 13px 0 0;padding:16px 18px 18px;display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:11px;font-weight:800;letter-spacing:.18em;color:{GOLD}">GATE PASS</span><span style="font-family:{MONO};font-size:11px;color:#FFFFFF;opacity:.85">GREENFIELD VILLAGE</span></div>
<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:35px;font-weight:800;letter-spacing:-.02em;line-height:1.05;color:#FFFFFF">Juan Cruz + 1</span><span style="font-size:14px;color:#FFFFFF;opacity:.85">Guest · going to Phase 2, Lot 14</span></div>
<div style="display:flex;gap:10px">{pp_lab("DATE", "Dec 11")}{pp_lab("TIME", "2–8 PM")}{pp_lab("PEOPLE", "2")}</div></div>
<div style="position:relative;height:0;border-top:2px dashed {MANILA};background:{ACC}">{pp_notch("left")}{pp_notch("right")}</div>
<div style="background:#FFFFFF;border-radius:0 0 13px 13px;padding:16px 18px;display:flex;align-items:center;gap:16px">{qr(140)}<div style="flex:1;display:flex;flex-direction:column;gap:12px;align-items:flex-start"><span style="display:flex;flex-direction:column;gap:2px"><span style="font-family:{MONO};font-size:10px;letter-spacing:.12em;color:{MUT}">BACKUP CODE</span><span style="font-family:{MONO};font-size:20px;font-weight:500;line-height:1.15;color:{PINK}">K7Q2<br>M9XD</span></span>{pp_rubber("VALID", "#1F6B3A", -6, I_CHECK)}</div></div>
</div>
{card(pp_cap("VISIT") + kv([("Created", "Dec 11, 1:40 PM"), ("Checked in", "Not yet"), ("Checked out", "Not yet")]), 10)}
<div style="display:flex;justify-content:center;gap:28px">{pp_link("Change pass", "M10-NewPass.dc.html")}{pp_link("Cancel pass", "M09-Passes.dc.html", "#A33A1E")}</div>
'''
put("M11-PassReady.dc.html", phone("Pass ready", topbar("Pass ready", back="M09-Passes.dc.html", sub="Guest · Phase 2, Lot 14"), pp_pass,
    footer=btn("Share link", None, "primary", I_SHARE) + p("Send it by Messenger, Viber or SMS. The link shows the QR and a map to your lot.", 13, MUT, "text-align:center") + f'<a href="V01-VisitorPass.dc.html" style="align-self:center;font-size:14px">Preview what the visitor sees</a>'))

# ---------- Bills: a statement ----------
def pp_bill(title, sub, amount, stamp):
    return f'<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1.5px dotted #B9B19C"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><span style="display:flex;align-items:baseline;gap:6px;font-size:15.5px;font-weight:700"><span>{title}</span><span style="flex:1;border-bottom:2px dotted #B9B19C;transform:translateY(-3px)"></span><span style="font-family:{MONO};font-weight:500">{amount}</span></span><span style="font-size:12.5px;color:{MUT}">{sub}</span></span><span style="width:64px;display:flex;justify-content:flex-end">{stamp}</span></div>'

put("M06-Bills.dc.html", phone("Bills", topbar("Bills", sub="Phase 2, Lot 14"), f'''
<div style="position:relative;filter:drop-shadow(0 2px 3px rgba(40,30,10,.14))"><div style="background:#FFFFFF;padding:16px 16px 14px;display:flex;flex-direction:column;gap:10px">{pp_cap("STATEMENT OF ACCOUNT")}{pp_leader("Credit", "₱0.00")}<div style="border-top:1.5px solid {PINK};padding-top:9px">{pp_leader("Balance", "₱1,500.00", True)}</div><div style="margin-top:4px">{btn("Submit a payment", "M07-Pay.dc.html")}</div><div style="display:flex;justify-content:center">{pp_link("Ask for my credit back", "M06-Bills.dc.html")}</div></div>{pp_zigzag()}</div>
{seg(["Bills", "Payments"], 0)}
<div style="background:#FFFFFF;padding:6px 16px 8px;margin-top:-16px;box-shadow:0 1px 0 rgba(40,30,10,.10),0 2px 5px rgba(40,30,10,.10)">
{pp_bill("December dues", "due Dec 15", "₱1,500.00", tag("Due", "due")).replace("border-top:1.5px dotted #B9B19C", "border-top:0", 1)}
{pp_bill("November dues", "paid Nov 8", "₱1,500.00", tag("Paid", "paid"))}
{pp_bill("Road repair assessment", "one-off · paid Oct 20", "₱500.00", tag("Paid", "paid"))}
{pp_bill("October dues", "paid Oct 9", "₱1,500.00", tag("Paid", "paid"))}
</div>
{p("Money you pay goes to the oldest unpaid bill first. Extra becomes credit.", 13)}
''', nav(MEMBER_NAV, "Bills")))

# ---------- Passes: a stack of stubs ----------
put("M09-Passes.dc.html", phone("Gate passes", topbar("Gate passes", sub="2 of 20 active passes", right=f'<a href="M10-NewPass.dc.html" style="display:flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:4px;background:{PINK};color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:800">{ico(I_PLUS, 18, "#FFFFFF")}New</a>'), f'''
{seg(["Active", "History"], 0)}
<div style="display:flex;flex-direction:column;gap:10px">
{pp_stub("TODAY", "2–8 PM", "Juan Cruz", "Guest · 2 people", "VALID", "#1F6B3A", "M11-PassReady.dc.html")}
{pp_stub("DEC", "12–16", "BuildRight crew", "Construction · 4 people", "NEEDS<br>APPROVAL", "#24508F", "M09-Passes.dc.html")}
{pp_stub("TODAY", "—", "Lalamove rider", "Delivery · 1 person", "CHECKED<br>IN", ACC, "M09-Passes.dc.html")}
</div>
{p("Construction passes wait for your admin’s approval. Guest, delivery and service passes work right away.", 13)}
''', nav(MEMBER_NAV, "Passes")))

# ---------- Visitor's pass: the ticket ----------
put("V01-VisitorPass.dc.html", phone("Visitor gate pass", topbar("Hi Juan, show this at the gate", sub="Greenfield Village · no sign-in needed"), f'''
<div style="filter:drop-shadow(0 6px 10px rgba(40,30,10,.20));display:flex;flex-direction:column;margin:0 4px">
<div style="background:{ACC};border-radius:13px 13px 0 0;padding:16px 18px 18px;display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:11px;font-weight:800;letter-spacing:.18em;color:{GOLD}">GATE PASS</span><span style="font-family:{MONO};font-size:11px;color:#FFFFFF;opacity:.85">NORTH GATE</span></div>
<span style="font-size:32px;font-weight:800;letter-spacing:-.02em;line-height:1.05;color:#FFFFFF">Juan Cruz + 1</span>
<div style="display:flex;gap:10px">{pp_lab("DATE", "Today")}{pp_lab("TIME", "2–8 PM")}{pp_lab("PEOPLE", "2")}</div></div>
<div style="position:relative;height:0;border-top:2px dashed {MANILA};background:{ACC}">{pp_notch("left")}{pp_notch("right")}</div>
<div style="background:#FFFFFF;border-radius:0 0 13px 13px;padding:16px 18px;display:flex;align-items:center;gap:16px">{qr(128)}<div style="flex:1;display:flex;flex-direction:column;gap:12px;align-items:flex-start"><span style="display:flex;flex-direction:column;gap:2px"><span style="font-family:{MONO};font-size:10px;letter-spacing:.12em;color:{MUT}">BACKUP CODE</span><span style="font-family:{MONO};font-size:20px;font-weight:500;line-height:1.15;color:{PINK}">K7Q2<br>M9XD</span></span>{pp_rubber("VALID", "#1F6B3A", -6, I_CHECK)}</div></div>
</div>
{warn_box("Bring a valid ID for every person. The guard checks each one.")}
{card(pp_cap("HOW TO GET THERE") + p("Use the <b style='color:#1B211D'>North Gate</b> on Mabini Ave, then follow Acacia St to Lot 14.", 14) + f"""<div style="margin:0 -16px -16px;overflow:hidden">{map_svg(240, highlight=14, route=ROUTE14, dim=True, places=True, label="Route from the North Gate to Lot 14")}</div>""")}
{p("This page stops working when the pass ends or is cancelled.", 12, MUT, "text-align:center")}
'''))
