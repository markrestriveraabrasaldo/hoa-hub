# Hand-finished Site plan screens. exec'd from gen.py only when SKIN is set.
# put() applies skin_post, so hrefs are written without the SP- prefix.
INK = "#1B211D"; PAPER = "#FBF9F2"; HAIR = "#D5CFBF"

def sp_cell(label, value, flex=1, border=True, mono=False):
    b = f"border-left:1px solid {INK};" if border else ""
    ff = f"font-family:{MONO};font-size:17px;font-weight:600" if mono else "font-size:20px;font-weight:700"
    return f'<span style="flex:{flex};{b}padding:8px 12px;display:flex;flex-direction:column;gap:1px;min-width:0"><span style="font-family:{MONO};font-size:9.5px;letter-spacing:.12em;color:{MUT}">{label}</span><span style="{ff};color:{INK};white-space:nowrap">{value}</span></span>'

def sp_cells(cells, last=False):
    return f'<div style="flex-shrink:0;display:flex;border-bottom:{"1.5px" if last else "1px"} solid {INK};background:{PAPER}">{cells}</div>'

def sp_log(time, io, name, sub, right, href):
    return f'<a href="{href}" style="display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid {HAIR};text-decoration:none;color:{INK}"><span style="width:66px;flex-shrink:0;font-family:{MONO};font-size:11px;color:{MUT};line-height:1.3">{time}<br><b style="color:{INK}">{io}</b></span><span style="flex:1;min-width:0;display:flex;flex-direction:column"><span style="font-size:17px;font-weight:700">{name}</span><span style="font-size:14px;color:{MUT}">{sub}</span></span>{right}</a>'

sp_label = lambda t: f'<span style="font-family:{MONO};font-size:10px;letter-spacing:.12em;color:{MUT}">{t}</span>'
sp_link = lambda t, href, col=ACC: f'<a href="{href}" style="font-size:16px;font-weight:700;color:{col};text-decoration:none;border-bottom:2px solid {col}">{t}</a>'

# ---------- Home ----------
sp_home = f'''<div style="width:390px;height:844px;display:flex;flex-direction:column;background:{BG};overflow:hidden">
<header style="flex-shrink:0;height:48px;display:flex;align-items:center;padding:0 6px 0 16px;background:{PAPER};border-bottom:1.5px solid {INK}"><span style="flex:1;font-size:15px;font-weight:700;letter-spacing:.1em;color:{ACC}">GREENFIELD VILLAGE</span><a href="M12-Notifications.dc.html" aria-label="Notifications" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;color:{INK}">{ico(I_BELL, 24, INK)}</a></header>
<a href="M05-Map.dc.html" aria-label="Open the map" style="display:block;flex-shrink:0;border-bottom:1.5px solid {INK}">{map_svg(home=14, route=ROUTE14, vb="0 78 364 254", label="Site plan with your lot and the way from North Gate")}</a>
{sp_cells(sp_cell("RESIDENT", "Ana Reyes", 2.2, False) + sp_cell("PHASE", "02", 1, True, True) + sp_cell("LOT", "14", 1, True, True), True)}
<main style="flex:1;min-height:0;overflow:auto;padding:14px 16px 0;display:flex;flex-direction:column;gap:14px">
<div style="display:flex;align-items:flex-end;gap:10px"><a href="M06-Bills.dc.html" style="flex:1;display:flex;flex-direction:column;text-decoration:none;color:{INK}">{sp_label("DUES · DECEMBER 2026")}<span style="font-size:40px;font-weight:700;line-height:1.05;font-variant-numeric:tabular-nums">₱1,500.00</span></a><span style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;padding-bottom:5px">{tag("Due Dec 15", "due")}{sp_link("Pay dues", "M07-Pay.dc.html")}</span></div>
<div style="display:flex;flex-direction:column"><div style="display:flex;justify-content:space-between;align-items:baseline;padding-bottom:7px">{sp_label("GATE LOG · TODAY")}<a href="M09-Passes.dc.html" style="font-size:14px;font-weight:700;color:{ACC};text-decoration:none">See all</a></div>
{sp_log("2:14 PM", "IN", "Juan Cruz + 1", "Guest · North Gate", tag("Inside", "info"), "M11-PassReady.dc.html")}
{sp_log("DEC 12", "—", "BuildRight crew", "Construction", tag("Needs approval", "wait"), "M09-Passes.dc.html")}
{sp_log("1:20 PM", "OUT", "Lalamove rider", "Delivery · North Gate", tag("Left", "gray"), "M09-Passes.dc.html")}
</div>
</main>
<div style="flex-shrink:0;padding:10px 16px 12px">{btn("New gate pass", "M10-NewPass.dc.html", "primary", I_PLUS, 52)}</div>
{nav(MEMBER_NAV, "Home")}
</div>'''
put("M04-Home.dc.html", doc("Home", sp_home, 390, 844))

