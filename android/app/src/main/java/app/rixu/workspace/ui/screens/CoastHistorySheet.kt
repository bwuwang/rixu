package app.rixu.workspace.ui.screens

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import app.rixu.workspace.ui.components.*
import app.rixu.workspace.ui.icons.WebIcon
import app.rixu.workspace.ui.theme.*
import org.json.JSONObject
import android.os.Build
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.compose.ui.input.pointer.pointerInput
import kotlinx.coroutines.launch

@Composable
internal fun PanelBack(enabled: Boolean, action: () -> Unit) {
    val owner = LocalContext.current as? ComponentActivity ?: return
    val handle by rememberUpdatedState(action)
    if (enabled) DisposableEffect(owner) {
        val callback = object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = handle()
        }
        owner.onBackPressedDispatcher.addCallback(owner, callback)
        onDispose { callback.remove() }
    }
}

@Composable
internal fun ChatIconButton(
    icon: String,
    label: String,
    modifier: Modifier = Modifier,
    color: Color = LocalCoastPalette.current.ink,
    size: Dp = 22.dp,
    onClick: () -> Unit
) {
    Box(modifier.size(44.dp).clip(CircleShape)
        .semantics { contentDescription = label }
        .coastTactileClickable(pressedScale = .89f, onClickLabel = label, onClick = onClick),
        contentAlignment = Alignment.Center) {
        WebIcon(icon, color, size)
    }
}

