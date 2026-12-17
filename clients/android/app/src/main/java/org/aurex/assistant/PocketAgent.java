// Adapted from OpenJarvis agents/orchestrator.py (Apache-2.0).
// Android port: one read-only tool round, no generated device commands.
package org.aurex.assistant;

import java.math.BigDecimal;
import java.math.MathContext;
import java.util.Locale;
import java.util.function.Function;
import java.util.regex.*;

final class PocketAgent {
    private static final Pattern FINAL = Pattern.compile("(?ims)^[ \\t]*FINAL[_ ]?ANSWER:[ \\t]*(.+)");
    private static final Pattern TOOL = Pattern.compile("(?im)^[ \\t]*TOOL:[ \\t]*([^\\r\\n]+)");
    private static final Pattern INPUT = Pattern.compile("(?im)^[ \\t]*INPUT:[ \\t]*([^\\r\\n]+)");
    private static final Pattern MATH = Pattern.compile("(-?[0-9]{1,15}(?:[.][0-9]{1,8})?) *([-+*/]) *(-?[0-9]{1,15}(?:[.][0-9]{1,8})?)");
    private static final Pattern REMIND = Pattern.compile("(?i)remind me in ([1-9][0-9]{0,3}) (minute|hour)s? (?:to )?(.+)");
    static long delay(String q) {
        Matcher m = REMIND.matcher(q);
        if (!m.matches()) return 0;
        long minutes = Long.parseLong(m.group(1)) * (m.group(2).equalsIgnoreCase("hour") ? 60 : 1);
        return minutes <= 10080 ? minutes * 60000 : 0;
    }
    static String reminder(String q) {
        Matcher m = REMIND.matcher(q);
        return m.matches() ? m.group(3) : "";
    }
    static String calc(String input) {
        Matcher m = MATH.matcher(input.trim());
        if (!m.matches()) return "Try calculate 125 * 4";
        BigDecimal a = new BigDecimal(m.group(1)), b = new BigDecimal(m.group(3));
        BigDecimal value;
        switch (m.group(2)) {
            case "+": value = a.add(b); break;
            case "-": value = a.subtract(b); break;
            case "*": value = a.multiply(b); break;
            default:
                if (b.signum() == 0) return "Cannot divide by zero.";
                value = a.divide(b, MathContext.DECIMAL64);
        }
        return value.stripTrailingZeros().toPlainString();
    }

    static String answer(String question, String localTime, String battery, Function<String,String> model) {
        String prompt = "Answer briefly. Use FINAL_ANSWER: for your answer. If needed choose one tool (calculator, battery, time) using two lines like\nTOOL: calculator\nINPUT: 3 * 7\nQuestion: " + question;
        String response = model.apply(prompt).trim();
        Matcher finalAnswer = FINAL.matcher(response);
        if (finalAnswer.find()) return finalAnswer.group(1).trim();
        Matcher tool = TOOL.matcher(response);
        if (!tool.find()) return response;
        String name = tool.group(1).trim().toLowerCase(Locale.ROOT);
        String observation;
        switch (name) {
            case "time": observation = localTime; break;
            case "battery": observation = battery; break;
            case "calculator":
                Matcher input = INPUT.matcher(response);
                if (!input.find()) return "Try calculate 125 * 4";
                observation = calc(input.group(1)); break;
            default: return "That tool is unavailable. Type help for phone commands.";
        }
        String followup = model.apply("Question: " + question + "\nVerified " + name +
            " result: " + observation + "\nReply briefly using FINAL_ANSWER:").trim();
        Matcher end = FINAL.matcher(followup);
        String answer = end.find() ? end.group(1).trim() : followup;
        return observation + (answer.isEmpty() || answer.equals(observation) || TOOL.matcher(answer).find() ? "" : "\n" + answer);
    }
}
