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
import androidx.compose.ui.draw.blur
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
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.TextFieldValue

@Composable
internal fun CoastAssistantScreen(
    screen: JSONObject,
    fields: MutableMap<String, String>,
    onAction: (String) -> Unit,
    onSubmitSelected: (String, String) -> Unit,
    onPick: (JSONObject, String) -> Unit,
    covered: Boolean
) {
    val p = LocalCoastPalette.current
    val ui = screen.getJSONObject("chatUi")
    val body = remember(screen) { screen.arrayObjects("body") }
    val input = screen.getJSONArray("foot").getJSONObject(0)
    val open by rememberUpdatedState { onAction(screen.optString("openHistory")) }
    val state = key(screen.optString("key")) { rememberLazyListState() }
    val empty = ui.optBoolean("empty")
    val blocked = ui.optString("blocked").isNotEmpty()
    val scope = screen.optString("scope")
    var menu by remember(scope, covered, blocked) { mutableStateOf("") }
    PanelBack(!covered && menu.isNotEmpty()) { menu = "" }
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    fun history() {
        menu = ""
        focus.clearFocus()
        keyboard?.hide()
        open()
    }
    val currentOpen by rememberUpdatedState(::history)
    val swipe = if (covered) Modifier else Modifier.pointerInput(Unit) {
        var distance = 0f
        var start = false
        detectHorizontalDragGestures(
            onDragStart = { distance = 0f; start = it.x < 84.dp.toPx() },
            onDragEnd = { if (start && distance > 48.dp.toPx()) currentOpen() }
        ) { _, dx -> distance += dx }
    }
    LaunchedEffect(screen.optString("key"), screen.optBoolean("jump")) {
        if (!empty && body.isNotEmpty() && (screen.optBoolean("jump") || state.firstVisibleItemIndex == 0)) {
            state.scrollToItem(body.lastIndex)
        }
    }
    Column(Modifier.fillMaxSize().then(swipe).drawWithCache {
        val sky = Brush.radialGradient(listOf(p.accentEnd.copy(if (p.isDark) .17f else .13f), Color.Transparent),
            center = Offset(size.width * .45f, size.height * .31f), radius = size.width * .80f)
        val foam = Brush.radialGradient(listOf(p.sheetElevated.copy(.68f), Color.Transparent),
            center = Offset(size.width * .95f, size.height * .67f), radius = size.width * .9f)
        onDrawBehind { drawRect(sky); drawRect(foam) }
    }.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top))) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically) {
            ChatIconButton("chatMenu", "会话历史", Modifier.coastGlass(24.dp, .60f), size = 23.dp) { history() }
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                Row(Modifier.padding(horizontal = 6.dp).clip(CircleShape)
                    .coastTactileClickable(onClickLabel = "选择角色") { onAction(ui.optString("role")) }
                    .heightIn(min = 44.dp).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (ui.optBoolean("temporary")) WebIcon("chatPrivate", p.accent, 18.dp)
                    BasicText(ui.optString("title"), Modifier.weight(1f, fill = false), maxLines = 1,
                        overflow = TextOverflow.Ellipsis, style = CoastType.body(p.ink, 17, FontWeight.SemiBold))
                    WebIcon("down", p.caption, 15.dp)
                }
            }
            if (blocked) Spacer(Modifier.width(46.dp))
            else ChatIconButton("chatNew", "新对话", Modifier.coastGlass(24.dp, .60f)) { onAction(ui.optString("create")) }
        }
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
            val compact = maxHeight < 375.dp
            val blur = if (menu.isNotEmpty() && android.os.Build.VERSION.SDK_INT >= 31) Modifier.blur(10.dp) else Modifier
            if (empty) {
                Column(Modifier.fillMaxSize().then(blur).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    CoastIllustration(CoastSpot.WHALE, Modifier.size(if (compact) 96.dp else 176.dp), float = !covered && menu.isEmpty())
                    BasicText(if (blocked) ui.optString("source") else "今天想从哪一步开始？",
                        style = CoastType.display(p.ink, if (blocked) 20 else 23))
                    if (blocked) {
                        Spacer(Modifier.height(9.dp))
                        BasicText("可以手动记录，也可以查看历史对话", style = CoastType.body(p.caption, 14))
                    }
                    Spacer(Modifier.height(if (compact) 12.dp else 20.dp))
                    if (!compact) ui.arrayObjects("suggestions").forEach { button ->
                        Row(Modifier.padding(bottom = 9.dp).coastGlass(24.dp, .65f, 2.dp)
                            .coastTactileClickable { onAction(button.optString("a")) }
                            .heightIn(min = 43.dp).padding(horizontal = 17.dp),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                            WebIcon(button.optString("icon"), p.accent, 17.dp)
                            BasicText(button.optString("t"), style = CoastType.body(p.ink, 14))
                        }
                    }
                }
            } else {
                LazyColumn(state = state, modifier = Modifier.fillMaxSize().then(blur), contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    itemsIndexed(body) { _, node ->
                        if (node.optBoolean("bubble")) {
                            Box(Modifier.fillMaxWidth().padding(start = 38.dp, top = 8.dp), contentAlignment = Alignment.CenterEnd) {
                                Column(Modifier.clip(RoundedCornerShape(22.dp, 22.dp, 7.dp, 22.dp))
                                    .background(Brush.linearGradient(listOf(p.accentSoft, p.accentEnd.copy(.17f))))
                                    .padding(vertical = 11.dp, horizontal = 16.dp)) {
                                    node.arrayObjects("items").forEach { sub ->
                                        CoastNode(sub, fields, {}, onAction, onPick, onSubmitSelected)
                                    }
                                }
                            }
                        } else CoastNode(node, fields, {}, onAction, onPick, onSubmitSelected)
                    }
                }
            }
            if (menu.isNotEmpty()) {
                Box(Modifier.matchParentSize().background(p.page.copy(.19f))
                    .clickable(interactionSource = null, indication = null) { menu = "" })
                AssistantMenu(ui, input, fields, menu, Modifier.align(Alignment.BottomCenter),
                    onMenu = { menu = it }, onAction = { menu = ""; onAction(it) })
            }
        }
        if (blocked) ManualEntry(ui, empty, onAction)
        else Composer(ui, input, scope, fields, menu, { menu = it }, onAction, covered)
    }
}

