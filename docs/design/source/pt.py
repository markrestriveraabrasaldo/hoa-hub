# Hand-finished Plain talk screens. exec'd from gen.py when SKIN == "talk".
TINK = "#1B211D"; TGOLD = "#E3BE62"; THAIR = "#D5CFBF"

def pt_say(dot, html, href):
    return f'<a href="{href}" style="display:flex;gap:12px;align-items:flex-start;padding:13px 0;border-top:1.5px solid {THAIR};text-decoration:none;color:{TINK}"><span style="width:10px;height:10px;margin-top:7px;flex-shrink:0;background:{dot}"></span><span style="flex:1;font-size:18px;line-height:1.3">{html}</span>{ico(I_CHEV, 20, MUT)}</a>'

def pt_pill(text, href, icon):
    inner = f'{text}{ico(icon, 24, TGOLD)}'
    st = f"display:flex;align-items:center;justify-content:space-between;height:60px;padding:0 24px;border-radius:30px;background:{TINK};color:#FFFFFF;font-size:20px;font-weight:700;text-decoration:none;border:0;font-family:inherit;width:100%"
    return f'<a href="{href}" style="{st}">{inner}</a>' if href else f'<button type="button" style="{st};cursor:pointer">{inner}</button>'

pt_link = lambda t, href, col=ACC: f'<a href="{href}" style="font-size:17.5px;font-weight:700;color:{col};text-decoration:none;border-bottom:2.5px solid {col}">{t}</a>'

pt_home = f'''<div style="width:390px;height:844px;display:flex;flex-direction:column;background:{BG};overflow:hidden">
<div style="flex-shrink:0;background:{ACC};padding:14px 10px 28px 22px;display:flex;flex-direction:column;gap:20px">
<div style="display:flex;align-items:center;color:#FFFFFF"><span style="flex:1;font-size:14.5px;font-weight:600;opacity:.85">Greenfield Village · Phase 2, Lot 14</span><a href="M12-Notifications.dc.html" aria-label="Notifications" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;color:#FFFFFF">{ico(I_BELL, 24, "#FFFFFF")}</a></div>
<a href="M06-Bills.dc.html" style="font-size:50px;font-weight:800;letter-spacing:-.03em;line-height:.98;color:#FFFFFF;text-decoration:none;padding-right:12px">Ana, you owe <span style="color:{TGOLD}">₱1,500</span> by Dec&nbsp;15.</a>
<a href="M07-Pay.dc.html" style="align-self:flex-start;font-size:19px;font-weight:700;color:#FFFFFF;text-decoration:none;border-bottom:3px solid {TGOLD};padding-bottom:2px">Pay dues</a>
</div>
<main style="flex:1;min-height:0;overflow:auto;padding:20px 22px 0;display:flex;flex-direction:column;gap:10px">
<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:29px;font-weight:800;letter-spacing:-.02em;color:{TINK}">3 passes today</span><a href="M09-Passes.dc.html" style="font-size:15px;font-weight:700;color:{ACC};text-decoration:none">See all</a></div>
<div style="display:flex;flex-direction:column">
{pt_say(ACC, "<b>Juan Cruz + 1</b> is inside. In at 2:14 PM, North Gate.", "M11-PassReady.dc.html")}
{pt_say("#24508F", "<b>BuildRight crew</b> needs approval for Dec 12.", "M09-Passes.dc.html")}
{pt_say("#9A9A92", "<b>Lalamove rider</b> left at 1:20 PM.", "M09-Passes.dc.html")}
</div>
</main>
<div style="flex-shrink:0;padding:10px 22px 12px">{pt_pill("New gate pass", "M10-NewPass.dc.html", I_PLUS)}</div>
{nav(MEMBER_NAV, "Home")}
</div>'''
put("M04-Home.dc.html", doc("Home", pt_home, 390, 844))

