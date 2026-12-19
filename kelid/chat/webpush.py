"""Web Push (RFC 8030 + RFC 8291 aes128gcm + RFC 8292 VAPID) in pure Python.

The phone's Python has only the standard library (no `cryptography`), so P-256 ECDH/ECDSA and
AES-128-GCM are implemented here. Payloads are tiny, so speed is irrelevant.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import struct
import time
import urllib.error
import urllib.request
from urllib.parse import urlparse

# ---- P-256 ------------------------------------------------------------------------------------
P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
GX = 0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296
GY = 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5


def _jac_double(pt):
    x, y, z = pt
    if y == 0 or z == 0:
        return (0, 1, 0)
    s = (4 * x * y * y) % P
    m = (3 * (x - z * z) * (x + z * z)) % P  # a = -3
    nx = (m * m - 2 * s) % P
    ny = (m * (s - nx) - 8 * pow(y, 4, P)) % P
    nz = (2 * y * z) % P
    return (nx, ny, nz)


def _jac_add(p1, p2):
    if p1[2] == 0:
        return p2
    if p2[2] == 0:
        return p1
    x1, y1, z1 = p1
    x2, y2, z2 = p2
    z1s, z2s = z1 * z1 % P, z2 * z2 % P
    u1, u2 = x1 * z2s % P, x2 * z1s % P
    s1, s2 = y1 * z2s * z2 % P, y2 * z1s * z1 % P
    if u1 == u2:
        return _jac_double(p1) if s1 == s2 else (0, 1, 0)
    h, r = (u2 - u1) % P, (s2 - s1) % P
    h2 = h * h % P
    h3 = h * h2 % P
    v = u1 * h2 % P
    nx = (r * r - h3 - 2 * v) % P
    ny = (r * (v - nx) - s1 * h3) % P
    nz = (h * z1 * z2) % P
    return (nx, ny, nz)


def _mul(k, point):
    """k * point; point is an affine (x, y) tuple. Returns affine (x, y)."""
    result = (0, 1, 0)
    addend = (point[0], point[1], 1)
    while k:
        if k & 1:
            result = _jac_add(result, addend)
        addend = _jac_double(addend)
        k >>= 1
    if result[2] == 0:
        raise ValueError("point at infinity")
    zi = pow(result[2], -1, P)
    return (result[0] * zi * zi % P, result[1] * zi * zi * zi % P)


def _on_curve(x, y):
    return (y * y - (x * x * x - 3 * x + B)) % P == 0


def new_private() -> int:
    while True:
        d = int.from_bytes(secrets.token_bytes(32), "big")
        if 1 <= d < N:
            return d


def public_bytes(d: int) -> bytes:
    x, y = _mul(d, (GX, GY))
    return b"\x04" + x.to_bytes(32, "big") + y.to_bytes(32, "big")


def _parse_public(raw: bytes):
    if len(raw) != 65 or raw[0] != 4:
        raise ValueError("bad public key")
    x, y = int.from_bytes(raw[1:33], "big"), int.from_bytes(raw[33:], "big")
    if not _on_curve(x, y):
        raise ValueError("point not on curve")
    return x, y


def ecdh(d: int, peer_raw: bytes) -> bytes:
    return _mul(d, _parse_public(peer_raw))[0].to_bytes(32, "big")


def ecdsa_sign(d: int, msg: bytes) -> bytes:
    z = int.from_bytes(hashlib.sha256(msg).digest(), "big")
    while True:
        k = new_private()
        r = _mul(k, (GX, GY))[0] % N
        if r == 0:
            continue
        s = pow(k, -1, N) * (z + r * d) % N
        if s:
            return r.to_bytes(32, "big") + s.to_bytes(32, "big")


# ---- AES-128-GCM ------------------------------------------------------------------------------
def _build_sbox():
    sbox = [0] * 256
    p = q = 1
    while True:
        p = p ^ ((p << 1) & 0xFF) ^ (0x1B if p & 0x80 else 0)
        q ^= q << 1
        q ^= q << 2
        q ^= q << 4
        q &= 0xFF
        if q & 0x80:
            q ^= 0x09
        x = q ^ ((q << 1) | (q >> 7)) & 0xFF ^ ((q << 2) | (q >> 6)) & 0xFF ^ ((q << 3) | (q >> 5)) & 0xFF ^ ((q << 4) | (q >> 4)) & 0xFF
        sbox[p] = (x ^ 0x63) & 0xFF
        if p == 1:
            break
    sbox[0] = 0x63
    return sbox


SBOX = _build_sbox()


def _xtime(a):
    return ((a << 1) ^ 0x1B) & 0xFF if a & 0x80 else a << 1


def _expand_key(key: bytes):
    w = [list(key[i:i + 4]) for i in range(0, 16, 4)]
    rcon = 1
    for i in range(4, 44):
        t = list(w[i - 1])
        if i % 4 == 0:
            t = t[1:] + t[:1]
            t = [SBOX[b] for b in t]
            t[0] ^= rcon
            rcon = _xtime(rcon)
        w.append([w[i - 4][j] ^ t[j] for j in range(4)])
    return [sum((w[r * 4 + c] for c in range(4)), []) for r in range(11)]


def _aes_block(rk, block: bytes) -> bytes:
    s = [b ^ k for b, k in zip(block, rk[0])]
    for rnd in range(1, 11):
        s = [SBOX[b] for b in s]
        # ShiftRows (state is column-major: index = 4*col + row)
        s = [s[(i + 4 * (i % 4)) % 16] for i in range(16)]
        if rnd != 10:
            t = []
            for c in range(4):
                a = s[4 * c:4 * c + 4]
                t += [
                    _xtime(a[0]) ^ (_xtime(a[1]) ^ a[1]) ^ a[2] ^ a[3],
                    a[0] ^ _xtime(a[1]) ^ (_xtime(a[2]) ^ a[2]) ^ a[3],
                    a[0] ^ a[1] ^ _xtime(a[2]) ^ (_xtime(a[3]) ^ a[3]),
                    (_xtime(a[0]) ^ a[0]) ^ a[1] ^ a[2] ^ _xtime(a[3]),
                ]
            s = t
        s = [b ^ k for b, k in zip(s, rk[rnd])]
    return bytes(s)


def _gf_mul(x: int, y: int) -> int:
    z, v = 0, y
    for i in range(127, -1, -1):
        if (x >> i) & 1:
            z ^= v
        v = (v >> 1) ^ (0xE1 << 120) if v & 1 else v >> 1
    return z


def _ghash(h: int, data: bytes) -> int:
    y = 0
    for i in range(0, len(data), 16):
        blk = data[i:i + 16].ljust(16, b"\0")
        y = _gf_mul(y ^ int.from_bytes(blk, "big"), h)
    return y


def aes128gcm_encrypt(key: bytes, nonce: bytes, plaintext: bytes) -> bytes:
    rk = _expand_key(key)
    h = int.from_bytes(_aes_block(rk, b"\0" * 16), "big")
    j0 = nonce + b"\0\0\0\1"
    out = bytearray()
    for i in range(0, len(plaintext), 16):
        ctr = nonce + struct.pack(">I", 2 + i // 16)
        ks = _aes_block(rk, ctr)
        out += bytes(a ^ b for a, b in zip(plaintext[i:i + 16], ks))
    ct = bytes(out)
    pad = ct + b"\0" * (-len(ct) % 16)
    lens = struct.pack(">QQ", 0, len(ct) * 8)
    s = _ghash(h, pad + lens)
    tag = (s ^ int.from_bytes(_aes_block(rk, j0), "big")).to_bytes(16, "big")
    return ct + tag


# ---- Web Push ---------------------------------------------------------------------------------
def b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def unb64u(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _hkdf_extract(salt: bytes, ikm: bytes) -> bytes:
    return hmac.new(salt, ikm, hashlib.sha256).digest()


def _hkdf_expand(prk: bytes, info: bytes, n: int) -> bytes:
    return hmac.new(prk, info + b"\x01", hashlib.sha256).digest()[:n]


def encrypt_payload(sub_keys: dict, data: bytes) -> bytes:
    ua_pub = unb64u(sub_keys["p256dh"])
    auth = unb64u(sub_keys["auth"])
    as_priv = new_private()
    as_pub = public_bytes(as_priv)
    secret = ecdh(as_priv, ua_pub)
    ikm = _hkdf_expand(_hkdf_extract(auth, secret), b"WebPush: info\0" + ua_pub + as_pub, 32)
    salt = secrets.token_bytes(16)
    prk = _hkdf_extract(salt, ikm)
    cek = _hkdf_expand(prk, b"Content-Encoding: aes128gcm\0", 16)
    nonce = _hkdf_expand(prk, b"Content-Encoding: nonce\0", 12)
    body = aes128gcm_encrypt(cek, nonce, data + b"\x02")
    return salt + struct.pack(">IB", 4096, len(as_pub)) + as_pub + body


def vapid_header(priv: int, pub: bytes, endpoint: str, subject: str) -> str:
    u = urlparse(endpoint)
    head = b64u(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode())
    claims = b64u(json.dumps({"aud": f"{u.scheme}://{u.netloc}", "exp": int(time.time()) + 12 * 3600, "sub": subject},
                             separators=(",", ":")).encode())
    sig = ecdsa_sign(priv, f"{head}.{claims}".encode())
    return f"vapid t={head}.{claims}.{b64u(sig)}, k={b64u(pub)}"


def load_or_create_key(path: str):
    """Returns (private int, public 65 bytes); the private scalar is kept as hex in `path`."""
    try:
        d = int(open(path).read().strip(), 16)
        if not 1 <= d < N:
            raise ValueError
    except Exception:
        d = new_private()
        with open(path, "w") as f:
            f.write("%064x\n" % d)
        try:
            os.chmod(path, 0o600)
        except Exception:
            pass
    return d, public_bytes(d)


def send(subscription: dict, payload: dict, priv: int, pub: bytes, subject: str, ttl=60, urgent=False, timeout=15):
    """Blocking. Returns the HTTP status code (201 = accepted). Raises urllib.error.HTTPError on 4xx/5xx."""
    ep = subscription["endpoint"]
    body = encrypt_payload(subscription["keys"], json.dumps(payload).encode())
    req = urllib.request.Request(ep, data=body, method="POST", headers={
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "TTL": str(ttl),
        "Authorization": vapid_header(priv, pub, ep, subject),
        **({"Urgency": "high"} if urgent else {}),
    })
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status
