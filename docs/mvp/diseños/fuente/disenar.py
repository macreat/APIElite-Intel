"""Rebuild the élité flyers and roll-up as HTML and render them to print PNGs with Chrome.

The hero illustrations (hero-*.png) were made with Higgsfield Nano Banana Pro on the élité
account, without text, and cropped to drop the free-plan watermark. The QR tiles (qr-*.png)
are cut from the original designs, so they scan to the same links.

Usage: python disenar.py [name ...]   writes ../finales/<name>.png (all designs by default).
Needs Google Chrome; the Inter font loads from Google Fonts.
"""
import subprocess
import tempfile
import sys
from pathlib import Path

HERE = Path(__file__).parent
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

HEX_MARK = """<svg class="mark" viewBox="22 22 56 60" fill="none" aria-hidden="true">
<path d="M38 48 L49.5 54.6 L49.5 67.8 L38 74.4 L26.5 67.8 L26.5 54.6 Z" stroke="#1d4a73" stroke-width="2.6" stroke-linejoin="round"/>
<path d="M62 48 L73.5 54.6 L73.5 67.8 L62 74.4 L50.5 67.8 L50.5 54.6 Z" stroke="#1d4a73" stroke-width="2.6" stroke-linejoin="round"/>
<path d="M50 30 L61.5 36.6 L61.5 49.8 L50 56.4 L38.5 49.8 L38.5 36.6 Z" stroke="#00d4aa" stroke-width="2.6" stroke-linejoin="round"/>
<circle cx="38" cy="48" r="3.7" fill="#14365e"/><circle cx="62" cy="48" r="3.7" fill="#14365e"/>
<circle cx="50" cy="56.4" r="4" fill="#7eead4" stroke="#fff" stroke-width=".35"/></svg>"""

CSS = """
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=block');
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#0a0e1a}
body{font-family:Inter,sans-serif;color:#f1f5f9;-webkit-font-smoothing:antialiased}
.page{position:relative;width:var(--w);height:var(--h);overflow:hidden;background:
  radial-gradient(120% 60% at 70% 18%,rgba(0,212,170,.10),transparent 60%),#0a0e1a;
  display:flex;flex-direction:column;padding:0 var(--pad) var(--pad)}
.hero{position:absolute;left:0;right:0;top:0;height:var(--hero);overflow:hidden}
.hero img{position:absolute;left:var(--img-x);top:var(--img-top);width:var(--img-w);transform:translateX(-50%);
  -webkit-mask-image:radial-gradient(70% 62% at 50% 48%,#000 55%,transparent 100%)}
.hero::after{content:"";position:absolute;inset:0;
  background:linear-gradient(180deg,rgba(10,14,26,.55) 0%,rgba(10,14,26,0) 20%,rgba(10,14,26,0) 46%,rgba(10,14,26,.82) 80%,#0a0e1a 100%),linear-gradient(90deg,rgba(10,14,26,.55) 0%,rgba(10,14,26,0) 55%)}
.top{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;padding-top:var(--top)}
.brand{display:flex;align-items:center;gap:12px;font-weight:800;letter-spacing:.06em;font-size:var(--brand)}
.brand b{color:#00d4aa}.mark{height:calc(var(--brand)*1.75)}
.pill{border:2px solid #00d4aa;color:#00d4aa;border-radius:99px;padding:8px 20px;font-weight:800;letter-spacing:.16em;font-size:calc(var(--brand)*.62);background:rgba(10,14,26,.55)}
.body{position:relative;z-index:2;margin-top:var(--head-top);display:flex;flex-direction:column;flex:1}
.eyebrow{color:#00d4aa;font-weight:800;letter-spacing:.18em;font-size:var(--eyebrow);margin-bottom:14px}
h1{font-size:var(--h1);line-height:.98;letter-spacing:-.04em;font-weight:900;text-shadow:0 4px 30px rgba(10,14,26,.8)}
h1 em{font-style:normal;color:#00d4aa}
.lede{margin-top:var(--gap);color:#cbd5e1;font-size:var(--lede);line-height:1.4;max-width:94%}
.chips{display:flex;flex-wrap:wrap;gap:10px;margin-top:var(--gap)}
.chip{background:#151d35;border:1px solid rgba(255,255,255,.12);border-radius:99px;padding:9px 18px;font-weight:700;font-size:var(--chip)}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:calc(var(--gap)*1.4)}
.card{background:linear-gradient(160deg,rgba(28,37,65,.92),rgba(21,29,53,.92));border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:18px 18px 20px;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.card .n{color:#00d4aa;font-weight:900;font-size:calc(var(--chip)*1.9);letter-spacing:-.02em}
.card b{display:block;margin-top:6px;font-size:var(--chip);font-weight:800}
.card p{color:#94a3b8;font-size:calc(var(--chip)*.86);margin-top:4px;line-height:1.35}
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:calc(var(--gap)*1.3)}
.tile{background:linear-gradient(160deg,rgba(28,37,65,.92),rgba(21,29,53,.92));border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px 18px}
.tile b{font-size:var(--chip);font-weight:800}.tile p{color:#94a3b8;font-size:calc(var(--chip)*.82);margin-top:2px}
.rows{display:flex;flex-direction:column;gap:16px;margin-top:calc(var(--gap)*1.6)}
.row{display:flex;align-items:center;gap:22px;background:linear-gradient(160deg,rgba(28,37,65,.92),rgba(21,29,53,.92));border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:22px 26px}
.ic{flex:none;width:72px;height:72px;border-radius:14px;background:rgba(0,212,170,.10);border:1px solid rgba(0,212,170,.35);display:grid;place-items:center}
.ic svg{width:36px;height:36px;stroke:#2dd4bf;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.row b{font-size:34px;font-weight:800;letter-spacing:-.01em}.row p{color:#94a3b8;font-size:22px;margin-top:2px}
.band{margin-top:auto;position:relative;top:0;display:flex;align-items:center;gap:var(--gap);background:#00d4aa;color:#0a0e1a;border-radius:18px;padding:var(--band-pad);
  box-shadow:0 0 60px rgba(0,212,170,.22)}
.qr{flex:none;background:#fff;border-radius:10px;width:var(--qr);height:var(--qr);display:grid;place-items:center;overflow:hidden}
.qr img{width:100%;height:100%;image-rendering:pixelated}
.band .k{font-weight:700;font-size:var(--band-k)}
.band .big{font-weight:900;letter-spacing:-.03em;font-size:var(--band-big);line-height:1.05;margin:2px 0 4px}
.band .s{font-weight:600;font-size:var(--band-s);line-height:1.3}
"""

