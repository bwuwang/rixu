package app.rixu.workspace.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.rixu.workspace.ui.components.coastGlass
import app.rixu.workspace.ui.icons.WebIcon
import app.rixu.workspace.ui.theme.*
import org.json.JSONObject

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CoastChoiceSheet(frame: JSONObject, action: (String) -> Unit) {
    val spec = frame.getJSONObject("choiceSheet")
    val title = spec.optString("title")
    val kind = spec.optString("kind")
    val p = LocalCoastPalette.current
    val options = remember(frame) { frame.arrayObjects("body") }
    val height = LocalConfiguration.current.screenHeightDp.dp
    var query by remember(frame.optString("key")) { mutableStateOf("") }
    val visible = remember(options, query) {
        if (query.isBlank()) options else options.filter {
            it.optString("t").contains(query.trim(), true) || it.optString("detail").contains(query.trim(), true)
        }
    }
    val close = { action(spec.optString("close")) }
    ModalBottomSheet(
        onDismissRequest = close, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Color.Transparent, scrimColor = Color.Black.copy(if (p.isDark) .31f else .16f),
        shape = RectangleShape, dragHandle = null
    ) {
        Column(Modifier.fillMaxWidth().heightIn(max = height * .82f).navigationBarsPadding().imePadding()
            .padding(horizontal = 12.dp, vertical = 10.dp).coastGlass(29.dp, .94f, 8.dp)
            .padding(horizontal = 12.dp).padding(top = 9.dp, bottom = 14.dp)) {
            Spacer(Modifier.align(Alignment.CenterHorizontally).size(36.dp, 4.dp).background(p.caption.copy(.26f), CircleShape))
            Row(Modifier.fillMaxWidth().padding(start = 9.dp, top = 6.dp, bottom = 8.dp),
                verticalAlignment = Alignment.CenterVertically) {
                BasicText(title, Modifier.weight(1f).semantics { heading() }, style = CoastType.title(p.ink, 20))
                ChatIconButton("close", "关闭", Modifier.size(40.dp).background(p.soft, CircleShape), size = 18.dp, onClick = close)
            }
            if (options.size > 8) {
                Row(Modifier.padding(bottom = 8.dp).fillMaxWidth().clip(CircleShape).background(p.soft)
                    .heightIn(min = 46.dp).padding(horizontal = 14.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    WebIcon("chatSearch", p.caption, 19.dp)
                    BasicTextField(query, {query = it.take(100)}, Modifier.weight(1f).semantics { contentDescription = "搜索选项" },
                        singleLine = true, cursorBrush = SolidColor(p.accent), textStyle = CoastType.body(p.ink),
                        decorationBox = { field ->
                            Box { if (query.isEmpty()) BasicText("搜索选项", style = CoastType.body(p.caption, 14)); field() }
                        })
                    if (query.isNotEmpty()) ChatIconButton("close", "清除搜索", size = 16.dp) { query = "" }
                }
            }
            val list = key(query) { rememberLazyListState(visible.indexOfFirst { it.optBoolean("active") }.coerceAtLeast(0)) }
            LazyColumn(Modifier.fillMaxWidth().weight(1f, false).selectableGroup(), state = list,
                verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (visible.isEmpty()) item {
                    BasicText(if (options.isEmpty()) "暂无可选项" else "没有匹配的选项",
                        Modifier.padding(20.dp), style = CoastType.body(p.caption, 14))
                }
                items(visible, key = { it.optInt("number") }) { option -> CoastChoiceRow(option, kind, action) }
            }
        }
    }
}

@Composable
internal fun CoastChoiceRow(node: JSONObject, kind: String, action: (String) -> Unit) {
    val p = LocalCoastPalette.current
    val checked = node.optBoolean("active")
    val icon = node.optString("glyph")
    val detail = node.optString("detail")
    val tone = when (node.optInt("number") % 5) {
        1 -> p.accent
        2 -> p.success
        3 -> p.warning
        4 -> if (p.isDark) Color(0xFFC3ACFF) else Color(0xFF7656B9)
        else -> p.caption
    }
    val shape = RoundedCornerShape(18.dp)
    Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).clip(shape)
        .then(if (checked) Modifier.background(Brush.linearGradient(listOf(p.accentSoft, p.accentEnd.copy(.12f))))
            .border(1.dp, p.accent.copy(.21f), shape) else Modifier)
        .semantics { selected = checked }
        .coastTactileClickable(role = Role.RadioButton) { action(node.optString("a")) }
        .padding(horizontal = 13.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (icon.isNotBlank()) {
            Box(Modifier.size(if (kind == "role") 42.dp else 36.dp)
                .background(tone.copy(.12f), if (kind == "role") CircleShape else RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center) { WebIcon(icon, tone, 20.dp) }
        } else if (kind == "category") Spacer(Modifier.size(10.dp).background(tone, CircleShape))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            BasicText(node.optString("t"), style = CoastType.body(if (checked) p.accent else p.ink, 16,
                if (checked) FontWeight.SemiBold else FontWeight.Medium))
            if (detail.isNotBlank()) BasicText(detail, maxLines = 3, overflow = TextOverflow.Ellipsis,
                style = CoastType.caption(p.caption, 13))
        }
        Box(Modifier.size(22.dp).then(if (checked) Modifier.background(p.accent, CircleShape)
            else Modifier.border(1.3.dp, p.caption.copy(.36f), CircleShape)), contentAlignment = Alignment.Center) {
            if (checked) WebIcon("check", p.onAccent, 16.dp)
        }
    }
}

@Composable
internal fun ChoiceField(node: JSONObject, modifier: Modifier, action: (String) -> Unit) {
    val p = LocalCoastPalette.current
    val text = node.arrayObjects("items").first().arrayObjects("items")
    Row(modifier.fillMaxWidth().coastGlass(19.dp, .78f)
        .coastTactileClickable { action(node.optString("a")) }
        .heightIn(min = 54.dp).padding(horizontal = 14.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
        WebIcon(node.optString("choiceField"), p.accent, 19.dp)
        BasicText(text.first().optString("t"), style = CoastType.body(p.ink, 15))
        Spacer(Modifier.weight(1f))
        BasicText(text.getOrNull(1)?.optString("t") ?: "请选择", Modifier.weight(2.5f, false),
            maxLines = 2, overflow = TextOverflow.Ellipsis, style = CoastType.body(p.accent, 14))
        WebIcon("down", p.caption, 16.dp)
    }
}
