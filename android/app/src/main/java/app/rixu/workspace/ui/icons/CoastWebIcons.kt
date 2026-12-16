package app.rixu.workspace.ui.icons

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// Same 24-unit curves as public/app.js. Parse only icons on screen.
private fun curves(name: String): String = when (name) {
    "coast" -> "M2 16q3-3 6 0t6 0 7 0M3 20q3-2 6 0t6 0 6 0M5 12a7 7 0 0 1 14 0M12 2v1M3 5l1 1m16 0 1-1"
    "pulse" -> "M2 13h4l3-9 5 16 3-12 2 5h3"
    "paper" -> "M5 4h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5zM3 8h4m-4 5h4m-4 5h4m3-9h6m-6 4h4"
    "layers" -> "m2 8 10-5 10 5-10 5zm0 4 10 5 10-5M2 16l10 5 10-5"
    "down" -> "m6 9 6 6 6-6"
    "grid" -> "M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z"
    "spark" -> "m10 4 1.8 5.2L17 11l-5.2 1.8L10 18l-1.8-5.2L3 11l5.2-1.8zM19 2v5m-2.5-2.5h5M18 16v6m-3-3h6"
    "focus" -> "M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0"
    "shuffle" -> "M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-7q1-2 3-2h3m-3-3 3 3-3 3"
    "filter" -> "M4 6h10m4 0h2M4 12h2m4 0h10M4 18h8m4 0h4M14 4v4M10 10v4m6 2v4"
    "return" -> "M20 5v8H4m6-6-6 6 6 6"
    "today" -> "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm12-4v4M8 3v4m-4 4h16 M8 15h2v2H8z"
    "tasks" -> "M3.5 5.5L5 7l2.5-2.5m-4 7L5 13l2.5-2.5m-4 7L5 19l2.5-2.5M11 6h9m-9 6h9m-9 6h9"
    "notes" -> "M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zm4 2h6m-6 4h6m-6 4h4"
    "assistant" -> "M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-5l-5 3v-3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM9.5 9h.01m4.99 0h.01 M9.5 13a3.5 3.5 0 0 0 5 0"
    "ledger" -> "M17 8V5a1 1 0 0 0-1-1H6a2 2 0 0 0 0 4h12a1 1 0 0 1 1 1v3m0 4v3a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V6 M20 12v4h-4a2 2 0 0 1 0-4z"
    "settings" -> "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37c1 .608 2.296.07 2.572-1.065 M9 12a3 3 0 1 0 6 0a3 3 0 0 0-6 0"
    "goals" -> "M5 14h14l-4.5-4.5L19 5H5v16"
    "habits" -> "M12 21v-6C12 9 15 5 22 4c0 7-3 11-10 11ZM12 18C6 18 3 15 2 9c6 0 10 3 10 9ZM7 21h10"
    "admin" -> "M5 4h4a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1m0 12h4a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1m10-4h4a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1m0-8h4a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1"
    "add" -> "M12 5v14m-7-7h14"
    "chatMenu" -> "M3.5 8h17m-17 8h10"
    "chatModel" -> "M3 7.4 12 3l9 4.4L12 12 3 7.4Z M3 12l9 4.5 9-4.5 M3 17l9 4.5 9-4.5"
    "chatShare" -> "M12 3c3 2 5 2.5 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6c3-.5 5-1 8-3Z M8.5 12 2.3 2.3 4.7-5"
    "chatNew" -> "M12 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-5 M10 14l.6-3 7.7-7.7a1.7 1.7 0 0 1 2.4 2.4L13 13.4z"
    "chatPrivate" -> "M10 3.2a9 9 0 0 1 4 0m3.4 1.6a9 9 0 0 1 2.4 2.7m1.1 3.6a9 9 0 0 1-.4 3.7m-1.9 3.1a9 9 0 0 1-3 2.2m-3.5.9a9 9 0 0 1-4-.9L3 21l1.3-4.4M3.1 13a9 9 0 0 1 .4-3.7m1.8-3.2 1.6-1.5"
    "chatSend" -> "M12 20V4m-7 7 7-7 7 7"
    "chatCopy" -> "M11 8h7a2.5 2.5 0 0 1 2.5 2.5V18a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 8.5 18v-7.5A2.5 2.5 0 0 1 11 8z M5 15.5A2.5 2.5 0 0 1 3.5 13V6A2.5 2.5 0 0 1 6 3.5h7A2.5 2.5 0 0 1 15.5 5"
    "chatQuote" -> "M4 14v-3a6 6 0 0 1 5-6M4 12h6v7H4z M14 14v-3a6 6 0 0 1 5-6M14 12h6v7h-6z"
    "chatNote" -> "M7 4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-2l-3 2.6L9 19H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z M8 9h8m-8 4h5"
    "meter" -> "M4 19h16 M6 15v-4 M12 15V5 M18 15V8"
    "chatSearch" -> "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5l5 5"
    "chatTrash" -> "M4 6h16m-11 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 6l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13m-8 4v7m4-7v7"
    "pencil" -> "M4 20h4L18.5 9.5a2.828 2.828 0 1 0-4-4L4 16zm9.5-13.5l4 4"
    "check" -> "m5 12l5 5L20 7"
    "rearrange" -> "M11.795 21H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4 M14 18a4 4 0 1 0 8 0a4 4 0 1 0-8 0m1-15v4M7 3v4m-4 4h16 M18 16.496V18l1 1"
    "retry" -> "M20 11A8.1 8.1 0 0 0 4.5 9M4 5v4h4m-4 4a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"
    "play" -> "M7 4v16l13-8z"
    "pause" -> "M6 6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zm8 0a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1z"
    "stop" -> "M5 7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"
    "send" -> "M10 14L21 3m0 0l-6.5 18a.55.55 0 0 1-1 0L10 14l-7-3.5a.55.55 0 0 1 0-1z"
    "close" -> "M18 6L6 18M6 6l12 12"
    "arrow" -> "m9 6l6 6l-6 6"
    "diagonal" -> "M5 19 18 6M7 6h11v11"
    "book" -> "M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0M3 6v13m9-13v13m9-13v13"
    "clock" -> "M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0 M12 7v5l3 3"
    "lock" -> "M5 13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z M11 16a1 1 0 1 0 2 0a1 1 0 0 0-2 0m-3-5V7a4 4 0 1 1 8 0v4"
    "sun" -> "M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0m-5 0h1m8-9v1m8 8h1m-9 8v1M5.6 5.6l.7.7m12.1-.7l-.7.7m0 11.4l.7.7m-12.1-.7l-.7.7"
    "moon" -> "M12 3h.393a7.5 7.5 0 0 0 7.92 12.446A9 9 0 1 1 12 2.992z"
    "info" -> "M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0m9-3h.01 M11 12h1v4h1"
    "income" -> "M3 12a9 9 0 1 0 18 0a9 9 0 0 0-18 0m6 0h6m-3-3v6"
    "expense" -> "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0m6 0h6"
    else -> ""
}

