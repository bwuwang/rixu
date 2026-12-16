package app.rixu.workspace

import android.app.Activity
import android.content.Context
import android.os.Build
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.draw.blur
import androidx.compose.ui.semantics.clearAndSetSemantics
import app.rixu.workspace.ui.screens.CoastAssistantScreen
import app.rixu.workspace.ui.screens.CoastChoiceSheet
import app.rixu.workspace.ui.screens.CoastHistorySheet
import android.graphics.Bitmap
import android.view.View
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.ime
import androidx.compose.ui.platform.LocalDensity
import androidx.core.view.WindowCompat
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import app.rixu.workspace.ui.components.CoastCircularRevealOverlay
import app.rixu.workspace.ui.components.CoastStartup
import app.rixu.workspace.ui.components.CoastDockHeight
import app.rixu.workspace.ui.components.CoastDockItem
import app.rixu.workspace.ui.components.CoastFloatingDock
import app.rixu.workspace.ui.components.CoastLiquidSpeedDial
import app.rixu.workspace.ui.effects.rememberCoastGyroTilt
import app.rixu.workspace.ui.icons.CoastIconKind
import app.rixu.workspace.ui.screens.CoastGenericScreen
import app.rixu.workspace.ui.screens.CoastNode
import app.rixu.workspace.ui.screens.CoastTodayScreen
import app.rixu.workspace.ui.screens.rememberCoastArtwork
import app.rixu.workspace.ui.theme.CoastAtmosphere
import app.rixu.workspace.ui.theme.CoastTheme
import app.rixu.workspace.ui.theme.LocalCoastPalette
import app.rixu.workspace.ui.theme.resolveDefaultAtmosphere
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.hazeSource
import app.rixu.workspace.ui.theme.LocalCoastHaze
import org.json.JSONArray
import org.json.JSONObject

/**
 * Unified Jetpack Compose host for Rixu Coast Pure Edition.
 * Renders both the bespoke Coast Today experience and every secondary workspace screen
 * with one coherent design system, floating glass dock, spring physics, and 3-mood artwork.
 */
