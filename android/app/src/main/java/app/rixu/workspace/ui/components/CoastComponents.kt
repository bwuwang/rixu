package app.rixu.workspace.ui.components

import android.os.Build
import android.view.HapticFeedbackConstants
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.res.imageResource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import app.rixu.workspace.ui.effects.CoastSoundEngine
import app.rixu.workspace.ui.theme.LocalCoastHaze
import dev.chrisbanes.haze.HazeStyle
import dev.chrisbanes.haze.HazeTint
import dev.chrisbanes.haze.hazeEffect
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.rixu.workspace.R
import app.rixu.workspace.ui.icons.CoastIcon
import app.rixu.workspace.ui.icons.CoastIconKind
import app.rixu.workspace.ui.theme.CoastMotion
import app.rixu.workspace.ui.theme.CoastShapes
import app.rixu.workspace.ui.theme.CoastType
import app.rixu.workspace.ui.theme.LocalCoastHaptics
import app.rixu.workspace.ui.theme.LocalCoastMotion
import app.rixu.workspace.ui.theme.LocalCoastPalette
import app.rixu.workspace.ui.theme.coastTactileClickable
import kotlinx.coroutines.delay
import java.util.Locale
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Dual-frequency animated liquid water progress orb.
 */
@Composable
fun CoastLiquidWaterOrb(
    ratio: Float,
    modifier: Modifier = Modifier,
    size: Dp = 26.dp
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val clamped = ratio.coerceIn(0f, 1f)
    val level by animateFloatAsState(
        targetValue = clamped,
        animationSpec = CoastMotion.spatialGentle(motion),
        label = "coast-water-level"
    )
    val shouldWave = motion && clamped > 0.01f && clamped < 0.99f
    val phase by if (shouldWave) {
        val infinite = rememberInfiniteTransition(label = "coast-wave")
        infinite.animateFloat(
            initialValue = 0f,
            targetValue = (2f * PI).toFloat(),
            animationSpec = infiniteRepeatable(tween(2400, easing = LinearEasing), RepeatMode.Restart),
            label = "coast-wave-phase"
        )
    } else {
        remember { mutableFloatStateOf(0f) }
    }

    val circle = remember { Path() }
    val front = remember { Path() }
    val back = remember { Path() }
    val water = remember(palette) { Brush.verticalGradient(listOf(palette.accentEnd, palette.accent)) }
    Canvas(
        modifier
            .size(size)
            .semantics { progressBarRangeInfo = ProgressBarRangeInfo(clamped, 0f..1f) }
    ) {
        val r = this.size.minDimension / 2f - 1.2.dp.toPx()
        if (r <= 0f) return@Canvas
        val bounds = Rect(center.x - r, center.y - r, center.x + r, center.y + r)
        circle.rewind()
        circle.addOval(bounds)
        val heightRatio = level.coerceIn(0f, 1f)
        val angle = phase
        drawCircle(palette.accentSoft.copy(alpha = 0.78f), r)

        if (heightRatio > 0.005f) {
            clipPath(circle) {
                val baseY = bounds.bottom - bounds.height * heightRatio
                val amp = if (motion) (2.4.dp.toPx() * sin(heightRatio * PI).toFloat()) else 0f
                val step = (bounds.width / 16f).coerceAtLeast(1f)

                if (motion && amp > 0.2f) {
                    back.apply {
                        rewind()
                        moveTo(bounds.left, bounds.bottom)
                        var x = bounds.left
                        while (x <= bounds.right + step) {
                            val norm = (x - bounds.left) / bounds.width
                            val y = baseY + sin(norm * 2f * PI.toFloat() - angle) * amp * 0.85f
                            lineTo(x, y)
                            x += step
                        }
                        lineTo(bounds.right, bounds.bottom)
                        close()
                    }
                    drawPath(back, palette.accentEnd.copy(alpha = 0.42f))
                }

                front.apply {
                    rewind()
                    moveTo(bounds.left, bounds.bottom)
                    var x = bounds.left
                    while (x <= bounds.right + step) {
                        val norm = (x - bounds.left) / bounds.width
                        val y = baseY + sin(norm * 2f * PI.toFloat() + angle) * amp
                        lineTo(x, y)
                        x += step
                    }
                    lineTo(bounds.right, bounds.bottom)
                    close()
                }
                drawPath(front, water)
            }
        }
        drawCircle(palette.accent.copy(alpha = 0.85f), r, style = Stroke(width = 1.2.dp.toPx()))
    }
}