CSS += ".cards,.tiles{margin-bottom:22px}.rows{margin-bottom:44px}"

# Flyers are 10 x 15 cm (2:3), the size of the acrylic signs.
FLYER_VARS = ("--w:816px;--h:1224px;--pad:56px;--top:48px;--brand:22px;--hero:700px;--img-x:58%;--img-top:-30px;--img-w:720px;"
              "--head-top:420px;--h1:60px;--lede:20px;--gap:20px;--chip:17px;--eyebrow:14px;"
              "--band-pad:20px 24px;--qr:132px;--band-k:17px;--band-big:46px;--band-s:15px")
PENDON_VARS = ("--w:800px;--h:2000px;--pad:52px;--top:56px;--brand:30px;--hero:900px;--img-x:50%;--img-top:20px;--img-w:780px;"
               "--head-top:610px;--h1:86px;--lede:28px;--gap:26px;--chip:22px;--eyebrow:20px;"
               "--band-pad:30px 32px;--qr:176px;--band-k:24px;--band-big:66px;--band-s:22px")

ICONS = {
    "phone": '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
    "print": '<svg viewBox="0 0 24 24"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>',
    "bill": '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m9 15 2 2 4-4"/></svg>',
    "bag": '<svg viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
}


def band(qr, k, big, s):
    return (f'<div class="band"><div class="qr"><img src="qr-{qr}.png" alt=""></div>'
            f'<div><div class="k">{k}</div><div class="big">{big}</div><div class="s">{s}</div></div></div>')


def cards(items):
    return '<div class="cards">' + "".join(
        f'<div class="card"><div class="n">{n:02d}</div><b>{t}</b><p>{d}</p></div>' for n, (t, d) in enumerate(items, 1)) + "</div>"


def chips(items):
    return '<div class="chips">' + "".join(f'<span class="chip">{c}</span>' for c in items) + "</div>"


