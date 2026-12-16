package app.rixu.workspace;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import java.util.Calendar;

/** One local reminder per day. Only the chosen time is shared with the receiver. */
public final class LedgerReminder extends BroadcastReceiver {
    static final String OPEN = "app.rixu.workspace.OPEN_LEDGER";
    private static final String FIRE = "app.rixu.workspace.LEDGER_REMINDER";
    private static final String CHANNEL = "daily-ledger";
    private static final int ID = 510;

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE);
    }

    static void update(Context context, String time) {
        if (!time.isEmpty() && !time.matches("([01][0-9]|2[0-3]):[0-5][0-9]")) return;
        prefs(context).edit().putString("time", time).apply();
        if (time.isEmpty()) context.getSystemService(NotificationManager.class).cancel(ID);
        schedule(context, time);
    }

    static boolean allowed(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled()
            && (channel == null || channel.getImportance() > NotificationManager.IMPORTANCE_NONE);
    }

    private static void schedule(Context context, String time) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        Intent signal = new Intent(context, LedgerReminder.class).setAction(FIRE);
        PendingIntent alarm = PendingIntent.getBroadcast(context, ID, signal, PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(alarm);
        if (time.isEmpty()) return;
        context.getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL, "每日记账提醒", NotificationManager.IMPORTANCE_DEFAULT));
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.substring(0, 2)));
        next.set(Calendar.MINUTE, Integer.parseInt(time.substring(3)));
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DAY_OF_MONTH, 1);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), alarm);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String time = prefs(context).getString("time", "");
        if (time.isEmpty()) return;
        schedule(context, time);
        if (!FIRE.equals(intent.getAction()) || !allowed(context)) return;
        Intent open = new Intent(context, MainActivity.class).setAction(OPEN)
            .setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification notification = new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_ledger_reminder)
            .setContentTitle("记账时间到了")
            .setContentText("看看今天还有没有漏记的收支。")
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(context, ID, open, PendingIntent.FLAG_IMMUTABLE))
            .build();
        try {
            context.getSystemService(NotificationManager.class).notify(ID, notification);
        } catch (SecurityException ignored) {
            // Notification permission may change between checking and posting.
        }
    }
}

