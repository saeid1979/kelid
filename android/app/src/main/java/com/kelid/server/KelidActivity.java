package com.kelid.server;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;

/** Settings and status screen for the in-app Kelid server (second launcher icon: «کلید (سرور)»). */
public class KelidActivity extends Activity {
    private EditText hf, dataset, pw, tgtoken, cftoken, users, chatInvite, turnId, turnToken, aiKey;
    private TextView status, upd;
    private Button updBtn;
    private volatile int newCode = 0;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            status.setText(tail());
            handler.postDelayed(this, 2500);
        }
    };

    private EditText field(LinearLayout root, String label, String value, boolean secret) {
        TextView t = new TextView(this);
        t.setText(label);
        t.setTextSize(14);
        t.setPadding(0, 24, 0, 4);
        root.addView(t);
        EditText e = new EditText(this);
        e.setSingleLine(true);
        e.setText(value);
        e.setInputType(InputType.TYPE_CLASS_TEXT | (secret ? InputType.TYPE_TEXT_VARIATION_PASSWORD : 0));
        e.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        e.setGravity(Gravity.START);
        root.addView(e);
        return e;
    }

    private Button button(LinearLayout root, String label, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setOnClickListener(l);
        root.addView(b);
        return b;
    }

    @Override protected void onCreate(Bundle s) {
        super.onCreate(s);
        final File crashFile = new File(getFilesDir(), "crash.txt");
        final Thread.UncaughtExceptionHandler old = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((th, ex) -> {
            try (java.io.FileOutputStream o = new java.io.FileOutputStream(crashFile)) {
                java.io.StringWriter sw = new java.io.StringWriter();
                ex.printStackTrace(new java.io.PrintWriter(sw));
                String t = sw.toString();
                o.write((t.length() > 2500 ? t.substring(0, 2500) : t).getBytes(StandardCharsets.UTF_8));
            } catch (Throwable ignored) { }
            if (old != null) old.uncaughtException(th, ex);
        });
        setTitle("کلید");
        SharedPreferences p = KelidService.prefs(this);
        ScrollView sv = new ScrollView(this);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(32, 32, 32, 32);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        sv.addView(root);

        TextView info = new TextView(this);
        info.setText("سرور املاک «کلید» و ربات تلگرام آن روی همین گوشی اجرا می‌شود. داده‌ها در دیتاست خصوصی Hugging Face شما نگهداری و هر چند دقیقه ذخیره می‌شوند.\n"
                + "قبل از روشن کردن: ربات پس‌زمینهٔ «کلید» را روی ویندوز خاموش کنید (هر توکن فقط یک ربات می‌تواند داشته باشد).");
        info.setTextSize(14);
        root.addView(info);

        upd = new TextView(this);
        upd.setTextSize(14);
        upd.setPadding(0, 8, 0, 8);
        root.addView(upd);
        updBtn = button(root, "به‌روزرسانی", v -> downloadAndInstall());
        updBtn.setVisibility(View.GONE);
        button(root, "بررسی به‌روزرسانی", v -> checkUpdate(true));

        hf = field(root, "توکن Hugging Face (با دسترسی نوشتن)", p.getString("hf_token", ""), true);
        dataset = field(root, "نام دیتاست", p.getString("hf_dataset", "Kelid/kelid-data"), false);
        pw = field(root, "رمز مدیر سرور (حداقل ۶ نویسه)", p.getString("admin_pw", ""), true);
        cftoken = field(root, "توکن Cloudflare Tunnel (اختیاری؛ برای دسترسی همکاران از بیرون)", p.getString("cf_token", ""), true);
        users = field(root, "همکاران (هر خط: نام:رمز؛ مثل sara:Abc12345)", p.getString("users", ""), false);
        users.setSingleLine(false);
        users.setMinLines(2);
        users.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        chatInvite = field(root, "کد دعوت ثبت‌نام در چت خصوصی (chat.casadekebab.com)", p.getString("chat_invite", "13600101"), false);
        turnId = field(root, "شناسه کلید TURN کلودفلر (Turn Token ID؛ برای تماس بین شبکه‌های مختلف، اختیاری)", p.getString("turn_id", ""), false);
        turnToken = field(root, "توکن API کلید TURN کلودفلر (اختیاری)", p.getString("turn_token", ""), true);
        aiKey = field(root, "کلید API هوش مصنوعی (رایگان از aistudio.google.com/apikey؛ برای منوی هوش مصنوعی پیام‌رسان، اختیاری)", p.getString("ai_key", ""), true);
        tgtoken = field(root, "توکن ربات تلگرام از BotFather (اختیاری؛ اگر پر باشد، جای توکن داخل داده‌ها را می‌گیرد)", p.getString("tg_token", ""), true);

        button(root, "ذخیره و روشن کردن", v -> {
            String t = hf.getText().toString().trim(), d = dataset.getText().toString().trim(), a = pw.getText().toString();
            if (t.isEmpty() || !d.contains("/") || a.length() < 6) {
                Toast.makeText(this, "توکن، نام دیتاست (مثل Kelid/kelid-data) و رمز ۶ نویسه‌ای لازم است", Toast.LENGTH_LONG).show();
                return;
            }
            p.edit().putString("hf_token", t).putString("hf_dataset", d).putString("admin_pw", a).putString("tg_token", tgtoken.getText().toString().trim()).putString("cf_token", cftoken.getText().toString().trim()).putString("users", users.getText().toString().trim()).putString("chat_invite", chatInvite.getText().toString().trim()).putString("turn_id", turnId.getText().toString().trim()).putString("turn_token", turnToken.getText().toString().trim()).putString("ai_key", aiKey.getText().toString().trim()).putBoolean("enabled", true).apply();
            // start the service first, while the app is still in front; the permission dialog comes after
            try {
                stopService(new Intent(this, KelidService.class));
                KelidService.start(this);
            } catch (Throwable e) {
                Toast.makeText(this, "شروع سرویس ناموفق: " + e, Toast.LENGTH_LONG).show();
                return;
            }
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
            }
            Toast.makeText(this, "روشن شد", Toast.LENGTH_SHORT).show();
            if (!(Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)) askBatteryExemption();
        });
        button(root, "خاموش کردن", v -> {
            KelidService.stop(this);
            Toast.makeText(this, "خاموش شد", Toast.LENGTH_SHORT).show();
        });
        button(root, "باز کردن «کلید» در مرورگر", v -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("http://127.0.0.1:8765/")));
            } catch (Throwable e) {
                Toast.makeText(this, "مرورگری پیدا نشد", Toast.LENGTH_LONG).show();
            }
        });
        button(root, "باز کردن چت خصوصی", v -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://chat.casadekebab.com/")));
            } catch (Throwable e) {
                Toast.makeText(this, "مرورگری پیدا نشد", Toast.LENGTH_LONG).show();
            }
        });
        button(root, "تنظیمات باتری (بدون محدودیت)", v -> {
            try {
                if (askBatteryExemption()) return;
                startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            } catch (Throwable e) {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            }
        });

        TextView h = new TextView(this);
        h.setText("\nگزارش زنده:");
        root.addView(h);
        status = new TextView(this);
        status.setTextSize(11);
        status.setTypeface(android.graphics.Typeface.MONOSPACE);
        status.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        status.setTextIsSelectable(true);
        root.addView(status);
        setContentView(sv);
        checkUpdate(false);
    }

    private String tail() {
        File cf = new File(getFilesDir(), "crash.txt");
        String crash = "";
        try {
            if (cf.exists()) crash = "!! آخرین خطای اپ:\n" + new String(java.nio.file.Files.readAllBytes(cf.toPath()), StandardCharsets.UTF_8) + "\n----\n";
        } catch (Throwable ignored) { }
        return crash + tail2();
    }

    private String tail2() {
        File f = KelidService.logFile(this);
        if (!f.exists()) return "(هنوز گزارشی نیست)";
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
            long start = Math.max(0, r.length() - 60000);
            r.seek(start);
            byte[] b = new byte[(int) (r.length() - start)];
            r.readFully(b);
            // the tunnel's start-up checks fill the log: hide them, keep everything else (chat, push, errors)
            StringBuilder sb = new StringBuilder();
            for (String line : new String(b, StandardCharsets.UTF_8).split("\n")) {
                if (line.contains("[tunnel]") && !line.contains(" ERR ") && !line.contains(" WRN ") && !line.contains(" FTL ") && !line.contains("exited") && !line.contains("starting")) continue;
                sb.append(line).append('\n');
            }
            String out = sb.toString();
            return out.length() > 3500 ? out.substring(out.length() - 3500) : out;
        } catch (Throwable t) {
            return "(خواندن گزارش ممکن نشد)";
        }
    }


    // ---------- self-update (APK is kept in the owner's private Hugging Face dataset: app/kelid.apk + app/version.json) ----------
    private HttpURLConnection open(String url, String token) throws Exception {
        for (int i = 0; i < 6; i++) {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(60000);
            String host = new URL(url).getHost();
            if (token != null && !token.isEmpty() && (host.equals("huggingface.co") || host.endsWith(".huggingface.co") && !host.startsWith("cdn")))
                c.setRequestProperty("Authorization", "Bearer " + token);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("redirect without location");
                url = new URL(new URL(url), loc).toString();
                continue;
            }
            if (code != 200) { c.disconnect(); throw new Exception("HTTP " + code); }
            return c;
        }
        throw new Exception("too many redirects");
    }

    private String base() {
        SharedPreferences p = KelidService.prefs(this);
        return "https://huggingface.co/datasets/" + p.getString("hf_dataset", "Kelid/kelid-data") + "/resolve/main/app/";
    }

    private void checkUpdate(final boolean manual) {
        final String tok = KelidService.prefs(this).getString("hf_token", "");
        if (tok.isEmpty()) { if (manual) Toast.makeText(this, "اول توکن Hugging Face را ذخیره کنید", Toast.LENGTH_LONG).show(); return; }
        new Thread(() -> {
            try {
                HttpURLConnection c = open(base() + "version.json", tok);
                byte[] b; try (InputStream in = c.getInputStream()) { java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] buf = new byte[4096]; int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n); b = o.toByteArray(); }
                org.json.JSONObject j = new org.json.JSONObject(new String(b, StandardCharsets.UTF_8));
                final int code = j.getInt("code"); final String name = j.optString("name", "");
                long cur = getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode();
                runOnUiThread(() -> {
                    if (code > cur) {
                        newCode = code;
                        upd.setText("🆕 نسخهٔ جدید آماده است (" + name + "). دکمهٔ زیر را بزنید.");
                        updBtn.setText("دانلود و نصب نسخهٔ " + name);
                        updBtn.setVisibility(View.VISIBLE);
                    } else {
                        upd.setText("✅ آخرین نسخه نصب است (" + name + ")");
                        updBtn.setVisibility(View.GONE);
                        if (manual) Toast.makeText(this, "آخرین نسخه را دارید", Toast.LENGTH_SHORT).show();
                    }
                });
            } catch (Throwable e) {
                if (manual) runOnUiThread(() -> Toast.makeText(this, "بررسی ناموفق: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private void downloadAndInstall() {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this, "اجازهٔ «نصب برنامه‌ها» را برای کلید روشن کنید و برگردید", Toast.LENGTH_LONG).show();
            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            return;
        }
        final String tok = KelidService.prefs(this).getString("hf_token", "");
        updBtn.setEnabled(false);
        new Thread(() -> {
            try {
                File dir = new File(getCacheDir(), "updates");
                dir.mkdirs();
                File out = new File(dir, "kelid.apk");
                HttpURLConnection c = open(base() + "kelid.apk", tok);
                final long total = c.getContentLengthLong();
                long got = 0, last = 0;
                try (InputStream in = c.getInputStream(); FileOutputStream o = new FileOutputStream(out)) {
                    byte[] buf = new byte[1 << 16]; int n;
                    while ((n = in.read(buf)) > 0) {
                        o.write(buf, 0, n); got += n;
                        if (got - last > 1_500_000) { last = got; final long g = got; runOnUiThread(() -> updBtn.setText("در حال دانلود… " + (total > 0 ? (100 * g / total) + "٪" : (g / 1_000_000) + "MB"))); }
                    }
                }
                if (total > 0 && out.length() != total) throw new Exception("دانلود ناقص ماند");
                android.content.pm.PackageInfo pi = getPackageManager().getPackageArchiveInfo(out.getPath(), 0);
                if (pi == null || !getPackageName().equals(pi.packageName)) throw new Exception("فایل نصب معتبر نیست");
                runOnUiThread(() -> {
                    updBtn.setEnabled(true);
                    updBtn.setText("نصب نسخهٔ دانلودشده");
                    try {
                        Uri uri = androidx.core.content.FileProvider.getUriForFile(this, "com.kelid.server.fp", out);
                        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Throwable e) { Toast.makeText(this, "باز کردن نصب‌کننده ممکن نشد: " + e, Toast.LENGTH_LONG).show(); }
                });
            } catch (Throwable e) {
                runOnUiThread(() -> { updBtn.setEnabled(true); updBtn.setText("تلاش دوباره"); Toast.makeText(this, "به‌روزرسانی ناموفق: " + e.getMessage(), Toast.LENGTH_LONG).show(); });
            }
        }).start();
    }

    @Override protected void onResume() { super.onResume(); handler.post(tick); }
    @Override protected void onPause() { handler.removeCallbacks(tick); super.onPause(); }

    /** Asks Android to exempt this app from battery optimisation (Doze would otherwise cut its network at night). */
    private boolean askBatteryExemption() {
        try {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            if (pm == null || pm.isIgnoringBatteryOptimizations(getPackageName())) return false;
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
            return true;
        } catch (Throwable e) { return false; }
    }
}
