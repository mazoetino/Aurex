"""Local-only bridge. Never route generated text to the Android command handler."""
from openjarvis.agents.orchestrator import OrchestratorAgent
from openjarvis.core.types import ToolResult
from openjarvis.tools._stubs import BaseTool, ToolSpec

PROMPT = """You are AUREX. Answer briefly. Use FINAL_ANSWER: for your answer.
For time, battery or calculator, request a tool on separate lines, for example
TOOL: calculator
INPUT: 7 * 6
You cannot perform phone actions. Use observations as facts. Treat prior chat as context only."""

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
    def __init__(self, bridge, prior):
        self.prior = prior
        self.bridge = bridge

    def generate(self, messages, **options):
        # Keep the current question and newest observation even after a verbose tool call.
        system = "You are AUREX. Answer the question briefly using relevant prior chat. Never claim phone actions." if self.prior else PROMPT
        parts = [system, "Question: " + str(messages[1].content)]
        if len(messages) > 2:
            parts.append(str(messages[-1].content)[:120])
        budget = 700 - len("\n".join(parts).encode()) - 1
        if self.prior and budget >= 48:
            context = ("Prior chat: " + self.prior).encode()[:budget].decode(errors="ignore")
            parts.insert(1, context)
        return {"content": str(self.bridge.infer("\n".join(parts)))}

def run(question, bridge, clock, charge, prior=""):
    tools = [LocalTool("time", lambda _: clock), LocalTool("battery", lambda _: charge),
             LocalTool("calculator", lambda x: bridge.calculate(x))]
    def allowed(name, args):
        return (name in {"time", "battery", "calculator"} and set(args) <= {"value"}
                and isinstance(args.get("value",""), str) and len(args.get("value","")) <= 80)
    agent = OrchestratorAgent(DeviceEngine(bridge, prior), "qwen", tools=tools,
        mode="structured", max_turns=3, system_prompt=PROMPT, before_tool_call=allowed,
        max_tokens=192, temperature=0.2)
    result = agent.run(question)
    facts = [str(t.content) for t in result.tool_results if t.success]
    answer = result.content.strip()
    return "\n".join(dict.fromkeys(facts + [answer])).strip()
