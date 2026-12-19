"""Link preview: fetch title/description of a public web page (with SSRF guard)."""
import html
import ipaddress
import re
import socket
import urllib.request
from urllib.parse import urljoin, urlsplit


def _safe_host(host):
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False
    for i in infos:
        ip = ipaddress.ip_address(i[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
            return False
    return bool(infos)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def _meta(doc, *names):
    for n in names:
        for pat in (r'<meta[^>]+(?:property|name)=["\']%s["\'][^>]*content=["\']([^"\']*)["\']' % re.escape(n),
                    r'<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']%s["\']' % re.escape(n)):
            m = re.search(pat, doc, re.I)
            if m and m.group(1).strip():
                return html.unescape(m.group(1).strip())
    return ""


def parse(doc):
    t = _meta(doc, "og:title", "twitter:title")
    if not t:
        m = re.search(r"<title[^>]*>(.*?)</title>", doc, re.I | re.S)
        t = html.unescape(re.sub(r"\s+", " ", m.group(1)).strip()) if m else ""
    d = _meta(doc, "og:description", "description", "twitter:description")
    return t[:140], d[:220]


def fetch(url):
    """Returns {t, d, h, u} or raises ValueError."""
    opener = urllib.request.build_opener(_NoRedirect)
    for _ in range(4):
        p = urlsplit(url)
        if p.scheme not in ("http", "https") or not p.hostname or (p.port or (443 if p.scheme == "https" else 80)) not in (80, 443):
            raise ValueError("bad url")
        if not _safe_host(p.hostname):
            raise ValueError("blocked host")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; PrivateChatPreview/1.0)", "Accept": "text/html,*/*;q=0.5", "Accept-Language": "fa,en;q=0.8"})
        try:
            r = opener.open(req, timeout=5)
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308) and e.headers.get("Location"):
                url = urljoin(url, e.headers["Location"])
                continue
            raise ValueError("http %d" % e.code)
        ct = (r.headers.get("Content-Type") or "").lower()
        if "html" not in ct:
            return {"t": "", "d": "", "h": p.hostname, "u": url}
        raw = r.read(250000)
        m = re.search(r"charset=([\w-]+)", ct)
        doc = raw.decode(m.group(1) if m else "utf-8", "replace")
        t, d = parse(doc)
        return {"t": t, "d": d, "h": p.hostname, "u": url}
    raise ValueError("too many redirects")
