import json
import logging
import re
from typing import Optional, Any, Dict

import ollama

logger = logging.getLogger("ara.ollama")

class OllamaClient:
    def __init__(self, default_model: str = "llama3.2:3b"):
        self.default_model = default_model
        # Check if the default model exists, else fallback to mistral or first available
        try:
            models = ollama.list().get("models", [])
            model_names = [m.get("model") for m in models]
            logger.info(f"Available Ollama models: {model_names}")
            
            if default_model not in model_names and default_model + ":latest" not in model_names:
                # Let's find mistral or llama3.2 or phi3.5
                found = False
                for m in ["llama3.2:3b", "mistral:latest", "phi3.5:3.8b"]:
                    if m in model_names or m.split(":")[0] in [x.split(":")[0] for x in model_names]:
                        # Match by prefix or exact
                        matching = [x for x in model_names if x.startswith(m.split(":")[0])]
                        if matching:
                            self.default_model = matching[0]
                            found = True
                            break
                if not found and model_names:
                    self.default_model = model_names[0]
                logger.info(f"Using default Ollama model: {self.default_model}")
        except Exception as e:
            logger.error(f"Could not connect to Ollama: {e}. Ensure Ollama is running.")

    def query(self, prompt: str, system_prompt: Optional[str] = None, model: Optional[str] = None, temperature: float = 0.2) -> str:
        model_to_use = model or self.default_model
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        try:
            response = ollama.chat(
                model=model_to_use,
                messages=messages,
                options={"temperature": temperature}
            )
            return response["message"]["content"]
        except Exception as e:
            logger.error(f"Error querying Ollama ({model_to_use}): {e}")
            return ""

    def query_json(self, prompt: str, system_prompt: Optional[str] = None, model: Optional[str] = None, temperature: float = 0.1) -> Dict[str, Any]:
        """
        Query the model and enforce a JSON response, parsing it defensively.
        """
        model_to_use = model or self.default_model
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        
        # Inject JSON instruction into prompt
        json_prompt = prompt + "\n\nCRITICAL: You must return ONLY a raw JSON object. Do not include markdown code block syntax (like ```json), introduction, or conclusion. Just the raw valid JSON."
        messages.append({"role": "user", "content": json_prompt})

        try:
            response = ollama.chat(
                model=model_to_use,
                messages=messages,
                options={"temperature": temperature},
                format="json"  # Ollama native JSON formatting
            )
            content = response["message"]["content"]
            return self._parse_json_defensively(content)
        except Exception as e:
            logger.warning(f"Ollama native JSON query failed: {e}. Trying standard query with regex parsing.")
            # Fallback to standard chat and manually extract JSON
            raw_text = self.query(prompt, system_prompt, model_to_use, temperature)
            return self._parse_json_defensively(raw_text)

    def _parse_json_defensively(self, text: str) -> Dict[str, Any]:
        if not text:
            return {}

        text_trimmed = text.strip()
        
        # Strip markdown code blocks if the model ignored instructions
        if text_trimmed.startswith("```"):
            # remove ```json and ```
            text_trimmed = re.sub(r"^```(?:json)?\s*", "", text_trimmed)
            text_trimmed = re.sub(r"\s*```$", "", text_trimmed)
            text_trimmed = text_trimmed.strip()

        # Try standard parse
        try:
            return json.loads(text_trimmed)
        except json.JSONDecodeError:
            pass

        # Try to find a JSON-like block using regex
        match = re.search(r"(\{.*\}|\[.*\])", text_trimmed, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(1))
            except json.JSONDecodeError:
                pass

        logger.error(f"Failed to parse text as JSON. Raw output: {text[:500]}...")
        return {}
