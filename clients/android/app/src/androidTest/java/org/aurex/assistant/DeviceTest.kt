package org.aurex.assistant
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Test
import org.junit.Assert.assertTrue

class DeviceTest {
    val ctx get() = InstrumentationRegistry.getInstrumentation().targetContext
    @Test fun bridge(){
        val result=LocalAgent.run(ctx,"test agent")
        assertTrue(result,result.contains("passed"))
        fun ask(q:String, prev:String="") = LocalAgent.run(ctx,q,previous=prev,interactive=true)
        assertTrue(ask("24 bottles at $0.16 each") == "3.84")
        assertTrue(ask("Add 0.16 to that","3.84") == "4")
        assertTrue(ask("15% off 120") == "102")
        val notes = ctx.getSharedPreferences("phone_tools",0)
        notes.edit().putString("notes","[\"Supplier is North\"]").commit()
        assertTrue(ask("Who is my supplier?") == "Note 1: Supplier is North")
        notes.edit().clear().commit()
        assertTrue(ask("Recall supplier") == "No matching saved note.")
    }
    @Test fun offline(){
        val answer=LocalAgent.run(ctx,"What is 6 times 7? Answer with digits only.")
        println("Offline Qwen: $answer")
        assertTrue(answer,answer.contains("42"))
        val follow=LocalAgent.run(ctx,"What colour was the box? Reply with one word.",prior="Q: The box is purple. A: Understood.",interactive=true)
        println("Context follow-up: $follow")
        assertTrue(follow,follow.contains("purple",true))
    }
}