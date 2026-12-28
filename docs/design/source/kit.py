# Per-direction component kit. exec'd from gen.py (only when SKIN is set) just before the screens are built.
# It replaces the shared wireframe pieces with pieces that have their own structure in each direction.
# Late-defined helpers (notif, stat, table, admin, result_banner) are swapped in through KIT hooks in gen.py.
KIT = {}
K_INK = "#1B211D"
K_OK = "#1F6B3A"; K_BAD = "#A33A1E"
_back = lambda back, fg: f'<a href="{back}" aria-label="Back" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin-left:-10px;color:{fg}">{ico(I_BACK, 24, fg)}</a>' if back else ""
_up = lambda t: t.upper() if "<" not in t else t

# =====================================================================================
if SKIN == "siteplan":
    K_PAPER = "#FBF9F2"; K_HAIR = "#D5CFBF"
    _mono = lambda t, size=10, col=MUT: f'<span style="font-family:{MONO};font-size:{size}px;letter-spacing:.12em;color:{col}">{_up(t)}</span>'

    def topbar(title, back=None, sub=None, dark=False, right=""):
        bg = TXT if dark else K_PAPER; fg = "#FFFFFF" if dark else ACC; sc = "#C9C9C4" if dark else MUT
        s = _mono(sub, 10, sc) if sub else ""
        return f'<header style="flex-shrink:0;display:flex;align-items:center;gap:6px;min-height:60px;padding:8px 16px;background:{bg};border-bottom:1.5px solid {K_INK}">{_back(back, "#FFFFFF" if dark else K_INK)}<span style="display:flex;flex-direction:column;gap:2px;flex:1;min-width:0"><span style="font-size:17px;font-weight:700;letter-spacing:.08em;color:{fg}">{_up(title)}</span>{s}</span>{right}</header>'

    def kv(rows):
        out = ""
        for k, v in rows:
            out += f'<div style="padding:8px 0;border-top:1px solid {K_HAIR};display:flex;flex-direction:column;gap:2px;min-width:0">{_mono(k, 9.5)}<span style="font-size:16px;font-weight:700;line-height:1.25">{v}</span></div>'
        return f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px;border-bottom:1px solid {K_HAIR}">{out}</div>'

    def big_icon(icon, fg, bg):
        return f'<div style="align-self:center;width:88px;height:88px;margin:6px;border:2px solid {fg};outline:1px solid {fg};outline-offset:5px;display:flex;align-items:center;justify-content:center">{ico(icon, 40, fg)}</div>'

    def note_box(t):
        return f'<div style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid {K_INK};border-left:5px solid {ACC};background:{K_PAPER};font-size:14px;line-height:1.45;color:{K_INK}"><span style="padding-top:3px">{_mono("NOTE", 10, ACC)}</span><span>{t}</span></div>'

    def warn_box(t):
        return f'<div style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid {K_BAD};border-left:5px solid {K_BAD};background:{K_PAPER};font-size:14px;line-height:1.45;color:{K_INK}"><span style="padding-top:3px">{_mono("CHECK", 10, K_BAD)}</span><span>{t}</span></div>'

    def field(label, ph="", hint="", kind="input", opts=None):
        inp = f"height:46px;border:1px solid {K_INK};border-radius:0;padding:0 12px;font:inherit;font-size:16px;color:{TXT};background:{K_PAPER};width:100%"
        if kind == "select":
            ctl = f'<select style="{inp}">' + "".join(f"<option>{x}</option>" for x in opts) + "</select>"
        elif kind == "area":
            ctl = f'<textarea placeholder="{ph}" style="{inp};height:72px;padding:10px 12px;resize:none"></textarea>'
        else:
            ctl = f'<input placeholder="{ph}" style="{inp}">'
        h = f'<span style="font-size:13px;color:{MUT}">{hint}</span>' if hint else ""
        return f'<label style="display:flex;flex-direction:column;gap:5px;color:{TXT}">{_mono(label) if label else ""}{ctl}{h}</label>'

    def seg(items, active=0):
        cells = ""
        for i, x in enumerate(items):
            on = i == active
            st = f"background:{ACC};color:#FFFFFF" if on else f"background:{K_PAPER};color:{K_INK}"
            cells += f'<button type="button" style="flex:1;height:40px;border:0;{"border-left:1px solid " + K_INK + ";" if i else ""}font:inherit;font-size:14px;font-weight:700;letter-spacing:.05em;{st}">{_up(x)}</button>'
        return f'<div style="display:flex;border:1px solid {K_INK}">{cells}</div>'

    def _notif(icon, fg, bg, title, sub, href, unread=False):
        dot = f'<span aria-label="New" style="width:9px;height:9px;background:{ACC};flex-shrink:0"></span>' if unread else ""
        return f'<a href="{href}" style="display:flex;gap:12px;align-items:flex-start;padding:11px 0;border-top:1px solid {K_HAIR};text-decoration:none;color:{TXT}"><span style="width:34px;height:34px;border:1.5px solid {fg};display:flex;align-items:center;justify-content:center;flex-shrink:0">{ico(icon, 18, fg)}</span><span style="display:flex;flex-direction:column;gap:2px;flex:1"><span style="font-size:16px;font-weight:700">{title}</span><span style="font-size:13.5px;color:{MUT}">{sub}</span></span>{dot}</a>'
    KIT["notif"] = _notif

    def _stat(n, label, href, kind):
        return f'<a href="{href}" style="display:flex;flex-direction:column;gap:4px;padding:12px 14px;background:{K_PAPER};border:1px solid {K_INK};text-decoration:none;color:{TXT}">{_mono(label, 9.5)}<span style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px"><span style="font-size:44px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums">{str(n).zfill(2)}</span><span style="padding-bottom:4px">{tag("Review", kind)}</span></span></a>'
    KIT["stat"] = _stat

    def _banner(kind, title, sub):
        col = K_OK if kind == "ok" else K_BAD
        return f'<div style="margin:-16px -16px 0;padding:18px 16px;background:{col};color:#FFFFFF;display:flex;align-items:center;gap:14px;border-bottom:1.5px solid {K_INK}">{ico(I_CHECK if kind == "ok" else I_WARN, 38, "#FFFFFF")}<span style="display:flex;flex-direction:column;gap:4px"><span style="font-size:27px;font-weight:700;letter-spacing:.05em;line-height:1.05">{_up(title)}</span>{_mono(sub, 11, "#FFFFFF")}</span></div>'
    KIT["banner"] = _banner

    KIT["side_item"] = lambda label, href, icon, badge, on: f'<a href="{href}" style="display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;text-decoration:none;font-size:15px;font-weight:600;border-bottom:1px solid {K_HAIR};{"background:" + ACC + ";color:#FFFFFF" if on else "color:" + TXT}">{ico(icon, 20)}{label}' + (f'<span style="margin-left:auto;min-width:24px;height:22px;padding:0 6px;font-family:{MONO};font-size:12px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;{"background:" + K_PAPER + ";color:" + ACC if on else "border:1px solid " + K_INK + ";color:" + TXT}">{str(badge).zfill(2)}</span>' if badge else "") + '</a>'
    KIT["side_org"] = lambda org, who: f'<div style="display:flex;flex-direction:column;gap:2px;padding:10px 12px;border:1.5px solid {K_INK}">{_mono(who, 9.5)}<span style="font-size:17px;font-weight:700;letter-spacing:.06em;color:{ACC}">{_up(org)}</span></div>'
    KIT["side_style"] = f"background:{K_PAPER};border-right:1.5px solid {K_INK}"
    KIT["heading"] = lambda heading, sub: f'<div style="display:flex;flex-direction:column;gap:6px"><h1 style="margin:0;font-size:30px;font-weight:700;letter-spacing:.05em;line-height:1.05">{_up(heading)}</h1>{_mono(sub, 11)}</div>'
    KIT["h1"] = "margin:0;font-size:28px;font-weight:700;letter-spacing:.05em;text-align:center"

