# Foundations

Rules that hold in every direction and every color theme. A direction changes how a screen looks. It never changes what is on the screen or where the main parts sit.

## Who uses what

hoa-hub is a web app that must work well on a phone (a PWA). Members, guards and visitors use it on a phone. Admins mostly use a wide screen, with a phone version of the daily jobs.

| Code | Role | Screen size |
| --- | --- | --- |
| `M` | Member (owner or tenant) | Phone |
| `S` | Security guard | Phone |
| `V` | Visitor, no sign-in | Phone |
| `AP` | HOA Admin | Phone |
| `A` | HOA Admin | Wide |
| `E` | Estate Admin | Wide |
| `P` | Product Owner | Wide |

## Screen list

47 screens. The file name is the same in `reference/wireframe/`, `reference/site-plan/`, `reference/paper-pass/` and `reference/plain-talk/`. "Feature area" is a rough grouping for finding the right proposal; the proposals themselves are the source of truth.

| Screen | File | Who uses it | Frame | Feature area |
| --- | --- | --- | --- | --- |
| Admin dashboard | `A01-Dashboard.html` | HOA Admin, wide screen | 1280 × 800 | Dashboard (all four) |
| Join requests | `A02-JoinRequests.html` | HOA Admin, wide screen | 1280 × 800 | Auth |
| Review payments | `A03-Payments.html` | HOA Admin, wide screen | 1280 × 800 | Manual payment |
| Gate passes and log | `A04-GatePasses.html` | HOA Admin, wide screen | 1280 × 800 | Gate pass |
| Map dues view | `A05-MapDues.html` | HOA Admin, wide screen | 1280 × 800 | Map, Manual payment |
| Map editor | `A06-MapEditor.html` | HOA Admin, wide screen | 1280 × 800 | Map |
| Lots and members | `A07-LotsMembers.html` | HOA Admin, wide screen | 1280 × 800 | Auth, Gate pass |
| Guards and gates | `A08-GuardsGates.html` | HOA Admin, wide screen | 1280 × 900 | Auth, Gate pass |
| Settings and audit trail | `A09-Settings.html` | HOA Admin, wide screen | 1280 × 1200 | Settings (payment, gate pass, auth) |
| Lot bills | `A11-LotBills.html` | HOA Admin, wide screen | 1280 × 1000 | Manual payment |
| Admin home on phone | `AP1-Dashboard.html` | HOA Admin, phone | 390 × 844 | Dashboard (all four) |
| Join requests on phone | `AP2-JoinRequests.html` | HOA Admin, phone | 390 × 844 | Auth |
| Review a payment on phone | `AP3-Payment.html` | HOA Admin, phone | 390 × 844 | Manual payment |
| Gate passes on phone | `AP4-Gate.html` | HOA Admin, phone | 390 × 844 | Gate pass |
| More admin pages on phone | `AP5-More.html` | HOA Admin, phone | 390 × 844 | Menu |
| Estate gates and guards | `E01-EstateGates.html` | Estate Admin | 1280 × 800 | Gate pass |
| Outer gate log | `E02-EstateLog.html` | Estate Admin | 1280 × 800 | Gate pass |
| Join your HOA | `M01-Join.html` | Member | 390 × 844 | Auth |
| Waiting for approval | `M02-Pending.html` | Member | 390 × 844 | Auth |
| Sign in | `M03-SignIn.html` | Member | 390 × 844 | Auth |
| Home | `M04-Home.html` | Member | 390 × 844 | Home (all four) |
| Map | `M05-Map.html` | Member | 390 × 844 | Map |
| Bills | `M06-Bills.html` | Member | 390 × 844 | Manual payment |
| Submit payment | `M07-Pay.html` | Member | 390 × 844 | Manual payment |
| Payment sent | `M08-Submitted.html` | Member | 390 × 844 | Manual payment |
| Gate passes | `M09-Passes.html` | Member | 390 × 844 | Gate pass |
| New gate pass | `M10-NewPass.html` | Member | 390 × 844 | Gate pass |
| Pass ready | `M11-PassReady.html` | Member | 390 × 844 | Gate pass |
| Notifications | `M12-Notifications.html` | Member | 390 × 844 | Notifications (payment, gate pass) |
| Account | `M13-Account.html` | Member | 390 × 844 | Auth |
| Verify your email | `M14-VerifyEmail.html` | Member | 390 × 844 | Auth |
| Forgot password | `M15-ForgotPassword.html` | Member | 390 × 844 | Auth |
| Set a new password | `M16-NewPassword.html` | Member | 390 × 844 | Auth |
| HOAs | `P01-HOAs.html` | Product Owner | 1280 × 800 | Auth |
| Create HOA | `P02-CreateHOA.html` | Product Owner | 1280 × 920 | Auth |
| HOA details | `P03-HOA.html` | Product Owner | 1280 × 800 | Auth |
| Estates and areas | `P04-Estates.html` | Product Owner | 1280 × 800 | Auth, Gate pass |
| Support view | `P05-Support.html` | Product Owner | 1280 × 800 | Auth (support view) |
| Map editing as support | `P06-MapSupport.html` | Product Owner | 1280 × 800 | Map |
| Choose your gate | `S00-ChooseGate.html` | Security guard | 390 × 844 | Gate pass |
| Scan a pass | `S01-Scan.html` | Security guard | 390 × 844 | Gate pass |
| Pass is valid | `S02-Valid.html` | Security guard | 390 × 844 | Gate pass |
| Wrong gate | `S03-WrongGate.html` | Security guard | 390 × 844 | Gate pass |
| Checked in | `S04-CheckedIn.html` | Security guard | 390 × 844 | Gate pass, Map |
| No connection | `S05-Offline.html` | Security guard | 390 × 844 | Gate pass |
| Find a lot | `S06-FindLot.html` | Security guard | 390 × 844 | Map |
| Visitor gate pass | `V01-VisitorPass.html` | Visitor (no sign-in) | 390 × 844 | Gate pass, Map |

