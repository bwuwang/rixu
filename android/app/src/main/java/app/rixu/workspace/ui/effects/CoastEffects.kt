package app.rixu.workspace.ui.effects

import android.content.Context
import android.graphics.RuntimeShader
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.rixu.workspace.ui.theme.CoastAtmosphere
import app.rixu.workspace.ui.theme.LocalCoastMotion
import app.rixu.workspace.ui.theme.LocalCoastPalette
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin

/**
 * Pure-Kotlin PCM Micro-Acoustic Synthesizer (zero asset bloat).
 * Pre-generates 4 crisp tactile coastal SFX buffers and respects system ringer mode.
 */
object CoastSoundEngine {
    private const val SAMPLE_RATE = 22050
    private val executor = Executors.newSingleThreadExecutor()

    private val dropletPcm by lazy { synthesizeSweep(540.0, 1220.0, 0.085, 0.22) }
    private val tickPcm by lazy { synthesizeSweep(1650.0, 360.0, 0.020, 0.16) }
    private val glassPcm by lazy { synthesizeSweep(900.0, 650.0, 0.055, 0.14) }
    private val chimePcm by lazy { synthesizeChord(doubleArrayOf(523.25, 659.25, 783.99, 1046.5), 0.36, 0.12) }

    fun playDroplet(context: Context, enabled: Boolean) = play(context, enabled) { dropletPcm }
    fun playTick(context: Context, enabled: Boolean) = play(context, enabled) { tickPcm }
    fun playGlassTap(context: Context, enabled: Boolean) = play(context, enabled) { glassPcm }
    fun playCompleteChime(context: Context, enabled: Boolean) = play(context, enabled) { chimePcm }

    private fun play(context: Context, enabled: Boolean, provider: () -> ShortArray) {
        if (!enabled) return
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        if (audio.ringerMode != AudioManager.RINGER_MODE_NORMAL) return
        executor.execute {
            runCatching {
                val pcm = provider()
                val byteLen = pcm.size * 2
                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setSampleRate(SAMPLE_RATE)
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setBufferSizeInBytes(byteLen)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .build()
                track.write(pcm, 0, pcm.size)
                track.play()
                Thread.sleep((pcm.size * 1000L / SAMPLE_RATE) + 40L)
                track.release()
            }
        }
    }

    private fun synthesizeSweep(f0: Double, f1: Double, durationSec: Double, volume: Double): ShortArray {
        val count = (SAMPLE_RATE * durationSec).toInt().coerceAtLeast(1)
        val out = ShortArray(count)
        var phase = 0.0
        for (i in 0 until count) {
            val t = i.toDouble() / count
            val freq = f0 * (f1 / f0).pow(t)
            phase += 2.0 * PI * freq / SAMPLE_RATE
            val env = sin(minOf(1.0, t * 8.0) * PI / 2.0) * exp(-t * 4.8)
            out[i] = (sin(phase) * env * volume * Short.MAX_VALUE).toInt().toShort()
        }
        return out
    }

    private fun synthesizeChord(freqs: DoubleArray, durationSec: Double, volume: Double): ShortArray {
        val count = (SAMPLE_RATE * durationSec).toInt().coerceAtLeast(1)
        val out = ShortArray(count)
        for (i in 0 until count) {
            val tSec = i.toDouble() / SAMPLE_RATE
            var sum = 0.0
            freqs.forEachIndexed { idx, f ->
                val delay = idx * 0.055
                if (tSec >= delay) {
                    val lt = tSec - delay
                    val env = sin(minOf(1.0, lt / 0.015) * PI / 2.0) * exp(-lt * 8.5)
                    sum += sin(2.0 * PI * f * lt) * env
                }
            }
            out[i] = (sum * volume * Short.MAX_VALUE).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
        }
        return out
    }
}

/**
 * Smooth low-pass filtered gyroscope tilt state (-1f..1f on X and Y) for 3D Coast parallax & glare.
 */
@Composable
fun rememberCoastGyroTilt(enabled: Boolean): State<Offset> {
    val context = LocalContext.current
    val tilt = remember { mutableStateOf(Offset.Zero) }

    DisposableEffect(context, enabled) {
        if (!enabled) {
            tilt.value = Offset.Zero
            return@DisposableEffect onDispose {}
        }
        val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        val sensor = sm?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
            ?: sm?.getDefaultSensor(Sensor.TYPE_GRAVITY)
        if (sm == null || sensor == null) {
            return@DisposableEffect onDispose {}
        }
        val rotMat = FloatArray(9)
        val orient = FloatArray(3)
        var basePitch: Float? = null
        var baseRoll: Float? = null

        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                val rawX: Float
                val rawY: Float
                if (event.sensor.type == Sensor.TYPE_ROTATION_VECTOR) {
                    SensorManager.getRotationMatrixFromVector(rotMat, event.values)
                    SensorManager.getOrientation(rotMat, orient)
                    val pitch = orient[1]
                    val roll = orient[2]
                    if (basePitch == null) {
                        basePitch = pitch
                        baseRoll = roll
                    }
                    rawX = ((roll - (baseRoll ?: 0f)) * 2.2f).coerceIn(-1f, 1f)
                    rawY = ((pitch - (basePitch ?: 0f)) * 2.2f).coerceIn(-1f, 1f)
                } else {
                    rawX = (event.values[0] / 6f).coerceIn(-1f, 1f)
                    rawY = (event.values[1] / 6f).coerceIn(-1f, 1f)
                }
                val prev = tilt.value
                // Avoid invalidating the whole hero for sensor noise below a fraction of a pixel.
                if (kotlin.math.abs(rawX - prev.x) < .012f && kotlin.math.abs(rawY - prev.y) < .012f) return
                tilt.value = Offset(
                    x = prev.x + (rawX - prev.x) * 0.12f,
                    y = prev.y + (rawY - prev.y) * 0.12f
                )
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }
        sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        onDispose { sm.unregisterListener(listener) }
    }
    return tilt
}

