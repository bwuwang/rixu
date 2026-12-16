// rixu-coast-pure-edition: 2026-12-14
package app.rixu.workspace;

import android.app.Activity;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;
import java.util.function.Consumer;

/**
 * Unified Coast Pure Edition native workspace bridge.
 * Delegates all visible UI rendering to Jetpack Compose (CoastHost) while preserving
 * system pickers, celebratory confetti overlay, and frame-validated command dispatch.
 */
final class NativeWorkspace {
    final Activity activity;
    final FrameLayout root;
    final Consumer<String> invoke;
    boolean motion = true;
    boolean haptic = true;
    long frame;
    CoastHost coastHost;

    NativeWorkspace(Activity activity, FrameLayout root, Consumer<String> invoke) {
        this.activity = activity;
        this.root = root;
        this.invoke = invoke;
        TextView splash = new TextView(activity);
        splash.setText("日序");
        splash.setTextSize(28);
        splash.setTextColor(0xFF0E2947);
        splash.setGravity(Gravity.CENTER);
        root.addView(splash, -1, -1);
    }

    int dp(int n) {
        return Math.round(n * activity.getResources().getDisplayMetrics().density);
    }

    void dispatch(String action, long revision, JSONObject fields, String picked) {
        if (revision != frame || action == null || action.isEmpty()) return;
        JSONObject payload = new JSONObject();
        try {
            if (fields != null) {
                var keys = fields.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    payload.put(k, fields.opt(k));
                }
            }
            if (picked != null) payload.put("_picked", picked);
        } catch (JSONException ignored) {
            return;
        }
        invoke.accept("window.runAction(" + revision + "," + JSONObject.quote(action) + "," + payload + ")");
    }

    void showPicker(JSONObject node, String action, long revision, JSONObject fields) {
        if (revision != frame || action == null || action.isEmpty()) return;
        Calendar cal = Calendar.getInstance();
        String value = node.optString("value");
        if ("date".equals(node.optString("pick"))) {
            int y = cal.get(Calendar.YEAR), m = cal.get(Calendar.MONTH), d = cal.get(Calendar.DAY_OF_MONTH);
            try {
                java.time.LocalDate date = java.time.LocalDate.parse(value);
                y = date.getYear();
                m = date.getMonthValue() - 1;
                d = date.getDayOfMonth();
            } catch (java.time.DateTimeException ignored) {}
            new android.app.DatePickerDialog(activity, (picker, yy, mm, dd) ->
                    dispatch(action, revision, fields, String.format(Locale.ROOT, "%04d-%02d-%02d", yy, mm + 1, dd)),
                    y, m, d).show();
        } else {
            int h = cal.get(Calendar.HOUR_OF_DAY), m = cal.get(Calendar.MINUTE);
            try {
                java.time.LocalTime time = java.time.LocalTime.parse(value);
                h = time.getHour();
                m = time.getMinute();
            } catch (java.time.DateTimeException ignored) {}
            new android.app.TimePickerDialog(activity, (picker, hh, mm) ->
                    dispatch(action, revision, fields, String.format(Locale.ROOT, "%02d:%02d", hh, mm)),
                    h, m, true).show();
        }
    }

    void draw(JSONObject o) {
        long seq = o.optLong("frame");
        if (seq <= frame) return;
        frame = seq;
        boolean dark = o.optBoolean("dark");
        motion = !o.optBoolean("reduce") && android.animation.ValueAnimator.areAnimatorsEnabled();
        haptic = o.optBoolean("haptic", true);

        if (coastHost == null) {
            coastHost = new CoastHost(
                    activity,
                    null,
                    (action, rev, fields, picked) -> {
                        dispatch(action, rev, fields, picked);
                        return kotlin.Unit.INSTANCE;
                    },
                    (node, action, rev, fields) -> {
                        showPicker(node, action, rev, fields);
                        return kotlin.Unit.INSTANCE;
                    }
            );
            if (root.getChildCount() > 0) root.removeViewAt(0);
            root.addView(coastHost.getView(), 0, new FrameLayout.LayoutParams(-1, -1));
        }
        coastHost.submit(o, seq, motion, dark, haptic);
    }

    private CoastConfetti confetti;
    private long touchTime;
    private float touchX, touchY;

    void lastTouch(float x, float y) {
        touchTime = android.os.SystemClock.uptimeMillis();
        touchX = x;
        touchY = y;
    }

    void celebrate(JSONObject message) {
        if (!motion) return;
        app.rixu.workspace.ui.effects.CoastSoundEngine.INSTANCE.playCompleteChime(activity, haptic);
        if (confetti == null) {
            confetti = new CoastConfetti(activity);
            root.addView(confetti, -1, -1);
        }
        boolean recent = android.os.SystemClock.uptimeMillis() - touchTime < 1500;
        confetti.burst(message, root.getWidth(), root.getHeight(),
                recent ? touchX : root.getWidth() * .5f, recent ? touchY : root.getHeight() * .5f);
    }

    void close() {
        if (coastHost != null) {
            coastHost.dispose();
            coastHost = null;
        }
        frame++;
    }
}
