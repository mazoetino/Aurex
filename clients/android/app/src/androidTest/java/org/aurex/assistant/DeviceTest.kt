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
    @Test fun automation(){
        val inst=InstrumentationRegistry.getInstrumentation()
        fun shell(s:String) = android.os.ParcelFileDescriptor.AutoCloseInputStream(inst.uiAutomation.executeShellCommand(s)).bufferedReader().use { it.readText() }
        val ui=androidx.test.core.app.ActivityScenario.launch(MainActivity::class.java)
        try {
            shell("dumpsys battery unplug")
            ui.onActivity { activity ->
                val t=PhoneTools(activity)
                fun check(q:String,expected:String){
                    val actual=t.command(q).orEmpty()
                    assertTrue("$q => $actual",actual.contains(expected))
                }
                check("save focus as media 20 then briefing","Saved")
                check("run focus","MB free")
                check("when charging open camera","only")
                check("when charging media 30 then briefing","Saved")
                check("start monitor","Starting")
            }
            Thread.sleep(3000)
            shell("dumpsys battery set ac 1")
            Thread.sleep(65000)
            ui.onActivity { a ->
                val t=PhoneTools(a)
                val status=t.command("monitor status").orEmpty()
                val actions=t.command("automations").orEmpty()
                assertTrue(status,status.contains("Running") && status.contains("Observed 1 min") && status.contains("incomplete"))
                assertTrue(actions,actions.contains("MB free") && actions.contains("latest"))
                t.command("stop monitor")
                t.command("clear charging")
                t.command("delete shortcut focus")
            }
            Thread.sleep(1500)
            assertTrue(!WatchService.live)
        } finally {
            shell("dumpsys battery reset")
            ui.close()
        }
    }
    @Test fun offline(){
        val answer=LocalAgent.run(ctx,"What is 6 times 7? Answer with digits only.")
        assertTrue(answer,answer.contains("42"))
    }
}