private const val AGSL_MESH_SHADER = """
uniform float2 uRes;
uniform float uTime;
uniform half4 uC0;
uniform half4 uC1;
uniform half4 uC2;
uniform half4 uC3;

half4 main(float2 fragCoord) {
    float2 uv = fragCoord / max(uRes, float2(1.0));
    float2 p0 = float2(0.22 + 0.16 * sin(uTime * 0.55), 0.28 + 0.16 * cos(uTime * 0.45));
    float2 p1 = float2(0.78 + 0.15 * cos(uTime * 0.48), 0.25 + 0.18 * sin(uTime * 0.60));
    float2 p2 = float2(0.50 + 0.18 * sin(uTime * 0.40 + 2.0), 0.84 + 0.12 * cos(uTime * 0.50));

    float w0 = exp(-length(uv - p0) * 2.4);
    float w1 = exp(-length(uv - p1) * 2.4);
    float w2 = exp(-length(uv - p2) * 2.2);
    float w3 = 0.35;
    float sum = w0 + w1 + w2 + w3;
    return (uC0 * w0 + uC1 * w1 + uC2 * w2 + uC3 * w3) / sum;
}
"""

/**
 * GPU-driven animated Fluid Mesh Sky background (AGSL RuntimeShader on Android 13+,
 * smooth multi-radial Canvas fallback on Android 8-12).
 */
@Composable
fun CoastFluidMeshBackground(
    atmosphere: CoastAtmosphere,
    modifier: Modifier = Modifier
) {
    val motion = LocalCoastMotion.current
    val infinite = rememberInfiniteTransition(label = "coast-mesh")
    val time by if (motion) {
        infinite.animateFloat(
            initialValue = 0f,
            targetValue = (2f * PI).toFloat() * 4f,
            animationSpec = infiniteRepeatable(tween(24000, easing = LinearEasing), RepeatMode.Restart),
            label = "coast-mesh-t"
        )
    } else {
        remember { mutableFloatStateOf(0f) }
    }

    val (c0, c1, c2, c3) = when (atmosphere) {
        CoastAtmosphere.DAY -> listOf(Color(0xFF39A2F8), Color(0xFF8EE0FF), Color(0xFFDFF4FF), Color(0xFF0A68DA))
        CoastAtmosphere.SUNSET -> listOf(Color(0xFFFB923C), Color(0xFFF472B6), Color(0xFFFFF2E6), Color(0xFF6366F1))
        CoastAtmosphere.NIGHT -> listOf(Color(0xFF0B1C3A), Color(0xFF1A4B84), Color(0xFF0C1522), Color(0xFF2E7DAF))
    }

    Canvas(modifier.fillMaxSize()) {
        if (Build.VERSION.SDK_INT >= 33) {
            val shader = RuntimeShader(AGSL_MESH_SHADER)
            shader.setFloatUniform("uRes", size.width, size.height)
            shader.setFloatUniform("uTime", time)
            shader.setFloatUniform("uC0", c0.red, c0.green, c0.blue, 1f)
            shader.setFloatUniform("uC1", c1.red, c1.green, c1.blue, 1f)
            shader.setFloatUniform("uC2", c2.red, c2.green, c2.blue, 1f)
            shader.setFloatUniform("uC3", c3.red, c3.green, c3.blue, 1f)
            drawRect(ShaderBrush(shader))
        } else {
            drawRect(c2)
            val b0 = Offset(size.width * (0.25f + 0.14f * sin(time * 0.6f)), size.height * (0.3f + 0.14f * cos(time * 0.5f)))
            val b1 = Offset(size.width * (0.76f + 0.14f * cos(time * 0.5f)), size.height * (0.3f + 0.15f * sin(time * 0.6f)))
            drawRect(Brush.radialGradient(listOf(c0.copy(alpha = 0.72f), Color.Transparent), b0, size.width * 0.8f))
            drawRect(Brush.radialGradient(listOf(c1.copy(alpha = 0.68f), Color.Transparent), b1, size.width * 0.75f))
        }
    }
}

