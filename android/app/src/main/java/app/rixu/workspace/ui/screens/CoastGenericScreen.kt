package app.rixu.workspace.ui.screens

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.semantics.toggleableState
import app.rixu.workspace.ui.icons.MenuArtwork
import app.rixu.workspace.ui.icons.WebIcon
import app.rixu.workspace.ui.components.*
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.rixu.workspace.R
import app.rixu.workspace.ui.components.CoastLiquidWaterOrb
import app.rixu.workspace.ui.components.CoastLiveClock
import app.rixu.workspace.ui.components.CoastRevealContainer
import app.rixu.workspace.ui.components.CoastRotaryDial
import app.rixu.workspace.ui.components.CoastRulerScrubber
import app.rixu.workspace.ui.effects.CoastFluidMeshBackground
import app.rixu.workspace.ui.effects.CoastVoiceOrb
import app.rixu.workspace.ui.effects.coastShimmerBorder
import app.rixu.workspace.ui.icons.CoastIcon
import app.rixu.workspace.ui.icons.CoastIconKind
import app.rixu.workspace.ui.theme.CoastMotion
import app.rixu.workspace.ui.theme.CoastShapes
import app.rixu.workspace.ui.theme.CoastType
import app.rixu.workspace.ui.theme.LocalCoastMotion
import app.rixu.workspace.ui.theme.LocalCoastPalette
import app.rixu.workspace.ui.theme.coastTactileClickable
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject

/**
 * Unified Coast Pure Edition renderer for every secondary screen in the app
 * (Tasks, Assistant, Ledger, Goals, Habits, Notes, Settings, Editor, Calendar, Dialogs).
 * Keeps 100% of existing JS domain actions, pickers, text fields, and search filters intact
 * while upgrading every single surface to Coast Squircle + Phosphor + Spring + Tabular alignment.
 */
@Composable
fun CoastGenericScreen(
    screen: JSONObject,
    fieldValues: MutableMap<String, String>,
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    onAction: (String) -> Unit,
    onPick: (JSONObject, String) -> Unit,
    onSubmitSelected: (String, String) -> Unit,
    hasFloatingDock: Boolean
) {
    val palette = LocalCoastPalette.current
    val topItems = remember(screen) { screen.arrayObjects("top") }
    val bodyItems = remember(screen) { screen.arrayObjects("body") }
    val footItems = remember(screen) {
        screen.arrayObjects("foot").filterNot { it.optBoolean("dock") }
    }
    val listState = androidx.compose.runtime.key(screen.optString("key")) { rememberLazyListState() }
    val jumpEnd = screen.optBoolean("end")

    LaunchedEffect(screen.optLong("frame"), jumpEnd) {
        if (jumpEnd && bodyItems.isNotEmpty()) {
            listState.scrollToItem(bodyItems.lastIndex)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.page)
    ) {
        // Unified Coast Header
        if (topItems.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(palette.page)
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                topItems.forEach { node ->
                    CoastNode(
                        node = node,
                        fieldValues = fieldValues,
                        onSearchChange = onSearchChange,
                        onAction = onAction,
                        onPick = onPick,
                        onSubmitSelected = onSubmitSelected
                    )
                }
            }
        }

        // Scrollable Body with consistent 16dp horizontal margins & 10dp vertical rhythm
        val visibleBody = remember(bodyItems, searchQuery) {
            val q = searchQuery.trim().lowercase()
            if (q.isEmpty()) bodyItems
            else if (screen.optBoolean("library")) bodyItems.filter { item ->
                item.has("segment") || (item.has("fileId") && item.optString("match").contains(q, ignoreCase = true))
            }
            else bodyItems.filter { item ->
                val tag = item.optString("match").lowercase()
                tag.isEmpty() || tag.contains(q)
            }
        }

        LazyColumn(
            state = listState,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = 6.dp,
                bottom = if (hasFloatingDock && footItems.isEmpty()) CoastDockHeight + 10.dp else 18.dp
            ),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (screen.optBoolean("library") && searchQuery.isNotBlank() && visibleBody.none { it.has("fileId") }) {
                item { LibraryEmpty("没有找到文件", "换个文件名或分类试试") }
            }
            itemsIndexed(visibleBody, key = { i, node -> node.optString("fileId", "row-$i") }) { _, node ->
                CoastNode(
                    node = node,
                    fieldValues = fieldValues,
                    onSearchChange = onSearchChange,
                    onAction = onAction,
                    onPick = onPick,
                    onSubmitSelected = onSubmitSelected
                )
            }
        }

        // Non-dock sticky footer (e.g., Assistant chat input bar, Save/Cancel buttons)
        if (footItems.isNotEmpty()) {
            Column(
                modifier = Modifier.fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp)
                    .coastGlass(27.dp, .82f, 4.dp)
                    .padding(7.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                footItems.forEach { node ->
                    CoastNode(
                        node = node,
                        modifier = Modifier.fillMaxWidth(),
                        fieldValues = fieldValues,
                        onSearchChange = onSearchChange,
                        onAction = onAction,
                        onPick = onPick,
                        onSubmitSelected = onSubmitSelected
                    )
                }
            }
        }
    }
}

