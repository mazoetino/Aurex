package org.aurex.assistant

import android.content.Context
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.view.View
import android.widget.*
import kotlin.math.*

internal fun View.dp(n: Int) = (n * resources.displayMetrics.density).roundToInt()
internal val ice = Color.rgb(145,237,248)
internal val mist = Color.rgb(181,198,222)
internal fun View.surface(primary:Boolean = false) = GradientDrawable(
    GradientDrawable.Orientation.TL_BR,
    if (primary) intArrayOf(Color.rgb(159,248,234), Color.rgb(133,209,255))
    else intArrayOf(Color.rgb(19,32,55), Color.rgb(12,20,37))
).apply {
    cornerRadius = dp(16).toFloat()
    if (!primary) setStroke(dp(1),Color.rgb(48,68,98))
}
internal fun LinearLayout.polish(primary:Button?=null) {
    setPadding(dp(20),dp(24),dp(20),dp(28))
    for(i in 0 until childCount) {
        val v=getChildAt(i)
        v.layoutParams=LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(12) }
        if(v is CheckBox) {
            v.minHeight=dp(48)
        } else if(v is Button || v is EditText) {
            v.minimumHeight=dp(52)
            v.backgroundTintList=null
            v.background=RippleDrawable(ColorStateList.valueOf(0x334ddaf9),surface(v===primary),null)
            v.setPadding(dp(16),dp(12),dp(16),dp(12))
            if(v is Button){
                v.isAllCaps=false
                v.textSize=16f
                v.setTextColor(if(v===primary) Color.rgb(6,16,33) else ice)
            }
            if(v is EditText){
                v.textSize=16f
                v.setHintTextColor(mist)
                v.setTextColor(Color.WHITE)
            }
        } else if(v is TextView && v.textSize < 21*resources.displayMetrics.density) {
            v.setTextColor(mist)
            v.setLineSpacing(0f,1.15f)
        }
    }
}

internal class Halo(ctx:Context):View(ctx) {
    private val pen=Paint(Paint.ANTI_ALIAS_FLAG).apply { style=Paint.Style.STROKE; strokeCap=Paint.Cap.ROUND }
    private val curve=Path()
    override fun onDraw(canvas:Canvas){
        val r=min(width,height)*0.46f
        canvas.translate(width/2f,height/2f)
        pen.strokeWidth=r*0.012f
        for(i in 0..21){
            pen.color=Color.argb(158,115,242-i*4,255)
            curve.rewind()
            for(j in 0..160){
                val a=j*PI/80
                val radius=r*(0.75+0.13*sin(3*a+i*.16)+0.067*cos(5*a-i*.13))
                val x=(radius*cos(a)).toFloat()
                val y=(radius*sin(a)).toFloat()
                if(j==0)curve.moveTo(x,y) else curve.lineTo(x,y)
            }
            canvas.drawPath(curve,pen)
        }
        pen.color=ice
        pen.strokeWidth=r*0.052f
        for(i in -2..2){
            val h=r*(if(i%2==0) .14f else .075f)
            canvas.drawLine(i*r*.12f,-h,i*r*.12f,h,pen)
        }
    }
}
