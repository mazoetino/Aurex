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