# =====================================================================================
if SKIN == "paper":
    K_DOT = "#B9B19C"
    _cap = lambda t, col=MUT, size=10.5: f'<span style="font-size:{size}px;font-weight:800;letter-spacing:.14em;color:{col}">{_up(t)}</span>'

    def topbar(title, back=None, sub=None, dark=False, right=""):
        bg = TXT if dark else BG; fg = "#FFFFFF" if dark else TXT; kc = "#E3BE62" if dark else ACC
        s = _cap(sub, kc) if sub else ""
        return f'<header style="flex-shrink:0;display:flex;align-items:center;gap:6px;min-height:72px;padding:14px 16px 10px;background:{bg}">{_back(back, fg)}<span style="display:flex;flex-direction:column;gap:3px;flex:1;min-width:0">{s}<span style="font-size:28px;font-weight:800;letter-spacing:-.02em;line-height:1.08;color:{fg}">{title}</span></span>{right}</header>'

    def big_icon(icon, fg, bg):
        return f'<div style="align-self:center;width:96px;height:96px;margin:8px;border-radius:50%;border:3px solid {fg};outline:1.5px solid {fg};outline-offset:4px;display:flex;align-items:center;justify-content:center;transform:rotate(-8deg);opacity:.9">{ico(icon, 44, fg)}</div>'

    def note_box(t):
        return f'<div style="padding:12px 14px;background:#FFF4BF;color:{K_INK};font-size:14px;line-height:1.45;transform:rotate(-.6deg);box-shadow:0 2px 4px rgba(40,30,10,.18)"><b>Note.</b> {t}</div>'

    def warn_box(t):
        return f'<div style="padding:12px 14px;background:#FBE3DA;border-left:4px solid {K_BAD};color:{K_INK};font-size:14px;line-height:1.45;transform:rotate(.4deg);box-shadow:0 2px 4px rgba(40,30,10,.14)"><b style="color:{K_BAD}">Check.</b> {t}</div>'

    def field(label, ph="", hint="", kind="input", opts=None):
        inp = f"height:40px;border:0;border-bottom:2px solid {K_INK};border-radius:0;padding:0 2px;font-family:{MONO};font-size:16px;color:{TXT};background:transparent;width:100%"
        if kind == "select":
            ctl = f'<select style="{inp}">' + "".join(f"<option>{x}</option>" for x in opts) + "</select>"
        elif kind == "area":
            ctl = f'<textarea placeholder="{ph}" style="{inp};height:64px;padding:8px 2px;resize:none"></textarea>'
        else:
            ctl = f'<input placeholder="{ph}" style="{inp}">'
        h = f'<span style="font-size:12.5px;color:{MUT}">{hint}</span>' if hint else ""
        return f'<label style="display:flex;flex-direction:column;gap:3px;color:{TXT}">{_cap(label) if label else ""}{ctl}{h}</label>'

    def seg(items, active=0):
        cells = ""
        for i, x in enumerate(items):
            on = i == active
            st = f"background:{K_INK};color:#FFFFFF" if on else f"background:#DDD6C2;color:{K_INK}"
            cells += f'<button type="button" style="flex:1;height:38px;border:0;border-radius:7px 7px 0 0;font:inherit;font-size:14px;font-weight:800;{st}">{x}</button>'
        return f'<div style="display:flex;gap:4px;border-bottom:2px solid {K_INK}">{cells}</div>'

    def row_item(title, sub, right="", href=None):
        inner = f'<span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span style="font-size:15.5px;font-weight:700;color:{TXT}">{title}</span><span style="font-size:13px;color:{MUT}">{sub}</span></span>{right}'
        st = f"display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1.5px dotted {K_DOT};text-decoration:none"
        return f'<a href="{href}" style="{st}">{inner}</a>' if href else f'<div style="{st}">{inner}</div>'

    def _notif(icon, fg, bg, title, sub, href, unread=False):
        dot = f'<span aria-label="New" style="width:9px;height:9px;border-radius:50%;background:{K_BAD};flex-shrink:0"></span>' if unread else ""
        return f'<a href="{href}" style="display:flex;gap:12px;align-items:stretch;padding:11px 0;border-top:1.5px dotted {K_DOT};text-decoration:none;color:{TXT}"><span style="width:4px;background:{fg};flex-shrink:0"></span><span style="display:flex;flex-direction:column;gap:2px;flex:1"><span style="font-size:15.5px;font-weight:700">{title}</span><span style="font-size:13px;color:{MUT}">{sub}</span></span>{dot}</a>'
    KIT["notif"] = _notif

    def _stat(n, label, href, kind):
        return f'<a href="{href}" style="position:relative;display:flex;flex-direction:column;gap:2px;padding:16px 16px 14px;background:#FFFFFF;box-shadow:0 1px 0 rgba(40,30,10,.10),0 2px 5px rgba(40,30,10,.10);text-decoration:none;color:{TXT}"><span style="font-size:42px;font-weight:800;letter-spacing:-.02em;line-height:1">{n}</span><span style="font-size:14px;color:{MUT}">{label}</span><span style="position:absolute;right:12px;top:14px">{tag("Review", kind)}</span></a>'
    KIT["stat"] = _stat

    def _table(headers, rows):
        th = "".join(f'<th style="text-align:left;padding:12px 9px 8px;font-size:10.5px;font-weight:800;letter-spacing:.14em;color:{MUT};border-bottom:2px solid {K_INK};white-space:nowrap">{_up(h)}</th>' for h in headers)
        trs = ""
        for r in rows:
            trs += "<tr>" + "".join(f'<td style="padding:11px 9px;font-size:13.5px;border-bottom:1.5px dotted {K_DOT};vertical-align:middle">{c}</td>' for c in r) + "</tr>"
        return f'<div style="overflow-x:auto;background:#FFFFFF;box-shadow:0 1px 0 rgba(40,30,10,.10),0 2px 5px rgba(40,30,10,.10)"><table style="width:100%;border-collapse:collapse;min-width:600px"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>'
    KIT["table"] = _table

    def _banner(kind, title, sub):
        col = K_OK if kind == "ok" else K_BAD
        return f'<div style="background:#FFFFFF;padding:24px 16px 18px;display:flex;flex-direction:column;align-items:center;gap:14px;box-shadow:0 1px 0 rgba(40,30,10,.10),0 2px 5px rgba(40,30,10,.10)"><span style="display:inline-flex;align-items:center;gap:8px;padding:8px 16px;border:4px solid {col};border-radius:7px;color:{col};font-size:24px;font-weight:800;letter-spacing:.08em;transform:rotate(-4deg);opacity:.92">{ico(I_CHECK if kind == "ok" else I_WARN, 26, col)}{_up(title)}</span><span style="font-size:14.5px;color:{MUT}">{sub}</span></div>'
    KIT["banner"] = _banner

    KIT["side_item"] = lambda label, href, icon, badge, on: f'<a href="{href}" style="display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;text-decoration:none;font-size:14.5px;font-weight:{800 if on else 600};color:{TXT};{"background:#FFFFFF;box-shadow:0 1px 3px rgba(40,30,10,.18)" if on else ""}">{ico(icon, 20)}{label}' + (f'<span style="margin-left:auto;font-family:{MONO};font-size:13px;color:{K_BAD if on else MUT}">{badge}</span>' if badge else "") + '</a>'
    KIT["side_org"] = lambda org, who: f'<div style="display:flex;flex-direction:column;gap:3px;padding:0 12px">{_cap(who, ACC)}<span style="font-size:20px;font-weight:800;letter-spacing:-.01em;line-height:1.1">{org}</span></div>'
    KIT["side_style"] = "background:#E4DCC6"
    KIT["heading"] = lambda heading, sub: f'<div style="display:flex;flex-direction:column;gap:4px"><h1 style="margin:0;font-size:36px;font-weight:800;letter-spacing:-.02em;line-height:1.05">{heading}</h1><span style="font-size:15px;color:{MUT}">{sub}</span></div>'
    KIT["h1"] = "margin:0;font-size:30px;font-weight:800;letter-spacing:-.02em;text-align:center"

