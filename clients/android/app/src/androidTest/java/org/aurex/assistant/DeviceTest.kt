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
                check("when unplugged media 10 then battery","Saved")
                check("when unplugged media 101","only")
                check("save invalid as open camera then time","Invalid")
                check("start monitor","Starting")
            }
            Thread.sleep(3000)
            ui.moveToState(androidx.lifecycle.Lifecycle.State.CREATED)
            shell("dumpsys battery set ac 1")
            val actionsPref=ctx.getSharedPreferences("sequences",0)
            val monitor=ctx.getSharedPreferences("monitor",0)
            Thread.sleep(5000)
            val ac=actionsPref.getString("latest","").orEmpty()
            assertTrue(ac,ac.contains("charging") && ac.contains("MB free"))
            val before=monitor.getInt("count",0)
            shell("dumpsys battery unplug")
            Thread.sleep(70000)
            val unplug=actionsPref.getString("latest","").orEmpty()
            assertTrue(unplug,unplug.contains("unplugged") && unplug.contains("Media volume"))
            assertTrue("Expected unplug and periodic check while activity stopped", monitor.getInt("count",0)>=before+2)
            ui.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED)
            ui.onActivity { a ->
                val t=PhoneTools(a)
                val status=t.command("monitor status").orEmpty()
                val actions=t.command("automations").orEmpty()
                assertTrue(status,status.contains("Running") && status.contains("Observed 1 min") && status.contains("incomplete"))
                assertTrue(actions,actions.contains("unplugged") && actions.contains("latest"))
                t.command("stop monitor")

                t.command("delete shortcut focus")
            }
            Thread.sleep(1500)
            assertTrue(!WatchService.live)
            shell("dumpsys battery set ac 1")
            Thread.sleep(3000)
            assertTrue("Rule ran after stop",unplug==actionsPref.getString("latest",""))
            ui.onActivity { a ->
                val t=PhoneTools(a)
                t.command("clear charging")
                t.command("clear unplugged")
                // Synthetic time samples only. Never retain simulated state or report as elapsed time.
                fun verdict(span:Long,gap:Long,restarts:Int,expect:String){
                    monitor.edit().clear().putLong("start",0L).putLong("last",span)
                        .putLong("gap",gap).putInt("restarts",restarts).apply()
                    val status=t.command("monitor status").orEmpty()
                    assertTrue(status,status.contains(expect))
                }
                try {
                    verdict(86399999L,60000L,0,"incomplete")
                    verdict(86400000L,60000L,0,"within tolerance")
                    verdict(86400000L,120001L,0,"Interruptions")
                    verdict(86400000L,60000L,1,"Interruptions")
                } finally { monitor.edit().clear().apply() }
            }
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