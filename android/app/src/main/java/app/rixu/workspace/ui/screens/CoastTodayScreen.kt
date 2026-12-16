package app.rixu.workspace.ui.screens

import android.os.Build
import android.view.HapticFeedbackConstants
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.Velocity
import app.rixu.workspace.ui.components.CoastPullToCreateBanner
import app.rixu.workspace.ui.effects.CoastSoundEngine
import app.rixu.workspace.ui.effects.CoastLivingArtwork
import app.rixu.workspace.ui.effects.rememberLivingCoastArtwork
import app.rixu.workspace.ui.components.rememberCoastBitmap
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.rixu.workspace.R
import app.rixu.workspace.ui.components.CoastEmptyBoatCard
import app.rixu.workspace.ui.components.CoastStartButton
import app.rixu.workspace.ui.components.CoastGlassPill
import app.rixu.workspace.ui.components.CoastLiquidWaterOrb
import app.rixu.workspace.ui.components.CoastOdometerText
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
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

private fun JSONObject.jsonRows(key: String): List<JSONObject> {
    val array = optJSONArray(key) ?: JSONArray()
    return List(array.length()) { array.optJSONObject(it) }.filterNotNull()
}

@Composable
internal fun rememberCoastArtwork(): State<ImageBitmap?> {
    return rememberLivingCoastArtwork()
}

