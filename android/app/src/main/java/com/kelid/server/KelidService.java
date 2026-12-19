package com.kelid.server;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.IBinder;
import android.net.wifi.WifiManager;
import android.os.PowerManager;

import com.yausername.youtubedl_android.YoutubeDL;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.lang.reflect.Field;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Runs the Kelid real-estate server + Telegram bot inside this app, using the Python 3.12 that the
 * yt-dlp library already unpacks. Kelid itself ships as assets/kelid.zip (pure Python, standard library only).
 */
public class KelidService extends Service {
    static final String PREFS = "kelid_prefs";
    static final String ACTION_STOP = "com.kelid.server.KELID_STOP";
    private static final String CHANNEL = "kelid_server";
    private static final String ALERT_CHANNEL = "kelid_alerts";
    private static final int NOTIFICATION_ID = 7711;
    private final String localKey = java.util.UUID.randomUUID().toString();
    private Thread pusher;

    private volatile boolean running;
    private Thread worker;
    private Thread tunnel;
    private volatile Process tunnelProc;
    private volatile Process process;
    private Thread chat;
    private volatile Process chatProc;
    private volatile boolean netKick;
    private volatile long appStarted;
    private Thread watchdog;
    private WifiManager.WifiLock wifiLock;
    private ConnectivityManager.NetworkCallback netCb;
    private PowerManager.WakeLock wakeLock;