/**
 * Per-character rolling odometer digits text.
 */
@Composable
fun CoastOdometerText(
    text: String,
    style: TextStyle,
    modifier: Modifier = Modifier
) {
    val motion = LocalCoastMotion.current
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        text.forEachIndexed { index, ch ->
            if (motion && ch.isDigit()) {
                AnimatedContent(
                    targetState = ch,
                    transitionSpec = {
                        (slideInVertically(CoastMotion.spatialSnappy(true)) { -it / 2 } + fadeIn(CoastMotion.effectsFast(true))) togetherWith
                            (slideOutVertically(CoastMotion.spatialSnappy(true)) { it / 2 } + fadeOut(CoastMotion.effectsFast(true)))
                    },
                    label = "odo-$index"
                ) { digit ->
                    BasicText(digit.toString(), style = style, maxLines = 1)
                }
            } else {
                BasicText(ch.toString(), style = style, maxLines = 1)
            }
        }
    }
}

/**
 * Floating translucent glass pill button with specular top highlight border.
 */
@Composable
fun CoastGlassPill(
    description: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val palette = LocalCoastPalette.current
    val borderBrush = Brush.verticalGradient(listOf(palette.glassHighlight, palette.glassBorder.copy(alpha = 0.35f)))
    Box(
        modifier = modifier
            .shadow(
                elevation = if (palette.isDark) 8.dp else 6.dp,
                shape = CoastShapes.Pill,
                ambientColor = palette.accent.copy(alpha = 0.16f),
                spotColor = palette.accent.copy(alpha = 0.14f)
            )
            .clip(CoastShapes.Pill)
            .background(palette.glassFill)
            .border(1.dp, borderBrush, CoastShapes.Pill)
            .semantics { contentDescription = description }
            .coastTactileClickable(onClickLabel = description, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 9.dp),
        contentAlignment = Alignment.Center
    ) {
        content()
    }
}

data class CoastDockItem(
    val id: String,
    val label: String,
    val icon: CoastIconKind,
    val active: Boolean,
    val isPrimaryAdd: Boolean,
    val action: String
)

private val DockBarHeight = 64.dp
private val DockVerticalPadding = 10.dp
internal val CoastDockHeight = DockBarHeight + DockVerticalPadding * 2

