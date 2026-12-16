package app.rixu.workspace.ui.effects

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.viewinterop.AndroidView
import app.rixu.workspace.R
import app.rixu.workspace.ui.components.rememberCoastBitmap
import app.rixu.workspace.ui.theme.CoastAtmosphere
import app.rixu.workspace.ui.theme.LocalCoastMotion
import app.rixu.workspace.ui.theme.LocalCoastPalette
import java.util.Calendar
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

/** Fixed architecture and independently animated weather. No Compose state changes per frame. */
@Composable
internal fun rememberLivingCoastArtwork(): State<ImageBitmap?> {
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    val id = when (LocalCoastPalette.current.atmosphere) {
        CoastAtmosphere.DAY -> if (hour in 5..8) R.drawable.coast_living_dawn else R.drawable.coast_living_day
        CoastAtmosphere.SUNSET -> R.drawable.coast_living_sunset
        CoastAtmosphere.NIGHT -> R.drawable.coast_living_midnight
    }
    return rememberCoastBitmap(id)
}

@Composable
internal fun CoastLivingArtwork(bitmap: ImageBitmap, modifier: Modifier = Modifier) {
    val clouds = rememberCoastBitmap(R.drawable.coast_living_clouds)
    val boat = rememberCoastBitmap(R.drawable.coast_living_boat)
    val atmosphere = LocalCoastPalette.current.atmosphere
    val motion = LocalCoastMotion.current
    AndroidView(
        factory = { LivingCoastView(it) },
        modifier = modifier,
        update = { it.update(bitmap.asAndroidBitmap(), clouds.value?.asAndroidBitmap(), boat.value?.asAndroidBitmap(), atmosphere, motion) }
    )
}