@Composable
internal fun CoastHistorySheet(screen: JSONObject, fields: MutableMap<String, String>, onAction: (String) -> Unit) {
    val p = LocalCoastPalette.current
    val motion = LocalCoastMotion.current
    val rows = remember(screen) { screen.arrayObjects("body").filter { it.has("threadId") } }
    val actions = remember(screen) { screen.arrayObjects("foot").firstOrNull()?.arrayObjects("items").orEmpty() }
    val searching = screen.optBoolean("searching")
    val currentAction by rememberUpdatedState(onAction)
    val dismiss by rememberUpdatedState(screen.optString("dismissHistory"))
    val focusManager = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    val scope = rememberCoroutineScope()
    val entry = remember { Animatable(if (motion) 0f else 1f) }
    var drag by remember { mutableFloatStateOf(0f) }
    var closing by remember { mutableStateOf(false) }
    fun close() {
        if (closing) return
        closing = true
        focusManager.clearFocus(force = true)
        keyboard?.hide()
        scope.launch {
            if (motion) entry.animateTo(0f, tween(195, easing = FastOutLinearInEasing))
            currentAction(dismiss)
        }
    }
    PanelBack(true) {
        if (searching && actions.size >= 2) {
            fields.remove("query")
            focusManager.clearFocus()
            keyboard?.hide()
            onAction(actions[1].optString("a"))
        } else close()
    }
    LaunchedEffect(Unit) {
        focusManager.clearFocus(force = true)
        if (!searching) keyboard?.hide()
        if (motion) entry.animateTo(1f, tween(315, easing = CubicBezierEasing(.19f,.89f,.23f,1f)))
    }
    BoxWithConstraints(Modifier.fillMaxSize().semantics { paneTitle = "会话历史" }) {
        val width = (maxWidth * .875f).coerceAtMost(430.dp)
        val pixels = with(LocalDensity.current) { width.toPx() }
        val dragState = rememberDraggableState { dx ->
            drag = (drag + dx).coerceIn(-pixels, 0f)
        }
        // Older devices cannot blur a render layer. Obscure the underlying surface before tinting.
        val frost = if (Build.VERSION.SDK_INT >= 31) .055f else 1f
        val scrim = if (p.isDark) Color(0xFF020910) else p.ink
        Box(Modifier.fillMaxSize()
            .graphicsLayer { alpha = entry.value }
            .background(p.page.copy(frost)).background(scrim.copy(if (p.isDark) .15f else .08f))
            .semantics { contentDescription = "返回" }
            .clickable(indication = null, interactionSource = null) { close() })
        Column(
            Modifier.width(width).fillMaxHeight()
                .graphicsLayer { translationX = (entry.value - 1) * pixels + drag }
                .draggable(dragState, orientation = Orientation.Horizontal, enabled = !closing,
                    onDragStopped = { velocity ->
                        if (drag < -pixels * .24f || velocity < -pixels * 2.5f) close()
                        else if (motion) animate(drag, 0f, animationSpec = tween(170)) { v, _ -> drag = v }
                        else drag = 0f
                    })
                .drawWithCache {
                    val milk = Brush.linearGradient(listOf(
                        p.sheetElevated.copy(if (p.isDark) .58f else .63f),
                        p.page.copy(if (p.isDark) .31f else .40f),
                        p.sheet.copy(if (p.isDark) .64f else .67f)
                    ))
                    val gleam = Brush.radialGradient(listOf(p.accentEnd.copy(.20f), Color.Transparent),
                        center = Offset(size.width, 0f), radius = size.width * 1.02f)
                    val edge = Brush.horizontalGradient(listOf(Color.Transparent, p.glassHighlight.copy(.045f)),
                        startX = size.width * .75f, endX = size.width)
                    onDrawBehind {
                        drawRect(milk)
                        drawRect(edge)
                        drawRect(gleam)
                        drawLine(p.glassHighlight, Offset(size.width, 0f), Offset(size.width, size.height), 1.5.dp.toPx())
                    }
                }
                // The panel intercepts taps in blank areas as well as on its controls.
                .pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent() } }
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 16.dp)
        ) {
            Row(Modifier.fillMaxWidth().padding(top = 10.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                if (searching) {
                    val focus = remember { FocusRequester() }
                    val query = fields["query"].orEmpty()
                    LaunchedEffect(focus) { focus.requestFocus() }
                    Row(Modifier.weight(1f).coastGlass(24.dp, .81f).heightIn(min = 46.dp).padding(start = 13.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        WebIcon("chatSearch", p.caption, 18.dp)
                        Box(Modifier.weight(1f).padding(horizontal = 9.dp)) {
                            if (query.isEmpty()) BasicText("搜索聊天", style = CoastType.body(p.caption, 14))
                            BasicTextField(query, { fields["query"] = it.take(100) },
                                singleLine = true, textStyle = CoastType.body(p.ink, 15), cursorBrush = SolidColor(p.accent),
                                modifier = Modifier.fillMaxWidth().focusRequester(focus).semantics { contentDescription = "搜索聊天" })
                        }
                        if (query.isNotEmpty()) ChatIconButton("close", "清除关键词", color = p.caption, size = 17.dp) {
                            fields["query"] = ""
                        }
                    }
                    BasicText("取消", Modifier.clip(CircleShape).coastTactileClickable {
                        fields.remove("query")
                        focusManager.clearFocus()
                        keyboard?.hide()
                        onAction(actions[1].optString("a"))
                    }.padding(horizontal = 10.dp, vertical = 14.dp), style = CoastType.body(p.accent, 14))
                } else {
                    BasicText("聊天", modifier = Modifier.weight(1f).padding(start = 8.dp).semantics { heading() },
                        style = CoastType.display(p.ink, 26))
                    ChatIconButton("close", "收起历史", Modifier.coastGlass(24.dp, .55f), size = 19.dp) { close() }
                }
            }
            val query = if (searching) fields["query"].orEmpty().trim() else ""
            val visible = remember(rows, query) {
                if (query.isEmpty()) rows else rows.filter { it.optString("match").contains(query, ignoreCase = true) }
            }
            if (visible.isEmpty()) {
                Column(Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    CoastIllustration(CoastSpot.BOTTLE, Modifier.size(112.dp))
                    Spacer(Modifier.height(12.dp))
                    BasicText(if (query.isBlank()) "还没有聊天记录" else "没有找到相关对话",
                        style = CoastType.body(p.ink, 17, FontWeight.SemiBold))
                    Spacer(Modifier.height(6.dp))
                    BasicText(if (query.isBlank()) "发送第一条消息后，对话会出现在这里" else "换个关键词试试",
                        style = CoastType.caption(p.caption, 12))
                }
            } else {
                val list = rememberLazyListState()
                LaunchedEffect(query) { if (searching) list.scrollToItem(0) }
                LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = list, contentPadding = PaddingValues(bottom = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    itemsIndexed(visible, key = { _, row -> row.optString("threadId") }) { index, row ->
                        val section = row.optString("section")
                        if (index == 0 || visible[index - 1].optString("section") != section) {
                            BasicText(section, Modifier.padding(start = 10.dp, top = 14.dp, bottom = 8.dp).semantics { heading() },
                                style = CoastType.caption(p.caption, 13, FontWeight.Medium))
                        }
                        val cells = row.arrayObjects("items")
                        val text = cells.first().arrayObjects("items")
                        val active = row.optBoolean("current")
                        val title = text[0].optString("t")
                        Row(Modifier.fillMaxWidth().then(if (active) Modifier.coastGlass(18.dp, .76f, 3.dp) else Modifier)
                            .padding(horizontal = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f).clip(RoundedCornerShape(15.dp)).semantics { selected = active }
                                .coastTactileClickable { onAction(cells[0].optString("a")) }
                                .padding(start = 9.dp, top = 11.dp, bottom = 11.dp)) {
                                BasicText(title, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                    style = CoastType.body(if (active) p.accent else p.ink, 16, if (active) FontWeight.SemiBold else FontWeight.Normal))
                                Spacer(Modifier.height(4.dp))
                                BasicText(text[1].optString("t").removePrefix(section).trim(), maxLines = 1, overflow = TextOverflow.Ellipsis,
                                    style = CoastType.caption(p.caption,12))
                            }
                            ChatIconButton("chatTrash", "删除对话 $title", color = p.caption.copy(.77f), size = 17.dp) {
                                onAction(cells[1].optString("a"))
                            }
                        }
                    }
                }
            }
            if (actions.size >= 3) {
                Row(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 15.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween) {
                    Row(Modifier.clip(CircleShape)
                        .background(Brush.linearGradient(listOf(p.accentEnd, p.accent)))
                        .coastTactileClickable(onClickLabel = "新对话") { onAction(actions[0].optString("a")) }
                        .heightIn(min = 50.dp).padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                        WebIcon("chatNew", p.onAccent, 20.dp)
                        BasicText("新建", style = CoastType.body(p.onAccent, 16, FontWeight.SemiBold))
                    }
                    Row(Modifier.coastGlass(26.dp, .69f, 6.dp).padding(horizontal = 6.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        if (!searching) ChatIconButton("chatSearch", "搜索历史", size = 24.dp) { onAction(actions[1].optString("a")) }
                        ChatIconButton("layers", "资料空间") { onAction(actions[2].optString("a")) }
                    }
                }
            }
        }
    }
}

