package app.rixu.workspace.ui.components

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import app.rixu.workspace.R
import app.rixu.workspace.ui.theme.*
import org.json.JSONObject

internal enum class CoastSpot { WHALE, BOAT, COMPASS, BOTTLE }

@Composable
internal fun CoastIllustration(spot: CoastSpot, modifier: Modifier, float: Boolean = false) {
    val art = rememberCoastBitmap(R.drawable.coast_spots)
    val offset = if (float && LocalCoastMotion.current) {
        rememberInfiniteTransition(label = "tide").animateFloat(
            -2.5f, 2.5f, infiniteRepeatable(tween(2600, easing = FastOutSlowInEasing), RepeatMode.Reverse),
            label = "tide-height"
        )
    } else null
    Canvas(modifier.graphicsLayer { translationY = (offset?.value ?: 0f).dp.toPx() }) {
        val bitmap = art.value ?: return@Canvas
        val half = bitmap.width / 2
        val crop = if (spot == CoastSpot.COMPASS) half / 22 else 0
        val side = (size.minDimension * (half - 2 * crop) / half).toInt()
        drawImage(
            bitmap, srcOffset = IntOffset(spot.ordinal % 2 * half + crop, spot.ordinal / 2 * half + crop),
            srcSize = IntSize(half - 2 * crop, half - 2 * crop),
            dstOffset = IntOffset((size.width.toInt() - side) / 2, (size.height.toInt() - side) / 2),
            dstSize = IntSize(side, side), filterQuality = FilterQuality.Medium
        )
    }
}

// A single highlight on the upper rim. The tint comes from each atmosphere, including at night.
@Composable
internal fun Modifier.coastGlass(radius: Dp = 24.dp, strength: Float = .80f, elevation: Dp = 0.dp): Modifier {
    val p = LocalCoastPalette.current
    val shape = RoundedCornerShape(radius)
    return this.then(if (elevation > 0.dp) Modifier.shadow(elevation, shape, clip = false,
        ambientColor = p.accent.copy(.12f), spotColor = p.ink.copy(.10f)) else Modifier)
        .clip(shape)
        .background(Brush.verticalGradient(listOf(
            p.sheetElevated.copy((strength + .09f).coerceAtMost(1f)), p.glassFill.copy(strength)
        )))
        .border(.85.dp, Brush.linearGradient(listOf(p.glassHighlight, p.glassBorder.copy(.14f),
            p.accentEnd.copy(if (p.isDark) .29f else .13f), p.glassHighlight)), shape)
}

@Composable
internal fun CoastSwitch(checked: Boolean) {
    val p = LocalCoastPalette.current
    val x = animateFloatAsState(if (checked) 1f else 0f,
        animationSpec = CoastMotion.effectsMedium(LocalCoastMotion.current), label = "switch")
    Box(Modifier.size(49.dp, 29.dp).clip(CircleShape)
        .background(p.caption.copy(.23f))
        .drawWithCache {
            val on = Brush.linearGradient(listOf(p.accent, p.accentEnd))
            onDrawBehind { drawRect(on, alpha = x.value) }
        }.border(.8.dp, p.glassBorder, CircleShape).padding(3.dp)) {
        Box(Modifier.size(23.dp).graphicsLayer {
            translationX = 20.dp.toPx() * x.value
        }.shadow(2.dp, CircleShape).background(Color.White, CircleShape))
    }
}

@Composable
internal fun CoastStartButton(label: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val p = LocalCoastPalette.current
    Box(modifier.size(48.dp).clip(CircleShape)
        .coastTactileClickable(pressedScale = .88f, confirmHaptic = true,
            onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center) {
        Spacer(Modifier.fillMaxSize().drawWithCache {
            val ring = Brush.linearGradient(listOf(p.accentEnd.copy(.50f), p.accent.copy(.1f), p.accentEnd.copy(.62f)))
            val light = Brush.radialGradient(listOf(lerp(p.accentEnd, Color.White, .34f), p.accentEnd, p.accent),
                center = Offset(size.width * .31f, size.height * .23f), radius = size.width * .68f)
            val r = size.minDimension / 2
            val play = Path().apply {
                moveTo(.422f*r*2, .31f*r*2)
                quadraticTo(.395f*r*2, .30f*r*2, .395f*r*2, .34f*r*2)
                lineTo(.395f*r*2, .66f*r*2)
                quadraticTo(.395f*r*2, .70f*r*2, .435f*r*2, .68f*r*2)
                lineTo(.685f*r*2, .533f*r*2)
                quadraticTo(.735f*r*2, .5f*r*2, .685f*r*2, .467f*r*2)
                close()
            }
            onDrawBehind {
                drawCircle(p.accentEnd.copy(.1f), r * .93f)
                drawCircle(ring, r * .90f, style = Stroke(1.dp.toPx()))
                drawCircle(light, r * .735f)
                drawCircle(Color.White.copy(.35f), r * .72f, style = Stroke(.75.dp.toPx()))
                drawPath(play, Color.White)
            }
        })
    }
}

@Composable
internal fun FocusIndicator(modifier: Modifier) {
    val p = LocalCoastPalette.current
    val pulse = if (LocalCoastMotion.current) rememberInfiniteTransition(label = "focus")
        .animateFloat(.12f, .48f, infiniteRepeatable(tween(950), RepeatMode.Reverse), label = "pulse") else null
    Row(modifier.clip(CircleShape).background(p.accentSoft).padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Canvas(Modifier.size(12.dp)) {
            drawCircle(p.accent.copy(pulse?.value ?: .18f))
            drawCircle(p.accent, 3.dp.toPx())
        }
        BasicText("专注中", style = CoastType.caption(p.accent, 12, FontWeight.SemiBold))
    }
}

@Composable
internal fun CoastSegments(items: List<JSONObject>, active: Int, modifier: Modifier, onAction: (String) -> Unit) {
    val p = LocalCoastPalette.current
    if (items.isEmpty()) return
    val index = animateFloatAsState(active.toFloat(), CoastMotion.spatialSnappy(LocalCoastMotion.current), label = "tab")
    BoxWithConstraints(modifier.fillMaxWidth().coastGlass(24.dp, .65f).padding(4.dp)) {
        val width = maxWidth / items.size
        Spacer(Modifier.matchParentSize().graphicsLayer {
            translationX = width.toPx() * index.value
        }.wrapContentWidth(Alignment.Start).width(width).clip(CircleShape)
            .background(Brush.horizontalGradient(listOf(p.accent, p.accentEnd))))
        Row(Modifier.fillMaxWidth()) {
            items.forEachIndexed { i, node ->
                Box(Modifier.weight(1f).heightIn(min = 42.dp).clip(CircleShape)
                    .semantics { selected = i == active }
                    .coastTactileClickable(role = Role.Tab) { onAction(node.optString("a")) },
                    contentAlignment = Alignment.Center) {
                    BasicText(node.optString("t"), style = CoastType.body(if (i == active) p.onAccent else p.caption,
                        14, FontWeight.SemiBold))
                }
            }
        }
    }
}