/**
 * Floating translucent glass bottom navigation dock with Phosphor Regular/Fill transitions
 * and a raised luminous coastal '+' primary action button.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun CoastFloatingDock(
    items: List<CoastDockItem>,
    onAction: (String) -> Unit,
    modifier: Modifier = Modifier,
    onLongPressAdd: (() -> Unit)? = null,
    blurBehind: Boolean = false
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val haptics = LocalCoastHaptics.current
    val context = LocalContext.current
    val view = LocalView.current
    val borderBrush = Brush.verticalGradient(listOf(palette.glassHighlight, palette.glassBorder.copy(alpha = 0.45f)))
    val haze = LocalCoastHaze.current
    val dockGlass = if (blurBehind && haze != null) Modifier.hazeEffect(
        state = haze,
        style = HazeStyle(
            backgroundColor = palette.page,
            tint = HazeTint(palette.glassFill.copy(alpha = if (palette.isDark) .64f else .60f)),
            blurRadius = 18.dp, noiseFactor = .015f
        )
    ) else Modifier.background(Brush.verticalGradient(
        listOf(palette.sheetElevated.copy(.86f), palette.glassFill.copy(.69f))
    ))
    val activeIdx = items.indexOfFirst { it.active }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = DockVerticalPadding),
        contentAlignment = Alignment.Center
    ) {
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .height(DockBarHeight)
                .shadow(
                    elevation = if (palette.isDark) 12.dp else 10.dp,
                    shape = CoastShapes.Sheet,
                    ambientColor = palette.accent.copy(alpha = 0.16f),
                    spotColor = palette.accent.copy(alpha = 0.14f)
                )
                .clip(CoastShapes.Sheet)
                .then(dockGlass)
                .border(1.dp, borderBrush, CoastShapes.Sheet)
                .padding(horizontal = 8.dp, vertical = 6.dp)
        ) {
            val slotCount = items.size.coerceAtLeast(1)
            val slotW = maxWidth / slotCount
            if (activeIdx >= 0 && !items[activeIdx].isPrimaryAdd) {
                val pillX by animateDpAsState(
                    targetValue = slotW * activeIdx,
                    animationSpec = CoastMotion.spatialBouncy(motion),
                    label = "dock-spring-pill"
                )
                Box(
                    modifier = Modifier
                        .offset { IntOffset(pillX.roundToPx(), 0) }
                        .width(slotW)
                        .fillMaxHeight()
                        .padding(horizontal = 2.dp)
                        .clip(CoastShapes.Control)
                        .background(palette.accentSoft)
                )
            }

            Row(
                modifier = Modifier.fillMaxSize(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                items.forEach { item ->
                    if (item.isPrimaryAdd) {
                        Box(
                            modifier = Modifier.weight(1f).fillMaxHeight(),
                            contentAlignment = Alignment.Center
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(48.dp)
                                    .shadow(10.dp, CircleShape, ambientColor = palette.accent.copy(alpha = 0.45f), spotColor = palette.accent.copy(alpha = 0.45f))
                                    .clip(CircleShape)
                                    .background(Brush.linearGradient(listOf(palette.accentEnd, palette.accent)))
                                    .border(1.dp, Color.White.copy(alpha = 0.55f), CircleShape)
                                    .semantics { contentDescription = item.label }
                                    .combinedClickable(
                                        onClickLabel = item.label,
                                        onClick = {
                                            if (haptics) {
                                                view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                                                CoastSoundEngine.playGlassTap(context, true)
                                            }
                                            onAction(item.action)
                                        },
                                        onLongClick = {
                                            if (haptics) {
                                                view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                                                CoastSoundEngine.playDroplet(context, true)
                                            }
                                            onLongPressAdd?.invoke()
                                        }
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                CoastIcon(CoastIconKind.ADD, Color.White, size = 22.dp)
                            }
                        }
                    } else {
                        val tint by animateColorAsState(
                            targetValue = if (item.active) palette.accent else palette.caption,
                            animationSpec = CoastMotion.effectsFast(motion),
                            label = "dock-tint-${item.id}"
                        )
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .clip(CoastShapes.Control)
                                .semantics {
                                    selected = item.active
                                    contentDescription = item.label
                                }
                                .coastTactileClickable(pressedScale = 0.94f, role = Role.Tab, onClickLabel = item.label) {
                                    CoastSoundEngine.playGlassTap(context, haptics)
                                    onAction(item.action)
                                },
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center
                        ) {
                            CoastIcon(item.icon, tintProvider = { tint }, size = 21.dp, filled = item.active)
                            Spacer(Modifier.height(2.dp))
                            BasicText(
                                text = item.label,
                                style = CoastType.caption(Color.Unspecified, size = 11, weight = if (item.active) FontWeight.Bold else FontWeight.Medium),
                                color = { tint },
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }
    }
}

// A page switch should not decode the same multi-megapixel transparent layers again.
private val coastBitmapCache = object : android.util.LruCache<Int, ImageBitmap>(24 * 1024 * 1024) {
    override fun sizeOf(key: Int, value: ImageBitmap) = value.width * value.height * 4
}

@Composable
internal fun rememberCoastBitmap(id: Int): State<ImageBitmap?> {
    val resources = LocalContext.current.resources
    if (LocalInspectionMode.current) {
        return remember(resources, id) { mutableStateOf(ImageBitmap.imageResource(resources, id)) }
    }
    val cached = remember(id) { coastBitmapCache.get(id) }
    return produceState<ImageBitmap?>(cached, resources, id) {
        value = cached ?: withContext(Dispatchers.IO) {
            coastBitmapCache.get(id) ?: ImageBitmap.imageResource(resources, id).also {
                it.prepareToDraw()
                coastBitmapCache.put(id, it)
            }
        }
    }
}

@Composable
fun CoastEmptyBoatCard(
    onAddTask: () -> Unit,
    filtering: Boolean,
    modifier: Modifier = Modifier
) {
    val palette = LocalCoastPalette.current
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 18.dp, horizontal = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        CoastIllustration(CoastSpot.BOAT, Modifier.size(136.dp), float = true)
        Spacer(Modifier.height(10.dp))
        BasicText(if (filtering) "当前分类没有待办" else "这一天还没有待办", style = CoastType.body(palette.ink, 15, FontWeight.SemiBold))
        Spacer(Modifier.height(4.dp))
        BasicText(if (filtering) "切换筛选条件，查看其他分类" else "点下方按钮记下第一件想完成的事", style = CoastType.caption(palette.caption, 12))
        Spacer(Modifier.height(14.dp))
        Row(
            modifier = Modifier
                .clip(CoastShapes.Pill)
                .background(palette.accentSoft)
                .coastTactileClickable(confirmHaptic = true, onClickLabel = "添加待办", onClick = onAddTask)
                .padding(horizontal = 18.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            CoastIcon(CoastIconKind.ADD, palette.accent, size = 16.dp)
            Spacer(Modifier.width(6.dp))
            BasicText("添加待办", style = CoastType.body(palette.accent, 14, FontWeight.Bold))
        }
    }
}

/**
 * Live ticking tabular focus clock for active focus sessions.
 */
