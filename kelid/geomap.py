"""Symbolic neighbourhood / city maps built from OpenStreetMap data (Overpass + Nominatim, both free).
The raw data is cached in the database, so a map that was built once can be re-drawn, downloaded and shown offline.
© OpenStreetMap contributors (ODbL) - the attribution is drawn on every map."""
import hashlib
import html
import json
import math
import urllib.parse
import urllib.request

UA = "KelidApp/1.0 (real-estate agency tool)"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
NOMINATIM = "https://nominatim.openstreetmap.org/search"

POI_KINDS = {  # key -> (emoji, Persian label, color)
    "metro": ("🚇", "ایستگاه مترو/قطار", "#6a3fb5"),
    "school": ("🏫", "مدرسه", "#d98a00"),
    "hospital": ("🏥", "بیمارستان/درمانگاه", "#c62828"),
    "pharmacy": ("💊", "داروخانه", "#2e7d32"),
    "market": ("🛒", "فروشگاه/بازار", "#0277bd"),
    "bank": ("🏦", "بانک", "#455a64"),
    "mosque": ("🕌", "مسجد", "#00796b"),
    "park": ("🌳", "پارک", "#388e3c"),
}
ROAD_W = {"motorway": 9, "trunk": 8, "primary": 7, "secondary": 5.5, "tertiary": 4.5, "unclassified": 3, "residential": 3, "living_street": 2.5, "pedestrian": 2, "service": 1.5}


def _http(url, data=None, timeout=45):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def geocode(q, limit=5):
    url = NOMINATIM + "?" + urllib.parse.urlencode({"q": q, "format": "jsonv2", "limit": limit, "accept-language": "fa"})
    try:
        rows = _http(url, timeout=20)
    except Exception as e:  # noqa: BLE001
        raise ValueError("جستجوی مکان ممکن نشد؛ اینترنت را بررسی کن و دوباره امتحان کن") from e
    return [{"name": r.get("display_name", ""), "lat": float(r["lat"]), "lon": float(r["lon"])} for r in rows]


def _overpass(query):
    last = None
    for ep in OVERPASS:
        try:
            return _http(ep, urllib.parse.urlencode({"data": query}).encode(), timeout=50)
        except Exception as e:  # noqa: BLE001
            last = e
    raise ValueError("سرور نقشه پاسخ نداد؛ چند دقیقه بعد دوباره امتحان کن") from last


def fetch_area(lat, lon, radius):
    rd = "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian" + ("|service" if radius <= 1000 else "")
    q = f"""[out:json][timeout:40];
(way["highway"~"^({rd})$"](around:{radius},{lat},{lon});
 way["railway"~"^(rail|subway|light_rail|tram)$"](around:{radius},{lat},{lon});
 way["waterway"~"^(river|stream|canal)$"](around:{radius},{lat},{lon});
 way["natural"="water"](around:{radius},{lat},{lon});
 way["leisure"~"^(park|garden)$"](around:{radius},{lat},{lon});
 way["landuse"~"^(grass|forest|recreation_ground)$"](around:{radius},{lat},{lon}););
out geom tags;
(nwr["amenity"~"^(school|hospital|clinic|pharmacy|bank|place_of_worship|marketplace)$"](around:{radius},{lat},{lon});
 nwr["shop"~"^(mall|supermarket)$"](around:{radius},{lat},{lon});
 nwr["railway"="station"](around:{radius},{lat},{lon});
 nwr["public_transport"="station"](around:{radius},{lat},{lon}););
out center tags;"""
    return _compact(_overpass(q))


def fetch_city(lat, lon, radius):
    q = f"""[out:json][timeout:60];
(way["highway"~"^(motorway|trunk|primary|secondary)$"](around:{radius},{lat},{lon});
 way["railway"="rail"](around:{radius},{lat},{lon});
 way["waterway"="river"](around:{radius},{lat},{lon});
 way["natural"="water"](around:{radius},{lat},{lon});
 way["leisure"="park"](around:{radius},{lat},{lon}););
out geom tags;"""
    return _compact(_overpass(q))