pt_pass = f'''<div style="width:390px;height:844px;display:flex;flex-direction:column;background:{BG};overflow:hidden">
<div style="flex-shrink:0;height:56px;display:flex;align-items:center;padding:0 12px"><a href="M09-Passes.dc.html" aria-label="Back" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;color:{TINK}">{ico(I_BACK, 26, TINK)}</a></div>
<main style="flex:1;min-height:0;overflow:auto;padding:0 22px;display:flex;flex-direction:column;gap:18px">
<div style="display:flex;flex-direction:column;gap:8px"><span style="font-size:50px;font-weight:800;letter-spacing:-.03em;line-height:.98;color:{ACC}">Juan Cruz + 1</span><span style="font-size:22px;font-weight:500;line-height:1.25;color:{TINK}">can come in today, <b>2:00 to 8:00 PM</b>.</span></div>
<div style="background:{ACC};border-radius:28px;padding:22px;display:flex;flex-direction:column;align-items:center;gap:14px"><div style="background:#FFFFFF;border-radius:13px;padding:14px">{qr(184)}</div><span style="font-size:23px;font-weight:700;letter-spacing:.16em;color:#FFFFFF">K7Q2-M9XD</span></div>
<div style="display:flex;align-items:flex-start;gap:8px;font-size:18px;line-height:1.3;color:{TINK}">{ico(I_CHECK, 22, "#1F6B3A")}<span><b style="color:#1F6B3A">Valid.</b> 2 people, not checked in yet. Created Dec 11, 1:40 PM.</span></div>
<div style="display:flex;gap:26px">{pt_link("Change pass", "M10-NewPass.dc.html")}{pt_link("Cancel pass", "M09-Passes.dc.html", "#A33A1E")}</div>
<a href="V01-VisitorPass.dc.html" style="font-size:15px;color:{MUT}">Preview what the visitor sees</a>
</main>
<div style="flex-shrink:0;padding:10px 22px 20px;display:flex;flex-direction:column;gap:8px">{pt_pill("Share link", None, I_SHARE)}<span style="font-size:14px;color:{MUT};text-align:center">Send it by Messenger, Viber or SMS.</span></div>
</div>'''
put("M11-PassReady.dc.html", doc("Pass ready", pt_pass, 390, 844))

# ---------- Bills ----------
def pt_line(dot, html):
    return f'<div style="display:flex;gap:12px;align-items:flex-start;padding:13px 0;border-top:1.5px solid {THAIR};color:{TINK}"><span style="width:10px;height:10px;margin-top:7px;flex-shrink:0;background:{dot}"></span><span style="flex:1;font-size:17.5px;line-height:1.3">{html}</span></div>'

pt_bills = f'''<div style="width:390px;height:844px;display:flex;flex-direction:column;background:{BG};overflow:hidden">
<div style="flex-shrink:0;background:{ACC};padding:22px 22px 24px;display:flex;flex-direction:column;gap:18px">
<span style="font-size:14.5px;font-weight:600;color:#FFFFFF;opacity:.85">Bills · Phase 2, Lot 14</span>
<span style="font-size:46px;font-weight:800;letter-spacing:-.03em;line-height:.98;color:#FFFFFF">You owe <span style="color:{TGOLD}">₱1,500</span>.<br>No credit yet.</span>
{pt_pill("Submit a payment", "M07-Pay.dc.html", I_CHEV).replace("background:" + TINK, "background:#FFFDF8").replace("color:#FFFFFF", "color:" + TINK)}
<a href="M06-Bills.dc.html" style="align-self:flex-start;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-bottom:2.5px solid {TGOLD}">Ask for my credit back</a>
</div>
<main style="flex:1;min-height:0;overflow:auto;padding:18px 22px 0;display:flex;flex-direction:column;gap:6px">
{seg(["Bills", "Payments"], 0)}
<div style="display:flex;flex-direction:column">
{pt_line("#8A6200", "<b>December dues</b>, ₱1,500.00, is due Dec 15.").replace("border-top:1.5px solid " + THAIR, "border-top:0", 1)}
{pt_line("#1F6B3A", "<b>November dues</b>, ₱1,500.00, was paid Nov 8.")}
{pt_line("#1F6B3A", "<b>Road repair</b>, ₱500.00 one-off, was paid Oct 20.")}
{pt_line("#1F6B3A", "<b>October dues</b>, ₱1,500.00, was paid Oct 9.")}
</div>
<span style="font-size:14px;line-height:1.4;color:{MUT}">Money you pay goes to the oldest unpaid bill first. Extra becomes credit.</span>
</main>
{nav(MEMBER_NAV, "Bills")}
</div>'''
put("M06-Bills.dc.html", doc("Bills", pt_bills, 390, 844))