@Composable
private fun ManualEntry(ui: JSONObject, empty: Boolean, onAction: (String) -> Unit) {
    val p = LocalCoastPalette.current
    Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp)
        .coastGlass(28.dp, .86f, 6.dp).padding(horizontal = 12.dp, vertical = 10.dp)) {
        Row(Modifier.fillMaxWidth().padding(start = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            BasicText(if (empty) "手动记录" else ui.optString("source"), Modifier.weight(1f),
                style = CoastType.body(p.ink, 15, FontWeight.SemiBold))
            BasicText(ui.optString("connectLabel"), Modifier.clip(CircleShape)
                .coastTactileClickable { onAction(ui.optString("connect")) }.padding(horizontal = 10.dp, vertical = 12.dp),
                style = CoastType.body(p.accent, 14, FontWeight.SemiBold))
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            for ((key, title, icon) in listOf(Triple("manualTask", "添加待办", "add"), Triple("manualNote", "随心记", "chatNew"))) {
                Row(Modifier.weight(1f).clip(CircleShape).background(p.accentSoft)
                    .coastTactileClickable { onAction(ui.optString(key)) }.heightIn(min = 48.dp).padding(6.dp),
                    horizontalArrangement = Arrangement.spacedBy(7.dp, Alignment.CenterHorizontally),
                    verticalAlignment = Alignment.CenterVertically) {
                    WebIcon(icon, p.accent, 18.dp)
                    BasicText(title, style = CoastType.body(p.accent, 15, FontWeight.SemiBold))
                }
            }
        }
    }
}