class CoastHost(
    context: Context,
    @Suppress("UNUSED_PARAMETER") bitmap: Bitmap?,
    private val dispatch: (action: String, revision: Long, fields: JSONObject, picked: String?) -> Unit,
    private val onPick: (node: JSONObject, action: String, revision: Long, fields: JSONObject) -> Unit
) {
    private var snapshot by mutableStateOf<ScreenFrame?>(null)
    private var atmosphereOverride by mutableStateOf<CoastAtmosphere?>(null)
    private var lastScope: String = ""
    private val fieldValues = mutableStateMapOf<String, String>()
    private var searchQuery by mutableStateOf("")

    val view: View = ComposeView(context).apply {
        setContent {
            val frame = snapshot ?: return@setContent
            val preference = frame.screen.optString("theme", "time")
            val atmosphere = atmosphereOverride ?: when (preference) {
                "light" -> CoastAtmosphere.DAY
                "dark" -> CoastAtmosphere.NIGHT
                else -> resolveDefaultAtmosphere(frame.dark)
            }
            LaunchedEffect(atmosphere) {
                val window = (context as? Activity)?.window ?: return@LaunchedEffect
                WindowCompat.getInsetsController(window, this@apply).apply {
                    isAppearanceLightStatusBars = atmosphere != CoastAtmosphere.NIGHT
                    isAppearanceLightNavigationBars = atmosphere != CoastAtmosphere.NIGHT
                }
            }
            val hazeState = remember { HazeState() }
            CoastTheme(
                atmosphere = atmosphere,
                motionEnabled = frame.motion,
                hapticsEnabled = frame.haptic,
                hazeState = hazeState
            ) {
                CoastStartup(quote = frame.screen.optString("startupQuote"), motion = frame.motion) {
                CoastCircularRevealOverlay(atmosphere = atmosphere) {
                    CoastRootSurface(
                        frame = frame,
                        liveFields = fieldValues,
                        searchQuery = searchQuery,
                        onSearchChange = { searchQuery = it },
                        onAction = { action ->
                            if (action.isNotEmpty()) {
                                dispatch(action, frame.revision, snapshotFields(), null)
                            }
                        },
                        onSubmitSelected = { action, picked ->
                            if (action.isNotEmpty()) {
                                dispatch(action, frame.revision, snapshotFields(), picked)
                            }
                        },
                        onPick = { node, action ->
                            if (action.isNotEmpty()) {
                                onPick(node, action, frame.revision, snapshotFields())
                            }
                        },
                        onCycleAtmosphere = {
                            atmosphereOverride = when (atmosphere) {
                                CoastAtmosphere.DAY -> CoastAtmosphere.SUNSET
                                CoastAtmosphere.SUNSET -> CoastAtmosphere.NIGHT
                                CoastAtmosphere.NIGHT -> CoastAtmosphere.DAY
                            }
                        }
                    )
                }
                }
            }
        }
    }

    fun submit(screen: JSONObject, revision: Long, motion: Boolean, dark: Boolean, haptic: Boolean) {
        if (screen.optString("theme") != snapshot?.screen?.optString("theme")) atmosphereOverride = null
        // Keep a non-interactive copy of the previous surface while the history panel is above it.
        // Never retain another protected route (file viewer, ledger, credential input) as its backdrop.
        val behind = if (screen.has("choiceSheet")) {
            snapshot?.behind ?: snapshot?.screen?.let { Underlay(it, fieldValues.toMutableMap()) }
        } else if (screen.optString("dismissHistory").isNotEmpty()) {
            snapshot?.behind ?: snapshot?.screen?.takeIf {
                it.has("chatUi") || it.optString("key") == "more"
            }?.let { Underlay(it, fieldValues.toMutableMap()) }
        } else null
        val nextScope = screen.optString("scope", screen.optString("key"))
        if (nextScope != lastScope) {
            fieldValues.clear()
            searchQuery = ""
            lastScope = nextScope
        }
        snapshot = ScreenFrame(screen, revision, motion, dark, haptic, behind)
    }

    fun dispose() {
        (view as? ComposeView)?.disposeComposition()
    }

    private fun snapshotFields(): JSONObject {
        val json = JSONObject()
        for ((k, v) in fieldValues) {
            json.put(k, v)
        }
        return json
    }
}

private data class Underlay(val screen: JSONObject, val fields: MutableMap<String, String>)

private data class ScreenFrame(
    val screen: JSONObject,
    val revision: Long,
    val motion: Boolean,
    val dark: Boolean,
    val haptic: Boolean,
    val behind: Underlay?
)

