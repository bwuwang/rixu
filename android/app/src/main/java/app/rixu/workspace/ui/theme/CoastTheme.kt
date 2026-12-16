package app.rixu.workspace.ui.theme

import android.os.Build
import android.view.HapticFeedbackConstants
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.foundation.clickable
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.node.DrawModifierNode
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.filterIsInstance
import kotlinx.coroutines.launch
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.chrisbanes.haze.HazeState
import java.util.Calendar
import kotlin.math.min

enum class CoastAtmosphere {
    DAY, SUNSET, NIGHT
}

fun resolveDefaultAtmosphere(dark: Boolean): CoastAtmosphere {
    if (dark) return CoastAtmosphere.NIGHT
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    val minute = Calendar.getInstance().get(Calendar.MINUTE)
    val mins = hour * 60 + minute
    return if (mins in (17 * 60 + 30)..(19 * 60 + 30)) CoastAtmosphere.SUNSET else CoastAtmosphere.DAY
}

@Immutable
data class CoastPalette(
    val atmosphere: CoastAtmosphere,
    val isDark: Boolean,
    val page: Color,
    val sheet: Color,
    val sheetElevated: Color,
    val soft: Color,
    val ink: Color,
    val caption: Color,
    val accent: Color,
    val accentEnd: Color,
    val accentSoft: Color,
    val onAccent: Color,
    val divider: Color,
    val glassFill: Color,
    val glassBorder: Color,
    val glassHighlight: Color,
    val heroInk: Color,
    val success: Color,
    val warning: Color,
    val danger: Color
)

val CoastDayPalette = CoastPalette(
    atmosphere = CoastAtmosphere.DAY,
    isDark = false,
    page = Color(0xFFECF5FC),
    sheet = Color(0xFFFFFFFF),
    sheetElevated = Color(0xFFF7FBFF),
    soft = Color(0xFFE3F0FC),
    ink = Color(0xFF0E2947),
    caption = Color(0xFF516C87),
    accent = Color(0xFF0A68DA),
    accentEnd = Color(0xFF2B98F8),
    accentSoft = Color(0xFFE2F0FF),
    onAccent = Color(0xFFFFFFFF),
    divider = Color(0x18133A63),
    glassFill = Color(0xCCF7FCFF),
    glassBorder = Color(0xCCFFFFFF),
    glassHighlight = Color(0xE6FFFFFF),
    heroInk = Color(0xFF0D2A4A),
    success = Color(0xFF10946E),
    warning = Color(0xFFD97706),
    danger = Color(0xFFC83E37)
)

val CoastSunsetPalette = CoastPalette(
    atmosphere = CoastAtmosphere.SUNSET,
    isDark = false,
    page = Color(0xFFFCF3EC),
    sheet = Color(0xFFFFFDFB),
    sheetElevated = Color(0xFFFFF7F1),
    soft = Color(0xFFFAE8DA),
    ink = Color(0xFF2B1F2E),
    caption = Color(0xFF725B6B),
    accent = Color(0xFFD95B2B),
    accentEnd = Color(0xFFF48B50),
    accentSoft = Color(0xFFFDE9DC),
    onAccent = Color(0xFFFFFFFF),
    divider = Color(0x1847251D),
    glassFill = Color(0xCCFFF9F4),
    glassBorder = Color(0xCCFFFFFF),
    glassHighlight = Color(0xE6FFFFFF),
    heroInk = Color(0xFF2A1D2C),
    success = Color(0xFF10946E),
    warning = Color(0xFFC26A18),
    danger = Color(0xFFC83E37)
)

val CoastNightPalette = CoastPalette(
    atmosphere = CoastAtmosphere.NIGHT,
    isDark = true,
    page = Color(0xFF0C1522),
    sheet = Color(0xFF152233),
    sheetElevated = Color(0xFF1C2D42),
    soft = Color(0xFF21364F),
    ink = Color(0xFFF0F6FF),
    caption = Color(0xFF9CB4CE),
    accent = Color(0xFF63B8FF),
    accentEnd = Color(0xFF2E8BF2),
    accentSoft = Color(0xFF1E3754),
    onAccent = Color(0xFF071626),
    divider = Color(0x249AC9F5),
    glassFill = Color(0xCC16263A),
    glassBorder = Color(0x389ACEFF),
    glassHighlight = Color(0x30C7E6FF),
    heroInk = Color(0xFFF4F8FF),
    success = Color(0xFF34D399),
    warning = Color(0xFFFBBF24),
    danger = Color(0xFFFF867E)
)

fun paletteFor(atmosphere: CoastAtmosphere): CoastPalette = when (atmosphere) {
    CoastAtmosphere.DAY -> CoastDayPalette
    CoastAtmosphere.SUNSET -> CoastSunsetPalette
    CoastAtmosphere.NIGHT -> CoastNightPalette
}

val LocalCoastPalette = staticCompositionLocalOf { CoastDayPalette }
val LocalCoastMotion = staticCompositionLocalOf { true }
val LocalCoastHaptics = staticCompositionLocalOf { true }
val LocalCoastHaze = staticCompositionLocalOf<HazeState?> { null }

@Composable
fun CoastTheme(
    atmosphere: CoastAtmosphere,
    motionEnabled: Boolean = true,
    hapticsEnabled: Boolean = true,
    hazeState: HazeState? = null,
    content: @Composable () -> Unit
) {
    CompositionLocalProvider(
        LocalCoastPalette provides paletteFor(atmosphere),
        LocalCoastMotion provides motionEnabled,
        LocalCoastHaptics provides hapticsEnabled,
        LocalCoastHaze provides hazeState,
        content = content
    )
}