ADDR = "Cra 32 # 10-48, La Aurora, Pasto"
MAIL = "admin@élité.com"
DESIGNS = {
    "panfleto-recargas": dict(vars=FLYER_VARS, hero="recargas", pill="RECARGAS",
        h1='Tu celular, recargado<br><em>sin hacer fila.</em>',
        lede="Eliges operador, número y plan. Pagas por transferencia o contraentrega y te avisamos por WhatsApp.",
        extra=chips(["Claro", "Movistar", "Tigo", "WOM", "ETB"]) + cards([
            ("Elige tu recarga", "Operador, número y plan."),
            ("Paga como quieras", "Transferencia o contraentrega."),
            ("Listo", "Te confirmamos por WhatsApp y SMS.")]),
        band=band("recargas", "Recarga sin salir de casa", "élité.com", f"WhatsApp 300 120 8303 · {MAIL}<br>{ADDR}")),
    "panfleto-impresiones-remotas": dict(vars=FLYER_VARS, hero="impresiones", pill="IMPRESIONES",
        h1='Sube el archivo.<br><em>Recoge la hoja.</em>',
        lede="Copias, páginas, color y tamaño desde tu celular. Nadie descarga nada de un chat.",
        extra=chips(["PDF", "Word", "JPG", "PNG", "Láser y foto"]) + cards([
            ("Sube tu archivo", "En élité.com o por WhatsApp."),
            ("Ves el precio", "Antes de pagar, sin sorpresas."),
            ("Recoges", "Con tu código de 4 dígitos.")]),
        band=band("impresiones", "Escanea y envía tu archivo por WhatsApp", "300 120 8303", f"o súbelo en élité.com · {MAIL}<br>{ADDR}")),
    "panfleto-pago-servicios": dict(vars=FLYER_VARS, hero="servicios", pill="FACTURAS Y SOAT",
        h1='Tus facturas al día,<br><em>sin hacer fila.</em>',
        lede="Pagas en el mostrador en minutos y sigues con tu día.",
        extra=chips(["Facturas de servicios", "SOAT", "Servicios Bemovil"]) + cards([
            ("Trae tu factura", "O pregúntanos por WhatsApp."),
            ("Pagas aquí", "Una persona te atiende."),
            ("Listo", "Sin filas ni recargos por mora.")]),
        band=band("servicios", "¿Qué puedes pagar? Pregúntanos", "300 120 8303", f"élité.com · {MAIL}<br>{ADDR}")),
    "panfleto-papeleria-accesorios": dict(vars=FLYER_VARS, hero="papeleria", pill="PAPELERÍA",
        h1='El mostrador,<br><em>en tu bolsillo.</em>',
        lede="Busca, aparta y pasa a recoger cuando esté listo. A precio de mostrador.",
        extra='<div class="tiles">' + "".join(f'<div class="tile"><b>{t}</b><p>{d}</p></div>' for t, d in [
            ("Bolígrafos", "Negros, de colores y retráctiles"),
            ("Resmas de papel", "Carta y oficio, por resma o caja"),
            ("Sobres de manila", "Carta y oficio"),
            ("Accesorios para celular", "Audífonos, cables y cargadores"),
            ("Tecnología", "Mouse, teclados y memorias USB"),
            ("Regalos y tarjetas", "Bolsas, tarjetas y pines digitales")]) + "</div>",
        band=band("papeleria", "Escanea, aparta y recoge en tienda", "élité.com", f"WhatsApp 300 120 8303 · {MAIL}<br>{ADDR}")),
    "pendon-roll-up-80x200": dict(vars=PENDON_VARS, hero="pendon", pill=None,
        eyebrow="RECARGAS · IMPRESIONES · PAPELERÍA",
        h1='Tu pedido llega<br>al mostrador<br><em>antes que tú.</em>',
        lede="Pides desde el celular y lo dejamos listo. Tú solo pasas a recogerlo.",
        extra='<div class="rows">' + "".join(
            f'<div class="row"><div class="ic">{ICONS[i]}</div><div><b>{t}</b><p>{d}</p></div></div>' for i, t, d in [
                ("phone", "Recargas", "Tu celular, recargado sin hacer fila."),
                ("print", "Impresiones", "Sube el archivo. Recoge la hoja."),
                ("bill", "Facturas y SOAT", "Paga en el mostrador, en minutos."),
                ("bag", "Papelería y accesorios", "El mostrador, en tu bolsillo.")]) + "</div>",
        band=band("pendon", "Escanea y pide desde el celular", "élité.com", f"WhatsApp 300 120 8303 · {MAIL}<br>Cra 32 # 10-48, La Aurora · Pasto")),
}


def page(d):
    pill = f'<span class="pill">{d["pill"]}</span>' if d.get("pill") else ""
    eyebrow = f'<div class="eyebrow">{d["eyebrow"]}</div>' if d.get("eyebrow") else ""
    return f"""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>{CSS}</style></head>
<body><div class="page" style="{d['vars']}">
<div class="hero"><img src="hero-{d['hero']}.png" alt=""></div>
<div class="top"><div class="brand">{HEX_MARK}<span>ELITE <b>INTEL</b></span></div>{pill}</div>
<div class="body">{eyebrow}<h1>{d['h1']}</h1><p class="lede">{d['lede']}</p>{d['extra']}{d['band']}</div>
</div></body></html>"""


def main(only=None):
    out = HERE.parent / "finales"
    out.mkdir(exist_ok=True)
    for name, d in DESIGNS.items():
        if only and name not in only:
            continue
        html = HERE / f"{name}.html"
        html.write_text(page(d), encoding="utf-8")
        w, h = (816, 1224) if d["vars"] is FLYER_VARS else (800, 2000)
        png = out / f"{name}.png"
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--window-size={w},{h}", f"--user-data-dir={Path(tempfile.gettempdir()) / 'elite-disenar-chrome'}",
                        "--force-device-scale-factor=2", "--virtual-time-budget=8000", f"--screenshot={png}",
                        html.resolve().as_uri()], check=True, capture_output=True)
        import time
        for _ in range(60):
            if png.exists() and png.stat().st_size > 0:
                break
            time.sleep(0.5)
        time.sleep(1)
        print(png.name)


if __name__ == "__main__":
    main(sys.argv[1:])