@Composable
fun CoastLiveClock(
    durationMs: Long,
    endsAt: Long,
    remaining: Long,
    paused: Boolean,
    color: Color,
    modifier: Modifier = Modifier,
    size: Int = 28
) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(endsAt, paused) {
        while (!paused) {
            now = System.currentTimeMillis()
            if (endsAt - now <= 0L) break
            delay(250)
        }
    }
    val leftMs = if (paused) remaining else (endsAt - now).coerceAtLeast(0L)
    val sec = (leftMs + 999L) / 1000L
    val formatted = String.format(Locale.ROOT, "%02d:%02d", sec / 60L, sec % 60L)
    CoastOdometerText(
        text = formatted,
        style = CoastType.display(color, size),
        modifier = modifier
    )
}

/**
 * Interactive precision rotary focus dial (270-degree arc with 54 ticks & minute haptic detents).
 */
@Composable
fun CoastRotaryDial(
    initialMinutes: Int,
    durationMs: Long,
    endsAt: Long,
    remaining: Long,
    paused: Boolean,
    interactive: Boolean,
    onPickMinutes: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val palette = LocalCoastPalette.current
    val haptics = LocalCoastHaptics.current
    val view = LocalView.current
    var minutes by remember(initialMinutes) { mutableIntStateOf(initialMinutes.coerceIn(1, 60)) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }

    LaunchedEffect(endsAt, paused, durationMs) {
        while (durationMs > 0L && !paused) {
            now = System.currentTimeMillis()
            if (endsAt - now <= 0L) break
            delay(250)
        }
    }

    val activeRemaining = if (durationMs > 0L) {
        (if (paused) remaining else (endsAt - now)).coerceAtLeast(0L)
    } else {
        minutes * 60_000L
    }
    val portion = if (durationMs > 0L) {
        (activeRemaining.toFloat() / durationMs.coerceAtLeast(1L).toFloat()).coerceIn(0f, 1f)
    } else {
        (minutes / 60f).coerceIn(0f, 1f)
    }
    val sec = (activeRemaining + 999L) / 1000L
    val timeText = String.format(Locale.ROOT, "%02d:%02d", sec / 60L, sec % 60L)

    Box(
        modifier = modifier
            .size(216.dp)
            .pointerInput(interactive) {
                if (!interactive) return@pointerInput
                detectDragGestures(
                    onDragEnd = { onPickMinutes(minutes) }
                ) { change, _ ->
                    val cx = this.size.width / 2f
                    val cy = this.size.height / 2f
                    val dx = change.position.x - cx
                    val dy = change.position.y - cy
                    var angle = (Math.toDegrees(atan2(dy.toDouble(), dx.toDouble())) + 225.0) % 360.0
                    if (angle < 0) angle += 360.0
                    if (angle > 270.0) angle = if (angle < 315.0) 270.0 else 0.0
                    val next = ((angle / 270.0) * 60.0).roundToInt().coerceIn(1, 60)
                    if (next != minutes) {
                        minutes = next
                        if (haptics) {
                            val code = if (Build.VERSION.SDK_INT >= 34) {
                                HapticFeedbackConstants.SEGMENT_FREQUENT_TICK
                            } else {
                                HapticFeedbackConstants.CLOCK_TICK
                            }
                            view.performHapticFeedback(code)
                        }
                    }
                    change.consume()
                }
            },
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val r = min(this.size.width, this.size.height) * 0.40f
            drawCircle(palette.sheetElevated, r * 1.04f)
            for (i in 0..54) {
                val deg = 135.0 + i * 5.0
                val rad = Math.toRadians(deg)
                val c = cos(rad).toFloat()
                val s = sin(rad).toFloat()
                val outer = r + 10.dp.toPx()
                val inner = r + (if (i % 3 == 0) 2.dp.toPx() else 6.dp.toPx())
                drawLine(
                    color = if (i % 3 == 0) palette.accent.copy(alpha = 0.55f) else palette.divider,
                    start = Offset(center.x + c * inner, center.y + s * inner),
                    end = Offset(center.x + c * outer, center.y + s * outer),
                    strokeWidth = 1.4.dp.toPx(),
                    cap = StrokeCap.Round
                )
            }
            val topLeft = Offset(center.x - r, center.y - r)
            val arcSize = Size(r * 2f, r * 2f)
            drawArc(
                color = palette.soft,
                startAngle = 135f,
                sweepAngle = 270f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = 7.dp.toPx(), cap = StrokeCap.Round)
            )
            if (portion > 0f) {
                drawArc(
                    brush = Brush.sweepGradient(listOf(palette.accentEnd, palette.accent, palette.accentEnd)),
                    startAngle = 135f,
                    sweepAngle = 270f * portion,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = 7.dp.toPx(), cap = StrokeCap.Round)
                )
            }
            if (interactive) {
                val endRad = Math.toRadians(135.0 + 270.0 * portion)
                val knob = Offset(center.x + cos(endRad).toFloat() * r, center.y + sin(endRad).toFloat() * r)
                drawCircle(Color.White, 8.dp.toPx(), knob)
                drawCircle(palette.accent, 5.dp.toPx(), knob)
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            BasicText(
                text = if (durationMs > 0L) (if (paused) "已暂停" else if (activeRemaining == 0L) "本轮结束" else "专注中") else "准备专注",
                style = CoastType.caption(palette.accent, 12, FontWeight.Bold)
            )
            Spacer(Modifier.height(2.dp))
            BasicText(timeText, style = CoastType.display(palette.ink, 38))
            Spacer(Modifier.height(2.dp))
            BasicText(
                text = if (interactive) "拖动圆环调时" else "本轮剩余",
                style = CoastType.caption(palette.caption, 11)
            )
        }
    }
}