@Composable
private fun CoastRootSurface(
    frame: ScreenFrame,
    liveFields: MutableMap<String, String>,
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    onAction: (String) -> Unit,
    onSubmitSelected: (String, String) -> Unit,
    onPick: (JSONObject, String) -> Unit,
    onCycleAtmosphere: () -> Unit
) {
    val history = frame.screen.optString("dismissHistory").isNotEmpty()
    val choosing = frame.screen.has("choiceSheet")
    val covered = choosing || history
    val screen = frame.behind?.screen ?: frame.screen
    val fieldValues = frame.behind?.fields ?: liveFields
    val coastUi = screen.optJSONObject("coastUi")
    val dockItems = remember(screen) { extractDockItems(screen) }
    val hasDock = dockItems.isNotEmpty() && WindowInsets.ime.getBottom(LocalDensity.current) == 0
    var speedDialOpen by remember { mutableStateOf(false) }
    val gyroTiltState = rememberCoastGyroTilt(enabled = frame.motion && coastUi != null)
    // Retain only the current atmosphere's bitmap across tab changes.
    val artwork = rememberCoastArtwork()

    // Lists can move under the blurred dock. Keep a sticky composer or form completely above it.
    val chat = screen.has("chatUi")
    val scrollUnder = hasDock && !chat && screen.optJSONArray("foot")?.length() == 1
    val haze = LocalCoastHaze.current
    val blurDock = scrollUnder && coastUi == null && haze != null && Build.VERSION.SDK_INT >= 31 && !covered
    val source = if (blurDock) Modifier.hazeSource(haze) else Modifier
    val sides = WindowInsetsSides.Horizontal + WindowInsetsSides.Bottom
    val overlay = if (!covered) Modifier else Modifier.clearAndSetSemantics { }
        .then(if (Build.VERSION.SDK_INT >= 31) Modifier.blur(if (choosing) 10.dp else 22.dp) else Modifier)
    Box(Modifier.fillMaxSize().background(LocalCoastPalette.current.page)) {
        Box(Modifier.fillMaxSize().then(overlay).background(LocalCoastPalette.current.page)
            .windowInsetsPadding(WindowInsets.safeDrawing.only(if (coastUi == null && !chat) sides + WindowInsetsSides.Top else sides))) {
            Box(Modifier.fillMaxSize().then(source).padding(bottom = if (hasDock && !scrollUnder) CoastDockHeight else 0.dp)) {
                if (coastUi != null) {
                    CoastTodayScreen(
                        ui = coastUi,
                        artwork = artwork,
                        gyroTiltState = gyroTiltState,
                        onAction = onAction,
                        onCycleAtmosphere = onCycleAtmosphere,
                        renderExtraNode = { node ->
                            CoastNode(
                                node = node,
                                fieldValues = fieldValues,
                                onSearchChange = onSearchChange,
                                onAction = onAction,
                                onPick = onPick,
                                onSubmitSelected = onSubmitSelected
                            )
                        },
                        bottomInsetDp = if (scrollUnder) CoastDockHeight.value.toInt() + 12 else 24
                    )
                } else if (screen.has("chatUi")) {
                    CoastAssistantScreen(screen, fieldValues, onAction, onSubmitSelected, onPick, covered = covered)
                } else if (!history || frame.behind != null) {
                    CoastGenericScreen(
                        screen = screen,
                        fieldValues = fieldValues,
                        searchQuery = searchQuery,
                        onSearchChange = onSearchChange,
                        onAction = onAction,
                        onPick = onPick,
                        onSubmitSelected = onSubmitSelected,
                        hasFloatingDock = hasDock
                    )
                }
            }

            if (hasDock) {
                val addAction = dockItems.firstOrNull { it.isPrimaryAdd }?.action.orEmpty()
                val agentAction = dockItems.firstOrNull { it.id == "assistant" }?.action.orEmpty()
                val noteAction = coastUi?.optString("noteAction").orEmpty().ifEmpty { addAction }

                if (scrollUnder) {
                    val page = LocalCoastPalette.current.page
                    Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(CoastDockHeight + 8.dp)
                        .background(Brush.verticalGradient(
                            0f to page.copy(0f), .2f to page.copy(.18f), .70f to page.copy(.55f), .91f to page
                        )))
                }

                CoastLiquidSpeedDial(
                    expanded = speedDialOpen,
                    onDismiss = { speedDialOpen = false },
                    onAddTask = { onAction(addAction) },
                    onQuickNote = { onAction(noteAction) },
                    onAskAgent = { onAction(agentAction) }
                )

                CoastFloatingDock(
                    items = dockItems,
                    blurBehind = blurDock,
                    onAction = {
                        speedDialOpen = false
                        onAction(it)
                    },
                    onLongPressAdd = { speedDialOpen = !speedDialOpen },
                    modifier = Modifier.align(Alignment.BottomCenter)
                )
            }
        }
        if (history) CoastHistorySheet(frame.screen, liveFields, onAction)
        if (choosing) CoastChoiceSheet(frame.screen, onAction)
    }
}

