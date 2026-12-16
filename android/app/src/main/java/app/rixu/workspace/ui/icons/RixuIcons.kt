package app.rixu.workspace.ui.icons

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Phosphor-inspired unified geometric rounded vector icon set for Rixu Coast Pure Edition.
 * Supports Regular (unselected), Fill (selected), and Duotone (soft tinted depth) weights
 * with zero external font/icon bloat.
 */
enum class CoastIconKind {
    TODAY, TASKS, ADD, ASSISTANT, MORE,
    NOTE, SUN, SUNSET, MOON,
    CHEVRON_LEFT, CHEVRON_RIGHT, BACK,
    PLAY, SPARKLE, FILTER, GOALS, HABITS, CHECK, CIRCLE, CALENDAR, CLOCK
}

@Composable
fun CoastIcon(
    kind: CoastIconKind,
    tint: Color,
    modifier: Modifier = Modifier,
    size: Dp = 20.dp,
    filled: Boolean = false,
    duotoneAlpha: Float = 0.18f
) = CoastIcon(kind, { tint }, modifier, size, filled, duotoneAlpha)

@Composable
fun CoastIcon(
    kind: CoastIconKind,
    tintProvider: () -> Color,
    modifier: Modifier = Modifier,
    size: Dp = 20.dp,
    filled: Boolean = false,
    duotoneAlpha: Float = 0.18f
) {
    Canvas(modifier.size(size)) {
        val tint = tintProvider()
        val u = this.size.minDimension / 24f
        val stroke = Stroke(width = 1.9f * u, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val thinStroke = Stroke(width = 1.6f * u, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val duotone = tint.copy(alpha = if (filled) 0.24f else duotoneAlpha)

        when (kind) {
            CoastIconKind.TODAY, CoastIconKind.CALENDAR -> {
                if (filled) {
                    drawRoundRect(tint, Offset(3 * u, 5 * u), Size(18 * u, 16 * u), CornerRadius(4 * u, 4 * u))
                    drawLine(tint, Offset(8 * u, 2.8f * u), Offset(8 * u, 6.2f * u), 2.1f * u, StrokeCap.Round)
                    drawLine(tint, Offset(16 * u, 2.8f * u), Offset(16 * u, 6.2f * u), 2.1f * u, StrokeCap.Round)
                    drawCircle(Color.White.copy(alpha = 0.92f), 1.6f * u, Offset(9.2f * u, 14 * u))
                    drawCircle(Color.White.copy(alpha = 0.65f), 1.6f * u, Offset(14.8f * u, 14 * u))
                } else {
                    drawRoundRect(duotone, Offset(3.5f * u, 9.5f * u), Size(17 * u, 11 * u), CornerRadius(3.5f * u, 3.5f * u))
                    drawRoundRect(tint, Offset(3.5f * u, 5 * u), Size(17 * u, 15.5f * u), CornerRadius(4 * u, 4 * u), style = stroke)
                    drawLine(tint, Offset(3.5f * u, 9.8f * u), Offset(20.5f * u, 9.8f * u), 1.6f * u, StrokeCap.Round)
                    drawLine(tint, Offset(8 * u, 3 * u), Offset(8 * u, 6.5f * u), 1.9f * u, StrokeCap.Round)
                    drawLine(tint, Offset(16 * u, 3 * u), Offset(16 * u, 6.5f * u), 1.9f * u, StrokeCap.Round)
                }
            }

            CoastIconKind.TASKS -> {
                val ys = listOf(6.5f, 12f, 17.5f)
                ys.forEachIndexed { idx, y ->
                    if (filled && idx == 0) {
                        drawCircle(tint, 2.4f * u, Offset(5.5f * u, y * u))
                    } else {
                        drawCircle(duotone, 2.1f * u, Offset(5.5f * u, y * u))
                        drawCircle(tint, 2.1f * u, Offset(5.5f * u, y * u), style = thinStroke)
                    }
                    drawLine(tint, Offset(10.5f * u, y * u), Offset(20.5f * u, y * u), (if (filled) 2.2f else 1.85f) * u, StrokeCap.Round)
                }
            }

            CoastIconKind.ADD -> {
                drawLine(tint, Offset(12 * u, 5 * u), Offset(12 * u, 19 * u), 2.4f * u, StrokeCap.Round)
                drawLine(tint, Offset(5 * u, 12 * u), Offset(19 * u, 12 * u), 2.4f * u, StrokeCap.Round)
            }

            CoastIconKind.ASSISTANT, CoastIconKind.SPARKLE -> {
                val star = Path().apply {
                    moveTo(12 * u, 2.5f * u)
                    quadraticTo(13.2f * u, 9.8f * u, 21.5f * u, 12 * u)
                    quadraticTo(13.2f * u, 14.2f * u, 12 * u, 21.5f * u)
                    quadraticTo(10.8f * u, 14.2f * u, 2.5f * u, 12 * u)
                    quadraticTo(10.8f * u, 9.8f * u, 12 * u, 2.5f * u)
                    close()
                }
                if (filled) {
                    drawPath(star, tint, style = Fill)
                } else {
                    drawPath(star, duotone, style = Fill)
                    drawPath(star, tint, style = stroke)
                }
            }

            CoastIconKind.MORE -> {
                val coords = listOf(4f to 4f, 13.5f to 4f, 4f to 13.5f, 13.5f to 13.5f)
                coords.forEach { (x, y) ->
                    if (filled) {
                        drawRoundRect(tint, Offset(x * u, y * u), Size(6.5f * u, 6.5f * u), CornerRadius(2.2f * u, 2.2f * u))
                    } else {
                        drawRoundRect(duotone, Offset(x * u, y * u), Size(6.5f * u, 6.5f * u), CornerRadius(2.2f * u, 2.2f * u))
                        drawRoundRect(tint, Offset(x * u, y * u), Size(6.5f * u, 6.5f * u), CornerRadius(2.2f * u, 2.2f * u), style = stroke)
                    }
                }
            }

            CoastIconKind.NOTE -> {
                val pen = Path().apply {
                    moveTo(15.6f * u, 4.4f * u)
                    lineTo(19.6f * u, 8.4f * u)
                    lineTo(9.2f * u, 18.8f * u)
                    lineTo(4.5f * u, 19.5f * u)
                    lineTo(5.2f * u, 14.8f * u)
                    close()
                }
                drawPath(pen, if (filled) tint else duotone, style = Fill)
                if (!filled) drawPath(pen, tint, style = stroke)
            }

            CoastIconKind.SUN -> {
                drawCircle(duotone, 4.4f * u, Offset(12 * u, 12 * u))
                drawCircle(tint, 4.4f * u, Offset(12 * u, 12 * u), style = stroke)
                val rays = listOf(
                    12f to 2.8f to (12f to 4.8f),
                    12f to 19.2f to (12f to 21.2f),
                    2.8f to 12f to (4.8f to 12f),
                    19.2f to 12f to (21.2f to 12f),
                    5.4f to 5.4f to (6.9f to 6.9f),
                    17.1f to 17.1f to (18.6f to 18.6f),
                    18.6f to 5.4f to (17.1f to 6.9f),
                    6.9f to 17.1f to (5.4f to 18.6f)
                )
                rays.forEach { (a, b) ->
                    drawLine(tint, Offset(a.first * u, a.second * u), Offset(b.first * u, b.second * u), 1.85f * u, StrokeCap.Round)
                }
            }

            CoastIconKind.SUNSET -> {
                drawLine(tint, Offset(3.5f * u, 16.5f * u), Offset(20.5f * u, 16.5f * u), 1.9f * u, StrokeCap.Round)
                drawLine(tint, Offset(6.5f * u, 19.8f * u), Offset(17.5f * u, 19.8f * u), 1.6f * u, StrokeCap.Round)
                val dome = Path().apply {
                    moveTo(7 * u, 16.5f * u)
                    quadraticTo(7 * u, 10.5f * u, 12 * u, 10.5f * u)
                    quadraticTo(17 * u, 10.5f * u, 17 * u, 16.5f * u)
                    close()
                }
                drawPath(dome, duotone)
                drawPath(dome, tint, style = stroke)
                drawLine(tint, Offset(12 * u, 5 * u), Offset(12 * u, 7.3f * u), 1.8f * u, StrokeCap.Round)
            }

            CoastIconKind.MOON -> {
                val crescent = Path().apply {
                    moveTo(19.5f * u, 14.5f * u)
                    cubicTo(17.6f * u, 18.6f * u, 12.6f * u, 20.4f * u, 8.4f * u, 18.5f * u)
                    cubicTo(4.4f * u, 16.6f * u, 2.8f * u, 11.7f * u, 4.9f * u, 7.7f * u)
                    cubicTo(6.1f * u, 5.4f * u, 8.3f * u, 3.9f * u, 10.8f * u, 3.6f * u)
                    cubicTo(9.1f * u, 6.8f * u, 9.8f * u, 11f * u, 12.6f * u, 13.4f * u)
                    cubicTo(14.6f * u, 15.1f * u, 17.2f * u, 15.5f * u, 19.5f * u, 14.5f * u)
                    close()
                }
                drawPath(crescent, if (filled) tint else duotone)
                if (!filled) drawPath(crescent, tint, style = stroke)
            }

            CoastIconKind.CHEVRON_LEFT, CoastIconKind.BACK -> {
                val p = Path().apply {
                    moveTo(14.8f * u, 6 * u)
                    lineTo(8.8f * u, 12 * u)
                    lineTo(14.8f * u, 18 * u)
                }
                drawPath(p, tint, style = stroke)
            }

            CoastIconKind.CHEVRON_RIGHT -> {
                val p = Path().apply {
                    moveTo(9.2f * u, 6 * u)
                    lineTo(15.2f * u, 12 * u)
                    lineTo(9.2f * u, 18 * u)
                }
                drawPath(p, tint, style = stroke)
            }

            CoastIconKind.PLAY -> {
                val tri = Path().apply {
                    moveTo(7.5f * u, 5.5f * u)
                    lineTo(18.5f * u, 12 * u)
                    lineTo(7.5f * u, 18.5f * u)
                    close()
                }
                drawPath(tri, tint, style = Fill)
            }

            CoastIconKind.FILTER -> {
                drawLine(tint, Offset(4 * u, 7 * u), Offset(20 * u, 7 * u), 1.9f * u, StrokeCap.Round)
                drawLine(tint, Offset(7 * u, 12 * u), Offset(17 * u, 12 * u), 1.9f * u, StrokeCap.Round)
                drawLine(tint, Offset(10 * u, 17 * u), Offset(14 * u, 17 * u), 1.9f * u, StrokeCap.Round)
            }

            CoastIconKind.GOALS -> {
                val flag = Path().apply {
                    moveTo(6 * u, 4.5f * u)
                    quadraticTo(10.5f * u, 3 * u, 13.5f * u, 5 * u)
                    quadraticTo(16.5f * u, 7 * u, 19.5f * u, 5 * u)
                    lineTo(19.5f * u, 13.5f * u)
                    quadraticTo(16.5f * u, 15.5f * u, 13.5f * u, 13.5f * u)
                    quadraticTo(10.5f * u, 11.5f * u, 6 * u, 13.5f * u)
                    close()
                }
                drawPath(flag, duotone)
                drawPath(flag, tint, style = stroke)
                drawLine(tint, Offset(6 * u, 4.5f * u), Offset(6 * u, 20.5f * u), 1.9f * u, StrokeCap.Round)
            }

            CoastIconKind.HABITS -> {
                val leaf = Path().apply {
                    moveTo(12 * u, 20.5f * u)
                    quadraticTo(12 * u, 11 * u, 4.5f * u, 10.5f * u)
                    quadraticTo(4.5f * u, 17.5f * u, 12 * u, 17.5f * u)
                    moveTo(12 * u, 15 * u)
                    quadraticTo(11 * u, 5 * u, 20 * u, 4 * u)
                    quadraticTo(20 * u, 13 * u, 12 * u, 14 * u)
                }
                drawPath(leaf, duotone)
                drawPath(leaf, tint, style = stroke)
            }

            CoastIconKind.CHECK -> {
                drawCircle(tint, 9.5f * u)
                val check = Path().apply {
                    moveTo(7.2f * u, 12.2f * u)
                    lineTo(10.5f * u, 15.5f * u)
                    lineTo(16.8f * u, 9.0f * u)
                }
                drawPath(check, Color.White, style = Stroke(width = 2.1f * u, cap = StrokeCap.Round, join = StrokeJoin.Round))
            }

            CoastIconKind.CIRCLE -> {
                drawCircle(tint, 9.0f * u, style = Stroke(width = 1.85f * u))
            }

            CoastIconKind.CLOCK -> {
                drawCircle(duotone, 8.5f * u, Offset(12 * u, 12 * u))
                drawCircle(tint, 8.5f * u, Offset(12 * u, 12 * u), style = stroke)
                drawLine(tint, Offset(12 * u, 7.5f * u), Offset(12 * u, 12 * u), 1.85f * u, StrokeCap.Round)
                drawLine(tint, Offset(12 * u, 12 * u), Offset(15.2f * u, 13.8f * u), 1.85f * u, StrokeCap.Round)
            }
        }
    }
}