/**
 * Material 3 Expressive-inspired Physics-First Motion Tokens.
 * Spatial specs allow organic bounce & velocity preservation on interruption;
 * Effects specs are critically damped (zero overshoot) for color/alpha stability.
 */
object CoastMotion {
    fun <T> spatialSnappy(enabled: Boolean) = if (enabled) {
        spring<T>(dampingRatio = 0.74f, stiffness = 520f)
    } else snap()

    fun <T> spatialGentle(enabled: Boolean) = if (enabled) {
        spring<T>(dampingRatio = 0.80f, stiffness = 340f)
    } else snap()

    fun <T> spatialBouncy(enabled: Boolean) = if (enabled) {
        spring<T>(dampingRatio = 0.58f, stiffness = 420f)
    } else snap()

    fun <T> effectsFast(enabled: Boolean) = if (enabled) {
        spring<T>(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = 900f)
    } else snap()

    fun <T> effectsMedium(enabled: Boolean) = if (enabled) {
        spring<T>(dampingRatio = Spring.DampingRatioNoBouncy, stiffness = 500f)
    } else snap()
}

/**
 * Apple-grade G2 Continuous Corner Squircle Shape (Superellipse-blended corners).
 * Eliminates the harsh tangent discontinuity of standard RoundedCornerShape.
 */
class CoastSquircleShape(
    private val cornerRadius: Dp,
    private val smoothing: Float = 0.65f
) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val w = size.width
        val h = size.height
        if (w <= 0f || h <= 0f) return Outline.Generic(Path())
        val maxR = min(w, h) / 2f
        val r = min(with(density) { cornerRadius.toPx() }, maxR)
        val p = min(r * (1f + 0.42f * smoothing.coerceIn(0f, 1f)), maxR)
        val c = r * 0.44f

        val path = Path().apply {
            moveTo(p, 0f)
            lineTo(w - p, 0f)
            cubicTo(w - c, 0f, w, c, w, p)
            lineTo(w, h - p)
            cubicTo(w, h - c, w - c, h, w - p, h)
            lineTo(p, h)
            cubicTo(c, h, 0f, h - c, 0f, h - p)
            lineTo(0f, p)
            cubicTo(0f, c, c, 0f, p, 0f)
            close()
        }
        return Outline.Generic(path)
    }
}

object CoastShapes {
    val Sheet = CoastSquircleShape(28.dp, 0.72f)
    val Card = RoundedCornerShape(22.dp)
    val Control = RoundedCornerShape(16.dp)
    val Pill = RoundedCornerShape(26.dp)
    val Badge = RoundedCornerShape(9.dp)
}

object CoastType {
    fun display(color: Color, size: Int = 36) = TextStyle(
        color = color,
        fontSize = size.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = FontFamily.SansSerif,
        letterSpacing = (-0.8).sp,
        lineHeight = (size + 6).sp,
        fontFeatureSettings = "tnum"
    )

    fun title(color: Color, size: Int = 20) = TextStyle(
        color = color,
        fontSize = size.sp,
        fontWeight = FontWeight.Bold,
        fontFamily = FontFamily.SansSerif,
        letterSpacing = (-0.3).sp,
        lineHeight = (size + 6).sp,
        fontFeatureSettings = "tnum"
    )

    fun body(color: Color, size: Int = 15, weight: FontWeight = FontWeight.Medium) = TextStyle(
        color = color,
        fontSize = size.sp,
        fontWeight = weight,
        fontFamily = FontFamily.SansSerif,
        lineHeight = (size + 6).sp
    )

    fun caption(color: Color, size: Int = 12, weight: FontWeight = FontWeight.Medium) = TextStyle(
        color = color,
        fontSize = size.sp,
        fontWeight = weight,
        fontFamily = FontFamily.SansSerif,
        lineHeight = (size + 4).sp,
        fontFeatureSettings = "tnum"
    )
}

// With a null interactionSource, clickable creates the animation only on first interaction.
private data class CoastPress(val pressedScale: Float) : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): Modifier.Node = object : Modifier.Node(), DrawModifierNode {
        private val factor = Animatable(1f)

        override fun onAttach() {
            coroutineScope.launch {
                interactionSource.interactions.filterIsInstance<PressInteraction>().collectLatest {
                    val target = if (it is PressInteraction.Press) pressedScale else 1f
                    factor.animateTo(target, CoastMotion.spatialSnappy(true))
                }
            }
        }

        override fun ContentDrawScope.draw() {
            val current = factor.value
            if (current == 1f) drawContent() else scale(current) { this@draw.drawContent() }
        }
    }
}

@Composable
fun Modifier.coastTactileClickable(
    enabled: Boolean = true,
    pressedScale: Float = 0.96f,
    confirmHaptic: Boolean = false,
    role: Role? = Role.Button,
    onClickLabel: String? = null,
    onClick: () -> Unit
): Modifier {
    val motion = LocalCoastMotion.current
    val haptics = LocalCoastHaptics.current
    val view = LocalView.current
    return clickable(
        interactionSource = null,
        indication = if (motion && enabled && pressedScale != 1f) CoastPress(pressedScale) else null,
        enabled = enabled,
        onClickLabel = onClickLabel,
        role = role
    ) {
        if (haptics) {
            val code = if (confirmHaptic && Build.VERSION.SDK_INT >= 30) {
                HapticFeedbackConstants.CONFIRM
            } else {
                HapticFeedbackConstants.CLOCK_TICK
            }
            view.performHapticFeedback(code)
        }
        onClick()
    }
}
