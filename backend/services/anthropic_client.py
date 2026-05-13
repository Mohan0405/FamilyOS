import anthropic
import os
from dotenv import load_dotenv

load_dotenv()

def get_client():
    return anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

def ask_claude(prompt: str, system: str = None, max_tokens: int = 1000) -> str:
    """Simple wrapper to call Claude and get a text response."""
    client = get_client()
    messages = [{"role": "user", "content": prompt}]
    kwargs = {"model": "claude-sonnet-4-20250514", "max_tokens": max_tokens, "messages": messages}
    if system:
        kwargs["system"] = system
    response = client.messages.create(**kwargs)
    return response.content[0].text

def ask_claude_json(prompt: str, system: str = None) -> dict:
    """Ask Claude and parse JSON response."""
    import json
    sys_prompt = (system or "") + "\nRespond ONLY with valid JSON. No markdown, no explanation."
    result = ask_claude(prompt, system=sys_prompt, max_tokens=1000)
    clean = result.strip().replace("```json", "").replace("```", "").strip()
    return json.loads(clean)