private class LivingCoastView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val path = Path()
    private val ocean = polygon(floatArrayOf(0f,499f,1380f,499f,1340f,537f,1290f,560f,1255f,583f,1190f,618f,1110f,650f,1050f,675f,1000f,724f,0f,724f))
    private val sky = polygon(floatArrayOf(0f,0f,2172f,0f,2172f,315f,2070f,320f,1985f,313f,1900f,341f,1840f,375f,1835f,393f,1810f,375f,1780f,360f,1776f,348f,1766f,348f,1768f,360f,1687f,359f,1685f,289f,1696f,284f,1694f,258f,1680f,253f,1679f,222f,1666f,210f,1659f,193f,1652f,197f,1648f,210f,1630f,219f,1631f,254f,1616f,259f,1614f,284f,1625f,290f,1614f,426f,1560f,430f,1510f,421f,1460f,430f,1400f,447f,1360f,462f,1240f,431f,1150f,448f,1000f,460f,800f,478f,500f,495f,0f,499f))
    private val imageRect = RectF(0f, 0f, 2172f, 724f)
    private val boatRect = RectF(-33f, -37f, 33f, 29f)
    private var base: Bitmap? = null
    private var clouds: Bitmap? = null
    private var boat: Bitmap? = null
    private var atmosphere = CoastAtmosphere.DAY
    private var motion = false
    private var seconds = 0f
    private var initialHour = Float.NaN
    private var lastMs = 0L
    private var cloudDrift = 0f
    private var wind = 0f
    private var scale = 1f
    private var originX = 0f
    private var originY = 0f
    private var downFlower = -1
    private val particles = ArrayList<Seed>(144)
    private val cloudDay = ColorMatrixColorFilter(ColorMatrix())
    private val cloudDawn = tint(1f, .82f, .92f, .96f)
    private val cloudSunset = tint(1f, .69f, .46f, .95f)
    private val cloudNight = tint(.16f, .29f, .48f, .9f)
    private val frame = Runnable { invalidate() }

    init { importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO; setWillNotDraw(false) }

    fun update(base: Bitmap, clouds: Bitmap?, boat: Bitmap?, phase: CoastAtmosphere, enabled: Boolean) {
        this.base = base
        this.clouds = clouds
        this.boat = boat
        if (atmosphere != phase) initialHour = Float.NaN
        atmosphere = phase
        motion = enabled
        if (!motion) { particles.clear(); lastMs = 0L; removeCallbacks(frame) }
        invalidate()
    }

    override fun onAttachedToWindow() { super.onAttachedToWindow(); lastMs = 0L; invalidate() }
    override fun onDetachedFromWindow() { removeCallbacks(frame); lastMs = 0L; super.onDetachedFromWindow() }
    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        removeCallbacks(frame)
        lastMs = 0L
        if (visibility == VISIBLE) { initialHour = Float.NaN; invalidate() }
    }
    override fun onWindowFocusChanged(hasWindowFocus: Boolean) { super.onWindowFocusChanged(hasWindowFocus); removeCallbacks(frame); lastMs = 0L; if (hasWindowFocus) invalidate() }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val bitmap = base ?: return
        val now = SystemClock.uptimeMillis()
        val running = motion && isShown && hasWindowFocus() && windowVisibility == VISIBLE
        val dt = if (running && lastMs != 0L) ((now-lastMs)/1000f).coerceIn(0f, .05f) else 0f
        lastMs = if (running) now else 0L
        seconds += dt
        if (initialHour.isNaN()) initialHour = sceneHour() - seconds / 3600f
        val hour = initialHour + seconds / 3600f
        val targetWind = (8*sin(hour/24f*TAU-.4f)+3*sin(hour/24f*TAU*2+1)+1.2f*sin(seconds*.19f))
        wind += (targetWind-wind)*(1-exp(-dt*.6f))
        cloudDrift += wind*dt*.22f
        val tide = 7*sin(hour/12.42f*TAU+.8f)+1.5f*sin(hour/24f*TAU)
        scale = max(width/2172f, height/724f)
        // Anchor the lighthouse on the right third, clear of the date, without exposing an image edge.
        // Use the same origin for the cloud mask, water, particles and hit tests.
        originX = (width * .665f - 1659f * scale).coerceIn(minOf(width - 2172f * scale, 0f), 0f)
        originY = (height-724f*scale)/2f
        canvas.save()
        canvas.translate(originX, originY)
        canvas.scale(scale, scale)
        paint.alpha = 255; paint.colorFilter = null; paint.shader = null
        canvas.drawBitmap(bitmap, null, imageRect, paint)
        drawWaves(canvas, tide)
        clouds?.let {
            canvas.save(); canvas.clipPath(sky)
            paint.colorFilter = when (atmosphere) {
                CoastAtmosphere.DAY -> if (hour in 5f..9f) cloudDawn else cloudDay
                CoastAtmosphere.SUNSET -> cloudSunset
                CoastAtmosphere.NIGHT -> cloudNight
            }
            val dx = ((cloudDrift % 2172f)+2172f)%2172f
            canvas.translate(dx, 0f); canvas.drawBitmap(it, null, imageRect, paint)
            canvas.translate(-2172f, 0f); canvas.drawBitmap(it, null, imageRect, paint)
            canvas.restore(); paint.colorFilter = null
        }
        drawBoat(canvas, tide)
        drawBirds(canvas)
        drawGrass(canvas)
        drawFireflies(canvas)
        drawSeeds(canvas, dt)
        canvas.restore()
        removeCallbacks(frame)
        if (running) postDelayed(frame, 33L)
    }

    private fun drawWaves(c: Canvas, tide: Float) {
        c.save(); c.clipPath(ocean)
        line.color = if (atmosphere == CoastAtmosphere.NIGHT) Color.rgb(157,195,225) else Color.rgb(238,253,255)
        for (i in 0..25) {
            val p = (seconds*.045f+i*.173f)%1f
            val y = 505+p.pow(1.9f)*227+tide*p
            val x = i*113.71f%1360f
            val length = 22+p*112
            line.alpha = (sin(p*PI).toFloat()*(.12f+p*.2f)*255).toInt().coerceIn(0,255)
            line.strokeWidth = .5f+p*1.1f
            path.reset(); path.moveTo(x,y); path.cubicTo(x+length*.3f,y-1.3f,x+length*.7f,y+1.6f,x+length,y); c.drawPath(path,line)
        }
        line.color = Color.rgb(234,246,247); line.strokeWidth = 1.6f
        for (i in 0..3) {
            val p = (seconds*.11f+i*.25f)%1f
            line.alpha = (sin(p*PI)*76).toInt()
            path.reset(); path.moveTo(1375-p*12,502+tide+p*8); path.cubicTo(1285-p*9,566+tide,1160-p*8,638+tide,1015-p*9,724+tide); c.drawPath(path,line)
        }
        c.restore(); line.alpha=255
    }

    private fun drawBoat(c: Canvas, tide: Float) {
        boat?.let {
            val x = 1180+sin(seconds*.013f)*85
            val y = 495+sin(seconds*1.6f)*1.1f+tide*.06f
            c.save(); c.translate(x,y); c.rotate(sin(seconds*1.6f+.4f)*1.25f)
            paint.alpha = if (atmosphere == CoastAtmosphere.NIGHT) 160 else 255
            c.drawBitmap(it,null,boatRect,paint); c.restore(); paint.alpha=255
        }
    }

    private fun drawBirds(c: Canvas) {
        if (atmosphere == CoastAtmosphere.NIGHT) return
        line.color = Color.argb(150,63,97,122); line.strokeWidth=1.4f
        for (i in 0..3) {
            val x = ((seconds*(4+wind*.13f)+i*325)%2550+2550)%2550-180
            val y = 170+i*28+sin(seconds*.5f+i)*7
            val wing = 6+sin(seconds*3.4f+i)*4
            path.reset(); path.moveTo(x-10,y-wing); path.quadTo(x-4,y-wing,x,y+2); path.quadTo(x+4,y-wing,x+10,y-wing); c.drawPath(path,line)
        }
    }

    private fun drawGrass(c: Canvas) {
        line.color = when(atmosphere) { CoastAtmosphere.DAY -> Color.argb(150,167,200,109); CoastAtmosphere.SUNSET -> Color.argb(150,215,177,106); CoastAtmosphere.NIGHT -> Color.argb(110,117,152,138) }
        line.strokeWidth=1.1f
        for(i in 0..104) {
            val x=1370+i*79.13f%760; val y=615+i*41.7f%105; val length=18+i*13.7f%42
            val sway=wind*.5f+sin(seconds*1.8f+i*2.3f)*3+sin(seconds*.35f+x*.007f)*2
            path.reset(); path.moveTo(x,y); path.quadTo(x+sway*.3f,y-length*.6f,x+sway,y-length); c.drawPath(path,line)
        }
        for(i in 0..2) {
            val x=1830+i*86f; val y=616+(i%2)*38f; val s=wind*.25f+sin(seconds*1.7f+i)*1.5f
            line.color=Color.rgb(150,170,119); line.strokeWidth=1.5f
            path.reset(); path.moveTo(x,y+30); path.quadTo(x+s*.3f,y+8,x+s,y); c.drawPath(path,line)
            line.color=Color.argb(210,255,248,223); line.strokeWidth=.7f
            for(j in 0..14) { val a=j/15f*TAU; val ex=x+s+cos(a)*10; val ey=y+sin(a)*10; c.drawLine(x+s,y,ex,ey,line); c.drawCircle(ex,ey,1.4f,line) }
        }
    }

    private fun drawFireflies(c: Canvas) {
        if(atmosphere == CoastAtmosphere.DAY) return
        for(i in 0..16) {
            val alpha=max(0f,sin(seconds*(1.1f+i*.03f)+i*2.4f)).pow(3f)
            val x=1460+i*91.7f%670+sin(seconds*.55f+i)*13; val y=565+i*31.3f%135+cos(seconds*.8f+i)*9
            paint.shader=RadialGradient(x,y,9f,intArrayOf(Color.argb((alpha*205).toInt(),255,239,143),Color.TRANSPARENT),null,Shader.TileMode.CLAMP)
            c.drawCircle(x,y,9f,paint)
        }
        paint.shader=null
    }

    private fun drawSeeds(c: Canvas, dt: Float) {
        val iterator=particles.iterator()
        while(iterator.hasNext()) {
            val p=iterator.next(); p.age+=dt
            if(p.age>p.life) { iterator.remove(); continue }
            val drag=1-exp(-dt*1.5f)
            p.vx+=(wind*2.8f-p.vx)*drag; p.vy+=(-3+sin(seconds*.7f+p.phase)*2-p.vy)*drag
            p.x+=p.vx*dt; p.y+=p.vy*dt
            c.save(); c.translate(p.x,p.y); c.rotate(sin(seconds*1.2f+p.phase)*25)
            line.color=Color.argb((minOf(1f,(p.life-p.age)/2)*240).toInt(),246,244,220); line.strokeWidth=1.1f
            c.drawLine(0f,5f,0f,-5f,line)
            for(j in 0..6) { val a=j/6f*PI.toFloat()+PI.toFloat(); c.drawLine(0f,-5f,cos(a)*8,-5+sin(a)*6,line) }
            c.restore()
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if(!motion) return false
        val x=(event.x-originX)/scale; val y=(event.y-originY)/scale
        when(event.actionMasked) {
            MotionEvent.ACTION_DOWN -> { downFlower=(0..2).firstOrNull { val dx=x-(1830+it*86); val dy=y-(616+it%2*38); dx*dx+dy*dy<48*48 } ?: -1; return downFlower>=0 }
            MotionEvent.ACTION_UP -> {
                if(downFlower<0) return false
                val fx=1830+downFlower*86f; val fy=616+(downFlower%2)*38f
                if(abs(x-fx)<64 && abs(y-fy)<64) {
                    while(particles.size>120) particles.removeAt(0)
                    repeat(24) { particles.add(Seed(fx,fy,wind*2+Random.nextFloat()*44-22,-12-Random.nextFloat()*18,0f,8+Random.nextFloat()*6,Random.nextFloat()*TAU)) }
                    performClick(); invalidate()
                }
                downFlower=-1; return true
            }
            MotionEvent.ACTION_CANCEL -> { downFlower=-1; return true }
            MotionEvent.ACTION_MOVE -> return downFlower>=0
        }
        return false
    }
    override fun performClick(): Boolean { super.performClick(); return true }
    private fun sceneHour(): Float = when(atmosphere) {
        CoastAtmosphere.DAY -> Calendar.getInstance().let { val h=it.get(Calendar.HOUR_OF_DAY); if(h in 5..8) h+it.get(Calendar.MINUTE)/60f else 12f }
        CoastAtmosphere.SUNSET -> 18.3f
        CoastAtmosphere.NIGHT -> Calendar.getInstance().let { if(it.get(Calendar.HOUR_OF_DAY) in 0..4) it.get(Calendar.HOUR_OF_DAY)+it.get(Calendar.MINUTE)/60f else 0f }
    }
    private data class Seed(var x: Float,var y: Float,var vx: Float,var vy: Float,var age: Float,val life: Float,val phase: Float)
    companion object {
        private const val TAU=6.2831855f
        private fun polygon(points: FloatArray)=Path().apply { moveTo(points[0],points[1]); for(i in 2 until points.size step 2) lineTo(points[i],points[i+1]); close() }
        private fun tint(r: Float,g: Float,b: Float,a: Float)=ColorMatrixColorFilter(ColorMatrix(floatArrayOf(r,0f,0f,0f,0f,0f,g,0f,0f,0f,0f,0f,b,0f,0f,0f,0f,0f,a,0f)))
    }
}
