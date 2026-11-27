"""LLM provider layer: local Ollama and any OpenAI-compatible cloud API."""
import json
import logging
import re
import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any

import httpx

from .config import Settings
from .schemas import ChatMessage
from . import rag

logger = logging.getLogger("opspilot.llm")

# Process-local counters for lightweight diagnostics. Dashboard metrics come
# from persisted database rows, not from these values.
_METRICS = {"queries_count": 0, "total_latency_ms": 0, "total_tokens": 0}

_THINK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_THINK_OPEN_RE = re.compile(r"<think>", re.IGNORECASE)
_THINK_CLOSE_RE = re.compile(r"</think>", re.IGNORECASE)

# Note: avoid a long-lived global client here because FastAPI/TestClient and
# pytest-asyncio may run across different event loops in tests/local runs.
# httpx.AsyncClient connection reuse is still enabled per request context below.
def _client_timeout(timeout: float) -> httpx.Timeout:
    return httpx.Timeout(timeout, connect=min(10.0, timeout))


class _ClientFactory:
    """Simple indirection so tests can monkeypatch llm.httpx.AsyncClient as before."""

    @staticmethod
    def make(timeout: float) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            timeout=_client_timeout(timeout),
            limits=httpx.Limits(max_keepalive_connections=20, max_connections=50),
        )


def _get_client(timeout: float) -> httpx.AsyncClient:
    # For now create a client per call; callers using stream contexts manage lifecycle.
    # This keeps behavior safe across event loops. Performance can be improved later via app lifespan.
    return _ClientFactory.make(timeout)


