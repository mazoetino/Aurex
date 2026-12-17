package org.aurex.assistant
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Test
import org.junit.Assert.assertTrue

class DeviceTest {
    val ctx get() = InstrumentationRegistry.getInstrumentation().targetContext
    @Test fun bridge(){
        val result=LocalAgent.run(ctx,"test agent")
        assertTrue(result,result.contains("passed"))
        val scheduled=Routines.command(ctx,"every 60 minutes briefing")
        assertTrue(scheduled,scheduled.contains("Scheduled"))
    }
    @Test fun verify(){
        val status=Routines.command(ctx,"routines")
        assertTrue(status,status.contains("MB free"))
        assertTrue(Routines.command(ctx,"stop routine 8101").contains("removed"))
        assertTrue(Routines.command(ctx,"routines").contains("No routines"))
        val ui=androidx.test.core.app.ActivityScenario.launch(MainActivity::class.java)
        ui.onActivity { activity ->
            val tools=PhoneTools(activity)
            assertTrue(tools.command("volume down")!!.contains("Media volume"))
            assertTrue(tools.command("volume up")!!.contains("Media volume"))
            assertTrue(tools.command("remember Test note")!!.contains("Saved"))
            assertTrue(tools.command("notes")!!.contains("Test note"))
            assertTrue(tools.command("forget note 1")!!.contains("removed"))
        }
        ui.close()
    }
    @Test fun offline(){
        val answer=LocalAgent.run(ctx,"What is 6 times 7? Answer with digits only.")
        assertTrue(answer,answer.contains("42"))
    }
}