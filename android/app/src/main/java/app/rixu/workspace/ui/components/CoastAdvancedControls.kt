package app.rixu.workspace.ui.components

import android.os.Build
import android.view.HapticFeedbackConstants
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.rixu.workspace.ui.effects.CoastSoundEngine
import app.rixu.workspace.ui.icons.CoastIcon
import app.rixu.workspace.ui.icons.CoastIconKind
import app.rixu.workspace.ui.theme.CoastAtmosphere
import app.rixu.workspace.ui.theme.CoastMotion
import app.rixu.workspace.ui.theme.CoastShapes
import app.rixu.workspace.ui.theme.CoastType
import app.rixu.workspace.ui.theme.LocalCoastHaptics
import app.rixu.workspace.ui.theme.LocalCoastMotion
import app.rixu.workspace.ui.theme.LocalCoastPalette
import app.rixu.workspace.ui.theme.coastTactileClickable
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.roundToInt

/**
 * Circular Reveal radial wave overlay when switching Coast Day / Sunset / Night atmosphere.
 */
@Composable
fun CoastCircularRevealOverlay(
    atmosphere: CoastAtmosphere,
    originNormalized: Offset = Offset(0.76f, 0.06f),
    content: @Composable () -> Unit
) {
    val motion = LocalCoastMotion.current
    val radiusFraction = remember { Animatable(1f) }
    var lastAtmo by remember { mutableStateOf(atmosphere) }

    LaunchedEffect(atmosphere) {
        if (atmosphere != lastAtmo) {
            lastAtmo = atmosphere
            if (motion) {
                radiusFraction.snapTo(0.02f)
                radiusFraction.animateTo(1f, animationSpec = tween(560))
            } else {
                radiusFraction.snapTo(1f)
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .drawWithContent {
                val frac = radiusFraction.value
                if (frac >= 0.995f) {
                    drawContent()
                } else {
                    val cx = size.width * originNormalized.x
                    val cy = size.height * originNormalized.y
                    val maxR = hypot(size.width.toDouble(), size.height.toDouble()).toFloat() * 1.15f
                    val r = maxR * frac
                    val path = Path().apply {
                        addOval(Rect(cx - r, cy - r, cx + r, cy + r))
                    }
                    clipPath(path) {
                        this@drawWithContent.drawContent()
                    }
                }
            }
    ) {
        content()
    }
}

/**
 * Pull-to-Create elastic tension indicator banner rendered at the top of the Today agenda.
 */
@Composable
fun CoastPullToCreateBanner(
    pullPx: Float,
    thresholdPx: Float,
    modifier: Modifier = Modifier
) {
    if (pullPx <= 4f) return
    val palette = LocalCoastPalette.current
    val progress = (pullPx / thresholdPx).coerceIn(0f, 1f)
    val armed = pullPx >= thresholdPx
    val heightDp = ((pullPx / 2.6f).coerceIn(0f, 68f)).dp

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(heightDp)
            .padding(horizontal = 16.dp, vertical = 4.dp)
            .clip(CoastShapes.Control)
            .background(if (armed) palette.accentSoft else palette.sheet.copy(alpha = 0.85f))
            .border(
                width = 1.dp,
                color = if (armed) palette.accent else palette.divider,
                shape = CoastShapes.Control
            ),
        contentAlignment = Alignment.Center
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            CoastIcon(
                kind = if (armed) CoastIconKind.SPARKLE else CoastIconKind.ADD,
                tint = if (armed) palette.accent else palette.caption,
                size = 16.dp,
                filled = armed
            )
            Spacer(Modifier.width(6.dp))
            BasicText(
                text = if (armed) "松手原地新建待办" else "继续下拉以新建待办 (${(progress * 100).roundToInt()}%)",
                style = CoastType.caption(if (armed) palette.accent else palette.caption, 12, FontWeight.Bold)
            )
        }
    }
}

/**
 * Precision tactile ruler scrubber (5–120 minutes) with proximity tick magnification
 * and mechanical detent haptics + micro-SFX.
 */