@Composable
fun CoastNode(
    node: JSONObject,
    fieldValues: MutableMap<String, String>,
    onSearchChange: (String) -> Unit,
    onAction: (String) -> Unit,
    onPick: (JSONObject, String) -> Unit,
    onSubmitSelected: (String, String) -> Unit,
    modifier: Modifier = Modifier
) {
    val palette = LocalCoastPalette.current
    val kind = node.optString("k")
    val style = node.optString("style")
    val action = node.optString("a")
    val label = node.optString("label")
    val hasPick = node.has("pick")

    val clickHandler: (() -> Unit)? = when {
        hasPick && action.isNotEmpty() -> { { onPick(node, action) } }
        kind != "dial" && action.isNotEmpty() -> { { onAction(action) } }
        else -> null
    }

    when {
        node.has("choiceField") -> {
            ChoiceField(node, modifier, onAction)
            return
        }
        node.optBoolean("roleOption") -> {
            CoastChoiceRow(node, "role", onAction)
            return
        }
        node.optBoolean("shortcuts") -> {
            Row(modifier.fillMaxWidth().coastGlass(20.dp, .7f).padding(5.dp),
                verticalAlignment = Alignment.CenterVertically) {
                node.arrayObjects("items").forEachIndexed { index, item ->
                    if (index > 0) Spacer(Modifier.width(1.dp).height(18.dp).background(palette.divider))
                    Row(Modifier.weight(1f).clip(CoastShapes.Control)
                        .coastTactileClickable { onAction(item.optString("a")) }.heightIn(min = 46.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
                        WebIcon(item.optString("icon"), if (index == 0) palette.accent else palette.success, 18.dp)
                        BasicText(item.optString("t"), style = CoastType.body(palette.ink, 14))
                    }
                }
            }
            return
        }
        node.optBoolean("dropdown") -> {
            Row(modifier.coastGlass(22.dp, .85f).heightIn(min = 44.dp)
                .coastTactileClickable { onAction(action) }.padding(horizontal = 11.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                BasicText(node.optString("t"), Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis,
                    style = CoastType.body(palette.ink, 14, FontWeight.SemiBold))
                WebIcon("down", palette.accent, 15.dp)
            }
            return
        }
        kind == "libraryEmpty" -> {
            LibraryEmpty(node.optString("t"), node.optString("hint"), node.optBoolean("loading"))
            return
        }
        node.has("fileKind") -> {
            LibraryFile(node, modifier, onAction)
            return
        }
        node.has("segment") -> {
            CoastSegments(node.arrayObjects("items"), node.getInt("segment"), modifier, onAction)
            return
        }
        node.has("menuIcon") || node.has("switchOn") -> {
            val content = node.arrayObjects("items").firstOrNull() ?: return
            val isToggle = node.has("switchOn")
            val checked = node.optBoolean("switchOn")
            Row(modifier.fillMaxWidth().then(if (node.optBoolean("libraryEntry")) Modifier.coastGlass(22.dp, .74f).padding(7.dp) else Modifier)
                .heightIn(min = if (isToggle) 52.dp else 54.dp)
                .clip(CoastShapes.Control)
                .then(if (isToggle) Modifier.semantics { toggleableState = ToggleableState(checked) } else Modifier)
                .coastTactileClickable(role = if (isToggle) Role.Switch else Role.Button) { onAction(action) }
                .padding(horizontal = 6.dp, vertical = if (isToggle) 8.dp else 4.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(13.dp)) {
                if (!isToggle) MenuArtwork(node.optString("menuIcon"))
                CoastNode(content, fieldValues, onSearchChange, onAction, onPick, onSubmitSelected, Modifier.weight(1f))
                if (isToggle) CoastSwitch(checked)
                else CoastIcon(CoastIconKind.CHEVRON_RIGHT, palette.caption.copy(.66f), size = 17.dp)
            }
            return
        }
        kind == "btn" && node.optString("t") == "▷" -> {
            CoastStartButton(label.ifBlank { "开始专注" }, modifier) { onAction(action) }
            return
        }
        node.optBoolean("running") -> {
            FocusIndicator(modifier)
            return
        }
    }
    when (kind) {
        "card" -> {
            val menu = node.optJSONArray("items")?.optJSONObject(0)?.has("menuIcon") == true
            val cardBg = if (style == "tint") palette.soft else palette.sheet
            val pad = node.optInt("pad", if (menu) 8 else 15).dp
            val gap = node.optInt("gap", if (menu) 0 else 8).dp
            Column(
                modifier = modifier
                    .fillMaxWidth()
                    .then(if (menu) Modifier.coastGlass(26.dp, .76f, 4.dp)
                        else if (style == "tint") Modifier.clip(CoastShapes.Card).background(cardBg)
                        else Modifier.coastGlass(23.dp, .88f))
                    .then(
                        if (clickHandler != null) Modifier.coastTactileClickable(onClickLabel = label.ifEmpty { null }, onClick = clickHandler)
                        else Modifier
                    )
                    .padding(pad),
                verticalArrangement = Arrangement.spacedBy(gap)
            ) {
                node.arrayObjects("items").forEach { child ->
                    CoastNode(child, fieldValues, onSearchChange, onAction, onPick, onSubmitSelected)
                }
            }
        }

        "row" -> {
            val gap = node.optInt("gap", 8).dp
            val pad = if (node.has("pad")) node.optInt("pad").dp else 0.dp
            val minH = if (node.has("min")) node.optInt("min").dp else 0.dp
            Row(
                modifier = modifier
                    .fillMaxWidth()
                    .then(if (minH > 0.dp) Modifier.heightIn(min = minH) else Modifier)
                    .then(
                        if (node.optBoolean("current")) Modifier.clip(CoastShapes.Control).background(palette.soft)
                        else Modifier
                    )
                    .then(
                        if (clickHandler != null) Modifier.clip(CoastShapes.Control).coastTactileClickable(onClickLabel = label.ifEmpty { null }, onClick = clickHandler)
                        else Modifier
                    )
                    .padding(pad),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(gap)
            ) {
                node.arrayObjects("items").forEach { child ->
                    val w = child.optInt("w", 0)
                    val h = child.optInt("h", 0)
                    val grow = child.optDouble("grow", 1.0).toFloat().coerceAtLeast(0.1f)
                    val isTextLinkBtn = child.optString("k") == "btn" &&
                        child.optString("style") in setOf("link", "quiet", "muted", "selected") &&
                        child.optString("t").isNotEmpty()
                    val childMod = when {
                        w > 0 && isTextLinkBtn -> Modifier.widthIn(min = w.dp)
                        w > 0 -> Modifier.width(w.dp)
                        w < 0 -> Modifier
                        else -> Modifier.weight(grow)
                    }.then(if (h > 0) Modifier.heightIn(min = h.dp) else Modifier)
                    CoastNode(child, fieldValues, onSearchChange, onAction, onPick, onSubmitSelected, childMod)
                }
            }
        }

        "stack" -> {
            val gap = node.optInt("gap", 4).dp
            val pad = if (node.has("pad")) node.optInt("pad").dp else 0.dp
            Column(
                modifier = modifier
                    .then(
                        if (clickHandler != null) Modifier.coastTactileClickable(onClickLabel = label.ifEmpty { null }, onClick = clickHandler)
                        else Modifier
                    )
                    .padding(pad),
                verticalArrangement = Arrangement.spacedBy(gap)
            ) {
                node.arrayObjects("items").forEach { child ->
                    CoastNode(child, fieldValues, onSearchChange, onAction, onPick, onSubmitSelected)
                }
            }
        }

        "field" -> {
            val id = node.optString("id")
            val hint = node.optString("hint")
            val isPassword = style == "password"
            val isMultiline = style == "multiline" || style == "chat"
            val isChat = style == "chat"
            val isNumber = style == "number"
            val maxLen = node.optInt("max", 2000)
            val initial = fieldValues[id] ?: node.optString("t")
            var text by remember(id, node.optString("t")) { mutableStateOf(fieldValues[id] ?: initial) }

            val searching = node.optBoolean("search")
            val bg = if (node.optBoolean("plain")) palette.sheet else palette.soft
            Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = if (style == "multiline") 92.dp else 48.dp)
                        .then(if (searching) Modifier.coastGlass(24.dp, .76f)
                            else Modifier.clip(CoastShapes.Control).background(bg))
                        .then(
                            if (searching) Modifier
                            else if (isChat) Modifier.coastShimmerBorder(cornerRadius = 16.dp, strokeWidth = 1.6.dp, enabled = true)
                            else Modifier.border(1.dp, palette.divider, CoastShapes.Control)
                        )
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = if (isMultiline) Alignment.Top else Alignment.CenterVertically
                ) {
                    if (searching) {
                        WebIcon("chatSearch", palette.caption, 20.dp)
                        Spacer(Modifier.width(10.dp))
                    }
                    if (isChat) {
                        CoastVoiceOrb(active = text.isNotEmpty(), size = 28.dp)
                        Spacer(Modifier.width(8.dp))
                    }
                    Box(Modifier.weight(1f)) {
                        if (text.isEmpty() && hint.isNotEmpty()) {
                            BasicText(hint, style = CoastType.body(palette.caption, 15, FontWeight.Normal))
                        }
                        BasicTextField(
                            value = text,
                            onValueChange = { next ->
                                val clipped = if (next.length > maxLen) next.take(maxLen) else next
                                val prevLen = text.length
                                text = clipped
                                fieldValues[id] = clipped
                                if (node.has("search")) onSearchChange(clipped)
                                if (node.has("mention") && clipped.length == prevLen + 1 && clipped.endsWith("@")) {
                                    onAction(node.optString("mention"))
                                }
                            },
                            textStyle = CoastType.body(palette.ink, 15, FontWeight.Normal),
                            cursorBrush = SolidColor(palette.accent),
                            singleLine = !isMultiline,
                            maxLines = if (isMultiline) 6 else 1,
                            visualTransformation = if (isPassword) PasswordVisualTransformation() else VisualTransformation.None,
                            keyboardOptions = KeyboardOptions(
                                keyboardType = when {
                                    isPassword -> KeyboardType.Password
                                    isNumber -> KeyboardType.Decimal
                                    else -> KeyboardType.Text
                                },
                                imeAction = if (node.has("submit")) ImeAction.Done else ImeAction.Default
                            ),
                            keyboardActions = KeyboardActions(
                                onDone = {
                                    if (node.has("submit")) onAction(node.optString("submit"))
                                }
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .semantics { if (hint.isNotEmpty()) contentDescription = hint }
                        )
                    }
                }
                if (id == "duration" || (isNumber && hint.contains("分钟"))) {
                    val parsed = text.toIntOrNull() ?: 25
                    CoastRulerScrubber(
                        valueMinutes = parsed.coerceIn(5, 120),
                        onValueChange = { nextMins ->
                            val s = nextMins.toString()
                            text = s
                            fieldValues[id] = s
                        }
                    )
                }
            }
        }

        "btn" -> {
            val text = node.optString("t")
            val iconName = node.optString("icon")
            val isPrimary = style == "primary" || style == "weekActive"
            val isSoft = style == "selected" || style == "soft" || style == "picker"
            val isSurface = style == "surface"
            val isGlass = style == "glass"
            val isDanger = style == "danger"
            val minH = node.optInt("height", 44).dp

            val fg = when {
                isPrimary -> palette.onAccent
                isDanger -> palette.danger
                style == "quiet" || style == "muted" -> palette.caption
                style == "link" || style == "selected" || style == "checkDone" || style == "checkOpen" -> palette.accent
                else -> palette.ink
            }
            val shape = if (isPrimary || isGlass) CoastShapes.Pill else CoastShapes.Control
            val bgModifier = when {
                isPrimary -> Modifier.background(Brush.horizontalGradient(listOf(palette.accent, palette.accentEnd)))
                isSoft -> Modifier.background(palette.accentSoft)
                isSurface -> Modifier.background(palette.sheet).border(1.dp, palette.divider, shape)
                isGlass -> Modifier.background(palette.glassFill).border(1.dp, palette.glassBorder, shape)
                else -> Modifier
            }

            val mappedIcon = mapLegacyIcon(iconName, text)
            val declaredW = node.optInt("w", 0)
            val calendarDay = node.has("calendarDay")
            val iconOnly = mappedIcon != null && (text.isEmpty() || text in setOf("‹", "›", "✎", "▷", "✓", "＋"))
            val hPad = when {
                calendarDay -> 0.dp
                iconOnly -> 4.dp
                declaredW in 1..44 -> 3.dp
                declaredW in 45..112 || style in setOf("link", "quiet", "muted") -> 7.dp
                else -> 14.dp
            }
            val vPad = if (calendarDay || node.optBoolean("wrap") || declaredW in 1..48) 4.dp else 8.dp
            Row(
                modifier = modifier
                    .heightIn(min = minH)
                    .clip(shape)
                    .then(bgModifier)
                    .then(
                        if (clickHandler != null) Modifier.coastTactileClickable(
                            confirmHaptic = isPrimary || style == "checkOpen",
                            onClickLabel = label.ifEmpty { text },
                            onClick = clickHandler
                        ) else Modifier
                    )
                    .padding(horizontal = hPad, vertical = vPad),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                if (node.has("webIcon")) {
                    WebIcon(node.optString("webIcon"), fg, 18.dp)
                    Spacer(Modifier.width(6.dp))
                }
                if (iconName == "chatQuote") {
                    app.rixu.workspace.ui.icons.WebIcon(iconName, fg, 15.dp)
                    Spacer(Modifier.width(4.dp))
                }
                if (mappedIcon != null) {
                    CoastIcon(
                        kind = mappedIcon,
                        tint = fg,
                        size = if (iconName == "circle" || iconName == "check") 22.dp else 18.dp,
                        filled = style == "checkDone" || style == "selected"
                    )
                    if (!iconOnly) {
                        Spacer(Modifier.width(5.dp))
                    }
                }
                if (calendarDay) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.semantics { contentDescription = label }
                    ) {
                        BasicText(text, style = CoastType.body(fg, 14, FontWeight.SemiBold), maxLines = 1)
                        Spacer(Modifier.height(2.dp))
                        val dot = if (isPrimary) fg else palette.accent
                        Spacer(Modifier.size(4.dp).background(if (node.optBoolean("marked")) dot else Color.Transparent, CircleShape))
                    }
                } else if (text.isNotEmpty() && !iconOnly) {
                    BasicText(
                        text = text,
                        style = CoastType.body(
                            color = fg,
                            size = node.optInt("size", 14),
                            weight = if (isPrimary || isSoft) FontWeight.Bold else FontWeight.SemiBold
                        ).copy(textAlign = TextAlign.Center, lineHeight = (node.optInt("size", 14) + 4).sp),
                        maxLines = if (node.optBoolean("wrap")) 3 else 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        "clock" -> {
            CoastLiveClock(
                durationMs = node.optLong("durationMs"),
                endsAt = node.optLong("endsAt"),
                remaining = node.optLong("remaining"),
                paused = node.optBoolean("paused"),
                color = palette.accent,
                size = 28,
                modifier = modifier
            )
        }

        "bar" -> {
            CoastMeterBar(node, modifier)
        }

        "water" -> {
            CoastLiquidWaterOrb(
                ratio = node.optDouble("value", 0.0).toFloat(),
                size = node.optInt("w", 24).dp,
                modifier = modifier
            )
        }

        "dial" -> {
            CoastRotaryDial(
                initialMinutes = node.optInt("minutes", 25),
                durationMs = node.optLong("durationMs", 0L),
                endsAt = node.optLong("endsAt", 0L),
                remaining = node.optLong("remaining", 0L),
                paused = node.optBoolean("paused", false),
                interactive = action.isNotEmpty(),
                onPickMinutes = { mins -> onSubmitSelected(action, mins.toString()) },
                modifier = modifier
            )
        }

        "rule" -> {
            Box(
                modifier = modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(palette.divider)
            )
        }

        "art" -> CoastIllustration(CoastSpot.BOAT, modifier.size(128.dp), float = true)

        "table" -> {
            val rows = node.optJSONArray("rows") ?: JSONArray()
            Row(modifier.fillMaxWidth().horizontalScroll(rememberScrollState())) {
                Column(
                    modifier = Modifier
                        .clip(CoastShapes.Control)
                        .border(1.dp, palette.divider, CoastShapes.Control)
                ) {
                    for (r in 0 until rows.length()) {
                        val cells = rows.optJSONArray(r) ?: continue
                        Row(Modifier.background(if (r % 2 == 0) palette.soft else palette.sheet)) {
                            for (c in 0 until cells.length()) {
                                SelectionContainer {
                                    BasicText(
                                        text = cells.optString(c),
                                        style = CoastType.caption(if (r == 0) palette.accent else palette.ink, 13, if (r == 0) FontWeight.Bold else FontWeight.Normal),
                                        modifier = Modifier.width(128.dp).padding(horizontal = 10.dp, vertical = 9.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        else -> {
            // Default text node
            val text = node.optString("t")
            val size = node.optInt(
                "size",
                when (style) {
                    "title" -> 26
                    "heading" -> 19
                    "small" -> 12
                    "quiet" -> 13
                    else -> 15
                }
            )
            val color = when (style) {
                "small", "quiet", "muted", "complete" -> palette.caption
                "link", "brand", "selected", "badge" -> palette.accent
                "danger" -> palette.danger
                else -> palette.ink
            }
            val weight = when {
                style == "title" || style == "heading" || style == "brand" || style == "date" -> FontWeight.Bold
                style == "badge" -> FontWeight.SemiBold
                else -> FontWeight.Normal
            }
            val textStyle = CoastType.body(color, size, weight).copy(
                fontFamily = if (node.optBoolean("mono")) FontFamily.Monospace else FontFamily.SansSerif,
                fontFeatureSettings = "tnum",
                textDecoration = if (style == "complete") TextDecoration.LineThrough else TextDecoration.None,
                textAlign = when {
                    node.optBoolean("center") -> TextAlign.Center
                    node.optBoolean("right") -> TextAlign.End
                    else -> TextAlign.Start
                },
                lineHeight = (size + 6).sp
            )
            val maxLines = if (node.has("lines")) node.optInt("lines") else Int.MAX_VALUE
            val wrappedModifier = if (style == "badge") {
                modifier
                    .clip(CoastShapes.Badge)
                    .background(palette.accentSoft)
                    .padding(horizontal = 6.dp, vertical = 2.dp)
            } else modifier

            val renderText: @Composable () -> Unit = {
                BasicText(
                    text = text,
                    style = textStyle,
                    maxLines = maxLines,
                    overflow = TextOverflow.Ellipsis,
                    modifier = wrappedModifier.then(
                        if (clickHandler != null) Modifier.coastTactileClickable(role = Role.Button, onClick = clickHandler)
                        else Modifier
                    )
                )
            }
            val add = node.optString("add")
            if (add.isNotEmpty()) {
                SelectableReply(text, textStyle, wrappedModifier) { range -> onSubmitSelected(add, range) }
            } else if (node.optBoolean("selectable")) {
                SelectionContainer { renderText() }
            } else {
                renderText()
            }
        }
    }
}

@Composable
private fun CoastMeterBar(node: JSONObject, modifier: Modifier) {
    val palette = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val hasFocus = node.has("durationMs")
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(node.optLong("endsAt"), node.optBoolean("paused"), hasFocus) {
        while (hasFocus && !node.optBoolean("paused")) {
            now = System.currentTimeMillis()
            if (node.optLong("endsAt") - now <= 0L) break
            delay(500)
        }
    }
    val raw = if (hasFocus) {
        val left = if (node.optBoolean("paused")) node.optLong("remaining") else (node.optLong("endsAt") - now).coerceAtLeast(0L)
        1f - left.toFloat() / node.optLong("durationMs").coerceAtLeast(1L).toFloat()
    } else {
        node.optDouble("value", 0.0).toFloat()
    }.coerceIn(0f, 1f)

    val progress by animateFloatAsState(raw, CoastMotion.spatialGentle(motion), label = "meter-progress")
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(node.optInt("h", 5).coerceAtLeast(4).dp)
            .clip(CircleShape)
            .background(palette.soft)
    ) {
        Box(
            Modifier
                .fillMaxHeight()
                .fillMaxWidth(progress)
                .clip(CircleShape)
                .background(Brush.horizontalGradient(listOf(palette.accent, palette.accentEnd)))
        )
    }
}

private fun mapLegacyIcon(iconName: String, text: String): CoastIconKind? = when {
    iconName == "today" -> CoastIconKind.TODAY
    iconName == "tasks" -> CoastIconKind.TASKS
    iconName == "assistant" -> CoastIconKind.ASSISTANT
    iconName == "more" -> CoastIconKind.MORE
    iconName == "add" -> CoastIconKind.ADD
    iconName == "goals" -> CoastIconKind.GOALS
    iconName == "habits" -> CoastIconKind.HABITS
    iconName == "check" -> CoastIconKind.CHECK
    iconName == "circle" -> CoastIconKind.CIRCLE
    text == "＋" -> CoastIconKind.ADD
    text == "‹" -> CoastIconKind.BACK
    text == "›" -> CoastIconKind.CHEVRON_RIGHT
    text == "✎" -> CoastIconKind.NOTE
    text == "▷" -> CoastIconKind.PLAY
    else -> null
}

internal fun JSONObject.arrayObjects(key: String): List<JSONObject> {
    val arr = optJSONArray(key) ?: JSONArray()
    return List(arr.length()) { arr.optJSONObject(it) }.filterNotNull()
}