class LLMError(Exception):
    """Raised when a provider call fails; message is safe to show to clients."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


@dataclass
class LLMResult:
    text: str
    provider: str
    model: str
    latency_ms: int
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


def strip_thinking(text: str) -> str:
    if not text:
        return ""
    cleaned = _THINK_RE.sub("", text)
    # Remove any stray/unclosed think markers defensively
    cleaned = _THINK_OPEN_RE.sub("", cleaned)
    cleaned = _THINK_CLOSE_RE.sub("", cleaned)
    return cleaned.strip()


# ---------------------------------------------------------------------------
# Non-streaming helpers
# ---------------------------------------------------------------------------

def _inject_system(settings: Settings, messages: list[ChatMessage], custom_prompt: str | None = None) -> list[dict]:
    """Prepend the system prompt (or grounded RAG agent prompt) unless provided."""
    dicts = [m.model_dump() for m in messages]
    prompt = custom_prompt or settings.system_prompt
    if not dicts or dicts[0].get("role") != "system":
        dicts.insert(0, {"role": "system", "content": prompt})
    elif custom_prompt:
        dicts[0]["content"] = custom_prompt
    return dicts


def _ollama_payload(settings: Settings, messages: list[ChatMessage], custom_prompt: str | None, stream: bool) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "model": settings.ollama_model,
        "messages": _inject_system(settings, messages, custom_prompt),
        "stream": stream,
        # Qwen3 / Ollama: suppress reasoning/thinking traces where supported
        "think": False,
        "options": {
            "temperature": 0.2,
        },
    }
    return payload


async def _ollama_chat(settings: Settings, messages: list[ChatMessage], custom_prompt: str | None = None) -> LLMResult:
    payload = _ollama_payload(settings, messages, custom_prompt, stream=False)
    url = f"{settings.ollama_base_url}/api/chat"
    start = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=_client_timeout(settings.llm_timeout_seconds)) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 404:
                raise LLMError(
                    f"Ollama model '{settings.ollama_model}' not found. Run `ollama pull {settings.ollama_model}` and retry.",
                    status_code=404,
                )
            resp.raise_for_status()
            data = resp.json()
    except LLMError:
        raise
    except httpx.TimeoutException as exc:
        raise LLMError(
            f"Ollama request timed out after {int(settings.llm_timeout_seconds)}s. Try a shorter prompt or increase LLM_TIMEOUT_SECONDS.",
            status_code=504,
        ) from exc
    except httpx.ConnectError as exc:
        raise LLMError("Ollama is not reachable. Is `ollama serve` running?", status_code=503) from exc
    except httpx.HTTPStatusError as exc:
        detail = (exc.response.text or "")[:200]
        raise LLMError(f"Ollama error {exc.response.status_code}: {detail}", status_code=502) from exc
    except httpx.HTTPError as exc:
        raise LLMError(f"Ollama request failed: {type(exc).__name__}", status_code=502) from exc

    latency = int((time.perf_counter() - start) * 1000)
    return LLMResult(
        text=strip_thinking((data.get("message", {}) or {}).get("content", "") or ""),
        provider="ollama",
        model=settings.ollama_model,
        latency_ms=latency,
        prompt_tokens=data.get("prompt_eval_count"),
        completion_tokens=data.get("eval_count"),
    )


# High-performance zero-cost models with verified $0.00 pricing on OpenRouter.
# Used as a fallback catalog when the live /models endpoint is unavailable.
FREE_MODEL_FALLBACKS = [
    "nvidia/nemotron-3.5-lightning:free",
    "nvidia/nemotron-3.5-super-vl:free",
    "recursive/flint-v1.0:free",
    "google/gemma-4-26b-a4b-it:free",
    "google/gemma-4-31b-it:free",
    "inclusionai/ling-3.2-flash:free",
    "baidu/ernie-5.5-flash-preview:free",
    "liquid/lfm-3-1.7b:free",
    "particle-ai/particle-1:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
]

# Catalog cache: (expires_at_monotonic, payload)
_FREE_MODELS_CACHE: tuple[float, list[dict[str, Any]]] | None = None
_FREE_MODELS_TTL = 600.0


def _format_quota_error(detail: str = "") -> str:
    return (
        "FREE TOKEN LIMIT REACHED / RATE-LIMITED\n\n"
        "Zero-Charge Safety Guard: the cloud provider's free tier has temporarily reached "
        "its token or request limit. OpsPilot cut the connection so you are never charged.\n\n"
        "When it resets:\n"
        "- Minute limits refresh in about 60 seconds.\n"
        "- Daily quotas reset at 00:00 UTC.\n\n"
        "Retry in a minute, pick another free model, or switch to Local (Ollama) for unlimited local queries."
    )


def _is_free_model_id(model_id: str) -> bool:
    return bool(model_id) and model_id.endswith(":free")


def _free_model_entry(raw: dict[str, Any]) -> dict[str, Any] | None:
    """Normalize one OpenRouter model into our public free-model shape."""
    model_id = str(raw.get("id") or "")
    if not _is_free_model_id(model_id):
        return None
    pricing = raw.get("pricing") or {}
    if str(pricing.get("prompt", "0")) not in {"0", "0.0", "0.00"}:
        return None
    if str(pricing.get("completion", "0")) not in {"0", "0.0", "0.00"}:
        return None
    architecture = raw.get("architecture") or {}
    modality = str(architecture.get("modality") or "text->text")
    output_modality = modality.split("->")[-1] if "->" in modality else "text"
    # Chat models that emit audio/images are not usable in this text pipeline.
    if "audio" in output_modality or "image" in output_modality:
        return None
    context = raw.get("context_length") or (raw.get("top_provider") or {}).get("context_length")
    return {
        "id": model_id,
        "name": str(raw.get("name") or model_id),
        "description": str(raw.get("description") or ""),
        "context_length": int(context) if isinstance(context, (int, float)) else None,
        "modality": modality,
        "prompt_price": str(pricing.get("prompt", "0")),
        "completion_price": str(pricing.get("completion", "0")),
    }


def _fallback_catalog() -> list[dict[str, Any]]:
    return [
        {
            "id": model_id,
            "name": model_id.split("/")[-1].replace(":free", "").replace("-", " ").title(),
            "description": "Free OpenRouter model",
            "context_length": None,
            "modality": "text->text",
            "prompt_price": "0",
            "completion_price": "0",
        }
        for model_id in FREE_MODEL_FALLBACKS
    ]


async def list_free_models(settings: Settings) -> tuple[list[dict[str, Any]], bool]:
    """Return the live $0.00 OpenRouter catalog.

    The second value is True when the response came from the in-process cache.
    Falls back to a curated list when the catalog endpoint is unreachable.
    """
    global _FREE_MODELS_CACHE
    now = time.monotonic()
    if _FREE_MODELS_CACHE and _FREE_MODELS_CACHE[0] > now:
        return _FREE_MODELS_CACHE[1], True

    if "openrouter" not in settings.cloud_base_url.lower():
        # Non-OpenRouter clouds cannot be enumerated; expose the configured model only.
        catalog = [{
            "id": settings.cloud_model,
            "name": settings.cloud_model.split("/")[-1],
            "description": "Configured cloud model",
            "context_length": None,
            "modality": "text->text",
            "prompt_price": "0",
            "completion_price": "0",
        }]
        return catalog, False

    url = f"{settings.cloud_base_url.rstrip('/')}/models"
    try:
        async with httpx.AsyncClient(timeout=_client_timeout(20.0)) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            raw_models = resp.json().get("data") or []
        catalog = [entry for entry in (_free_model_entry(m) for m in raw_models if isinstance(m, dict)) if entry]
        if not catalog:
            catalog = _fallback_catalog()
        # Keep the configured default first for a stable UX.
        catalog.sort(key=lambda m: (m["id"] != settings.cloud_model, m["name"].lower()))
        _FREE_MODELS_CACHE = (now + _FREE_MODELS_TTL, catalog)
        return catalog, False
    except (httpx.HTTPError, ValueError, TypeError, KeyError) as exc:
        logger.warning("free_model_catalog_unavailable: %s", type(exc).__name__)
        return _fallback_catalog(), False


def _models_to_try(settings: Settings, requested: str | None) -> list[str]:
    """Build an ordered attempt list: requested/config model first, then free fallbacks."""
    primary = (requested or settings.cloud_model or "").strip()
    if "openrouter" in settings.cloud_base_url.lower() and not _is_free_model_id(primary):
        raise LLMError(
            "Only $0.00 free-tier models (:free) are permitted for cloud requests in this configuration.",
            status_code=403,
        )
    attempts = [primary]
    for fallback in FREE_MODEL_FALLBACKS:
        if fallback not in attempts:
            attempts.append(fallback)
    return attempts


async def _cloud_chat(
    settings: Settings,
    messages: list[ChatMessage],
    custom_prompt: str | None = None,
    model: str | None = None,
) -> LLMResult:
    api_key = settings.cloud_api_key.get_secret_value()
    if not api_key:
        raise LLMError("Cloud provider is not configured (CLOUD_API_KEY is empty).", status_code=503)

    models_to_try = _models_to_try(settings, model)

    last_error: LLMError | None = None
    async with httpx.AsyncClient(timeout=_client_timeout(settings.llm_timeout_seconds)) as client:
        for model_name in models_to_try:
            payload = {
                "model": model_name,
                "messages": _inject_system(settings, messages, custom_prompt),
            }
            url = f"{settings.cloud_base_url.rstrip('/')}/chat/completions"
            start = time.perf_counter()
            try:
                resp = await client.post(url, json=payload, headers={"Authorization": f"Bearer {api_key}"})
                if resp.status_code == 429:
                    logger.warning("Model %s rate-limited (429), trying fallback...", model_name)
                    last_error = LLMError(_format_quota_error(), status_code=429)
                    continue
                if resp.status_code == 402:
                    raise LLMError("Payment-required model blocked by safety guard.", status_code=402)
                if resp.status_code == 404:
                    last_error = LLMError(f"Cloud model '{model_name}' not found.", status_code=404)
                    continue
                resp.raise_for_status()
                data = resp.json()

                latency = int((time.perf_counter() - start) * 1000)
                usage = data.get("usage") or {}
                text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
                return LLMResult(
                    text=strip_thinking(text),
                    provider="cloud",
                    model=model_name,
                    latency_ms=latency,
                    prompt_tokens=usage.get("prompt_tokens"),
                    completion_tokens=usage.get("completion_tokens"),
                )
            except LLMError as exc:
                if exc.status_code in {429, 404} and model_name != models_to_try[-1]:
                    last_error = exc
                    continue
                raise
            except httpx.TimeoutException as exc:
                last_error = LLMError(f"Cloud request timed out after {int(settings.llm_timeout_seconds)}s.", status_code=504)
                if model_name != models_to_try[-1]:
                    continue
                raise last_error from exc
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code == 429:
                    last_error = LLMError(_format_quota_error(), status_code=429)
                    continue
                if exc.response.status_code == 402:
                    raise LLMError("Payment-required model blocked by safety guard.", status_code=402) from exc
                raise LLMError(f"Cloud API error {exc.response.status_code}", status_code=502) from exc
            except httpx.HTTPError as exc:
                if model_name != models_to_try[-1]:
                    last_error = LLMError(f"Cloud request failed: {type(exc).__name__}", status_code=502)
                    continue
                raise LLMError(f"Cloud request failed: {type(exc).__name__}", status_code=502) from exc

    if last_error:
        raise last_error
    raise LLMError("Cloud request failed.", status_code=502)


@dataclass
class ChatPipelineResult:
    result: LLMResult
    agent: str
    citations: list[str]

    @property
    def text(self) -> str:
        return self.result.text

    @property
    def provider(self) -> str:
        return self.result.provider

    @property
    def model(self) -> str:
        return self.result.model

    @property
    def latency_ms(self) -> int:
        return self.result.latency_ms

    @property
    def prompt_tokens(self) -> int | None:
        return self.result.prompt_tokens

    @property
    def completion_tokens(self) -> int | None:
        return self.result.completion_tokens


def _prepare_messages(messages: list[ChatMessage], settings: Settings | None = None) -> list[ChatMessage]:
    """Trim history to reduce latency/token usage while preserving recent context."""
    if not messages:
        return messages
    max_history = max(2, int(getattr(settings, "llm_max_history_messages", 20) or 20))
    max_chars = max(500, int(getattr(settings, "llm_max_message_chars", 6000) or 6000))
    # Keep system messages (if any) + recent conversational turns, cap oversized content.
    system = [m for m in messages if m.role == "system"][:1]
    convo = [m for m in messages if m.role != "system"]
    convo = convo[-max_history:]
    trimmed: list[ChatMessage] = []
    for m in system + convo:
        content = m.content or ""
        if len(content) > max_chars:
            content = content[:max_chars] + "\n\n[...truncated for performance...]"
        trimmed.append(ChatMessage(role=m.role, content=content))
    return trimmed or messages[-max_history:]


def _is_simple_greeting(text: str) -> bool:
    t = (text or "").strip().lower()
    return len(t) <= 40 and t in {"hi", "hello", "hey", "yo", "thanks", "thank you", "ok", "okay", "cool", "test", "ping"}


async def chat(
    settings: Settings,
    messages: list[ChatMessage],
    provider: str | None,
    agent: str | None = None,
    extra_context: str | None = None,
    user_id: uuid.UUID | None = None,
    model: str | None = None,
):
    """
    Returns ChatPipelineResult for the app pipeline. Also compatible with legacy
    monkeypatches/tests that expect (settings, messages, provider) -> LLMResult.
    """
    chosen = provider or settings.llm_provider
    t0 = time.perf_counter()
    _METRICS["queries_count"] += 1
    messages = _prepare_messages(messages, settings)
    user_text = messages[-1].content if messages else ""

    interception = rag.intercept_consequential_action(user_text, user_id=user_id)
    if interception:
        latency = int((time.perf_counter() - t0) * 1000)
        return ChatPipelineResult(
            result=LLMResult(text=interception, provider="system_guard", model="SOC2-Safety-Sentinel", latency_ms=latency),
            agent="Operations Agent (Guard)",
            citations=[],
        )

    t_route = time.perf_counter()
    active_agent = agent if agent and agent != "auto" else ("knowledge" if _is_simple_greeting(user_text) else rag.classify_agent(user_text))
    if _is_simple_greeting(user_text):
        chunks, citations = [], []
    else:
        chunks, citations = rag.search_knowledge(user_text, user_id=user_id)
    custom_prompt = rag.build_agent_system_prompt(active_agent, chunks)
    if extra_context:
        custom_prompt += "\n\n" + extra_context
    agent_display = f"{active_agent.capitalize()} Agent"
    t_prep = time.perf_counter()
    logger.info(
        "chat provider=%s agent=%s messages=%d prep_ms=%d total_prep_ms=%d citations=%d",
        chosen, active_agent, len(messages), int((t_prep - t_route) * 1000), int((t_prep - t0) * 1000), len(citations),
    )

    if chosen == "cloud":
        api_key = settings.cloud_api_key.get_secret_value()
        if not api_key:
            raise LLMError("Cloud AI is selected but CLOUD_API_KEY is not configured.", status_code=503)
        result = await _cloud_chat(settings, messages, custom_prompt=custom_prompt, model=model)
        result.latency_ms = int((time.perf_counter() - t0) * 1000)
        _record_metrics(result)
        return ChatPipelineResult(result=result, agent=agent_display, citations=citations)

    try:
        result = await _ollama_chat(settings, messages, custom_prompt=custom_prompt)
        result.latency_ms = int((time.perf_counter() - t0) * 1000)
        _record_metrics(result)
        return ChatPipelineResult(result=result, agent=agent_display, citations=citations)
    except LLMError as exc:
        api_key = settings.cloud_api_key.get_secret_value()
        msg = str(exc)
        if "Ollama is not reachable" in msg and api_key:
            logger.info("Ollama unreachable, auto-falling back to cloud")
            result = await _cloud_chat(settings, messages, custom_prompt=custom_prompt, model=model)
            result.latency_ms = int((time.perf_counter() - t0) * 1000)
            _record_metrics(result)
            return ChatPipelineResult(result=result, agent=agent_display, citations=citations)
        if "Ollama is not reachable" in msg and not api_key:
            raise LLMError(
                "Ollama is not running and no cloud API key is configured. Start `ollama serve` or set CLOUD_API_KEY and LLM_PROVIDER=cloud.",
                status_code=503,
            ) from exc
        raise


async def chat_compat(settings: Settings, messages: list[ChatMessage], provider: str | None, agent: str | None = None) -> ChatPipelineResult:
    """Compatibility wrapper: supports monkeypatched llm.chat with legacy signature/return."""
    fn = chat
    # If tests monkeypatched llm.chat, this wrapper won't see it; router should call through module attr.
    try:
        out = fn(settings, messages, provider, agent)
    except TypeError:
        out = fn(settings, messages, provider)
    if hasattr(out, "__await__"):
        out = await out
    if isinstance(out, ChatPipelineResult):
        return out
    if isinstance(out, LLMResult):
        return ChatPipelineResult(result=out, agent=agent or "knowledge", citations=[])
    raise LLMError("Invalid chat result", status_code=500)


def _record_metrics(result: LLMResult) -> None:
    _METRICS["total_latency_ms"] += result.latency_ms
    if result.completion_tokens:
        _METRICS["total_tokens"] += result.completion_tokens


# ---------------------------------------------------------------------------
# Streaming helpers â€” yields raw token strings, then a final "[DONE]" sentinel
# ---------------------------------------------------------------------------

async def stream_ollama(
    settings: Settings,
    messages: list[ChatMessage],
    custom_prompt: str | None = None,
    citations: list[str] | None = None,
    agent_name: str = "knowledge",
) -> AsyncIterator[str]:
    """Yield text tokens from Ollama streaming API, then a JSON stats line."""
    payload = _ollama_payload(settings, messages, custom_prompt, stream=True)
    url = f"{settings.ollama_base_url}/api/chat"
    start = time.perf_counter()
    inside_think = False
    buffer = ""
    try:
        async with httpx.AsyncClient(timeout=_client_timeout(settings.llm_timeout_seconds)) as client:
            async with client.stream("POST", url, json=payload) as resp:
                if resp.status_code == 404:
                    raise LLMError(
                        f"Ollama model '{settings.ollama_model}' not found. Run `ollama pull {settings.ollama_model}` and retry.",
                        status_code=404,
                    )
                resp.raise_for_status()
                prompt_tokens: int | None = None
                completion_tokens: int | None = None
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    token: str = (chunk.get("message", {}) or {}).get("content", "") or ""
                    if token:
                        buffer += token
                        while True:
                            if inside_think:
                                end = _THINK_CLOSE_RE.search(buffer)
                                if not end:
                                    buffer = ""
                                    break
                                buffer = buffer[end.end():]
                                inside_think = False
                                continue
                            start_tag = _THINK_OPEN_RE.search(buffer)
                            if not start_tag:
                                if buffer:
                                    yield buffer
                                    buffer = ""
                                break
                            pre = buffer[:start_tag.start()]
                            if pre:
                                yield pre
                            buffer = buffer[start_tag.end():]
                            inside_think = True
                    if chunk.get("done"):
                        prompt_tokens = chunk.get("prompt_eval_count")
                        completion_tokens = chunk.get("eval_count")
                if buffer and not inside_think:
                    tail = strip_thinking(buffer)
                    if tail:
                        yield tail
        latency = int((time.perf_counter() - start) * 1000)
        _METRICS["total_latency_ms"] += latency
        if completion_tokens:
            _METRICS["total_tokens"] += completion_tokens
        yield json.dumps({
            "__done__": True,
            "provider": "ollama",
            "model": settings.ollama_model,
            "latency_ms": latency,
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "agent": agent_name,
            "citations": citations or [],
        })
    except LLMError:
        raise
    except httpx.TimeoutException as exc:
        raise LLMError(f"Ollama request timed out after {int(settings.llm_timeout_seconds)}s.", status_code=504) from exc
    except httpx.ConnectError as exc:
        raise LLMError("Ollama is not reachable. Is `ollama serve` running?", status_code=503) from exc
    except httpx.HTTPStatusError as exc:
        raise LLMError(f"Ollama error {exc.response.status_code}", status_code=502) from exc
    except httpx.HTTPError as exc:
        raise LLMError(f"Ollama request failed: {type(exc).__name__}", status_code=502) from exc


async def stream_cloud(
    settings: Settings,
    messages: list[ChatMessage],
    custom_prompt: str | None = None,
    citations: list[str] | None = None,
    agent_name: str = "knowledge",
    model: str | None = None,
) -> AsyncIterator[str]:
    """Yield text tokens from an OpenAI-compatible streaming API with zero-cost protection."""
    api_key = settings.cloud_api_key.get_secret_value()
    if not api_key:
        raise LLMError("Cloud provider is not configured (CLOUD_API_KEY is empty).", status_code=503)

    models_to_try = _models_to_try(settings, model)

    last_error: LLMError | None = None
    async with httpx.AsyncClient(timeout=_client_timeout(settings.llm_timeout_seconds)) as client:
        for model_name in models_to_try:
            payload = {
                "model": model_name,
                "messages": _inject_system(settings, messages, custom_prompt),
                "stream": True,
            }
            url = f"{settings.cloud_base_url.rstrip('/')}/chat/completions"
            start = time.perf_counter()
            streamed_any = False
            try:
                async with client.stream("POST", url, json=payload, headers={"Authorization": f"Bearer {api_key}"}) as resp:
                    if resp.status_code == 429:
                        logger.warning("Stream model %s rate-limited (429), trying fallback...", model_name)
                        last_error = LLMError(_format_quota_error(), status_code=429)
                        continue
                    if resp.status_code == 402:
                        raise LLMError("Payment-required model blocked by safety guard.", status_code=402)
                    if resp.status_code == 404:
                        last_error = LLMError(f"Cloud model '{model_name}' not found.", status_code=404)
                        continue
                    resp.raise_for_status()

                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        data_str = line[5:].strip()
                        if data_str == "[DONE]":
                            break
                        try:
                            chunk = json.loads(data_str)
                        except json.JSONDecodeError:
                            continue
                        token = ((chunk.get("choices") or [{}])[0].get("delta") or {}).get("content") or ""
                        if token:
                            token = strip_thinking(token)
                            if token:
                                streamed_any = True
                                yield token

                latency = int((time.perf_counter() - start) * 1000)
                _METRICS["total_latency_ms"] += latency
                yield json.dumps({
                    "__done__": True,
                    "provider": "cloud",
                    "model": model_name,
                    "latency_ms": latency,
                    "prompt_tokens": None,
                    "completion_tokens": None,
                    "agent": agent_name,
                    "citations": citations or [],
                })
                return
            except LLMError as exc:
                if exc.status_code in {429, 404} and not streamed_any and model_name != models_to_try[-1]:
                    last_error = exc
                    continue
                raise
            except httpx.TimeoutException as exc:
                if not streamed_any and model_name != models_to_try[-1]:
                    last_error = LLMError(f"Cloud request timed out after {int(settings.llm_timeout_seconds)}s.", status_code=504)
                    continue
                raise LLMError(f"Cloud request timed out after {int(settings.llm_timeout_seconds)}s.", status_code=504) from exc
            except httpx.HTTPStatusError as exc:
                if exc.response.status_code == 429 and not streamed_any:
                    last_error = LLMError(_format_quota_error(), status_code=429)
                    continue
                if exc.response.status_code == 402:
                    raise LLMError("Payment-required model blocked by safety guard.", status_code=402) from exc
                raise LLMError(f"Cloud API error {exc.response.status_code}", status_code=502) from exc
            except httpx.HTTPError as exc:
                if not streamed_any and model_name != models_to_try[-1]:
                    last_error = LLMError(f"Cloud request failed: {type(exc).__name__}", status_code=502)
                    continue
                raise LLMError(f"Cloud request failed: {type(exc).__name__}", status_code=502) from exc

    if last_error:
        raise last_error
    raise LLMError("All free cloud model endpoints are currently busy. Please retry shortly.", status_code=503)


async def stream_chat(
    settings: Settings,
    messages: list[ChatMessage],
    provider: str | None = None,
    agent: str | None = None,
    extra_context: str | None = None,
    user_id: uuid.UUID | None = None,
    model: str | None = None,
) -> AsyncIterator[str]:
    """Route streaming to the correct provider with enterprise RAG & safety guards."""
    chosen = provider or settings.llm_provider
    t0 = time.perf_counter()
    _METRICS["queries_count"] += 1
    messages = _prepare_messages(messages, settings)
    logger.info("stream_chat provider=%s messages=%d agent=%s", chosen, len(messages), agent)

    user_text = messages[-1].content if messages else ""

    interception = rag.intercept_consequential_action(user_text, user_id=user_id)
    if interception:
        yield interception
        yield json.dumps({
            "__done__": True,
            "provider": "system_guard",
            "model": "SOC2-Safety-Sentinel",
            "latency_ms": int((time.perf_counter() - t0) * 1000),
            "prompt_tokens": None,
            "completion_tokens": None,
            "agent": "Operations Agent (Guard)",
            "citations": [],
        })
        return

    t_route = time.perf_counter()
    active_agent = agent if agent and agent != "auto" else ("knowledge" if _is_simple_greeting(user_text) else rag.classify_agent(user_text))
    if _is_simple_greeting(user_text):
        chunks, citations = [], []
    else:
        chunks, citations = rag.search_knowledge(user_text, user_id=user_id)
    custom_prompt = rag.build_agent_system_prompt(active_agent, chunks)
    if extra_context:
        custom_prompt += "\n\n" + extra_context
    agent_display = f"{active_agent.capitalize()} Agent"
    logger.info(
        "stream_chat prep agent=%s route_ms=%d rag_ms=%d citations=%d",
        active_agent,
        int((t_route - t0) * 1000),
        int((time.perf_counter() - t_route) * 1000),
        len(citations),
    )

    if chosen == "cloud":
        api_key = settings.cloud_api_key.get_secret_value()
        if not api_key:
            yield json.dumps({"__error__": "Cloud AI is selected but CLOUD_API_KEY is not configured. Set CLOUD_API_KEY or switch to Ollama."})
            return
        async for token in stream_cloud(settings, messages, custom_prompt, citations, agent_display, model=model):
            yield token
        return

    try:
        async for token in stream_ollama(settings, messages, custom_prompt, citations, agent_display):
            yield token
    except LLMError as exc:
        api_key = settings.cloud_api_key.get_secret_value()
        msg = str(exc)
        if "Ollama is not reachable" in msg and api_key:
            logger.info("Ollama unreachable, auto-falling back to cloud stream")
            async for token in stream_cloud(settings, messages, custom_prompt, citations, agent_display, model=model):
                yield token
            return
        if "Ollama is not reachable" in msg and not api_key:
            yield json.dumps({"__error__": "Ollama is not reachable and no cloud API key is configured. Start `ollama serve` or set CLOUD_API_KEY."})
            return
        yield json.dumps({"__error__": msg})
        return


async def ollama_status(settings: Settings) -> tuple[bool, list[str]]:
    try:
        async with httpx.AsyncClient(timeout=_client_timeout(5.0)) as client:
            resp = await client.get(f"{settings.ollama_base_url}/api/tags")
            resp.raise_for_status()
            names = [m.get("name", "") for m in resp.json().get("models", []) if isinstance(m, dict)]
            return True, [n for n in names if n]
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        return False, []
