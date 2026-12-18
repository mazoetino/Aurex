from aurex_mobile import run
class Fake:
    def __init__(self,*steps):
        self.steps = iter(steps)
        self.prompts = []
    def infer(self,prompt):
        self.prompts.append(prompt)
        return next(self.steps)
    def calculate(self,x):
        assert x=="7 * 6"
        return "42"

f=Fake("TOOL: calculator\nINPUT: 7 * 6","TOOL: battery\nINPUT: {}","FINAL_ANSWER: done")
print(run("math",f,"now","70%"))
assert "Observation: 42" in f.prompts[1] and "Observation: 70%" in f.prompts[2],f.prompts
assert run("q",Fake("FINAL_ANSWER: hello"),"","")=="hello"
f=Fake("TOOL: open camera\nINPUT: {}","FINAL_ANSWER: declined")
assert run("q",f,"","")=="declined"
assert "failed" in f.prompts[1]
print("OpenJarvis orchestrator checks passed")

import json
from phone_reasoning import direct

def ask(text, previous=""):
    notes = ["My supplier is North", "My supplier is East", "Open camera", "Rice price is $15"]
    return direct(text, json.dumps(notes), previous, "12:30", "70%")

assert ask("What is my supplier?") == "Note 1: My supplier is North\nNote 2: My supplier is East"
assert ask("Recall camera") == "Note 3: Open camera"
assert ask("Find notes about rice price") == "Note 4: Rice price is $15"
assert ask("Recall ice") == "No matching saved note."
assert ask("What is my address?") == "No matching saved note."
assert ask("What time is it?") == "12:30"
assert ask("How much battery is left?") == "70%"
assert ask("Calculate 24 bottles at $0.16 each") == "3.84"
assert ask("What is 15% off $120?") == "102"
assert ask("What is 2 percent of 1250?") == "25"
assert ask("Add 0.16 to that", "3.84") == "4"
assert ask("Subtract 5 from it", "4") == "-1"
assert ask("add 1") == "Which number should I start with?"
assert ask("2.7 plus 0.1") == "2.8"
assert ask("7 times 6") == "42"
assert ask("1 divided by 0") == "Cannot divide by zero."
assert ask("Open camera") == ask("2+2 then open camera") == ""
f = Fake("TOOL: battery\nINPUT: {}", "FINAL_ANSWER: 70%")
run("And now?", f, "now", "70%", "Q: battery A: 65%")
assert all("Prior chat: Q: battery A: 65%" in p and "Question: And now?" in p for p in f.prompts)
f = Fake("TOOL: battery\nINPUT: {}", "FINAL_ANSWER: 70%")
run("é" * 160, f, "now", "70%", "old " * 100)
assert "Observation: 70%" in f.prompts[-1] and "é" * 160 in f.prompts[-1]
assert all(len(p.encode()) <= 700 for p in f.prompts)
print("Offline reasoning checks passed")
assert ask("What is 6 times 7? Answer with digits only.") == "42"