@Composable
internal fun WebIcon(name: String, color: Color, size: Dp = 22.dp) {
    val path = remember(name) { PathParser().parsePathString(curves(name)).toPath() }
    Canvas(Modifier.size(size)) {
        scale(this.size.minDimension / 24f, pivot = Offset.Zero) {
            drawPath(path, color, style = Stroke(1.85f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}

private enum class Paint { BASE, LIGHT, WHITE, LINE, STEM, GOLD }
private class Part(data: String, val paint: Paint = Paint.BASE, val alpha: Float = 1f, val angle: Float = 0f) {
    val path = PathParser().parsePathString(data).toPath()
}

// The fixed illustrated set from the Coast review sheet, in More menu order.
private val hues = intArrayOf(213, 34, 162, 353, 142, 210, 195, 250, 319, 214)
private fun artwork(index: Int): List<Part> = when (index) {
    0 -> listOf( // files
        Part("M3 6Q3 4 5 4H10L13 7H19Q21 7 21 9V18Q21 20 19 20H5Q3 20 3 18Z"),
        Part("M5 8H19V16H5Z", Paint.WHITE, alpha = 0.85f),
        Part("M2 11Q2 10 4 10H21Q23 10 22 13L21 19Q21 20 19 20H5Q3 20 3 18Z", Paint.LIGHT)
    )
    1 -> listOf( // notes
        Part("M8 2H16Q20 2 20 6V18Q20 22 16 22H8Q4 22 4 18V6Q4 2 8 2Z"),
        Part("M8 8h8M8 12h6m-6 4h4", Paint.LINE),
        Part("M14 22v-4q0-2 2-2h4Z", Paint.WHITE, alpha = 0.55f)
    )
    2 -> listOf( // ledger
        Part("M6 4H16Q19 4 19 7V17Q19 20 16 20H6Q3 20 3 17V7Q3 4 6 4Z", angle = -12f),
        Part("M6 7H18Q22 7 22 11V17Q22 21 18 21H6Q2 21 2 17V11Q2 7 6 7Z", Paint.LIGHT),
        Part("M16.5 11H19.5Q22 11 22 13.5V14.5Q22 17 19.5 17H16.5Q14 17 14 14.5V13.5Q14 11 16.5 11Z", Paint.WHITE),
        Part("M15.9 14a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0Z")
    )
    3 -> listOf( // goals
        Part("M5 21V3", Paint.STEM),
        Part("M5 4Q9 1 14 4Q18 6 22 3L21 14Q17 17 13 15Q8 13 5 15Z"),
        Part("m10 9 2 2 4-4", Paint.LINE)
    )
    4 -> listOf( // habits
        Part("M11 16Q11 4 22 3Q23 16 11 16M11 19Q1 20 2 9Q12 9 11 19"),
        Part("M12 21v-6l5-6", Paint.STEM)
    )
    5 -> listOf( // calendar
        Part("M7 4H17Q22 4 22 9V17Q22 22 17 22H7Q2 22 2 17V9Q2 4 7 4Z"),
        Part("M3 10H21M8 4v2m8-2v2", Paint.LINE),
        Part("M8 14h3v3H8zm6 0h3v3h-3z", Paint.WHITE)
    )
    6 -> listOf( // history
        Part("M2 11A10 9 0 1 1 9 20L4 22L5 18Q2 15 2 11"),
        Part("M7 11h.2m4.8 0h.2m4.8 0h.2", Paint.LINE)
    )
    7 -> listOf( // model
        Part("M1 7 12 1 23 7 12 13Z"),
        Part("M1 12 4 10.4 12 15 20 10.4 23 12 12 18Z", alpha = 0.8f),
        Part("M1 17 4 15.4 12 20 20 15.4 23 17 12 23Z", alpha = 0.56f)
    )
    8 -> listOf( // roles
        Part("M5 8a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z"),
        Part("M1 21Q2 14 11 14T21 21Z"),
        Part("M19 6 20.5 10 24 11.5 20.5 13 19 17 17.5 13 14 11.5 17.5 10Z", Paint.GOLD)
    )
    9 -> listOf( // settings
        Part("M10 1H14L15 4 18 3 21 6 20 9 23 10V14L20 15 21 18 18 21 15 20 14 23H10L9 20 6 21 3 18 4 15 1 14V10L4 9 3 6 6 3 9 4Z"),
        Part("M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z", Paint.WHITE),
        Part("M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z")
    )
    else -> emptyList()
}

@Composable
internal fun MenuArtwork(name: String) {
    val index = when (name) {
        "files" -> 0
        "notes" -> 1
        "ledger" -> 2
        "goals" -> 3
        "habits" -> 4
        "calendar" -> 5
        "history" -> 6
        "model" -> 7
        "roles" -> 8
        "settings" -> 9
        else -> return
    }
    val parts = remember(index) { artwork(index) }
    val hue = hues[index].toFloat()
    val tint = Color.hsl(hue, .88f, .55f)
    val shape = RoundedCornerShape(14.dp)
    Box(
        Modifier.size(42.dp).background(Brush.verticalGradient(listOf(tint.copy(.07f), tint.copy(.16f))), shape)
            .border(.7.dp, tint.copy(.09f), shape),
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.size(28.dp)) {
            fun gradient(top: Float, bottom: Float) = Brush.linearGradient(
                listOf(Color.hsl(hue - 11f, .97f, top), Color.hsl(hue + 6f, .8f, bottom)),
                Offset(7f, 3f), Offset(15f, 22f)
            )
            val base = gradient(.69f, .43f)
            val light = gradient(.74f, .51f)
            val stroke = Stroke(2f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            scale(size.minDimension / 24f, pivot = Offset.Zero) {
                for (part in parts) rotate(part.angle, Offset(11f, 12f)) {
                    when (part.paint) {
                        Paint.BASE -> drawPath(part.path, base, part.alpha)
                        Paint.LIGHT -> drawPath(part.path, light)
                        Paint.WHITE -> drawPath(part.path, Color.White, part.alpha)
                        Paint.GOLD -> drawPath(part.path, Color(0xFFFFB65B))
                        Paint.LINE -> drawPath(part.path, Color.White, style = stroke)
                        Paint.STEM -> drawPath(part.path, base, style = stroke)
                    }
                }
            }
        }
    }
}