# ---------- Pass ready ----------
def sp_visit(label, value, done=False):
    mark = ico(I_CHECK, 16, "#1F6B3A") if done else ""
    return f'<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid {HAIR}"><span style="width:104px;flex-shrink:0;font-family:{MONO};font-size:10.5px;letter-spacing:.08em;color:{MUT}">{label}</span><span style="flex:1;font-size:16px;font-weight:600;color:{INK if done else MUT}">{value}</span>{mark}</div>'

sp_pass = f'''
<div style="margin:-16px -16px 0;display:flex;flex-direction:column">
{sp_cells(sp_cell("VISITOR", "Juan Cruz + 1", 2, False) + sp_cell("TYPE", "Guest", 1))}
{sp_cells(sp_cell("VALID", "Today 2:00–8:00 PM", 2, False) + sp_cell("PEOPLE", "02", 1, True, True), True)}
</div>
<div style="display:flex;gap:16px;align-items:center"><div style="padding:8px;background:#FFFFFF;border:1.5px solid {INK}">{qr(148)}</div><div style="display:flex;flex-direction:column;gap:6px">{sp_label("BACKUP CODE")}<span style="font-family:{MONO};font-size:23px;font-weight:600;color:{INK};line-height:1.15">K7Q2<br>M9XD</span><span style="font-size:14px;color:{MUT};line-height:1.35">The guard scans the QR, or types this code.</span></div></div>
<div style="display:flex;flex-direction:column"><div style="padding-bottom:7px">{sp_label("VISIT LOG")}</div>{sp_visit("CREATED", "Dec 11, 1:40 PM", True)}{sp_visit("CHECKED IN", "Not yet")}{sp_visit("CHECKED OUT", "Not yet")}</div>
<div style="display:flex;gap:24px">{sp_link("Change pass", "M10-NewPass.dc.html")}{sp_link("Cancel pass", "M09-Passes.dc.html", "#A33A1E")}</div>
{p("Before check-in you can change the times, people and note. After check-in you can only add people.", 13)}
'''
put("M11-PassReady.dc.html", phone("Pass ready", topbar("Pass for Juan Cruz", back="M09-Passes.dc.html", sub="Guest · Phase 2, Lot 14", right=tag("Valid", "paid")), sp_pass,
    footer=btn("Share link", None, "primary", I_SHARE) + p("Send it by Messenger, Viber or SMS. The link shows the QR and a map to your lot.", 13, MUT, "text-align:center") + f'<a href="V01-VisitorPass.dc.html" style="align-self:center;font-size:15px">Preview what the visitor sees</a>'))

# ---------- Bills ----------
def sp_bigcell(label, value, border=True):
    b = f"border-left:1px solid {INK};" if border else ""
    return f'<span style="flex:1;{b}padding:10px 14px 12px;display:flex;flex-direction:column;gap:2px;min-width:0"><span style="font-family:{MONO};font-size:9.5px;letter-spacing:.12em;color:{MUT}">{label}</span><span style="font-size:30px;font-weight:700;line-height:1.05;color:{INK};font-variant-numeric:tabular-nums">{value}</span></span>'

