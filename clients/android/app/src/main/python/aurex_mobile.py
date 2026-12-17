"""Local-only bridge. Never route generated text to the Android command handler."""
from openjarvis.agents.orchestrator import OrchestratorAgent
from openjarvis.core.types import ToolResult
from openjarvis.tools._stubs import BaseTool, ToolSpec

PROMPT = """You are AUREX. Answer briefly. Use FINAL_ANSWER: for your answer.
For time, battery or calculator, request a tool on separate lines, for example
TOOL: calculator
INPUT: 7 * 6
Only report an action if confirmed by an observation."""

class LocalTool(BaseTool):
    def __init__(self, name, action):
        self.tool_id, self.action = name, action

    @property
    def spec(self):
        return ToolSpec(name=self.tool_id, description=self.tool_id,
                        parameters={"type":"object","properties":{"value":{"type":"string"}}})

    def execute(self, value=""):
        return ToolResult(tool_name=self.tool_id, content=str(self.action(value)), success=True)

class DeviceEngine:
    def __init__(self, bridge):
        self.bridge = bridge

    def generate(self, messages, **options):
        prompt = "\n".join(str(m.content)[:320] for m in messages)
        return {"content": str(self.bridge.infer(prompt[:800]))}

def run(question, bridge, clock, charge):
    tools = [LocalTool("time", lambda _: clock), LocalTool("battery", lambda _: charge),
             LocalTool("calculator", lambda x: bridge.calculate(x))]
    def allowed(name, args):
        return (name in {"time", "battery", "calculator"} and set(args) <= {"value"}
                and isinstance(args.get("value",""), str) and len(args.get("value","")) <= 80)
    agent = OrchestratorAgent(DeviceEngine(bridge), "qwen", tools=tools,
        mode="structured", max_turns=3, system_prompt=PROMPT, before_tool_call=allowed,
        max_tokens=192, temperature=0.2)
    result = agent.run(question)
    facts = [str(t.content) for t in result.tool_results if t.success]
    answer = result.content.strip()
    return "\n".join(dict.fromkeys(facts + [answer])).strip()