def _compact(js):
    """Keep only what the renderer needs."""
    ways, pois = [], []
    for e in js.get("elements", []):
        t = e.get("tags", {}) or {}
        if e["type"] == "way" and e.get("geometry"):
            kind = None
            if "highway" in t:
                kind = ("road", t["highway"])
            elif "railway" in t:
                kind = ("rail", "")
            elif "waterway" in t:
                kind = ("river", "")
            elif t.get("natural") == "water":
                kind = ("water", "")
            elif t.get("leisure") in ("park", "garden") or t.get("landuse") in ("grass", "forest", "recreation_ground"):
                kind = ("park", "")
            if kind:
                ways.append({"k": kind[0], "c": kind[1], "g": [[round(p["lat"], 6), round(p["lon"], 6)] for p in e["geometry"]]})
        else:
            lat = e.get("lat") or (e.get("center") or {}).get("lat")
            lon = e.get("lon") or (e.get("center") or {}).get("lon")
            if lat is None:
                continue
            k = None
            if t.get("railway") == "station" or t.get("public_transport") == "station":
                k = "metro"
            else:
                a = t.get("amenity")
                k = {"school": "school", "hospital": "hospital", "clinic": "hospital", "pharmacy": "pharmacy", "bank": "bank", "place_of_worship": "mosque", "marketplace": "market"}.get(a)
                if not k and t.get("shop") in ("mall", "supermarket"):
                    k = "market"
            if k == "mosque" and t.get("religion") not in (None, "muslim"):
                continue
            if k:
                pois.append({"k": k, "n": (t.get("name:fa") or t.get("name") or "")[:30], "lat": round(lat, 6), "lon": round(lon, 6)})
    return {"ways": ways, "pois": pois}


def dist_m(lat1, lon1, lat2, lon2):
    x = math.radians(lon2 - lon1) * math.cos(math.radians((lat1 + lat2) / 2))
    y = math.radians(lat2 - lat1)
    return 6371000 * math.hypot(x, y)


def _e(x):
    return html.escape(str(x or ""))


def _fa(n):
    return str(n).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))


def nearest_pois(data, lat, lon, per_kind=2, total=12, rnd=10):
    best = {}
    for p in data.get("pois", []):
        d = dist_m(lat, lon, p["lat"], p["lon"])
        best.setdefault(p["k"], []).append((d, p))
    out = []
    for k, lst in best.items():
        for d, p in sorted(lst, key=lambda x: x[0])[:per_kind]:
            out.append({"k": k, "n": p["n"], "lat": p["lat"], "lon": p["lon"], "d": int(round(d / rnd) * rnd)})
    out.sort(key=lambda x: x["d"])
    return out[:total]


def _offset(seed):
    h = hashlib.sha256(str(seed).encode()).digest()
    ang = h[0] / 255 * 2 * math.pi
    return math.cos(ang) * (60 + h[1] / 255 * 60), math.sin(ang) * (60 + h[1] / 255 * 60)  # 60..120 m


