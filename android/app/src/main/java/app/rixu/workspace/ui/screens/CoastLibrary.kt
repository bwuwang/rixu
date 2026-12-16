package app.rixu.workspace.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.rixu.workspace.ui.components.*
import app.rixu.workspace.ui.icons.*
import app.rixu.workspace.ui.theme.*
import org.json.JSONObject

@Composable
internal fun LibraryEmpty(title: String, hint: String, loading: Boolean = false) {
    val p = LocalCoastPalette.current
    Column(Modifier.fillMaxWidth().coastGlass(26.dp, .72f).padding(horizontal = 18.dp, vertical = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        CoastIllustration(CoastSpot.COMPASS, Modifier.size(110.dp))
        BasicText(title, style = CoastType.title(p.ink, 18).copy(textAlign = TextAlign.Center))
        BasicText(hint, style = CoastType.body(p.caption, 13, FontWeight.Normal).copy(textAlign = TextAlign.Center))
        if (loading) LinearProgressIndicator(modifier = Modifier.padding(top = 8.dp).width(116.dp),
            color = p.accent, trackColor = p.accentSoft)
    }
}

@Composable
internal fun LibraryFile(node: JSONObject, modifier: Modifier, action: (String) -> Unit) {
    val p = LocalCoastPalette.current
    val text = node.arrayObjects("items").first().arrayObjects("items")
    val attach = node.optJSONObject("attach")
    val open = node.optString("a")
    val icon = when (node.optString("fileKind")) {
        "csv", "xlsx", "xls", "tsv" -> "ledger"
        "docx", "doc" -> "files"
        "md", "txt" -> "notes"
        else -> "model"
    }
    Row(modifier.fillMaxWidth().coastGlass(22.dp, .77f).padding(7.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).clip(CoastShapes.Control).then(
            if (open.isEmpty()) Modifier else Modifier.coastTactileClickable(onClickLabel = "预览") { action(open) }
        ).padding(horizontal = 7.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            MenuArtwork(icon)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                BasicText(text[0].optString("t"), maxLines = if (open.isEmpty()) 4 else 2, overflow = TextOverflow.Ellipsis,
                    style = CoastType.body(p.ink, 15, FontWeight.SemiBold))
                text.getOrNull(1)?.let { BasicText(it.optString("t"), style = CoastType.caption(p.caption, 12)) }
            }
        }
        if (attach != null) {
            BasicText("引用", Modifier.clip(CircleShape).background(p.accentSoft)
                .coastTactileClickable { action(attach.optString("a")) }.padding(horizontal = 15.dp, vertical = 12.dp),
                style = CoastType.body(p.accent, 14, FontWeight.SemiBold))
        } else if (open.isNotEmpty()) {
            ChatIconButton("arrow", "预览文件", color = p.caption, size = 18.dp) { action(open) }
        }
    }
}