@Composable
fun CoastTodayScreen(
    ui: JSONObject,
    gyroTiltState: State<Offset>,
    onAction: (String) -> Unit,
    onCycleAtmosphere: () -> Unit,
    renderExtraNode: @Composable (JSONObject) -> Unit,
    bottomInsetDp: Int = 24,
    artwork: State<ImageBitmap?> = rememberCoastArtwork()
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val haptics = LocalCoastHaptics.current
    val context = LocalContext.current
    val view = LocalView.current
    val density = LocalDensity.current
    val tasks = remember(ui) { ui.jsonRows("tasks") }
    val extras = remember(ui) { ui.jsonRows("extras") }
    val listState = rememberLazyListState()

    // Pull-to-Create elastic gesture when overscrolling down at top of agenda
    var pullPx by remember { mutableFloatStateOf(0f) }
    var pullArmed by remember { mutableStateOf(false) }
    val pullThresholdPx = with(density) { 82.dp.toPx() }
    val pullConnection = remember(ui, haptics) {
        object : NestedScrollConnection {
            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                if (source == NestedScrollSource.UserInput && available.y > 0f && listState.firstVisibleItemIndex == 0 && listState.firstVisibleItemScrollOffset == 0) {
                    val next = (pullPx + available.y * 0.55f).coerceIn(0f, pullThresholdPx * 1.6f)
                    val nowArmed = next >= pullThresholdPx
                    if (nowArmed && !pullArmed) {
                        if (haptics) {
                            view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                            CoastSoundEngine.playTick(context, true)
                        }
                    }
                    pullArmed = nowArmed
                    pullPx = next
                    return Offset(0f, available.y)
                }
                if (available.y < 0f && pullPx > 0f) {
                    pullPx = (pullPx + available.y).coerceAtLeast(0f)
                    pullArmed = pullPx >= pullThresholdPx
                }
                return Offset.Zero
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (pullPx >= pullThresholdPx) {
                    CoastSoundEngine.playDroplet(context, haptics)
                    onAction(ui.optString("addAction"))
                }
                pullPx = 0f
                pullArmed = false
                return Velocity.Zero
            }
        }
    }

    val showCompactHeader by remember {
        derivedStateOf {
            listState.firstVisibleItemIndex > 0 || listState.firstVisibleItemScrollOffset > 260
        }
    }
    val compactAlpha = animateFloatAsState(
        targetValue = if (showCompactHeader) 1f else 0f,
        animationSpec = CoastMotion.effectsFast(motion),
        label = "compact-header-alpha"
    )
    val compactVisible by remember(compactAlpha) {
        derivedStateOf { compactAlpha.value > 0.02f }
    }

    Box(Modifier.fillMaxSize().background(palette.page).nestedScroll(pullConnection)) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = bottomInsetDp.dp)
        ) {
            if (pullPx > 4f) {
                item(key = "pull-to-create") {
                    CoastPullToCreateBanner(pullPx = pullPx, thresholdPx = pullThresholdPx)
                }
            }
            item(key = "coast-hero") {
                CoastHeroSection(
                    ui = ui,
                    artwork = artwork,
                    parallaxProvider = {
                        if (listState.firstVisibleItemIndex == 0) listState.firstVisibleItemScrollOffset * 0.40f else 180f
                    },
                    gyroTiltState = gyroTiltState,
                    onAction = onAction,
                    onCycleAtmosphere = onCycleAtmosphere
                )
            }

            ui.optJSONObject("activeFocus")?.let { focus ->
                item(key = "coast-current-focus") {
                    Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
                        renderExtraNode(focus)
                    }
                }
            }

            // Unified Squircle Agenda Sheet
            item(key = "coast-agenda-card") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                        .shadow(
                            elevation = if (palette.isDark) 10.dp else 8.dp,
                            shape = CoastShapes.Sheet,
                            ambientColor = palette.accent.copy(alpha = 0.08f),
                            spotColor = palette.accent.copy(alpha = 0.08f)
                        )
                        .clip(CoastShapes.Sheet)
                        .background(palette.sheet)
                        .border(1.dp, palette.divider, CoastShapes.Sheet)
                        .padding(top = 14.dp, bottom = 6.dp)
                ) {
                    // Sheet Header
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        BasicText(
                            text = ui.optString("title", "今日清单"),
                            style = CoastType.title(palette.ink, 20),
                            modifier = Modifier.weight(1f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        val filtering = ui.optBoolean("filtering")
                        Row(
                            modifier = Modifier
                                .clip(CoastShapes.Pill)
                                .background(if (filtering) palette.accentSoft else Color.Transparent)
                                .coastTactileClickable(onClickLabel = "筛选") { onAction(ui.optString("filterAction")) }
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            CoastIcon(CoastIconKind.FILTER, if (filtering) palette.accent else palette.caption, size = 15.dp)
                            Spacer(Modifier.width(4.dp))
                            BasicText(
                                text = if (filtering) "已筛选" else "筛选",
                                style = CoastType.caption(if (filtering) palette.accent else palette.caption, 12, FontWeight.SemiBold)
                            )
                        }
                        Spacer(Modifier.width(4.dp))
                        Row(
                            modifier = Modifier
                                .clip(CoastShapes.Pill)
                                .background(palette.accentSoft)
                                .coastTactileClickable(onClickLabel = "重新安排") { onAction(ui.optString("planAction")) }
                                .padding(horizontal = 11.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            CoastIcon(CoastIconKind.SPARKLE, palette.accent, size = 14.dp, filled = true)
                            Spacer(Modifier.width(4.dp))
                            BasicText("重排", style = CoastType.caption(palette.accent, 12, FontWeight.Bold))
                        }
                    }

                    // Smooth completion bar
                    val ratio = ui.optDouble("ratio", 0.0).toFloat().coerceIn(0f, 1f)
                    val animRatio by animateFloatAsState(ratio, CoastMotion.spatialGentle(motion), label = "sheet-ratio")
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 10.dp)
                            .height(4.dp)
                            .clip(CircleShape)
                            .background(palette.soft)
                    ) {
                        Box(
                            Modifier
                                .fillMaxHeight()
                                .fillMaxWidth(animRatio)
                                .clip(CircleShape)
                                .background(Brush.horizontalGradient(listOf(palette.accent, palette.accentEnd)))
                        )
                    }

                    if (tasks.isEmpty()) {
                        CoastEmptyBoatCard(
                            filtering = ui.optBoolean("filtering"),
                            onAddTask = { onAction(ui.optString("addAction")) }
                        )
                    } else {
                        tasks.forEachIndexed { index, task ->
                            CoastTaskTimelineRow(
                                task = task,
                                first = index == 0,
                                last = index == tasks.lastIndex,
                                onAction = onAction
                            )
                            FocusContinuity(task, onAction)
                        }
                    }

                    // Sheet Footer
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp)
                            .height(1.dp)
                            .background(palette.divider)
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            modifier = Modifier
                                .heightIn(min = 44.dp)
                                .clip(CoastShapes.Control)
                                .coastTactileClickable(onClickLabel = "随心记") { onAction(ui.optString("noteAction")) }
                                .padding(horizontal = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            CoastIcon(CoastIconKind.NOTE, palette.accent, size = 16.dp)
                            Spacer(Modifier.width(6.dp))
                            BasicText("随心记", style = CoastType.body(palette.accent, 13, FontWeight.SemiBold))
                        }
                        Row(
                            modifier = Modifier
                                .heightIn(min = 44.dp)
                                .clip(CoastShapes.Control)
                                .coastTactileClickable(onClickLabel = "全部清单") { onAction(ui.optString("allAction")) }
                                .padding(horizontal = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            BasicText("全部清单", style = CoastType.body(palette.accent, 13, FontWeight.SemiBold))
                            Spacer(Modifier.width(4.dp))
                            CoastIcon(CoastIconKind.CHEVRON_RIGHT, palette.accent, size = 15.dp)
                        }
                    }
                }
            }

            if (extras.isNotEmpty()) {
                item(key = "extras-spacer") { Spacer(Modifier.height(12.dp)) }
                itemsIndexed(extras, key = { i, _ -> "coast-extra-$i" }) { _, node ->
                    Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)) {
                        renderExtraNode(node)
                    }
                }
            }
        }

        // Keep the animated water orb out of the composition while the header is hidden.
        if (compactVisible) {
            val borderBrush = Brush.verticalGradient(listOf(palette.glassHighlight, palette.divider))
            Row(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .graphicsLayer { alpha = compactAlpha.value }
                    .background(palette.sheet)
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top))
                    .border(0.5.dp, borderBrush, androidx.compose.ui.graphics.RectangleShape)
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CoastLiquidWaterOrb(ui.optDouble("ratio", 0.0).toFloat(), size = 22.dp)
                    Spacer(Modifier.width(10.dp))
                    BasicText(ui.optString("headline"), style = CoastType.title(palette.ink, 17))
                }
                BasicText(
                    text = ui.optString("caption"),
                    style = CoastType.caption(palette.caption, 12),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun CoastHeroSection(
    ui: JSONObject,
    artwork: State<ImageBitmap?>,
    parallaxProvider: () -> Float,
    gyroTiltState: State<Offset>,
    onAction: (String) -> Unit,
    onCycleAtmosphere: () -> Unit
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val haptics = LocalCoastHaptics.current
    val context = LocalContext.current
    val moodLabel = when (palette.atmosphere) {
        CoastAtmosphere.DAY -> "晴海昼"
        CoastAtmosphere.SUNSET -> "橘海暮"
        CoastAtmosphere.NIGHT -> "星海夜"
    }
    val moodIcon = when (palette.atmosphere) {
        CoastAtmosphere.DAY -> CoastIconKind.SUN
        CoastAtmosphere.SUNSET -> CoastIconKind.SUNSET
        CoastAtmosphere.NIGHT -> CoastIconKind.MOON
    }

    Box(Modifier.fillMaxWidth().clipToBounds()) {
        Crossfade(
            targetState = artwork.value,
            animationSpec = CoastMotion.effectsMedium(motion),
            modifier = Modifier.matchParentSize(),
            label = "coast-hero-artwork"
        ) { bitmap ->
            if (bitmap == null) return@Crossfade
            CoastLivingArtwork(
                bitmap = bitmap,
                modifier = Modifier
                    .fillMaxSize()
                    .graphicsLayer {
                        val tilt = gyroTiltState.value
                        scaleX = 1.07f
                        scaleY = 1.07f
                        translationX = -tilt.x * 16.dp.toPx()
                        translationY = parallaxProvider() - tilt.y * 10.dp.toPx()
                    }
            )
        }

        // Soft atmospheric gradient scrim blending seamlessly into page background
        Box(
            Modifier
                .matchParentSize()
                .background(
                    Brush.verticalGradient(
                        0.0f to palette.page.copy(alpha = if (palette.isDark) 0.25f else 0.10f),
                        0.52f to palette.page.copy(alpha = if (palette.isDark) 0.22f else 0.08f),
                        0.82f to palette.page.copy(alpha = 0.90f),
                        1.0f to palette.page
                    )
                )
        )

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top))
                .padding(top = 10.dp, bottom = 14.dp)
        ) {
            // Top Action Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BasicText(
                    text = "日序",
                    style = CoastType.display(palette.heroInk, 26),
                    modifier = Modifier.weight(1f)
                )
                CoastGlassPill(
                    description = "切换晴海时段氛围，当前$moodLabel",
                    onClick = {
                        CoastSoundEngine.playGlassTap(context, haptics)
                        onCycleAtmosphere()
                    }
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CoastIcon(moodIcon, palette.accent, size = 15.dp, filled = palette.isDark)
                        Spacer(Modifier.width(5.dp))
                        BasicText(moodLabel, style = CoastType.caption(palette.heroInk, 13, FontWeight.SemiBold))
                    }
                }
                Spacer(Modifier.width(8.dp))
                CoastGlassPill(
                    description = "随心记",
                    onClick = { onAction(ui.optString("noteAction")) }
                ) {
                    CoastIcon(CoastIconKind.NOTE, palette.heroInk, size = 17.dp)
                }
            }

            Spacer(Modifier.height(26.dp))

            // Date & Liquid Progress Header (tap to open Calendar)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(CoastShapes.Control)
                    .coastTactileClickable(pressedScale = 0.98f, onClickLabel = "打开月历") {
                        onAction(ui.optString("calendarAction"))
                    }
                    .padding(vertical = 4.dp)
            ) {
                BasicText(ui.optString("weekday"), style = CoastType.caption(palette.heroInk.copy(alpha = 0.85f), 14, FontWeight.SemiBold))
                Spacer(Modifier.height(2.dp))
                AnimatedContent(
                    targetState = ui.optString("headline"),
                    transitionSpec = { fadeIn(CoastMotion.effectsFast(motion)) togetherWith fadeOut(CoastMotion.effectsFast(motion)) },
                    label = "hero-date"
                ) { headline ->
                    BasicText(headline, style = CoastType.display(palette.heroInk, 38))
                }
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier
                        .clip(CoastShapes.Pill)
                        .background(palette.glassFill.copy(alpha = if (palette.isDark) 0.65f else 0.78f))
                        .border(0.8.dp, palette.glassBorder.copy(alpha = 0.7f), CoastShapes.Pill)
                        .padding(start = 6.dp, end = 12.dp, top = 4.dp, bottom = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CoastLiquidWaterOrb(ui.optDouble("ratio", 0.0).toFloat(), size = 22.dp)
                    Spacer(Modifier.width(8.dp))
                    CoastOdometerText(
                        text = ui.optString("caption"),
                        style = CoastType.caption(palette.heroInk, 13, FontWeight.SemiBold)
                    )
                }
            }

            Spacer(Modifier.height(18.dp))

            // Interactive Spring Week Strip
            CoastWeekStrip(ui = ui, onAction = onAction)

            val todayAction = ui.optString("todayAction")
            if (todayAction.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier
                        .clip(CoastShapes.Pill)
                        .background(palette.accentSoft)
                        .coastTactileClickable(onClickLabel = "回到今天") { onAction(todayAction) }
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CoastIcon(CoastIconKind.CALENDAR, palette.accent, size = 14.dp)
                    Spacer(Modifier.width(5.dp))
                    BasicText("回到今天", style = CoastType.caption(palette.accent, 12, FontWeight.Bold))
                }
            }
        }
    }
}

