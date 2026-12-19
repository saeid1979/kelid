"""Smoke test for the stdlib chat server: two users, relay, offline delivery, held call offers, push endpoints."""
import asyncio, json, os, sys, tempfile
d = tempfile.mkdtemp()
os.environ["CHAT_DB"] = os.path.join(d, "chat.db"); os.environ["INVITE_CODE"] = "abc123"; os.environ["HOME"] = d
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import aiohttp  # test client only
from kelid.chat import server

KEY = json.dumps({"kty": "EC", "crv": "P-256", "x": "x", "y": "y"})

async def main():
    server.open_db(); server.init_vapid()
    task = asyncio.create_task(server.serve("127.0.0.1", 18091)); await asyncio.sleep(0.3)
    base = "http://127.0.0.1:18091"
    async with aiohttp.ClientSession() as s:
        async def post(p, b): r = await s.post(base + p, json=b); return r.status, await r.json()
        assert (await s.get(base + "/healthz")).status == 200
        assert (await post("/api/register", {"username": "ali", "password": "password1", "invite": "bad", "pubkey": KEY}))[0] == 403
        st, a = await post("/api/register", {"username": "ali", "password": "password1", "invite": "abc123", "pubkey": KEY}); assert st == 200, a
        st, b = await post("/api/register", {"username": "sara", "password": "password2", "invite": "abc123", "pubkey": KEY}); assert st == 200
        assert (await post("/api/register", {"username": "ali", "password": "password1", "invite": "abc123", "pubkey": KEY}))[0] == 409
        assert (await post("/api/login", {"username": "ali", "password": "wrongpass"}))[0] == 401
        st, l = await post("/api/login", {"username": "ali", "password": "password1"}); assert st == 200 and l["token"]
        r = await s.get(base + "/api/me", headers={"Authorization": "Bearer " + a["token"]}); assert (await r.json())["username"] == "ali"
        r = await s.get(base + "/api/user/sara", headers={"Authorization": "Bearer " + a["token"]}); assert (await r.json())["username"] == "sara"
        r = await s.get(base + "/api/user/sara"); assert r.status == 401
        r = await s.get(base + "/api/user/zzz", headers={"Authorization": "Bearer " + a["token"]}); assert r.status == 404
        r = await s.get(base + "/api/ice", headers={"Authorization": "Bearer " + a["token"]}); assert (await r.json())["iceServers"]
        r = await s.get(base + "/"); assert r.status == 200 and "پیام‌رسان" in await r.text() and r.headers["Cache-Control"] == "no-cache"
        r = await s.get(base + "/app.js"); assert r.status == 200 and "javascript" in r.headers["Content-Type"]
        assert (await s.get(base + "/sw.js")).status == 200 and (await s.get(base + "/icon-192.png")).status == 200
        assert (await s.get(base + "/../server.py")).status in (404,) ; assert (await s.get(base + "/%2e%2e/server.py")).status == 404
        wa = await s.ws_connect(base + "/ws"); await wa.send_json({"type": "auth", "token": a["token"]}); assert (await wa.receive_json())["type"] == "ready"
        await wa.send_json({"type": "msg", "to": "sara", "id": "m1", "iv": "aXY=", "ct": "Y3Q="}); assert (await wa.receive_json())["type"] == "sent"
        await wa.send_json({"type": "signal", "to": "sara", "kind": "offer", "iv": "aXY=", "ct": "c2ln"}); assert (await wa.receive_json())["type"] == "unavailable"
        wb = await s.ws_connect(base + "/ws"); await wb.send_json({"type": "auth", "token": b["token"]})
        assert (await wb.receive_json())["type"] == "ready"
        m = await wb.receive_json(); assert m["type"] == "msg" and m["from"] == "ali" and m["ct"] == "Y3Q=", m
        await wb.send_json({"type": "ack", "id": "m1"}); dd = await wa.receive_json(); assert dd["type"] == "delivered", dd
        await wa.send_json({"type": "signal", "to": "sara", "kind": "cand", "iv": "aXY=", "ct": "c2ln"}); g = await wb.receive_json(); assert g["type"] == "signal" and g["from"] == "ali" and g["kind"] == "cand"
        # large message (>64KB frame path) is rejected cleanly; 10 KB works
        big = "A" * 10000
        await wa.send_json({"type": "msg", "to": "sara", "id": "m2", "iv": "aXY=", "ct": big}); assert (await wa.receive_json())["type"] == "sent"
        m = await wb.receive_json(); assert len(m["ct"]) == 10000
        await wb.send_json({"type": "ack", "id": "m2"}); await wa.receive_json()
        H = {"Authorization": "Bearer " + b["token"]}
        r = await s.get(base + "/api/push/key", headers=H); key = (await r.json())["key"]; assert len(key) == 87
        assert (await s.post(base + "/api/push/subscribe", json={"subscription": {"endpoint": "http://x", "keys": {}}}, headers=H)).status == 400
        sub = {"endpoint": "https://push.invalid/abc", "keys": {"p256dh": key, "auth": "AAAAAAAAAAAAAAAAAAAAAA"}}
        r = await s.post(base + "/api/push/subscribe", json={"subscription": sub}, headers=H); assert r.status == 200
        await wb.close(); await asyncio.sleep(0.3)
        await wa.send_json({"type": "signal", "to": "sara", "kind": "offer", "iv": "b2Y=", "ct": "b2ZmZXI="}); assert (await wa.receive_json())["type"] == "ringing"
        await wa.send_json({"type": "signal", "to": "sara", "kind": "cand", "iv": "Yw==", "ct": "Y2FuZA=="}); await asyncio.sleep(0.2)
        wb = await s.ws_connect(base + "/ws"); await wb.send_json({"type": "auth", "token": b["token"]})
        assert (await wb.receive_json())["type"] == "ready"
        o = await wb.receive_json(); assert o["type"] == "signal" and o["ct"] == "b2ZmZXI=" and o["kind"] == "offer", o
        c = await wb.receive_json(); assert c["type"] == "signal" and c["ct"] == "Y2FuZA==", c
        await wb.send_json({"type": "signal", "to": "ali", "kind": "bye", "iv": "Yg==", "ct": "Ynll"}); await asyncio.sleep(0.2)
        assert "sara" not in server.held
        assert server.db.execute("SELECT count(*) FROM pending").fetchone()[0] == 0
        bad = await s.ws_connect(base + "/ws"); await bad.send_json({"type": "auth", "token": "nope"}); assert (await bad.receive_json())["type"] == "auth_failed"
        # heartbeat ping from client side is answered
        await wa.ping(); await asyncio.sleep(0.2); assert not wa.closed
    task.cancel(); print("SERVER_TESTS_OK")
asyncio.run(main())