def render_area(data, lat, lon, radius, title="", subtitle="", approx=False, seed=0):
    """Return (svg_text, poi_list). approx=True draws a soft circle that merely contains the property (for customers' eyes)."""
    S = 1000.0
    k = S / (2 * radius)
    cl = math.cos(math.radians(lat))
    # in approx mode the viewport is shifted so the real spot is not the exact centre
    ox, oy = _offset(seed) if approx else (0, 0)
    cx0, cy0 = lon, lat

    def P(la, lo):
        x = (lo - cx0) * cl * 111320 - ox
        y = (la - cy0) * 110540 - oy
        return S / 2 + x * k, S / 2 - y * k

    def path(g, close=False):
        pts = [P(a, b) for a, b in g]
        return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + (" Z" if close else "")

    w = data.get("ways", [])
    parts = [f'<rect width="{S}" height="{S}" fill="#f3efe6"/>']
    for e in w:
        if e["k"] == "park":
            parts.append(f'<path d="{path(e["g"], True)}" fill="#cfe8c4" stroke="#b5d6a8" stroke-width="1"/>')
    for e in w:
        if e["k"] == "water":
            parts.append(f'<path d="{path(e["g"], True)}" fill="#bcdcf2" stroke="#9cc7e6" stroke-width="1"/>')
        elif e["k"] == "river":
            parts.append(f'<path d="{path(e["g"])}" fill="none" stroke="#9cc7e6" stroke-width="{max(3, 6 * k * 4):.1f}" stroke-linecap="round"/>')
    roads = [e for e in w if e["k"] == "road"]
    roads.sort(key=lambda e: ROAD_W.get(e["c"], 3))

    def rw(e, extra=0):
        return max(1.2, ROAD_W.get(e["c"], 3) * k * 3.2 * (1 if radius <= 1500 else 0.8)) + extra
    for e in roads:
        parts.append(f'<path d="{path(e["g"])}" fill="none" stroke="#c9c2b0" stroke-width="{rw(e, 2):.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
    for e in roads:
        col = "#ffd98a" if e["c"] in ("motorway", "trunk", "primary") else "#ffffff"
        parts.append(f'<path d="{path(e["g"])}" fill="none" stroke="{col}" stroke-width="{rw(e):.1f}" stroke-linecap="round" stroke-linejoin="round"/>')
    for e in w:
        if e["k"] == "rail":
            parts.append(f'<path d="{path(e["g"])}" fill="none" stroke="#777" stroke-width="2.2" stroke-dasharray="10 7"/>')
    pois = nearest_pois(data, lat, lon, rnd=50 if approx else 10)
    # symbols for pois
    for p in pois:
        x, y = P(p["lat"], p["lon"])
        if not (20 < x < S - 20 and 20 < y < S - 20):
            continue
        em, lab, col = POI_KINDS[p["k"]]
        parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="19" fill="#fff" stroke="{col}" stroke-width="3"/><text x="{x:.1f}" y="{y + 8:.1f}" font-size="22" text-anchor="middle">{em}</text>')
    hx, hy = P(lat, lon)
    if approx:
        parts.append(f'<circle cx="{hx:.1f}" cy="{hy:.1f}" r="{250 * k:.1f}" fill="#e53935" fill-opacity=".14" stroke="#e53935" stroke-width="3" stroke-dasharray="9 7"/>')
        parts.append(f'<text x="{hx:.1f}" y="{hy + 10:.1f}" font-size="30" text-anchor="middle">🏠</text>')
        note = "موقعیت تقریبی"
    else:
        parts.append(f'<circle cx="{hx:.1f}" cy="{hy:.1f}" r="{200 * k:.1f}" fill="#e53935" fill-opacity=".10" stroke="#e53935" stroke-width="2"/>')
        parts.append(f'<circle cx="{hx:.1f}" cy="{hy:.1f}" r="26" fill="#e53935" stroke="#fff" stroke-width="4"/><text x="{hx:.1f}" y="{hy + 10:.1f}" font-size="28" text-anchor="middle">🏠</text>')
        note = ""
    # scale bar + north
    nice = 100 if radius <= 600 else 200 if radius <= 1200 else 500 if radius <= 2500 else 1000
    bw = nice * k
    parts.append(f'<g transform="translate(30,{S - 70})"><rect x="-8" y="-24" width="{bw + 56:.0f}" height="46" rx="8" fill="#fff" fill-opacity=".85"/><rect x="0" y="0" width="{bw:.1f}" height="6" fill="#333"/>'
                 f'<text x="0" y="-8" font-size="16" fill="#333">{_fa(nice)} متر</text></g>')
    parts.append('<g transform="translate(940,110)"><circle r="30" fill="#fff" fill-opacity=".85"/><path d="M0,-22 L9,10 L0,3 L-9,10 Z" fill="#333"/><text y="26" font-size="13" text-anchor="middle" fill="#333">N</text></g>')
    head = (f'<rect width="{S}" height="78" fill="#0f5c4d"/><text x="{S - 24}" y="36" font-size="28" fill="#fff" text-anchor="end" font-weight="bold" direction="rtl">{_e(title)}</text>'
            f'<text x="{S - 24}" y="64" font-size="18" fill="#d6efe8" text-anchor="end" direction="rtl">{_e(subtitle)}{(" · " + note) if note else ""}</text>')
    foot = f'<text x="{S - 10}" y="{S - 8}" font-size="12" fill="#555" text-anchor="end">© OpenStreetMap contributors</text>'
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {int(S)} {int(S)}" width="1000" height="1000" font-family="Tahoma, Vazirmatn, sans-serif">'
           f'<defs><clipPath id="c"><rect width="{S}" height="{S}"/></clipPath></defs><g clip-path="url(#c)">{"".join(parts)}{head}{foot}</g></svg>')
    return svg, pois


def render_city(data, clat, clon, radius, pins, title=""):
    """pins: [{n:int, lat, lon, kind(str), title}] -> numbered symbols."""
    svg, _ = render_area(data, clat, clon, radius, title=title, subtitle="نقشهٔ ملک‌های ما")
    S = 1000.0
    k = S / (2 * radius)
    cl = math.cos(math.radians(clat))
    out = []
    for p in pins:
        x = S / 2 + (p["lon"] - clon) * cl * 111320 * k
        y = S / 2 - (p["lat"] - clat) * 110540 * k
        if 10 < x < S - 10 and 90 < y < S - 10:
            out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="20" fill="#e53935" stroke="#fff" stroke-width="3"/><text x="{x:.1f}" y="{y + 7:.1f}" font-size="18" fill="#fff" text-anchor="middle" font-weight="bold">{_fa(p["n"])}</text>')
    legend = "".join(f'<text x="{S - 24}" y="{108 + i * 24}" font-size="16" fill="#222" text-anchor="end" direction="rtl">{_fa(p["n"])}. {_e(p["title"])[:34]}</text>' for i, p in enumerate(pins[:20]))
    bg = f'<rect x="{S - 380}" y="88" width="368" height="{24 + min(len(pins), 20) * 24 + 8}" rx="10" fill="#fff" fill-opacity=".88"/>' if pins else ""
    return svg.replace("</g></svg>", bg + "".join(out) + legend + "</g></svg>")
