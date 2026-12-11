# How the reference screens are generated

These scripts write every screen in `../reference/`. They are kept so the screens can be changed and rebuilt without the original design canvas. They are design tooling, not app code. Python 3, standard library only.

| File | What it does |
| --- | --- |
| `gen.py` | Entry point. Defines the shared pieces (button, field, tag, panel, top bar, tabs, map, QR, admin layout) and all 47 screens as wireframes. Then runs itself three more times, once per direction. |
| `kit.py` | The component set of each direction. Replaces the shared pieces with that direction's version. |
| `sp.py`, `pp.py`, `pt.py` | The screens laid out by hand for Site plan, Paper pass and Plain talk (Home, Bills, Passes, Pass ready, Visitor pass). |
| `theme.py` | The placement rules, the six color theme sheets and the scorecard. Calculates the contrast numbers. |
| `dirs.py` | The first one-page sketch of each direction. |
| `export_html.py` | Turns the canvas files into the plain HTML pages in `../reference/`. |

## Rebuild

```sh
cd docs/design/source
python3 gen.py /tmp/hoa-canvas                       # writes *.dc.html (canvas format) and canvas.json
python3 export_html.py /tmp/hoa-canvas ../reference   # writes plain HTML into wireframe/, site-plan/, paper-pass/, plain-talk/, visual/ and index.html
```

`gen.py` writes files for a Claude Design canvas: each `.dc.html` wraps the screen in an `<x-dc>` element. `export_html.py` strips that wrapper, fixes the links between screens, and resolves the two interactive screens (the guard's ID check and Settings) to their first state.

## How a direction is applied

1. `gen.py` builds a screen from the shared pieces. With the `SKIN` environment variable set (`siteplan`, `paper` or `talk`), `kit.py` has already replaced those pieces.
2. The result goes through `skin_post()`, which swaps fonts, maps the wireframe colors to the direction's colors (`SK[...]["colors"]`), and maps corner radii (`SK[...]["rad"]`).
3. Screens named in `sp.py`, `pp.py` or `pt.py` overwrite the generic version.

So to change a color or radius everywhere in a direction, edit its entry in `SK` at the top of `gen.py`. To change a component, edit it in `kit.py`. To change one screen, edit or add it in the direction's file.

If values change here, update `../tokens/` and the direction's spec to match. They are written by hand from these scripts.