    static File homeDir(Context c) { return new File(c.getFilesDir(), "kelid_home"); }
    static File logFile(Context c) { return new File(homeDir(c), "kelid.log"); }
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, MODE_PRIVATE); }

    static void start(Context c) {
        Intent i = new Intent(c, KelidService.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }

    static void stop(Context c) {
        prefs(c).edit().putBoolean("enabled", false).apply();
        c.stopService(new Intent(c, KelidService.class));
    }

    @Override public void onCreate() {
        super.onCreate();
        final Thread.UncaughtExceptionHandler old = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((th, ex) -> {
            try (FileOutputStream o = new FileOutputStream(new File(getFilesDir(), "crash.txt"))) {
                java.io.StringWriter sw = new java.io.StringWriter();
                ex.printStackTrace(new java.io.PrintWriter(sw));
                String t = sw.toString();
                o.write((t.length() > 2500 ? t.substring(0, 2500) : t).getBytes(StandardCharsets.UTF_8));
            } catch (Throwable ignored) { }
            if (old != null) old.uncaughtException(th, ex);
        });
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (m != null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "سرور و ربات کلید", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("سرور املاک «کلید» و ربات تلگرام آن روی همین گوشی فعال است");
            m.createNotificationChannel(ch);
            NotificationChannel ac = new NotificationChannel(ALERT_CHANNEL, "اعلان‌های کلید (مشتری، بازدید، پیگیری)", NotificationManager.IMPORTANCE_HIGH);
            m.createNotificationChannel(ac);
        }
    }

    private Notification notification(String text) {
        Intent open = new Intent(this, KelidActivity.class);
        android.app.PendingIntent pi = android.app.PendingIntent.getActivity(this, 0, open,
                android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CHANNEL)
                .setContentTitle("کلید")
                .setContentText(text)
                .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
                .setOngoing(true)
                .setContentIntent(pi)
                .build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification("در حال راه‌اندازی..."), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification("در حال راه‌اندازی..."));
        }
        // after a system kill the intent is null: only continue if the owner left it switched on
        if (intent == null && !prefs(this).getBoolean("enabled", false)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        prefs(this).edit().putBoolean("enabled", true).apply();
        if (!running) {
            running = true;
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null && wakeLock == null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kelid:server");
                wakeLock.acquire();
            }
            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                if (wm != null && wifiLock == null) {
                    wifiLock = wm.createWifiLock(Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF, "kelid:wifi");
                    wifiLock.setReferenceCounted(false);
                    wifiLock.acquire();
                }
            } catch (Throwable t) { log("[net] wifi lock error: " + t); }
            worker = new Thread(this::loop, "kelid-runner");
            worker.start();
            tunnel = new Thread(this::tunnelLoop, "kelid-tunnel");
            tunnel.start();
            watchdog = new Thread(this::watchdogLoop, "kelid-watchdog");
            watchdog.start();
            pusher = new Thread(this::pushLoop, "kelid-push");
            pusher.start();
            chat = new Thread(this::chatLoop, "kelid-chat");
            chat.start();
            registerNet();
        }
        return START_STICKY;
    }


    /** Shows Kelid events (customer reactions, visit requests, new leads, daily follow-ups) as phone notifications. */
    private void pushLoop() {
        SharedPreferences p = prefs(this);
        while (running) {
            try { Thread.sleep(20_000); } catch (InterruptedException e) { return; }
            try {
                long since = p.getLong("push_last", -1);
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("http://127.0.0.1:8765/_push?since=" + since).openConnection();
                c.setConnectTimeout(4000);
                c.setReadTimeout(6000);
                c.setRequestProperty("X-Kelid-Local", localKey);
                if (c.getResponseCode() != 200) { c.disconnect(); continue; }
                java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
                try (java.io.InputStream in = c.getInputStream()) { byte[] buf = new byte[4096]; int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n); }
                org.json.JSONObject j = new org.json.JSONObject(new String(o.toByteArray(), StandardCharsets.UTF_8));
                long last = j.getLong("last");
                org.json.JSONArray rows = j.getJSONArray("rows");
                NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                for (int i = 0; i < rows.length() && m != null; i++) {
                    org.json.JSONObject r = rows.getJSONObject(i);
                    Intent open = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("http://127.0.0.1:8765/"));
                    android.app.PendingIntent pi = android.app.PendingIntent.getActivity(this, 0, open, android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT);
                    Notification nt = new Notification.Builder(this, ALERT_CHANNEL).setContentTitle(r.getString("title")).setContentText(r.getString("body"))
                            .setStyle(new Notification.BigTextStyle().bigText(r.getString("body"))).setSmallIcon(android.R.drawable.ic_dialog_info)
                            .setAutoCancel(true).setContentIntent(pi).build();
                    m.notify(8000 + (int) (r.getLong("id") % 1000), nt);
                }
                p.edit().putLong("push_last", last).apply();
            } catch (Throwable ignored) { }
        }
    }

    private void note(String t) {
        NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (m != null) m.notify(NOTIFICATION_ID, notification(t));
    }

    private void log(String line) {
        try (FileOutputStream o = new FileOutputStream(logFile(this), true)) {
            String ts = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(new java.util.Date());
            o.write((ts + " " + line + "\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException ignored) { }
    }


    /** Network switches (Wi-Fi <-> mobile data, airplane mode, signal loss): reconnect the tunnel right away. */
    private void registerNet() {
        try {
            final ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (cm == null) return;
            netCb = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) {
                    log("[net] network available/changed -> reconnecting the tunnel");
                    kickTunnel();
                }
                @Override public void onLost(Network n) {
                    log("[net] network lost (waiting for a new one)");
                    note("اینترنت قطع است؛ منتظر اتصال…");
                }
            };
            cm.registerDefaultNetworkCallback(netCb);
        } catch (Throwable t) {
            log("[net] callback error: " + t);
        }
    }

    private void kickTunnel() {
        netKick = true;
        final Process tp = tunnelProc;
        if (tp != null) tp.destroy();   // the loop starts it again at once on the new network
    }

    private boolean online() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            Network n = cm == null ? null : cm.getActiveNetwork();
            NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
            return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Throwable t) { return true; }
    }

    private boolean serverAnswers() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL("http://127.0.0.1:8765/").openConnection();
            c.setConnectTimeout(4000); c.setReadTimeout(6000);
            int code = c.getResponseCode();
            c.disconnect();
            return code > 0 && code < 500;
        } catch (Throwable t) { return false; }
    }

    /** Every 30 s: is the server answering, is the tunnel alive while the phone is online? If not, restart it. */
    private void watchdogLoop() {
        int serverFails = 0, tunnelDown = 0, beat = 0, chatFails = 0;
        boolean wasOnline = true;
        while (running) {
            try { Thread.sleep(30_000); } catch (InterruptedException e) { return; }
            try {
                boolean on = online();
                if (++beat % 20 == 0) {
                    PowerManager pm2 = (PowerManager) getSystemService(POWER_SERVICE);
                    log("[watchdog] alive: online=" + on + " server=" + (process != null && process.isAlive()) + " tunnel=" + (tunnelProc != null && tunnelProc.isAlive())
                        + " idle=" + (pm2 != null && pm2.isDeviceIdleMode()) + " batteryExempt=" + (pm2 != null && pm2.isIgnoringBatteryOptimizations(getPackageName())));
                }
                if (on && !wasOnline) { log("[watchdog] internet is back"); kickTunnel(); }
                wasOnline = on;
                Process pr = process;
                if (pr != null && pr.isAlive() && System.currentTimeMillis() - appStarted > 90_000) {
                    if (serverAnswers()) serverFails = 0;
                    else if (++serverFails >= 3) {
                        log("[watchdog] server not answering -> restarting it");
                        serverFails = 0;
                        pr.destroy();
                    }
                }
                Process cp = chatProc;
                if (cp != null && cp.isAlive()) {
                    if (chatAnswers()) chatFails = 0;
                    else if (++chatFails >= 3) { log("[watchdog] chat server not answering -> restarting it"); chatFails = 0; cp.destroy(); }
                } else chatFails = 0;
                boolean wantTunnel = !prefs(this).getString("cf_token", "").isEmpty();
                Process tp = tunnelProc;
                if (wantTunnel && on && (tp == null || !tp.isAlive())) {
                    if (++tunnelDown >= 2) { log("[watchdog] tunnel is down -> restarting it"); netKick = true; tunnelDown = 0; }
                } else tunnelDown = 0;
                if (on && pr != null && pr.isAlive()) note("فعال و آنلاین ✓");
            } catch (Throwable t) {
                log("[watchdog] error: " + t);
            }
        }
    }

    private void tunnelWait(long ms) throws InterruptedException {
        for (long t = 0; t < ms && running; t += 1000) {
            if (netKick) { netKick = false; return; }
            Thread.sleep(1000);
        }
    }

    private void loop() {
        homeDir(this).mkdirs();
        File lf = logFile(this);
        if (lf.length() > 800_000) lf.delete();
        while (running) {
            long t0 = System.currentTimeMillis();
            try {
                File app = unpackKelid();
                runOnce(app);
            } catch (Throwable t) {
                log("[app] error: " + t);
                note("خطا: " + t.getClass().getSimpleName());
            }
            if (!running) break;
            long ran = System.currentTimeMillis() - t0;
            long wait = ran < 30_000 ? 30_000 : 5_000; // crash loops back off
            log("[app] stopped, restarting in " + (wait / 1000) + "s");
            try { Thread.sleep(wait); } catch (InterruptedException e) { break; }
        }
    }



    /** Private end-to-end encrypted messenger (chat + calls) served on 127.0.0.1:8766 and published by the same Cloudflare tunnel. */
    private void chatLoop() {
        // let the Kelid server unpack Python first (both use the same one)
        for (int i = 0; i < 120 && running && appStarted == 0; i++) {
            try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
        }
        while (running) {
            long t0 = System.currentTimeMillis();
            try {
                File app = unpackKelid();
                ProcessBuilder pb = pythonBuilder(app, "kelid.chat");
                Map<String, String> env = pb.environment();
                env.put("PORT", "8766");
                env.put("CHAT_DB", new File(homeDir(this), "chat.db").getAbsolutePath());
                env.put("VAPID_FILE", new File(homeDir(this), "chat_vapid.hex").getAbsolutePath());
                String inv = prefs(this).getString("chat_invite", "").trim();
                if (!inv.isEmpty()) env.put("INVITE_CODE", inv);
                String tid = prefs(this).getString("turn_id", "").trim(), ttok = prefs(this).getString("turn_token", "").trim();
                if (!tid.isEmpty() && !ttok.isEmpty()) { env.put("CF_TURN_KEY_ID", tid); env.put("CF_TURN_API_TOKEN", ttok); }
                String aik = prefs(this).getString("ai_key", "").trim(), aiu = prefs(this).getString("ai_url", "").trim(), aim = prefs(this).getString("ai_model", "").trim();
                if (!aik.isEmpty()) env.put("AI_API_KEY", aik);
                if (!aiu.isEmpty()) env.put("AI_BASE_URL", aiu);
                if (!aim.isEmpty()) env.put("AI_MODEL", aim);
                log("[chat] starting private chat server");
                Process proc = pb.start();
                chatProc = proc;
                try (BufferedReader r = new BufferedReader(new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = r.readLine()) != null) {
                        if (line.startsWith("[chat]") || line.startsWith("[push]") || line.startsWith("[call]")) log(line);
                        else log("[chat] " + line);
                    }
                }
                log("[chat] exited with code " + proc.waitFor());
                chatProc = null;
            } catch (Throwable t) {
                log("[chat] error: " + t);
            }
            if (!running) break;
            long wait = System.currentTimeMillis() - t0 < 30_000 ? 30_000 : 5_000;
            try { Thread.sleep(wait); } catch (InterruptedException e) { break; }
        }
    }

    private boolean chatAnswers() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL("http://127.0.0.1:8766/healthz").openConnection();
            c.setConnectTimeout(4000); c.setReadTimeout(6000);
            int code = c.getResponseCode();
            c.disconnect();
            return code == 200;
        } catch (Throwable t) { return false; }
    }

    /** Public access for colleagues: cloudflared connects this phone to Cloudflare (outbound only, no open ports). */
    private void tunnelLoop() {
        while (running) {
            String token = prefs(this).getString("cf_token", "");
            if (token.isEmpty()) {
                try { Thread.sleep(5000); } catch (InterruptedException e) { return; }
                continue;
            }
            long t0 = System.currentTimeMillis();
            try {
                File exe = new File(getApplicationInfo().nativeLibraryDir, "libcloudflared.so");
                if (!exe.exists()) {
                    log("[tunnel] cloudflared is not part of this build");
                    return;
                }
                File ssl = new File(getNoBackupFilesDir(), "youtubedl-android/packages/python/usr/etc/tls/cert.pem");
                List<String> cmd = new ArrayList<>();
                cmd.add(exe.getAbsolutePath());
                cmd.add("tunnel");
                cmd.add("--no-autoupdate");
                cmd.add("--protocol");
                cmd.add("http2");
                cmd.add("--edge-ip-version");
                cmd.add("4");
                // Android has no /etc/resolv.conf, which Go programs need: look the Cloudflare edge up here instead
                int n = 0;
                for (String host : new String[]{"region1.v2.argotunnel.com", "region2.v2.argotunnel.com"}) {
                    try {
                        for (java.net.InetAddress a : java.net.InetAddress.getAllByName(host)) {
                            if (a instanceof java.net.Inet4Address && n < 4) {
                                cmd.add("--edge");
                                cmd.add(a.getHostAddress() + ":7844");
                                n++;
                            }
                        }
                    } catch (Throwable ignored) { }
                }
                log("[tunnel] starting cloudflared (" + n + " edge addresses found)");
                cmd.add("run");
                ProcessBuilder pb = new ProcessBuilder(cmd);
                pb.redirectErrorStream(true);
                Map<String, String> env = pb.environment();
                env.put("TUNNEL_TOKEN", token);
                env.put("SSL_CERT_FILE", ssl.getAbsolutePath());
                env.put("HOME", homeDir(this).getAbsolutePath());
                env.put("TMPDIR", getCacheDir().getAbsolutePath());
                Process proc = pb.start();
                tunnelProc = proc;
                try (BufferedReader r = new BufferedReader(new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = r.readLine()) != null) {
                        line = line.replace(token, "***");
                        log("[tunnel] " + (line.length() > 220 ? line.substring(0, 220) : line));
                    }
                }
                log("[tunnel] cloudflared exited with code " + proc.waitFor());
                tunnelProc = null;
            } catch (Throwable t) {
                log("[tunnel] error: " + t);
            }
            if (!running) return;
            long wait = System.currentTimeMillis() - t0 < 30_000 ? 15_000 : 3_000;
            try { tunnelWait(wait); } catch (InterruptedException e) { return; }
        }
    }

    /** Copies assets/kelid.zip to files/kelid_app (again after every app update). */
    private synchronized File unpackKelid() throws Exception {
        File dir = new File(getFilesDir(), "kelid_app");
        long stamp = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
        File mark = new File(dir, ".stamp");
        if (mark.exists() && new String(java.nio.file.Files.readAllBytes(mark.toPath()), StandardCharsets.UTF_8).trim().equals(String.valueOf(stamp))
                && new File(dir, "kelid/cloud.py").exists()) {
            return dir;
        }
        deleteRec(dir);
        dir.mkdirs();
        try (InputStream in = getAssets().open("kelid.zip"); ZipInputStream z = new ZipInputStream(in)) {
            ZipEntry e;
            byte[] buf = new byte[1 << 16];
            while ((e = z.getNextEntry()) != null) {
                File out = new File(dir, e.getName());
                if (!out.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) continue; // zip-slip guard
                if (e.isDirectory()) { out.mkdirs(); continue; }
                out.getParentFile().mkdirs();
                try (FileOutputStream o = new FileOutputStream(out)) {
                    int n;
                    while ((n = z.read(buf)) > 0) o.write(buf, 0, n);
                }
            }
        }
        java.nio.file.Files.write(mark.toPath(), String.valueOf(stamp).getBytes(StandardCharsets.UTF_8));
        log("[app] Kelid files unpacked");
        return dir;
    }

    private static void deleteRec(File f) {
        File[] k = f.listFiles();
        if (k != null) for (File c : k) deleteRec(c);
        f.delete();
    }

    private static String strField(Object o, String name) {
        Object v = field(o, name);
        return v == null ? null : String.valueOf(v);
    }

    private static Object field(Object o, String name) {
        try {
            Field f = o.getClass().getDeclaredField(name);
            f.setAccessible(true);
            return f.get(o);
        } catch (Throwable t) {
            return null;
        }
    }

    /** Python process builder shared by the Kelid server and the private chat server. */
    private ProcessBuilder pythonBuilder(File appDir, String module) throws Exception {
        YoutubeDL yt = YoutubeDL.getInstance();
        yt.init(getApplicationContext()); // unpacks python once, then returns fast
        Object py = field(yt, "pythonPath");
        File pythonExe = py instanceof File ? (File) py : new File(getApplicationInfo().nativeLibraryDir, "libpython.so");
        File base = new File(getNoBackupFilesDir(), "youtubedl-android/packages/python");
        String ld = strField(yt, "ENV_LD_LIBRARY_PATH");
        String ssl = strField(yt, "ENV_SSL_CERT_FILE");
        String phome = strField(yt, "ENV_PYTHONHOME");
        if (phome == null) phome = new File(base, "usr").getAbsolutePath();
        if (ld == null) ld = new File(base, "usr/lib").getAbsolutePath();
        if (ssl == null) ssl = new File(base, "usr/etc/tls/cert.pem").getAbsolutePath();
        List<String> cmd = new ArrayList<>();
        cmd.add(pythonExe.getAbsolutePath());
        cmd.add("-u");
        cmd.add("-m");
        cmd.add(module);
        ProcessBuilder pb = new ProcessBuilder(cmd);
        pb.directory(appDir);
        pb.redirectErrorStream(true);
        Map<String, String> env = pb.environment();
        env.put("LD_LIBRARY_PATH", ld);
        env.put("SSL_CERT_FILE", ssl);
        env.put("PYTHONHOME", phome);
        env.put("PYTHONPATH", appDir.getAbsolutePath());
        env.put("HOME", homeDir(this).getAbsolutePath());
        env.put("TMPDIR", getCacheDir().getAbsolutePath());
        env.put("PYTHONDONTWRITEBYTECODE", "1");
        env.put("TZ", java.util.TimeZone.getDefault().getID());
        return pb;
    }

    private void runOnce(File appDir) throws Exception {
        SharedPreferences p = prefs(this);
        ProcessBuilder pb = pythonBuilder(appDir, "kelid.cloud");
        Map<String, String> env = pb.environment();
        env.put("PORT", "8765");
        env.put("HF_TOKEN", p.getString("hf_token", ""));
        env.put("HF_DATASET", p.getString("hf_dataset", "Kelid/kelid-data"));
        env.put("KELID_ADMIN_PASSWORD", p.getString("admin_pw", ""));
        env.put("KELID_TG_TOKEN", p.getString("tg_token", ""));
        env.put("KELID_USERS", p.getString("users", ""));
        env.put("KELID_LOCAL_KEY", localKey);

        log("[app] starting Kelid");
        Process proc = pb.start();
        appStarted = System.currentTimeMillis();
        process = proc;
        note("فعال — ربات تلگرام و سرور در حال اجرا");
        try (BufferedReader r = new BufferedReader(new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = r.readLine()) != null) {
                // never write secrets into the log
                String tok = p.getString("hf_token", "");
                if (!tok.isEmpty()) line = line.replace(tok, "***");
                String tgt = p.getString("tg_token", "");
                if (!tgt.isEmpty()) line = line.replace(tgt, "***");
                log(line);
            }
        }
        int code = proc.waitFor();
        process = null;
        log("[app] Kelid exited with code " + code);
    }

    @Override public void onDestroy() {
        running = false;
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (cm != null && netCb != null) cm.unregisterNetworkCallback(netCb);
        } catch (Throwable ignored) { }
        if (watchdog != null) watchdog.interrupt();
        final Process pr = process;
        if (pr != null) {
            pr.destroy(); // SIGTERM: Kelid saves the data to the cloud before it exits
            new Thread(() -> {
                try { Thread.sleep(8000); } catch (InterruptedException ignored) { }
                if (pr.isAlive()) pr.destroyForcibly();
            }).start();
        }
        final Process cpx = chatProc;
        if (cpx != null) cpx.destroy();
        if (chat != null) chat.interrupt();
        final Process tp = tunnelProc;
        if (tp != null) tp.destroy();
        if (tunnel != null) tunnel.interrupt();
        if (worker != null) worker.interrupt();
        if (pusher != null) pusher.interrupt();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        try { if (wifiLock != null && wifiLock.isHeld()) wifiLock.release(); } catch (Throwable ignored) { }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