# ---------- Passes ----------
put("M09-Passes.dc.html", phone("Gate passes", topbar("Gate passes", sub="2 of 20 active passes", right=f'<a href="M10-NewPass.dc.html" style="display:flex;align-items:center;gap:6px;height:44px;padding:0 18px;border-radius:22px;background:{TINK};color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:700">New{ico(I_PLUS, 18, TGOLD)}</a>'), f'''
{seg(["Active", "History"], 0)}
<div style="display:flex;flex-direction:column;margin-top:-10px">
{pt_say("#1F6B3A", "<b>Juan Cruz</b> and 1 more can come in today, 2:00 to 8:00 PM.", "M11-PassReady.dc.html").replace("border-top:1.5px solid " + THAIR, "border-top:0", 1)}
{pt_say("#24508F", "<b>BuildRight crew</b>, 4 people, needs approval for Dec 12 to 16.", "M09-Passes.dc.html")}
{pt_say(ACC, "<b>Lalamove rider</b> has checked in today.", "M09-Passes.dc.html")}
</div>
<span style="font-size:14px;line-height:1.4;color:{MUT}">Construction passes wait for your admin’s approval. Guest, delivery and service passes work right away.</span>
''', nav(MEMBER_NAV, "Passes")))

# ---------- Visitor's pass ----------
pt_visitor = f'''<div style="width:390px;height:844px;display:flex;flex-direction:column;background:{BG};overflow:hidden">
<main style="flex:1;min-height:0;overflow:auto;padding:22px 22px 20px;display:flex;flex-direction:column;gap:18px">
<span style="font-size:13.5px;color:{MUT}">Greenfield Village · no sign-in needed</span>
<div style="display:flex;flex-direction:column;gap:8px"><span style="font-size:44px;font-weight:800;letter-spacing:-.03em;line-height:.98;color:{ACC}">Hi Juan, show this at the gate.</span><span style="font-size:20px;font-weight:500;line-height:1.25;color:{TINK}">Good today, <b>2:00 to 8:00 PM</b>, for <b>2 people</b>.</span></div>
<div style="flex-shrink:0;background:{ACC};border-radius:28px;padding:20px;display:flex;align-items:center;gap:16px"><div style="background:#FFFFFF;border-radius:13px;padding:10px">{qr(132)}</div><div style="display:flex;flex-direction:column;gap:4px"><span style="font-size:13.5px;color:#FFFFFF;opacity:.85">Backup code</span><span style="font-size:24px;font-weight:700;letter-spacing:.1em;line-height:1.15;color:#FFFFFF">K7Q2<br>M9XD</span></div></div>
{warn_box("Bring a valid ID for every person. The guard checks each one.")}
<div style="display:flex;flex-direction:column;gap:10px;border-top:1.5px solid {THAIR};padding-top:16px"><span style="font-size:24px;font-weight:800;letter-spacing:-.02em;line-height:1.1">Use the North Gate on Mabini Ave, then follow Acacia St to Lot 14.</span>
<div style="border-radius:18px;overflow:hidden;flex-shrink:0">{map_svg(240, highlight=14, route=ROUTE14, dim=True, places=True, label="Route from the North Gate to Lot 14")}</div></div>
<span style="font-size:14px;color:{MUT}">This page stops working when the pass ends or is cancelled.</span>
</main>
</div>'''
put("V01-VisitorPass.dc.html", doc("Visitor gate pass", pt_visitor, 390, 844))
