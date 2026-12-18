"""Read-only answers for the unlocked phone panel. No model or network required."""
import json
import re
from decimal import Decimal, localcontext

NUMBER = r"(-?\d{1,15}(?:\.\d{1,8})?)"
STOP = set("a an and are at about do did for from how i in is it me my of on please saved that the to was what when where which who with you your remember recall notes note tell much".split())


def terms(text):
    return set(re.findall(r"\w+", text.casefold())) - STOP


def recall(query, notes):
    wanted = terms(query)
    if not wanted:
        return "Which topic should I look up?"
    matches = [(index, note) for index, note in enumerate(notes, 1)
               if wanted <= terms(note)]
    if not matches:
        return "No matching saved note."
    # Show conflicting records with provenance instead of guessing which is true.
    lines = [f"Note {i}: {note}" for i, note in matches[-3:]]
    if len(matches) > 3:
        lines.append(f"{len(matches) - 3} more matches.")
    return "\n".join(lines)


def display(n):
    return format(n.normalize(), "f") if n else "0"


def arithmetic(q, previous):
    q = re.sub(r"[?.!,]? (?:answer|reply) (?:with|in) (?:digits|numbers) only$", "", q)
    q = re.sub(r"^(?:what is|what's|how much is|calculate|total for) ", "", q)
    percent = re.fullmatch(NUMBER + r"\s*(?:%|percent) (of|off) \$?" + NUMBER, q)
    if percent:
        rate, op, base = percent.groups()
        amount = Decimal(base) * Decimal(rate) / 100
        return display(Decimal(base) - amount if op == "off" else amount)
    items = re.fullmatch(r"(\d{1,8})(?: (?:cases|packs|bottles|items|units))? (?:at|@) \$?" + NUMBER + r"(?: each)?", q)
    if items:
        return display(Decimal(items[1]) * Decimal(items[2]))
    follow = re.fullmatch(r"(add|subtract) " + NUMBER + r"(?: (?:to|from) (?:it|that))?", q)
    if follow:
        if not re.fullmatch(NUMBER, previous):
            return "Which number should I start with?"
        delta = Decimal(follow[2])
        return display(Decimal(previous) + (delta if follow[1] == "add" else -delta))
    for word, symbol in (("plus", "+"), ("minus", "-"), ("times", "*"),
                         ("multiplied by", "*"), ("divided by", "/")):
        q = q.replace(" " + word + " ", symbol)
    match = re.fullmatch(NUMBER + r"\s*([-+*/×÷x])\s*" + NUMBER, q)
    if not match:
        return ""
    a, op, b = Decimal(match[1]), match[2], Decimal(match[3])
    if op in "/÷":
        if not b:
            return "Cannot divide by zero."
        with localcontext() as ctx:
            ctx.prec = 16
            return display(a / b)
    return display(a + b if op == "+" else a - b if op == "-" else a * b)


def direct(question, notes_json, previous, clock, charge):
    q = " ".join(question.lower().replace("’", "'").split()).rstrip("?.!")
    if q in {"what time is it", "what's the time", "what is the time", "what is today's date"}:
        return clock
    if q in {"how much battery is left", "what's my battery level", "battery level", "what is my battery level"}:
        return charge
    with localcontext() as ctx:
        ctx.prec = 50
        answer = arithmetic(q, previous)
    if answer:
        return answer
    lookup = re.fullmatch(r"(?:recall|find notes?|search notes|what (?:do you remember|did i save))(?: (?:about|for))?(?: (.*))?", q)
    personal = re.fullmatch(r"(?:what(?:'s| is| are)|who is|where is|when is|how much is) my (.+)", q)
    if lookup or personal:
        return recall((lookup or personal)[1] or "", json.loads(notes_json))
    return ""
