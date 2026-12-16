package app.rixu.workspace;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Coast Pure Edition 4x2 Home Screen Widget.
 */
public final class CoastWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        String dateText = new SimpleDateFormat("M月d日", Locale.CHINA).format(new Date());
        String weekday = "日序 · " + new SimpleDateFormat("EEEE", Locale.CHINA).format(new Date());

        Intent openIntent = new Intent(context, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(
                context, 1001, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_coast);
            views.setTextViewText(R.id.widget_weekday, weekday);
            views.setTextViewText(R.id.widget_date, dateText);
            views.setOnClickPendingIntent(R.id.widget_root, pending);
            views.setOnClickPendingIntent(R.id.widget_action, pending);
            manager.updateAppWidget(id, views);
        }
    }
}