@Composable
private fun CoastWeekStrip(
    ui: JSONObject,
    onAction: (String) -> Unit
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val days = remember(ui) { ui.jsonRows("days") }
    if (days.size != 7) return
    val chosen = days.indexOfFirst { it.optBoolean("selected") }.coerceAtLeast(0)
    val borderBrush = Brush.verticalGradient(listOf(palette.glassHighlight, palette.glassBorder.copy(alpha = 0.35f)))

    var dragAccum by remember { mutableFloatStateOf(0f) }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(
                elevation = if (palette.isDark) 10.dp else 8.dp,
                shape = CoastShapes.Card,
                ambientColor = palette.accent.copy(alpha = 0.14f),
                spotColor = palette.accent.copy(alpha = 0.12f)
            )
            .clip(CoastShapes.Card)
            .background(palette.glassFill)
            .border(1.dp, borderBrush, CoastShapes.Card)
            .pointerInput(ui) {
                detectHorizontalDragGestures(
                    onDragStart = { dragAccum = 0f },
                    onDragEnd = {
                        if (dragAccum > 90f) onAction(ui.optString("previousWeekAction"))
                        else if (dragAccum < -90f) onAction(ui.optString("nextWeekAction"))
                        dragAccum = 0f
                    }
                ) { _, dragAmount -> dragAccum += dragAmount }
            }
            .padding(horizontal = 4.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(width = 28.dp, height = 56.dp)
                .clip(CircleShape)
                .coastTactileClickable(onClickLabel = "上一周") { onAction(ui.optString("previousWeekAction")) },
            contentAlignment = Alignment.Center
        ) {
            CoastIcon(CoastIconKind.CHEVRON_LEFT, palette.ink.copy(alpha = 0.72f), size = 16.dp)
        }

        BoxWithConstraints(Modifier.weight(1f).height(58.dp)) {
            val cellWidth = maxWidth / 7
            val pillOffset by animateDpAsState(
                targetValue = cellWidth * chosen,
                animationSpec = CoastMotion.spatialBouncy(motion),
                label = "week-spring-pill"
            )
            Box(
                modifier = Modifier
                    .offset { IntOffset(pillOffset.roundToPx(), 0) }
                    .width(cellWidth)
                    .fillMaxHeight()
                    .padding(horizontal = 2.dp)
                    .shadow(6.dp, CoastShapes.Control, ambientColor = palette.accent.copy(alpha = 0.35f), spotColor = palette.accent.copy(alpha = 0.35f))
                    .clip(CoastShapes.Control)
                    .background(Brush.verticalGradient(listOf(palette.accentEnd, palette.accent)))
            )

            Row(Modifier.fillMaxSize()) {
                days.forEachIndexed { idx, day ->
                    val active = idx == chosen
                    val hasTask = day.optBoolean("hasTask")
                    val ink by animateColorAsState(
                        targetValue = if (active) Color.White else palette.ink,
                        animationSpec = CoastMotion.effectsFast(motion),
                        label = "day-ink-$idx"
                    )
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clip(CoastShapes.Control)
                            .semantics {
                                selected = active
                                contentDescription = day.optString("value") + if (hasTask) "，有待办" else ""
                            }
                            .coastTactileClickable(pressedScale = 0.92f) { onAction(day.optString("action")) },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        BasicText(
                            day.optString("label"),
                            style = CoastType.caption(Color.Unspecified, 11),
                            color = { ink.copy(alpha = if (active) 0.9f else 0.72f) }
                        )
                        Spacer(Modifier.height(1.dp))
                        BasicText(day.optInt("number").toString(), style = CoastType.title(Color.Unspecified, 16), color = { ink })
                        Spacer(Modifier.height(3.dp))
                        Box(
                            Modifier
                                .size(4.dp)
                                .clip(CircleShape)
                                .background(
                                    when {
                                        active && hasTask -> Color.White
                                        hasTask -> palette.accent
                                        else -> Color.Transparent
                                    }
                                )
                        )
                    }
                }
            }
        }

        Box(
            modifier = Modifier
                .size(width = 28.dp, height = 56.dp)
                .clip(CircleShape)
                .coastTactileClickable(onClickLabel = "下一周") { onAction(ui.optString("nextWeekAction")) },
            contentAlignment = Alignment.Center
        ) {
            CoastIcon(CoastIconKind.CHEVRON_RIGHT, palette.ink.copy(alpha = 0.72f), size = 16.dp)
        }
    }
}