def sp_ledger(title, when, amount, tg):
    return f'<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid {HAIR}"><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:1px"><span style="font-size:16.5px;font-weight:700">{title}</span><span style="font-family:{MONO};font-size:10.5px;letter-spacing:.08em;color:{MUT}">{when}</span></span><span style="font-family:{MONO};font-size:14px;font-weight:600;color:{INK}">{amount}</span><span style="width:68px;display:flex;justify-content:flex-end">{tg}</span></div>'

put("M06-Bills.dc.html", phone("Bills", topbar("Bills", sub="Phase 2, Lot 14"), f'''
<div style="margin:-16px -16px 0">{sp_cells(sp_bigcell("BALANCE", "₱1,500.00", False) + sp_bigcell("CREDIT", "₱0.00"), True)}</div>
{btn("Submit a payment", "M07-Pay.dc.html")}
<div style="display:flex;justify-content:center">{sp_link("Ask for my credit back", "M06-Bills.dc.html")}</div>
{seg(["Bills", "Payments"], 0)}
<div style="display:flex;flex-direction:column;border-bottom:1px solid {HAIR}"><div style="display:flex;justify-content:space-between;padding-bottom:7px">{sp_label("LEDGER · NEWEST FIRST")}{sp_label("AMOUNT · STATUS")}</div>
{sp_ledger("December dues", "DUE DEC 15", "₱1,500.00", tag("Due", "due"))}
{sp_ledger("November dues", "PAID NOV 8", "₱1,500.00", tag("Paid", "paid"))}
{sp_ledger("Road repair assessment", "ONE-OFF · PAID OCT 20", "₱500.00", tag("Paid", "paid"))}
{sp_ledger("October dues", "PAID OCT 9", "₱1,500.00", tag("Paid", "paid"))}
</div>
{p("Money you pay goes to the oldest unpaid bill first. Extra becomes credit.", 13)}
''', nav(MEMBER_NAV, "Bills")))

# ---------- Visitor's pass ----------
put("V01-VisitorPass.dc.html", phone("Visitor gate pass", topbar("Gate pass", sub="Greenfield Village · no sign-in needed", right=tag("Valid", "paid")), f'''
<div style="margin:-16px -16px 0;display:flex;flex-direction:column">
{sp_cells(sp_cell("VISITOR", "Juan Cruz + 1", 2, False) + sp_cell("PEOPLE", "02", 1, True, True))}
{sp_cells(sp_cell("VALID", "Today 2:00–8:00 PM", 2, False) + sp_cell("GATE", "North", 1), True)}
</div>
<div style="display:flex;gap:16px;align-items:center"><div style="padding:8px;background:#FFFFFF;border:1.5px solid {INK}">{qr(140)}</div><div style="display:flex;flex-direction:column;gap:6px">{sp_label("BACKUP CODE")}<span style="font-family:{MONO};font-size:23px;font-weight:600;color:{INK};line-height:1.15">K7Q2<br>M9XD</span><span style="font-size:14px;color:{MUT};line-height:1.35">Hi Juan, show this at the gate.</span></div></div>
{warn_box("Bring a valid ID for every person. The guard checks each one.")}
<div style="display:flex;flex-direction:column;gap:8px">{sp_label("ROUTE · NORTH GATE TO LOT 14")}{p("Use the <b style='color:#1B211D'>North Gate</b> on Mabini Ave, then follow Acacia St to Lot 14.", 15)}
<div style="margin:0 -16px;border-top:1.5px solid {INK};border-bottom:1.5px solid {INK}">{map_svg(home=None, highlight=14, route=ROUTE14, dim=True, places=True, vb="0 78 364 254", label="Route from the North Gate to Lot 14")}</div></div>
{p("This page stops working when the pass ends or is cancelled.", 13, MUT, "text-align:center")}
'''))
