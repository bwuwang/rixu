package app.rixu.workspace;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.SystemClock;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Random;

/** Native counterpart of public/effects.mjs. All flight distances use logical pixels. */
final class CoastConfetti extends View {
    private static final class Particle {
        float x, y, dx, dy, spin, speed, drift, drag, gravity, life, size;
        int kind, color;
        long start;
    }

    private final ArrayList<Particle> particles = new ArrayList<>(260);
    private final Random random = new Random();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path star = new Path(), ribbon = new Path();
    private final float density = getResources().getDisplayMetrics().density;

    CoastConfetti(Context context) {
        super(context);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        star.moveTo(1, 0);
        for (int i = 1; i < 8; i++) {
            float radius = i % 2 == 0 ? 1 : .28f;
            star.lineTo(radius * (float)Math.cos(i * Math.PI / 4),
                    radius * (float)Math.sin(i * Math.PI / 4));
        }
        star.close();
        ribbon.moveTo(0, -2);
        ribbon.cubicTo(-2, -1, 2, 1, 0, 2);
    }

    private float range(float min, float max) {
        return min + random.nextFloat() * (max - min);
    }

    void burst(JSONObject spec, int width, int height, float x, float y) {
        JSONArray colors = spec.optJSONArray("colors");
        if (colors == null || colors.length() == 0 || width == 0 || height == 0) return;
        int[] palette = new int[colors.length()];
        for (int i = 0; i < palette.length; i++) {
            try { palette[i] = Color.parseColor(colors.optString(i)); }
            catch (IllegalArgumentException invalid) { palette[i] = 0xff52abff; }
        }
        float w = width / density, h = height / density;
        boolean big = spec.optBoolean("big"), pulse = "pulse".equals(spec.optString("scene"));
        int count = big ? (w < 650 ? 124 : 194) : 25;
        long now = SystemClock.uptimeMillis();
        int excess = particles.size() + count - 260;
        if (excess > 0) particles.subList(0, excess).clear();
        for (int i = 0; i < count; i++) {
            Particle p = new Particle();
            int side = i % 2 == 1 ? 1 : -1;
            float angle = big ? range(.14f, .99f) : range(-1.75f, 1.75f);
            float v = big ? range(.93f, 1.75f) : range(.5f, 1.2f);
            p.x = big ? (side == 1 ? 0 : w) : x / density;
            p.y = big ? h * .82f : y / density;
            p.dx = (float)Math.sin(angle) * v * (big ? side * w * .95f : 310);
            p.dy = -(float)Math.cos(angle) * v * (big ? h * 1.53f : 355);
            p.spin = range(0, (float)(2 * Math.PI));
            p.speed = range(-9, 9);
            p.drift = range(7, 36);
            p.drag = big ? 1.9f : 3.8f;
            p.gravity = big ? h * .36f : 203;
            p.life = big ? range(1.45f, 2.35f) : range(.45f, .92f);
            p.size = big ? range(5, 10.5f) : range(2.7f, 6.8f);
            p.kind = pulse ? (random.nextFloat() < .4f ? 1 : 0)
                    : i % 7 == 0 ? 2 : i % 3 == 0 ? 1 : i % 4 == 0 ? 3 : 0;
            p.color = palette[random.nextInt(palette.length)];
            p.start = now + (long)range(0, big ? 275 : 70) + (big && i > count * .67f ? 280 : 0);
            particles.add(p);
        }
        setVisibility(VISIBLE);
        postInvalidateOnAnimation();
    }

    @Override protected void onDraw(Canvas canvas) {
        long now = SystemClock.uptimeMillis();
        float bottom = getHeight() / density + 20;
        canvas.save();
        canvas.scale(density, density);
        int kept = 0;
        for (int i = 0; i < particles.size(); i++) {
            Particle p = particles.get(i);
            float t = (now - p.start) * .001f;
            if (t >= p.life) continue;
            if (t < 0) {
                particles.set(kept++, p);
                continue;
            }
            float flight = (1 - (float)Math.exp(-p.drag * t)) / p.drag;
            float y = p.y + p.dy * flight + p.gravity * t * t;
            if (y > bottom && t > .2f) continue;
            particles.set(kept++, p);
            float x = p.x + p.dx * flight + p.drift * t * (float)Math.sin(p.spin + 5 * t);
            float phase = p.spin + p.speed * t;
            float size = p.size * Math.min(1, (p.life - t) * 5);
            canvas.save();
            canvas.translate(x, y);
            canvas.rotate((float)Math.toDegrees(phase));
            canvas.scale(size, size);
            paint.setColor(p.color);
            paint.setAlpha((int)(255 * Math.min(1, (p.life - t) * 6)));
            paint.setStyle(Paint.Style.FILL);
            switch (p.kind) {
                case 1: canvas.drawPath(star, paint); break;
                case 2:
                    paint.setStyle(Paint.Style.STROKE);
                    paint.setStrokeWidth(Math.max(1 / size, .28f));
                    canvas.drawPath(ribbon, paint);
                    break;
                case 3: canvas.drawCircle(0, 0, .48f, paint); break;
                default:
                    canvas.scale(.18f + .82f * Math.abs((float)Math.sin(phase)), 1);
                    canvas.drawRect(-.42f, -.78f, .42f, .78f, paint);
            }
            canvas.restore();
        }
        canvas.restore();
        while (particles.size() > kept) particles.remove(particles.size() - 1);
        if (kept > 0) postInvalidateOnAnimation();
        else setVisibility(GONE);
    }
}
