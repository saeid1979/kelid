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
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;

/** Settings and status screen for the in-app Kelid server (second launcher icon: «کلید (سرور)»). */
public class KelidActivity extends Activity {
    private EditText hf, dataset, pw, tgtoken, cftoken, users;
    private TextView status;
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

        hf = field(root, "توکن Hugging Face (با دسترسی نوشتن)", p.getString("hf_token", ""), true);
        dataset = field(root, "نام دیتاست", p.getString("hf_dataset", "Kelid/kelid-data"), false);
        pw = field(root, "رمز مدیر سرور (حداقل ۶ نویسه)", p.getString("admin_pw", ""), true);
        cftoken = field(root, "توکن Cloudflare Tunnel (اختیاری؛ برای دسترسی همکاران از بیرون)", p.getString("cf_token", ""), true);
        users = field(root, "همکاران (هر خط: نام:رمز؛ مثل sara:Abc12345)", p.getString("users", ""), false);
        users.setSingleLine(false);
        users.setMinLines(2);
        users.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        tgtoken = field(root, "توکن ربات تلگرام از BotFather (اختیاری؛ اگر پر باشد، جای توکن داخل داده‌ها را می‌گیرد)", p.getString("tg_token", ""), true);

        button(root, "ذخیره و روشن کردن", v -> {
            String t = hf.getText().toString().trim(), d = dataset.getText().toString().trim(), a = pw.getText().toString();
            if (t.isEmpty() || !d.contains("/") || a.length() < 6) {
                Toast.makeText(this, "توکن، نام دیتاست (مثل Kelid/kelid-data) و رمز ۶ نویسه‌ای لازم است", Toast.LENGTH_LONG).show();
                return;
            }
            p.edit().putString("hf_token", t).putString("hf_dataset", d).putString("admin_pw", a).putString("tg_token", tgtoken.getText().toString().trim()).putString("cf_token", cftoken.getText().toString().trim()).putString("users", users.getText().toString().trim()).putBoolean("enabled", true).apply();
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
            long start = Math.max(0, r.length() - 3000);
            r.seek(start);
            byte[] b = new byte[(int) (r.length() - start)];
            r.readFully(b);
            return new String(b, StandardCharsets.UTF_8);
        } catch (Throwable t) {
            return "(خواندن گزارش ممکن نشد)";
        }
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