@Composable
private fun AssistantMenu(
    ui: JSONObject, input: JSONObject, fields: MutableMap<String, String>, menu: String,
    modifier: Modifier, onMenu: (String) -> Unit, onAction: (String) -> Unit
) {
    val p = LocalCoastPalette.current
    val value = fields["message"] ?: input.optString("t")
    val trigger = slash.find(value)
    val query = trigger?.groupValues?.get(1).orEmpty()
    val tools = menu == "tools"
    Column(modifier.fillMaxWidth().heightIn(max = 315.dp).padding(horizontal = 14.dp, vertical = 6.dp)
        .coastGlass(24.dp, if (android.os.Build.VERSION.SDK_INT >= 31) .76f else .99f, 12.dp).padding(horizontal = 10.dp, vertical = 6.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            BasicText(if (tools) "使用工具" else "添加到对话", Modifier.weight(1f).padding(start = 10.dp),
                style = CoastType.body(p.ink, 16, FontWeight.SemiBold))
            ChatIconButton("close", "关闭菜单", size = 17.dp, color = p.caption) { onMenu("") }
        }
        LazyColumn(Modifier.weight(1f, fill = false)) {
            if (tools) {
                val matches = ui.arrayObjects("tools").filter { t ->
                    listOf("id","label","example").any { t.optString(it).contains(query, ignoreCase = true) }
                }
                if (matches.isEmpty()) item {
                    BasicText("没有找到这个工具", Modifier.padding(14.dp), style = CoastType.body(p.caption, 14))
                }
                items(matches) { t ->
                    val icon = when(t.optString("id").substringBefore('.')) {
                        "today","tasks" -> "today"
                        "focus" -> "focus"
                        "goals","goal" -> "goals"
                        "ledger","bills" -> "ledger"
                        "notes" -> "notes"
                        "habits","habit" -> "habits"
                        "review" -> "meter"
                        else -> "spark"
                    }
                    MenuChoice(icon, t.optString("label"), t.optString("example")) {
                        if (trigger != null) fields["message"] = value.removeRange(trigger.range)
                        onAction(t.optString("a"))
                    }
                }
            } else {
                val mention = input.optString("mention")
                if (mention.isNotEmpty()) item { MenuChoice("layers","引用文件") { onAction(mention) } }
                item { MenuChoice("spark","使用工具") { onMenu("tools") } }
                if (ui.optString("share").isNotEmpty()) item {
                    val sharing = ui.optBoolean("sharing")
                    MenuChoice("chatShare", if (sharing) "停止共享日程" else "共享日程",
                        if (sharing) "当前会共享日程内容" else "仅在本次发送时提供日程") { onAction(ui.optString("share")) }
                }
                item { MenuChoice("settings","工具与会话设置") { onAction(ui.optString("settings")) } }
            }
        }
    }
}

@Composable
private fun MenuChoice(icon: String, title: String, note: String = "", action: () -> Unit) {
    val p = LocalCoastPalette.current
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(15.dp))
        .coastTactileClickable(onClick = action).padding(horizontal = 10.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(13.dp)) {
        WebIcon(icon, p.accent, 21.dp)
        Column(Modifier.weight(1f)) {
            BasicText(title, style = CoastType.body(p.ink, 15))
            if (note.isNotBlank()) BasicText(note, maxLines = 1, overflow = TextOverflow.Ellipsis,
                style = CoastType.caption(p.caption, 12))
        }
    }
}

private val slash = Regex("""(?<!\S)[/／]([^\s/／]{0,24})$""")

