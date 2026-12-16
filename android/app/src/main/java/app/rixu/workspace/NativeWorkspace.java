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

    void celebrate() {
        if (!motion) return;
        app.rixu.workspace.ui.effects.CoastSoundEngine.INSTANCE.playCompleteChime(activity, haptic);
        View sparks = new View(activity) {
            final long start = System.currentTimeMillis();
            final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

            @Override
            protected void onDraw(Canvas c) {
                float t = (System.currentTimeMillis() - start) / 1000f;
                if (t > 1.42f) {
                    post(() -> root.removeView(this));
                    return;
                }
                final int[] colors = {0xFF0A68DA, 0xFF38BDF8, 0xFFFB7185, 0xFF34D399, 0xFFFBBF24};
                for (int i = 0; i < 88; i++) {
                    float speed = (i * 79 % 41) / 50f + 0.56f;
                    float x = (i % 2 == 0 ? t : 1 - t) * getWidth() * 0.65f + getWidth() * (i % 2 == 0 ? 0 : 0.35f) + (float) Math.sin(i * 79) * dp(156) * t;
                    float y = getHeight() * (0.8f - speed * t + 0.65f * t * t);
                    p.setColor(colors[i % colors.length]);
                    p.setAlpha(Math.min(255, (int) ((1.42f - t) * 530)));
                    c.save();
                    c.translate(x, y);
                    c.rotate(i * 25 + t * (410 + i));
                    c.drawRoundRect(-dp(2), -dp(4), dp(2), dp(4), dp(1), dp(1), p);
                    c.restore();
                }
                postInvalidateOnAnimation();
            }
        };
        root.addView(sparks, -1, -1);
    }

    void close() {
        if (coastHost != null) {
            coastHost.dispose();
            coastHost = null;
        }
        frame++;
    }
}