The app flow that connects them is in `reference/wireframe/Main.html` and [images/app-flow.png](images/app-flow.png).

## Layout

### Phone frame

Screens are drawn at **390 × 844**. That is the drawing size, not a fixed width: build the column fluid. A phone screen is one column with up to four fixed parts:

| Part | Size | Notes |
| --- | --- | --- |
| Top bar | 60 to 72px tall, by direction | Title, optional Back at the left (44 × 44 tap area), optional sub line, optional single item at the right (the bell, a status, or a small New button). |
| Main | Fills the rest, scrolls | 16px padding on all sides, 16px gap between blocks. |
| Action area | As tall as its content | Only on screens with a main action. 12px top, 16px sides, 16px bottom, 8px gap. Holds the main button, then at most one quiet link or helper line. |
| Bottom tabs | 64px | Only on top-level screens. |

Bottom tabs by role:

| Role | Tabs, left to right |
| --- | --- |
| Member | Home, Passes, Bills, Map, Account |
| Security guard | Scan, Today, Find lot |
| HOA Admin on a phone | Home, Requests, Payments, Gate, More |

Screens reached by Back (a form, a result, a detail) have no bottom tabs.

### Wide frame

Screens are drawn at **1280** wide. Two columns that wrap:

| Part | Size | Notes |
| --- | --- | --- |
| Side menu | `flex: 1 1 220px`, 20px top and bottom, 16px sides, 16px gap | Organisation name and the signed-in role, the menu, then quiet links pinned to the bottom. Each menu item is at least 44px tall. A count sits at the right of an item when something is waiting. |
| Main | `flex: 999 1 560px`, 28px top and bottom, 32px sides, 20px gap | First row: page title and one-line summary at the left, page actions at the right. Then the content. |

Side menu by role:

| Role | Menu | Bottom links |
| --- | --- | --- |
| HOA Admin | Dashboard, Join requests, Payments, Gate passes, Map | Lots and members, Guards and gates, Settings and audit trail |
| Estate Admin | Gates and guards, Gate log | A note on what the role can see |
| Member | Passes, Bills, Map, Account, each with its icon | |
| Security guard | Gate, Today, Map, Account, each with its icon | |
| Product Owner | HOAs, Estates and areas | A note that these accounts are made by the hoa-hub team |

### Phone screens on a wide screen

The member, guard and visitor screens are drawn for a phone only. On a wide screen they follow these rules, and never show as a phone-wide column in the middle of an empty page:

- **Members and guards get the side menu,** with the same places as their bottom tabs. It also stays on screens reached by Back, which have no bottom tabs on a phone.
- **The content uses the room beside the menu,** up to 1100px. What a screen is about stands at the left (the ticket, the statement, the camera, the answer to a scan), and what to do with it at the right. The two parts wrap to one column where there is no room for both.
- **Forms stand on a white sheet,** at most 640px wide when there is one column of fields.
- **Main buttons are at most 360px wide,** right under what they are about.
- **Signing in, joining and a short message are one white sheet,** 480px wide, in the middle. There is no menu, because nobody is signed in or let in yet.
- **A visitor's page** has no menu either: the ticket at the left, the way to the lot at the right.

### One breakpoint: 760px

Under 760px the wide layout folds to one column:

- The side menu of an admin goes full width above the content, and its items become one row that scrolls sideways, with the current page in view. The side menu of a member or a guard becomes the bottom tabs. The bottom links are hidden (on a phone the admin reaches them through More).
- Main padding drops to 20px top and bottom, 16px sides. The page title drops to 22px.
- Multi-column content wraps to one column.
- Tables keep a minimum width of 600px inside a container that scrolls sideways. The page itself never scrolls sideways.

## Ten placement rules

Every screen follows these. They come from published guidance (listed below) and were agreed before any color or type was picked.

![Placement rules on a phone and on a wide screen](images/placement-rules.png)

On a phone:

1. **Top bar holds the title, Back and rare actions only.** The top of a phone is the hardest place to reach.
2. **Summary before detail.** What you owe and who is coming today are first on Home.
3. **One main action, in the lower part of the screen.** New gate pass, Send for review and Check in sit in the bottom 40%, where the thumb rests.
4. **Bottom tabs: three to five places, each an icon with a label.**
5. **Big tap targets.** Buttons and rows are at least 44 to 48px tall, with space between them.
6. **Quiet secondary actions.** Cancel pass and Remove are outlined or plain links, and sit apart from the main button.
7. **Status is never color alone.** Every status has a color and a word, and in two of the three directions an icon too. The dues map has a legend, and partly paid and overdue lots also carry a pattern.

On a wide screen:

8. **Side menu on wide screens.** On a phone the same places become bottom tabs.
9. **Title top left, main action top right,** in the same corner on every page.
10. **Filters above tables, row actions at the end of the row.** Approve and Reject stay beside the row they change.

Color mix: about 60% neutral background, 30% panels and menus, 10% brand color. The brand color is for main buttons, links and the active tab. Status colors are a separate set and never count as brand color.

Sources: Smashing Magazine, "The Thumb Zone: Designing For Mobile Users" (rules 1 and 3, and the one-hand figures); UXPin, "Mobile Navigation Design" (rules 3, 4, 5 and 8); Vision Australia, "The 60-30-10 design rule" (color mix); Red Hat design system, "Using color" (rule 7 and the separate status set). Rules 2, 6, 9 and 10 are common dashboard practice and our own call.

## Status colors

These are fixed. They do not change with the direction or the brand color, so a member, a guard and an admin all learn one set.

| Meaning | Words that use it | Color | Icon |
| --- | --- | --- | --- |
| Good, done | Paid, Valid, Approved, Active, Checked in | `#1F6B3A` | check |
| Needs attention soon | Due, In review, Waiting for review, Reminder sent | `#8A6200` | clock |
| Problem | Overdue, Refused, Wrong gate, Removed, errors | `#A33A1E` | warning triangle |
| Waiting on someone else | Pending, Needs approval, Invited, From logbook | `#24508F` | clock |
| Plain information | Inside, Your home, Construction | brand color | none |
| Finished and neutral | Left, Out, Retired | muted text color | none |

Destructive buttons (Reject, Cancel payment, Refuse entry, Sign out, Remove) use text `#9A3B12` and border `#E2B9A6` on the surface color. They are never filled.

The full-width result at the gate is the one place a status color is used as a fill: `#1F6B3A` for Valid and Checked in, `#A33A1E` for Wrong gate, with white text.

Dues map, lot fills:

| State | Fill | Extra cue |
| --- | --- | --- |
| Paid | `#CFE8D6` | |
| Due | `#F6E7B8` | |
| Partly paid | `#F2B98F` | Dot pattern, dots `#9A4F1F`, 6px grid, 1.1px radius |
| Overdue | `#D9704F` | 45° stripes `#8E3A1F`, 2px wide on a 6px repeat |
| No bill | neutral, by direction | |
| Selected lot | brand color, 2.5px outline, white number | |

The theme comparison sheets in [color-themes.md](color-themes.md) used slightly brighter versions for large fills (`#1E7A45`, `#B7791F`, `#B93A26`). The values in the tables above are the ones in the three directions and are the ones to build with.

## Icons

22 line icons, in [icons.svg](icons.svg): `home`, `bill`, `pass`, `map`, `back`, `scan`, `list`, `check`, `clock`, `warn`, `up`, `share`, `wifi`, `phone`, `plus`, `minus`, `bell`, `user`, `chev`, `more`, `build`, `tree`.

- Drawn on a 24 × 24 grid, no fill, 1.8 stroke, round caps and joins, color from `currentColor`.
- Sizes: 12px inside a status tag, 18 to 20px in buttons, rows and tabs, 24px in the top bar, 36 to 44px for a full-screen state.
- An icon always sits beside a word, except Back and the bell, which carry an `aria-label`.
- No icon sits in a tinted circle or rounded square. That was the main thing that made the first wireframes look generic.

## Accessibility baseline

- Text contrast is at least 4.5 : 1. Measured values for each direction are in its spec.
- Tap targets are at least 44 × 44px.
- Form controls have a visible label above them. Placeholders are examples, never the label.
- Inputs use 16px text or larger, so phones do not zoom on focus.
- The map and the QR code have a text alternative (`role="img"` with an `aria-label`). The pass always shows the backup code as text beside the QR.
- Rotated stamps (Paper pass) and uppercase labels (Site plan, Paper pass) are styling only. The text in the markup is plain, in normal reading order.

## Words

The words on the screens are part of the design and are the same in every direction, apart from Plain talk, which turns labels into sentences. Plain language, sentence case, peso amounts with two decimals (`₱1,500.00`), dates as `Dec 15` or `Dec 11, 2026`, times as `2:14 PM`.
