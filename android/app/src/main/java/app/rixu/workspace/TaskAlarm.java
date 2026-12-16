package app.rixu.workspace;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONException;

/** Only a time is saved here. Lock screen notifications never include task text. */
public final class TaskAlarm extends BroadcastReceiver {
    static final String OPEN="app.rixu.workspace.OPEN_OVERDUE";
    private static final String FIRE="app.rixu.workspace.DUE",CHANNEL="rixu-overdue";
    private static final int ID=736;
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences(CHANNEL,Context.MODE_PRIVATE);}
    private static void plan(Context c,long at){
        AlarmManager alarm=c.getSystemService(AlarmManager.class);
        PendingIntent next=PendingIntent.getBroadcast(c,ID,new Intent(c,TaskAlarm.class).setAction(FIRE),
                PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        if(at<=0)alarm.cancel(next);
        else alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,Math.max(at,System.currentTimeMillis()+1200),next);
    }
    static void sync(Activity c,JSONArray times,boolean request){
        if(times==null)return;
        if(request && Build.VERSION.SDK_INT>=33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
            c.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},ID);
        if(times.length()==0)c.getSystemService(NotificationManager.class).cancel(ID);
        save(c,times);
    }
    private static void save(Context c,JSONArray times){
        prefs(c).edit().putString("schedule",times.toString()).apply();
        plan(c,times.optLong(0));
    }
    @Override public void onReceive(Context c,Intent intent){
        JSONArray times;
        try{times=new JSONArray(prefs(c).getString("schedule","[]"));}
        catch(JSONException e){return;}
        long at=times.optLong(0);
        if(at<=0)return;
        long now=System.currentTimeMillis();
        if(now<at){plan(c,at);return;}
        JSONArray future=new JSONArray();
        for(int i=0;i<times.length();i++)if(times.optLong(i)>now)future.put(times.optLong(i));
        save(c,future);
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"任务超时提醒",NotificationManager.IMPORTANCE_DEFAULT));
        Intent open=new Intent(c,MainActivity.class).setAction(OPEN).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        try{
            manager.notify(ID,new Notification.Builder(c,CHANNEL)
              .setSmallIcon(R.drawable.ic_ledger_reminder).setContentTitle("有待办已过计划时间")
              .setContentText("需要给它换个时间吗？").setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true)
              .setContentIntent(PendingIntent.getActivity(c,ID,open,PendingIntent.FLAG_IMMUTABLE)).build());
        }catch(SecurityException ignored){}
    }
}