private fun extractDockItems(screen: JSONObject): List<CoastDockItem> {
    val foot = screen.optJSONArray("foot") ?: return emptyList()
    for (i in 0 until foot.length()) {
        val item = foot.optJSONObject(i) ?: continue
        if (item.optBoolean("dock")) {
            val rawItems = item.optJSONArray("items") ?: JSONArray()
            val out = mutableListOf<CoastDockItem>()
            for (j in 0 until rawItems.length()) {
                val btn = rawItems.optJSONObject(j) ?: continue
                val iconStr = btn.optString("icon")
                val isAdd = iconStr == "add"
                val kind = when (iconStr) {
                    "today" -> CoastIconKind.TODAY
                    "tasks" -> CoastIconKind.TASKS
                    "add" -> CoastIconKind.ADD
                    "assistant" -> CoastIconKind.ASSISTANT
                    else -> CoastIconKind.MORE
                }
                out.add(
                    CoastDockItem(
                        id = iconStr.ifEmpty { "dock-$j" },
                        label = btn.optString("label", btn.optString("t")),
                        icon = kind,
                        active = btn.optBoolean("active"),
                        isPrimaryAdd = isAdd,
                        action = btn.optString("a")
                    )
                )
            }
            return out
        }
    }
    return emptyList()
}

private fun sampleCoastUi(): JSONObject = JSONObject(
    """
    {
      "weekday": "星期一",
      "headline": "12月14日",
      "caption": "已完成 1 / 4 · 还需 1 小时",
      "ratio": 0.25,
      "title": "今日清单",
      "filtering": false,
      "days": [
        {"value":"2026-12-14","label":"一","number":14,"selected":true,"hasTask":true,"action":"d1"},
        {"value":"2026-12-15","label":"二","number":15,"selected":false,"hasTask":true,"action":"d2"},
        {"value":"2026-12-16","label":"三","number":16,"selected":false,"hasTask":true,"action":"d3"},
        {"value":"2026-12-17","label":"四","number":17,"selected":false,"hasTask":false,"action":"d4"},
        {"value":"2026-12-18","label":"五","number":18,"selected":false,"hasTask":true,"action":"d5"},
        {"value":"2026-12-19","label":"六","number":19,"selected":false,"hasTask":true,"action":"d6"},
        {"value":"2026-12-20","label":"日","number":20,"selected":false,"hasTask":false,"action":"d7"}
      ],
      "tasks": [
        {"id":"1","title":"海岸晨跑 20 分钟","time":"08:00","done":true,"fixed":false,"strong":false,"duration":20,"category":"健康","checkAction":"c1","editAction":"e1","startAction":""},
        {"id":"2","title":"复习英语错题与听写","time":"09:30","done":false,"fixed":false,"strong":true,"duration":25,"category":"学习","checkAction":"c2","editAction":"e2","startAction":"s2"},
        {"id":"3","title":"精读设计系统章节","time":"14:00","done":false,"fixed":false,"strong":false,"duration":20,"category":"成长","checkAction":"c3","editAction":"e3","startAction":"s3"},
        {"id":"4","title":"整理书桌与今日复盘","time":"18:00","done":false,"fixed":false,"strong":false,"duration":15,"category":"生活","checkAction":"c4","editAction":"e4","startAction":"s4"}
      ],
      "extras": []
    }
    """.trimIndent()
)

@Preview(showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun CoastTodayDayPreview() {
    CoastTheme(atmosphere = CoastAtmosphere.DAY) {
        CoastTodayScreen(
            ui = sampleCoastUi(),
            gyroTiltState = remember { mutableStateOf(Offset.Zero) },
            onAction = {},
            onCycleAtmosphere = {},
            renderExtraNode = {}
        )
    }
}

@Preview(showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun CoastTodayNightPreview() {
    CoastTheme(atmosphere = CoastAtmosphere.NIGHT) {
        CoastTodayScreen(
            ui = sampleCoastUi(),
            gyroTiltState = remember { mutableStateOf(Offset.Zero) },
            onAction = {},
            onCycleAtmosphere = {},
            renderExtraNode = {}
        )
    }
}
