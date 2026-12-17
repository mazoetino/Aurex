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
    @Test fun offline(){
        val answer=LocalAgent.run(ctx,"What is 6 times 7? Answer with digits only.")
        assertTrue(answer,answer.contains("42"))
    }
}