@Composable
private fun Composer(
    ui: JSONObject, input: JSONObject, scope: String, fields: MutableMap<String, String>,
    menu: String, onMenu: (String) -> Unit, onAction: (String) -> Unit, covered: Boolean
) {
    val p = LocalCoastPalette.current
    val mention = input.optString("mention")
    val initial = fields["message"] ?: input.optString("t")
    var value by remember(scope, covered) { mutableStateOf(TextFieldValue(initial, TextRange(initial.length))) }
    val notice = ui.optString("notice")
    val chips = ui.arrayObjects("chips")
    val send = (value.text.isNotBlank() || ui.optBoolean("canSendFile")) && !(menu == "tools" && slash.containsMatchIn(value.text))
    val running = ui.optBoolean("isRunning")
    if (notice.isNotEmpty()) BasicText(notice, modifier = Modifier.padding(horizontal = 21.dp, vertical = 4.dp),
        style = CoastType.caption(p.caption, 12))
    Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp).padding(top = 4.dp, bottom = 5.dp)
        .coastGlass(28.dp, .84f, 9.dp).padding(horizontal = 9.dp, vertical = 8.dp)) {
        if (chips.isNotEmpty()) {
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                chips.forEach { chip ->
                    val edit = chip.optString("edit")
                    val expand = chip.optBoolean("expand")
                    Row(Modifier.clip(RoundedCornerShape(13.dp)).background(p.accentSoft), verticalAlignment = Alignment.CenterVertically) {
                        Row(Modifier.then(if (edit.isNotEmpty() || expand) Modifier.coastTactileClickable {
                            onAction(edit.ifEmpty { chip.optString("a") })
                        } else Modifier).padding(start = 10.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            WebIcon(chip.optString("icon"), p.accent, 15.dp)
                            BasicText(chip.optString("t"), Modifier.widthIn(max = 162.dp), style = CoastType.body(p.accent, 13),
                                maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        ChatIconButton(if (expand) "down" else "close", if (expand) "管理引用" else "移除",
                            Modifier.size(36.dp), color = p.accent, size = 15.dp) { onAction(chip.optString("a")) }
                    }
                }
            }
        }
        BasicTextField(value = value, onValueChange = { next ->
            if (next.text.length > input.optInt("max", 1000)) return@BasicTextField
            val inserted = next.text.length == value.text.length + 1 && next.selection.end == next.text.length
            value = next
            fields["message"] = next.text
            val at = next.text.lastOrNull()
            when {
                inserted && mention.isNotEmpty() && (at == '@' || at == '＠') &&
                    (next.text.length == 1 || !next.text[next.text.lastIndex - 1].isLetterOrDigit() ||
                        next.text[next.text.lastIndex - 1].code > 127) -> { onMenu(""); onAction(mention) }
                slash.containsMatchIn(next.text) -> onMenu("tools")
                menu.isNotEmpty() -> onMenu("")
            }
        }, readOnly = covered, textStyle = CoastType.body(p.ink, 16, FontWeight.Normal).copy(lineHeight = 22.sp),
            maxLines = 5, cursorBrush = SolidColor(p.accent), modifier = Modifier.fillMaxWidth()
                .heightIn(min = 42.dp).semantics { contentDescription = "发消息" },
            decorationBox = { field ->
                Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 9.dp), contentAlignment = Alignment.CenterStart) {
                    if (value.text.isEmpty()) BasicText(input.optString("hint"), style = CoastType.body(p.caption, 15, FontWeight.Normal))
                    field()
                }
            })
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            ChatIconButton("add", "添加到对话", Modifier.size(40.dp).background(p.soft, CircleShape)) {
                onMenu(if (menu == "add") "" else "add")
            }
            Shortcut("/", "使用工具", menu == "tools") { onMenu(if (menu == "tools") "" else "tools") }
            if (mention.isNotEmpty()) Shortcut("@", "引用文件", false) { onMenu(""); onAction(mention) }
            Row(Modifier.weight(1f).heightIn(min = 42.dp).clip(CircleShape).coastTactileClickable {
                onMenu(""); onAction(ui.optString(if (running) "supplement" else "model"))
            }.padding(horizontal = 5.dp), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)) {
                if (ui.optBoolean("sharing")) WebIcon("chatShare", p.accent, 15.dp)
                BasicText(if (running) "插入补充" else ui.optString("source"), Modifier.weight(1f, fill = false),
                    style = CoastType.caption(p.caption, 13), maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (!running) WebIcon("down", p.caption, 13.dp)
            }
            val enabled = send && !covered
            val label = if (running) "排队" else "发送"
            Box(Modifier.size(42.dp).clip(CircleShape)
                .background(Brush.linearGradient(if (enabled) listOf(p.accentEnd, p.accent)
                    else listOf(p.accentEnd.copy(.32f), p.accent.copy(.43f))))
                .semantics { contentDescription = label }
                .coastTactileClickable(enabled = enabled, onClickLabel = label) {
                    onMenu(""); onAction(ui.optString("send"))
                }, contentAlignment = Alignment.Center) {
                WebIcon("chatSend", if (enabled) p.onAccent else p.ink.copy(.67f), 22.dp)
            }
        }
    }
}

@Composable
private fun Shortcut(text: String, label: String, active: Boolean, action: () -> Unit) {
    val p = LocalCoastPalette.current
    Box(Modifier.size(40.dp).clip(CircleShape).background(if (active) p.accentSoft else Color.Transparent)
        .semantics { contentDescription = label }.coastTactileClickable(onClickLabel = label, onClick = action),
        contentAlignment = Alignment.Center) {
        BasicText(text, style = CoastType.body(if (active) p.accent else p.ink, 19, FontWeight.Medium))
    }
}

// Android provides the normal selection handles and copy toolbar. Use the exact UTF-16
// range in the same text that the reference validator reads. No clipboard round-trip.
@Composable
internal fun SelectableReply(text: String, style: TextStyle, modifier: Modifier, add: (String) -> Unit) {
    val p = LocalCoastPalette.current
    val focusManager = LocalFocusManager.current
    var value by remember(text) { mutableStateOf(TextFieldValue(text)) }
    Column(modifier) {
        BasicTextField(value, { value = it }, readOnly = true, textStyle = style)
        val range = value.selection
        if (!range.collapsed) {
            Row(Modifier.padding(top = 6.dp).coastGlass(20.dp, .9f, 2.dp)
                .coastTactileClickable {
                    add("${range.min}:${range.max}")
                    value = TextFieldValue(text)
                    focusManager.clearFocus()
                }.padding(horizontal = 13.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                WebIcon("chatQuote", p.accent, 15.dp)
                BasicText("添加到对话", style = CoastType.body(p.accent, 13))
            }
        }
    }
}
