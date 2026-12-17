package org.aurex.assistant;
import java.util.concurrent.atomic.AtomicInteger;
public class PocketAgentTest {
    static void check(boolean ok) { if (!ok) throw new AssertionError(); }
    public static void main(String[] args) {
        check(PocketAgent.delay("Remind me in 2 hours to rest")==7200000);
        check(PocketAgent.reminder("Remind me in 2 hours to rest").equals("rest"));
        check(PocketAgent.delay("remind me in 0 minutes x")==0);
        check(PocketAgent.delay("remind me in 170 hours x")==0);
        check(PocketAgent.calc("0.1 + 0.2").equals("0.3"));
        check(PocketAgent.calc("12 / 0").contains("zero"));
        check(PocketAgent.calc("1 + exec()").equals("Invalid expression."));
        AtomicInteger turns = new AtomicInteger();
        String a = PocketAgent.answer("math","","",p -> turns.incrementAndGet()==1 ?
            "TOOL: calculator\nINPUT: 7 * 6" : "FINAL_ANSWER: 42");
        check(a.equals("42") && turns.get()==2);
        check(PocketAgent.answer("q","","",p -> "TOOL: open camera").contains("unavailable"));
        check(PocketAgent.answer("q","","",p -> "text TOOL: time\nFINAL ANSWER: hello").equals("hello"));
        check(PocketAgent.answer("q","","79%",p -> "TOOL: battery").equals("79%"));
        System.out.println("Pocket agent checks passed");
    }
}