# =====================================================================================
if SKIN == "talk":
    def kv(rows):
        out = ""
        for k, v in rows:
            out += f'<div style="display:flex;flex-direction:column;gap:1px"><span style="font-size:13.5px;color:{MUT}">{k}</span><span style="font-size:19px;font-weight:700;line-height:1.25">{v}</span></div>'
        return f'<div style="display:flex;flex-direction:column;gap:12px">{out}</div>'

    def big_icon(icon, fg, bg):
        return f'<div aria-hidden="true" style="align-self:flex-start;width:64px;height:10px;background:{fg}"></div>'

    def note_box(t):
        return f'<div style="display:flex;gap:12px;align-items:flex-start;font-size:16px;line-height:1.4;color:{K_INK}"><span style="width:10px;height:10px;margin-top:7px;background:{ACC};flex-shrink:0"></span><span>{t}</span></div>'

    def warn_box(t):
        return f'<div style="display:flex;gap:12px;align-items:flex-start;font-size:16px;line-height:1.4;font-weight:600;color:{K_BAD}"><span style="width:10px;height:10px;margin-top:7px;background:{K_BAD};flex-shrink:0"></span><span>{t}</span></div>'

    def field(label, ph="", hint="", kind="input", opts=None):
        inp = f"height:54px;border:1.5px solid #A8A493;border-radius:15px;padding:0 16px;font:inherit;font-size:17px;color:{TXT};background:#FFFDF8;width:100%"
        if kind == "select":
            ctl = f'<select style="{inp}">' + "".join(f"<option>{x}</option>" for x in opts) + "</select>"
        elif kind == "area":
            ctl = f'<textarea placeholder="{ph}" style="{inp};height:84px;padding:14px 16px;resize:none"></textarea>'
        else:
            ctl = f'<input placeholder="{ph}" style="{inp}">'
        h = f'<span style="font-size:13.5px;font-weight:400;color:{MUT}">{hint}</span>' if hint else ""
        return f'<label style="display:flex;flex-direction:column;gap:6px;font-size:15.5px;font-weight:700;color:{TXT}">{label}{ctl}{h}</label>'

    def seg(items, active=0):
        cells = ""
        for i, x in enumerate(items):
            on = i == active
            cells += f'<button type="button" style="padding:0 0 8px;margin-bottom:-1.5px;border:0;border-bottom:3px solid {K_INK if on else "transparent"};background:transparent;font:inherit;font-size:19px;font-weight:{800 if on else 600};color:{K_INK if on else MUT}">{x}</button>'
        return f'<div style="display:flex;gap:22px;border-bottom:1.5px solid {LINE}">{cells}</div>'

    def row_item(title, sub, right="", href=None):
        inner = f'<span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span style="font-size:17.5px;font-weight:700;color:{TXT}">{title}</span><span style="font-size:14px;color:{MUT}">{sub}</span></span>{right}'
        st = f"display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 0;border-top:1.5px solid {LINE};text-decoration:none"
        return f'<a href="{href}" style="{st}">{inner}</a>' if href else f'<div style="{st}">{inner}</div>'

    def _notif(icon, fg, bg, title, sub, href, unread=False):
        return f'<a href="{href}" style="display:flex;gap:12px;align-items:flex-start;padding:13px 0;border-top:1.5px solid {LINE};text-decoration:none;color:{TXT}"><span style="width:10px;height:10px;margin-top:7px;background:{fg};flex-shrink:0"></span><span style="display:flex;flex-direction:column;gap:2px;flex:1"><span style="font-size:17.5px;font-weight:{800 if unread else 700};line-height:1.25">{title}</span><span style="font-size:14px;color:{MUT}">{sub}</span></span></a>'
    KIT["notif"] = _notif

    def _stat(n, label, href, kind):
        return f'<a href="{href}" style="display:flex;flex-direction:column;gap:4px;padding:12px 0 4px;border-top:3px solid {K_INK};text-decoration:none;color:{TXT}"><span style="font-size:60px;font-weight:800;letter-spacing:-.04em;line-height:.95">{n}</span><span style="font-size:17px;font-weight:600;line-height:1.2">{label}</span><span>{tag("Review", kind)}</span></a>'
    KIT["stat"] = _stat

    def _table(headers, rows):
        th = "".join(f'<th style="text-align:left;padding:10px 16px 10px 0;font-size:14px;font-weight:700;color:{MUT};border-bottom:2px solid {K_INK};white-space:nowrap">{h}</th>' for h in headers)
        trs = ""
        for r in rows:
            trs += "<tr>" + "".join(f'<td style="padding:15px 16px 15px 0;font-size:15.5px;border-bottom:1.5px solid {LINE};vertical-align:middle">{c}</td>' for c in r) + "</tr>"
        return f'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:600px"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>'
    KIT["table"] = _table

    def _banner(kind, title, sub):
        col = K_OK if kind == "ok" else K_BAD
        return f'<div style="margin:-16px -16px 0;padding:22px 20px 24px;background:{col};color:#FFFFFF;display:flex;flex-direction:column;gap:8px"><span style="font-size:42px;font-weight:800;letter-spacing:-.03em;line-height:.98">{title}.</span><span style="font-size:18px;font-weight:500;opacity:.92">{sub}</span></div>'
    KIT["banner"] = _banner

    KIT["side_item"] = lambda label, href, icon, badge, on: f'<a href="{href}" style="display:flex;align-items:baseline;gap:8px;min-height:44px;padding:8px 12px 0;text-decoration:none;font-size:19px;font-weight:{800 if on else 600};color:{K_INK if on else MUT}"><span style="border-bottom:3px solid {K_INK if on else "transparent"};padding-bottom:2px">{label}</span>' + (f'<span style="font-size:14px;font-weight:700;color:{K_BAD}">{badge}</span>' if badge else "") + '</a>'
    KIT["side_org"] = lambda org, who: f'<div style="display:flex;flex-direction:column;gap:2px;padding:0 12px"><span style="font-size:22px;font-weight:800;letter-spacing:-.02em;line-height:1.05;color:{ACC}">{org}</span><span style="font-size:13.5px;color:{MUT}">{who}</span></div>'
    KIT["side_style"] = f"background:{BG};border-right:1.5px solid {LINE}"
    KIT["heading"] = lambda heading, sub: f'<div style="display:flex;flex-direction:column;gap:8px"><h1 style="margin:0;font-size:48px;font-weight:800;letter-spacing:-.03em;line-height:.98">{heading}</h1><span style="font-size:18px;color:{MUT}">{sub}</span></div>'
    KIT["h1"] = "margin:0;font-size:44px;font-weight:800;letter-spacing:-.03em;line-height:1;text-align:left"
