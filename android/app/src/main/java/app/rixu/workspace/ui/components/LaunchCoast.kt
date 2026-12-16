package app.rixu.workspace.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import app.rixu.workspace.ui.theme.CoastAtmosphere
import app.rixu.workspace.ui.theme.LocalCoastPalette
import kotlin.math.pow
import kotlin.math.sin

/** A single cold-start pass. Progress is read in draw, never subscribed to in composition. */
@Composable
internal fun LaunchCoast(modifier: Modifier, progress: () -> Float) {
    val mood = LocalCoastPalette.current.atmosphere
    val night = mood == CoastAtmosphere.NIGHT
    val colors = remember(mood) {
        when (mood) {
            CoastAtmosphere.NIGHT -> listOf(0xff08172f,0xff36557c,0xff24527b,0xff071731,0xff102945)
            CoastAtmosphere.SUNSET -> listOf(0xffffb58c,0xffffebc5,0xffe99f84,0xff60497e,0xff684364)
            else -> listOf(0xff80c5f5,0xfffff3ce,0xff63c4d8,0xff1e609e,0xff315d74)
        }.map { Color(it) }
    }
    val path = remember { Path() }
    val glow = remember { Brush.radialGradient(listOf(Color(0xafffefbd),Color.Transparent),Offset.Zero,86f) }
    val light = remember { Brush.horizontalGradient(listOf(Color.Transparent,Color(0xccffefaa)),-275f,0f) }
    val wing = remember { Stroke(1.5f,cap=StrokeCap.Round) }
    Canvas(modifier) {
        val p = progress()
        val t = p*3f
        val unit = size.width/360f
        val h = size.height/unit
        val y = h*.59f
        val land = colors[4]
        scale(unit,unit,Offset.Zero) {
            fun face(col: Color,a:Float,b:Float,c:Float,d:Float,e:Float,f:Float,g:Float=a,j:Float=b) {
                path.reset(); path.moveTo(a,b); path.lineTo(c,d); path.lineTo(e,f); path.lineTo(g,j); path.close()
                drawPath(path,col)
            }
            drawRect(Brush.verticalGradient(colors.take(2),0f,y),size=androidx.compose.ui.geometry.Size(360f,y))
            if(night) for(i in 1..65) drawCircle(Color.White.copy(alpha=.48f+.33f*sin(i+4*t)),.4f+i%4*.23f,Offset(i*71f%360,i*97f%y))
            val sun = y-12-66*(1-(1-p).pow(4))
            translate(90f,sun) {
                drawCircle(glow,86f,Offset.Zero)
                drawCircle(Color(0xfffff6db),26f,Offset.Zero)
            }
            drawRect(Brush.verticalGradient(colors.subList(2,4),y,h),Offset(0f,y),androidx.compose.ui.geometry.Size(360f,h-y))
            for(i in 0..140){
                val f=(i*.618f+t*.072f)%1
                val x=if(i%3==0) 90+sin(i*13+2*t)*(9+35*f) else i*91f%360+sin(2*t+i)*9
                val z=y+f*f*(h-y)
                drawLine(if(i%3==0) Color(0x98fff2ac) else Color(0x52eeffff),Offset(x,z),Offset(x+4+f*18,z),.5f+f)
            }
            face(land,188f,y+9,250f,y-15,360f,y-18,360f,y+15)
            translate(273f,y-76) {
                face(Color(0xfffff4dc),-8f,5f,8f,5f,14f,63f,-14f,63f)
                face(Color(0xffb54b40),-10f,20f,10f,20f,11f,32f,-11f,32f)
                face(land,-13f,-7f,0f,-17f,13f,-7f)
                face(land,-10f,-7f,10f,-7f,10f,8f,-10f,8f)
                rotate(22-39*sin(t*1.65f),Offset.Zero) {
                    path.reset();path.moveTo(0f,-3f);path.lineTo(-277f,-41f);path.lineTo(-277f,41f);path.lineTo(0f,3f);path.close()
                    drawPath(path,light)
                }
                scale(.4f,.4f,Offset.Zero){drawCircle(glow,86f,Offset.Zero)}
                drawCircle(Color(0xffffe2a0),6f,Offset.Zero)
            }
            for(i in 0..2) {
                val x=33+i*25+t*34
                val z=y-109-i%2*13-10*sin(i+t)
                val flap=5*sin(7*t+i)
                path.reset();path.moveTo(x-9,z+flap);path.quadraticBezierTo(x-3,z-3,x,z+2);path.quadraticBezierTo(x+3,z-3,x+9,z+flap)
                drawPath(path,if(night) Color(0xfff6eac9) else land,style=wing)
                val water=y+(h-y)*(.28f+i*.22f)
                path.reset();path.moveTo(0f,h)
                for(x in 0..364 step 4) path.lineTo(x.toFloat(),water+6*sin(x*.024f+2*t+i)+3*sin(x*.05f-t))
                path.lineTo(364f,h);path.close()
                drawPath(path,if(i==2) Color(0x38142d5c) else Color(0x25b7ffff))
            }
            translate(-39+259*(1-(1-p).pow(2.1f)),y+(h-y)*.37f+4*sin(5*t)) {
                for(i in 0..4) {
                    val l=-30-i*13+sin(i+t)*6
                    val z=15f+i%2*3
                    drawLine(Color(0x85fffae2),Offset(l,z),Offset(l+32,z),1.6f)
                }
                rotate(4*sin(t*5+.6f),Offset.Zero) {
                    face(Color(0xfffffbdd),-41f,-12f,0f,-25f,42f,-14f,21f,13f)
                    face(Color(0xffd0e6fa),0f,-25f,6f,4f,-25f,12f)
                    face(Color(0xff95bad7),0f,-25f,21f,-4f,6f,4f)
                    face(Color(0xfffffded),-41f,-12f,6f,4f,-21f,13f)
                    face(Color(0xfffff2c9),-21f,13f,42f,-14f,21f,13f)
                }
            }
        }
    }
}