@Composable
private fun CoastTaskTimelineRow(
    task: JSONObject,
    first: Boolean,
    last: Boolean,
    onAction: (String) -> Unit
) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val haptics = LocalCoastHaptics.current
    val context = LocalContext.current
    val view = LocalView.current
    val density = LocalDensity.current

    val done = task.optBoolean("done")
    val strong = task.optBoolean("strong")
    val title = task.optString("title")

    val titleInk by animateColorAsState(
        targetValue = when {
            done -> palette.caption.copy(alpha = 0.65f)
            strong -> palette.accent
            else -> palette.ink
        },
        animationSpec = CoastMotion.effectsFast(motion),
        label = "task-title-ink"
    )
    val checkProgress by animateFloatAsState(
        targetValue = if (done) 1f else 0f,
        animationSpec = CoastMotion.spatialBouncy(motion),
        label = "task-check-mark"
    )

    // Bidirectional swipe: Right -> complete/undo, Left -> quick reschedule/edit
    var swipeOffsetPx by remember(task.optString("id")) { mutableFloatStateOf(0f) }
    val thresholdPx = with(density) { 74.dp.toPx() }
    val animatedSwipePx by animateFloatAsState(
        targetValue = swipeOffsetPx,
        animationSpec = CoastMotion.spatialSnappy(motion),
        label = "swipe-offset"
    )

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .pointerInput(task.optString("id"), done) {
                detectHorizontalDragGestures(
                    onDragEnd = {
                        if (swipeOffsetPx >= thresholdPx) {
                            if (haptics) {
                                val code = if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.CLOCK_TICK
                                view.performHapticFeedback(code)
                                CoastSoundEngine.playDroplet(context, true)
                            }
                            onAction(task.optString("checkAction"))
                        } else if (swipeOffsetPx <= -thresholdPx) {
                            if (haptics) {
                                view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                                CoastSoundEngine.playGlassTap(context, true)
                            }
                            onAction(task.optString("editAction"))
                        }
                        swipeOffsetPx = 0f
                    },
                    onDragCancel = { swipeOffsetPx = 0f }
                ) { _, dragAmount ->
                    swipeOffsetPx = (swipeOffsetPx + dragAmount).coerceIn(-thresholdPx * 1.35f, thresholdPx * 1.35f)
                }
            }
    ) {
        if (animatedSwipePx > 4f) {
            Row(
                modifier = Modifier
                    .matchParentSize()
                    .background(palette.success.copy(alpha = ((animatedSwipePx / thresholdPx) * 0.16f).coerceIn(0f, 0.22f)))
                    .padding(start = 20.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                CoastIcon(CoastIconKind.CHECK, palette.success, size = 18.dp)
                Spacer(Modifier.width(6.dp))
                BasicText(
                    text = if (done) "撤销完成" else "松手完成",
                    style = CoastType.caption(palette.success, 12, FontWeight.Bold)
                )
            }
        } else if (animatedSwipePx < -4f) {
            Row(
                modifier = Modifier
                    .matchParentSize()
                    .background(palette.warning.copy(alpha = ((-animatedSwipePx / thresholdPx) * 0.16f).coerceIn(0f, 0.22f)))
                    .padding(end = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.End
            ) {
                BasicText(
                    text = "调整时间 / 编辑",
                    style = CoastType.caption(palette.warning, 12, FontWeight.Bold)
                )
                Spacer(Modifier.width(6.dp))
                CoastIcon(CoastIconKind.CLOCK, palette.warning, size = 18.dp)
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .offset { IntOffset(animatedSwipePx.roundToInt(), 0) }
                .background(palette.sheet)
                .padding(start = 16.dp, end = 10.dp)
                .heightIn(min = 66.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            BasicText(
                text = task.optString("time"),
                style = CoastType.caption(palette.caption, 12, FontWeight.Medium),
                modifier = Modifier.width(48.dp),
                maxLines = 1
            )

            // Timeline spine + interactive spring checkbox
            Box(
                modifier = Modifier
                    .width(42.dp)
                    .height(66.dp)
                    .semantics {
                        selected = done
                        contentDescription = (if (done) "撤销完成 " else "完成 ") + title
                    }
                    .coastTactileClickable(pressedScale = 0.86f, confirmHaptic = !done, role = Role.Checkbox) {
                        if (!done) CoastSoundEngine.playDroplet(context, haptics) else CoastSoundEngine.playTick(context, haptics)
                        onAction(task.optString("checkAction"))
                    },
                contentAlignment = Alignment.Center
            ) {
                Canvas(Modifier.fillMaxSize()) {
                    val dotR = 9.5.dp.toPx()
                    if (!first) drawLine(palette.divider, Offset(center.x, 0f), Offset(center.x, center.y - dotR), 1.2.dp.toPx())
                    if (!last) drawLine(palette.divider, Offset(center.x, center.y + dotR), Offset(center.x, size.height), 1.2.dp.toPx())
                    if (strong && !done) drawCircle(palette.accentSoft, 14.5.dp.toPx())

                    val fillAlpha = checkProgress.coerceIn(0f, 1f)
                    if (fillAlpha > 0.01f) {
                        drawCircle(palette.accent.copy(alpha = fillAlpha), dotR * (0.85f + 0.15f * checkProgress))
                    }
                    if (fillAlpha < 0.99f) {
                        drawCircle(
                            color = (if (strong) palette.accent else palette.caption).copy(alpha = 1f - fillAlpha),
                            radius = dotR,
                            style = Stroke(width = 1.6.dp.toPx())
                        )
                    }
                    if (fillAlpha > 0.08f) {
                        val a = center + Offset(-4.dp.toPx(), 0.2.dp.toPx())
                        val b = center + Offset(-1.dp.toPx(), 3.2.dp.toPx())
                        val c = center + Offset(5.dp.toPx(), -3.2.dp.toPx())
                        drawLine(Color.White.copy(alpha = fillAlpha), a, b, 1.9.dp.toPx(), StrokeCap.Round)
                        drawLine(Color.White.copy(alpha = fillAlpha), b, c, 1.9.dp.toPx(), StrokeCap.Round)
                    }
                }
            }

            // Task Content
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(CoastShapes.Control)
                    .coastTactileClickable(pressedScale = 0.98f, onClickLabel = "编辑任务") {
                        onAction(task.optString("editAction"))
                    }
                    .padding(horizontal = 4.dp, vertical = 10.dp)
            ) {
                BasicText(
                    text = title,
                    style = CoastType.body(
                        color = Color.Unspecified,
                        size = 15,
                        weight = if (strong) FontWeight.SemiBold else FontWeight.Medium
                    ).copy(textDecoration = if (done) TextDecoration.LineThrough else TextDecoration.None),
                    color = { titleInk },
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(4.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    BasicText(
                        text = when {
                            task.optBoolean("fixed") -> "固定时段"
                            task.optInt("invested") <= 0 || done -> "${task.optInt("duration")} 分钟"
                            task.optInt("next") == 0 -> "已达估时"
                            else -> "接着做 ${task.optInt("next")} 分钟"
                        },
                        style = CoastType.caption(palette.caption, 11)
                    )
                    val category = task.optString("category")
                    if (category.isNotEmpty()) {
                        Spacer(Modifier.width(6.dp))
                        val badgeColor = when (category) {
                            "健康" -> palette.success
                            "生活" -> palette.warning
                            else -> palette.accent
                        }
                        Box(
                            modifier = Modifier
                                .clip(CoastShapes.Badge)
                                .background(badgeColor.copy(alpha = if (palette.isDark) 0.20f else 0.11f))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            BasicText(category, style = CoastType.caption(badgeColor, 10, FontWeight.SemiBold))
                        }
                    }
                }
            }

            // Focus Play Trigger
            val startAction = task.optString("startAction")
            if (startAction.isNotEmpty()) {
                CoastStartButton(if (task.optInt("next") > 0) "开始专注" else "追加时间") { onAction(startAction) }
            } else {
                Spacer(Modifier.width(12.dp))
            }
        }
    }
}

@Composable
private fun FocusContinuity(task: JSONObject, onAction: (String) -> Unit) {
    val history = task.optString("historyAction")
    val brief = task.optString("shortAction")
    if (history.isEmpty() && brief.isEmpty()) return
    val palette = LocalCoastPalette.current
    Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 18.dp, bottom = 5.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        if (history.isNotEmpty()) {
            val invested = task.optInt("invested")
            val estimate = task.optInt("estimate").coerceAtLeast(1)
            Column(Modifier.weight(1f).clip(CoastShapes.Control)
                .coastTactileClickable(onClickLabel = "查看专注记录") { onAction(history) }
                .heightIn(min = 48.dp).padding(horizontal = 8.dp), verticalArrangement = Arrangement.Center) {
                BasicText("已投入 $invested / 预计 $estimate 分钟",
                    style = CoastType.caption(palette.caption, 12, FontWeight.Medium))
                Spacer(Modifier.height(5.dp))
                Box(Modifier.fillMaxWidth().height(3.dp).clip(CircleShape).background(palette.soft)) {
                    Box(Modifier.fillMaxWidth((invested.toFloat() / estimate).coerceIn(0f, 1f))
                        .fillMaxHeight().background(Brush.horizontalGradient(listOf(palette.accent, palette.accentEnd))))
                }
            }
        } else {
            Spacer(Modifier.weight(1f))
        }
        if (brief.isNotEmpty()) {
            Box(Modifier.clip(CircleShape).coastTactileClickable { onAction(brief) }
                .heightIn(min = 48.dp), contentAlignment = Alignment.Center) {
                BasicText(if (history.isEmpty()) "先做 10 分钟" else "再做 10 分钟",
                    Modifier.clip(CircleShape).background(palette.accentSoft).padding(horizontal = 13.dp, vertical = 8.dp),
                    style = CoastType.body(palette.accent, 13, FontWeight.SemiBold))
            }
        }
    }
}
