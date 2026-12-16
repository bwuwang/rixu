package app.rixu.workspace.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.LinearEasing
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.clipPath
import kotlin.math.sin
import kotlin.math.pow
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.rixu.workspace.R
import app.rixu.workspace.ui.theme.LocalCoastPalette
import kotlinx.coroutines.delay

/** One entrance per Activity, with no network dependency or per-frame recomposition. */
@Composable
fun CoastStartup(quote: String, motion: Boolean, content: @Composable () -> Unit) {
    val palette = LocalCoastPalette.current
    var visible by remember { mutableStateOf(true) }
    Box(Modifier.fillMaxSize()) {
        content()
        if (visible) {
            val progress = remember { Animatable(if (motion) 0f else .56f) }
            val edge = remember { Path() }
            LaunchedEffect(Unit) {
                if (motion) progress.animateTo(1f, tween(2950, easing = LinearEasing))
                else delay(700)
                visible = false
            }
            Box(
                Modifier.fillMaxSize()
                    .drawWithContent {
                        val k = (progress.value - .79f) / .21f
                        if (k <= 0f) drawContent() else {
                            edge.reset()
                            edge.moveTo(0f,size.height)
                            for(i in 0..36) edge.lineTo(size.width*i/36f,
                                size.height*(k.pow(1.4f)*1.13f-.06f+.05f*sin(i*.25f+6*k)))
                            edge.lineTo(size.width,size.height);edge.close()
                            clipPath(edge) { this@drawWithContent.drawContent() }
                        }
                    }
                    .clickable(onClickLabel = "进入日序") { visible = false },
                contentAlignment = Alignment.TopCenter
            ) {
                LaunchCoast(Modifier.matchParentSize()) { progress.value }
                Column(
                    Modifier.fillMaxWidth().fillMaxHeight(.38f).padding(horizontal = 20.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    BasicText("日序", style = TextStyle(color = palette.ink, fontSize = 18.sp, letterSpacing = 6.sp))
                    Spacer(Modifier.height(24.dp))
                    BasicText(
                        quote.ifBlank { "慢慢来，每一步都算数。" }.replaceFirst("，","，\n"),
                        style = TextStyle(
                            color = palette.ink, fontSize = 24.sp, lineHeight = 38.sp,
                            fontFamily = FontFamily(Font(R.font.startup_kai)), textAlign = TextAlign.Center
                        )
                    )
                }
                BasicText("轻触进入", modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 48.dp),
                    style = TextStyle(color = Color.White, fontSize = 12.sp))
            }
        }
    }
}