@Composable
fun CoastRulerScrubber(
    valueMinutes: Int,
    onValueChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
    minMinutes: Int = 5,
    maxMinutes: Int = 120
) {
    val palette = LocalCoastPalette.current
    val haptics = LocalCoastHaptics.current
    val context = LocalContext.current
    val view = LocalView.current

    var exactVal by remember(valueMinutes) { mutableFloatStateOf(valueMinutes.coerceIn(minMinutes, maxMinutes).toFloat()) }
    var lastEmitted by remember(valueMinutes) { mutableIntStateOf(valueMinutes.coerceIn(minMinutes, maxMinutes)) }
    val pxPerUnit = 16f

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(CoastShapes.Control)
            .background(palette.soft.copy(alpha = 0.7f))
            .border(1.dp, palette.divider, CoastShapes.Control)
            .padding(horizontal = 12.dp, vertical = 10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            BasicText("左右滑动精调时长", style = CoastType.caption(palette.caption, 11))
            CoastOdometerText(
                text = "$lastEmitted 分钟",
                style = CoastType.title(palette.accent, 16)
            )
        }
        Spacer(Modifier.height(6.dp))
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp)
                .pointerInput(minMinutes, maxMinutes) {
                    detectHorizontalDragGestures(
                        onDragEnd = { exactVal = lastEmitted.toFloat() }
                    ) { change, dragAmount ->
                        exactVal = (exactVal - dragAmount / pxPerUnit).coerceIn(minMinutes.toFloat(), maxMinutes.toFloat())
                        val snapped = exactVal.roundToInt()
                        if (snapped != lastEmitted) {
                            lastEmitted = snapped
                            if (haptics) {
                                val code = if (Build.VERSION.SDK_INT >= 34) {
                                    HapticFeedbackConstants.SEGMENT_FREQUENT_TICK
                                } else {
                                    HapticFeedbackConstants.CLOCK_TICK
                                }
                                view.performHapticFeedback(code)
                                CoastSoundEngine.playTick(context, true)
                            }
                            onValueChange(snapped)
                        }
                        change.consume()
                    }
                }
        ) {
            Canvas(Modifier.fillMaxSize()) {
                val midX = size.width / 2f
                val bottomY = size.height - 6.dp.toPx()
                for (m in minMinutes..maxMinutes) {
                    val x = midX + (m - exactVal) * pxPerUnit
                    if (x < 0f || x > size.width) continue
                    val dist = abs(x - midX)
                    val prox = (1f - dist / (size.width * 0.48f)).coerceIn(0f, 1f)
                    val major = m % 5 == 0
                    val tickH = (if (major) 20.dp.toPx() else 10.dp.toPx()) + prox * 10.dp.toPx()
                    drawLine(
                        color = if (major) palette.ink.copy(alpha = 0.28f + prox * 0.65f) else palette.caption.copy(alpha = 0.2f + prox * 0.4f),
                        start = Offset(x, bottomY),
                        end = Offset(x, bottomY - tickH),
                        strokeWidth = if (major) 2.dp.toPx() else 1.2.dp.toPx(),
                        cap = StrokeCap.Round
                    )
                }
                // Center magnetic needle
                drawLine(
                    color = palette.accent,
                    start = Offset(midX, 4.dp.toPx()),
                    end = Offset(midX, size.height - 2.dp.toPx()),
                    strokeWidth = 2.8.dp.toPx(),
                    cap = StrokeCap.Round
                )
            }
        }
    }
}

/**
 * Liquid coastal floating speed-dial droplets fanned out from the center '+' button.
 */
@Composable
fun CoastLiquidSpeedDial(
    expanded: Boolean,
    onDismiss: () -> Unit,
    onAddTask: () -> Unit,
    onQuickNote: () -> Unit,
    onAskAgent: () -> Unit,
    modifier: Modifier = Modifier
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val progress by animateFloatAsState(
        targetValue = if (expanded) 1f else 0f,
        animationSpec = CoastMotion.spatialBouncy(motion),
        label = "speed-dial-progress"
    )
    if (progress <= 0.02f) return

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.22f * progress))
            .coastTactileClickable(pressedScale = 1f, onClick = onDismiss),
        contentAlignment = Alignment.BottomCenter
    ) {
        val items = listOf(
            Triple(Offset(-88f, -96f), "新建待办", CoastIconKind.ADD to onAddTask),
            Triple(Offset(0f, -124f), "随心记", CoastIconKind.NOTE to onQuickNote),
            Triple(Offset(88f, -96f), "问助手", CoastIconKind.SPARKLE to onAskAgent)
        )
        items.forEach { (offset, label, pair) ->
            val (icon, action) = pair
            Column(
                modifier = Modifier
                    .padding(bottom = 26.dp)
                    .offset {
                        IntOffset(
                            (offset.x.dp.toPx() * progress).roundToInt(),
                            (offset.y.dp.toPx() * progress).roundToInt()
                        )
                    }
                    .graphicsLayer {
                        alpha = progress.coerceIn(0f, 1f)
                        scaleX = 0.4f + 0.6f * progress
                        scaleY = 0.4f + 0.6f * progress
                    },
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier
                        .size(54.dp)
                        .shadow(12.dp, CircleShape, ambientColor = palette.accent.copy(alpha = 0.4f), spotColor = palette.accent.copy(alpha = 0.4f))
                        .clip(CircleShape)
                        .background(Brush.linearGradient(listOf(palette.accentEnd, palette.accent)))
                        .border(1.dp, Color.White.copy(alpha = 0.65f), CircleShape)
                        .coastTactileClickable(pressedScale = 0.90f, confirmHaptic = true, onClickLabel = label) {
                            onDismiss()
                            action()
                        },
                    contentAlignment = Alignment.Center
                ) {
                    CoastIcon(icon, Color.White, size = 22.dp, filled = true)
                }
                Spacer(Modifier.height(4.dp))
                Box(
                    modifier = Modifier
                        .clip(CoastShapes.Pill)
                        .background(palette.glassFill)
                        .border(0.8.dp, palette.glassBorder, CoastShapes.Pill)
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    BasicText(label, style = CoastType.caption(palette.ink, 11, FontWeight.Bold))
                }
            }
        }
    }
}

/**
 * Animated soft-reveal text for Assistant replies (cinematic fade + gentle vertical rise).
 */
@Composable
fun CoastRevealContainer(
    key: Any,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val motion = LocalCoastMotion.current
    val alphaAnim = remember(key) { Animatable(if (motion) 0f else 1f) }
    val riseAnim = remember(key) { Animatable(if (motion) 10f else 0f) }

    LaunchedEffect(key) {
        if (motion) {
            alphaAnim.animateTo(1f, tween(280))
        } else {
            alphaAnim.snapTo(1f)
        }
    }
    LaunchedEffect(key) {
        if (motion) {
            riseAnim.animateTo(0f, CoastMotion.spatialSnappy(true))
        } else {
            riseAnim.snapTo(0f)
        }
    }

    Box(
        modifier = modifier.graphicsLayer {
            alpha = alphaAnim.value
            translationY = riseAnim.value
        }
    ) {
        content()
    }
}
