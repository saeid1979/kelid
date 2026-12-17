package com.kelid.server;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Starts the Kelid server again after the phone restarts or the app is updated, if the owner left it on. */
public class KelidBootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (KelidService.prefs(context).getBoolean("enabled", false)) {
            try { KelidService.start(context); } catch (Throwable ignored) { }
        }
    }
}