/**
 * Animated AGSL / Sweep Shimmer glowing border for AI Agent input & active focus highlight.
 */
fun Modifier.coastShimmerBorder(
    cornerRadius: Dp = 20.dp,
    strokeWidth: Dp = 1.8.dp,
    enabled: Boolean = true
): Modifier = composed {
    if (!enabled) return@composed this
    val motion = LocalCoastMotion.current
    val palette = LocalCoastPalette.current
    val infinite = rememberInfiniteTransition(label = "coast-shimmer")
    val angle by if (motion) {
        infinite.animateFloat(
            initialValue = 0f,
            targetValue = 360f,
            animationSpec = infiniteRepeatable(tween(3400, easing = LinearEasing), RepeatMode.Restart),
            label = "coast-shimmer-deg"
        )
    } else {
        remember { mutableFloatStateOf(45f) }
    }

    drawWithContent {
        drawContent()
        val rad = Math.toRadians(angle.toDouble())
        val dx = cos(rad).toFloat() * size.width * 0.6f
        val dy = sin(rad).toFloat() * size.height * 0.6f
        val brush = Brush.linearGradient(
            colors = listOf(
                palette.accentEnd,
                palette.accent,
                Color(0xFFA78BFA),
                Color(0xFF34D399),
                palette.accentEnd
            ),
            start = Offset(center.x - dx, center.y - dy),
            end = Offset(center.x + dx, center.y + dy)
        )
        val r = cornerRadius.toPx()
        drawRoundRect(
            brush = brush,
            topLeft = Offset.Zero,
            size = size,
            cornerRadius = CornerRadius(r, r),
            style = Stroke(width = strokeWidth.toPx())
        )
    }
}

/**
 * Organic fluid voice-reactive AI orb for the Assistant workspace.
 */
@Composable
fun CoastVoiceOrb(
    active: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val infinite = rememberInfiniteTransition(label = "coast-orb")
    val t by if (motion) {
        infinite.animateFloat(
            initialValue = 0f,
            targetValue = (2f * PI).toFloat(),
            animationSpec = infiniteRepeatable(tween(if (active) 1900 else 3600, easing = LinearEasing), RepeatMode.Restart),
            label = "coast-orb-t"
        )
    } else {
        remember { mutableFloatStateOf(0f) }
    }

    Canvas(modifier.size(size)) {
        val r = this.size.minDimension * 0.34f
        val energy = if (active) (0.55f + 0.45f * abs(sin(t * 2f))) else 0.14f
        drawCircle(
            brush = Brush.radialGradient(listOf(palette.accentEnd.copy(alpha = 0.42f), Color.Transparent)),
            radius = r * (1.45f + energy * 0.35f)
        )
        val lobes = if (active) 5 else 3
        val wave = Path().apply {
            val pts = 64
            for (i in 0..pts) {
                val a = (i.toFloat() / pts) * (2f * PI).toFloat()
                val wobble = sin(a * lobes + t * 2f) * r * (0.08f + energy * 0.16f)
                val rad = r + wobble
                val x = center.x + cos(a) * rad
                val y = center.y + sin(a) * rad
                if (i == 0) moveTo(x, y) else lineTo(x, y)
            }
            close()
        }
        drawPath(wave, palette.accentEnd.copy(alpha = 0.46f))
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(Color.White, palette.accentEnd, palette.accent),
                center = center - Offset(r * 0.25f, r * 0.25f),
                radius = r * 1.15f
            ),
            radius = r * (0.82f + energy * 0.10f)
        )
    }
}

/**
 * Material 3 Expressive-inspired 8-petal organic polygon loading indicator.
 */
@Composable
fun CoastMorphingPolygonLoader(
    color: Color,
    modifier: Modifier = Modifier,
    size: Dp = 28.dp
) {
    val motion = LocalCoastMotion.current
    val infinite = rememberInfiniteTransition(label = "m3-morph")
    val deg by if (motion) {
        infinite.animateFloat(
            initialValue = 0f,
            targetValue = 360f,
            animationSpec = infiniteRepeatable(tween(3600, easing = LinearEasing), RepeatMode.Restart),
            label = "m3-morph-rot"
        )
    } else {
        remember { mutableFloatStateOf(0f) }
    }

    Box(modifier.size(size).graphicsLayer { rotationZ = deg }) {
        Canvas(Modifier.fillMaxSize()) {
            val r = this.size.minDimension * 0.40f
            val path = Path().apply {
                val pts = 72
                for (i in 0..pts) {
                    val a = (i.toFloat() / pts) * (2f * PI).toFloat()
                    val rad = r * (1f + 0.14f * cos(a * 8f))
                    val x = center.x + cos(a) * rad
                    val y = center.y + sin(a) * rad
                    if (i == 0) moveTo(x, y) else lineTo(x, y)
                }
                close()
            }
            drawPath(path, color.copy(alpha = 0.22f))
            drawPath(path, color, style = Stroke(width = 2.dp.toPx()))
            drawCircle(color, r * 0.28f)
        }
    }
}
