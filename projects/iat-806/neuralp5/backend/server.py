"""NeuralField Live: local Qwen3-0.6B streaming inference + activation intervention.

Run from an activated Python virtual environment: python server.py
"""
import json
import threading
from pathlib import Path

import torch
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import uvicorn

HERE = Path(__file__).resolve().parent
FRONTEND = HERE.parent / "frontend"
MODEL_NAME = "Qwen/Qwen3-0.6B"
TARGET_LAYER = 14    # 1-based: model.model.layers[13]
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
LOCK = threading.Lock()  # only one generation touches the model/hooks at a time
model = None
tokenizer = None

app = FastAPI(title="NeuralField Live", docs_url=None, redoc_url=None)
# The backend is loopback-only. Explicit allowlist; never use wildcard for this API.
app.add_middleware(CORSMiddleware,
    allow_origins=["https://inancsencan.github.io", "http://127.0.0.1:8000", "http://localhost:8000", "http://127.0.0.1:5500", "http://localhost:5500", "http://127.0.0.1:5501", "http://localhost:5501"],
    allow_credentials=False, allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"], max_age=600)

@app.middleware("http")
async def private_network_preflight(request: Request, call_next):
    response = await call_next(request)
    if (request.headers.get("origin") == "https://inancsencan.github.io"
        and request.headers.get("access-control-request-private-network") == "true"):
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=24)
    corruption: float = Field(ge=0.0, le=0.5)
    max_new_tokens: int = Field(default=100, ge=1, le=200)


def load_model():
    global model, tokenizer
    if model is not None:
        return
    print(f"Loading {MODEL_NAME} on {DEVICE}...")
    from transformers import AutoTokenizer, AutoModelForCausalLM
    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    model = AutoModelForCausalLM.from_pretrained(
        MODEL_NAME, dtype=torch.float16 if DEVICE == "cuda" else torch.float32
    ).to(DEVICE)
    model.eval()
    print("Qwen ready.")


@app.get("/")
def index():
    return FileResponse(FRONTEND / "index.html")


@app.get("/api/status")
def status():
    return {"model": MODEL_NAME, "device": DEVICE, "loaded": model is not None,
            "target_layer": TARGET_LAYER}


def generate_events(req: ChatRequest):
    # Sync iterator is executed by Starlette in a threadpool. Each yield immediately
    # sends one newline-delimited JSON event, no websocket dependencies.
    acquired = LOCK.acquire(blocking=False)
    if not acquired:
        yield json.dumps({"type": "error", "message": "Model is busy. Try again."}) + "\n"
        return
    handle = None
    try:
        yield json.dumps({"type": "status", "message": "Loading local model / generating..."}) + "\n"
        load_model()
        safe_messages = [
            {"role": m.role, "content": m.content.strip()[:2500]}
            for m in req.messages[-12:] if m.role in ("user", "assistant") and m.content.strip()
        ]
        if not safe_messages or safe_messages[-1]["role"] != "user":
            raise ValueError("The last message must be from the user.")

        encoded = tokenizer.apply_chat_template(
            safe_messages, tokenize=True, add_generation_prompt=True,
            enable_thinking=False, return_tensors="pt", return_dict=True
        ).to(DEVICE)
        # Truncate older context if needed. Chat template is still useful for recent context.
        input_ids = encoded["input_ids"][:, -1024:]
        attention_mask = encoded.get("attention_mask")
        if attention_mask is not None:
            attention_mask = attention_mask[:, -input_ids.shape[1]:]

        noise_gen = torch.Generator(device=DEVICE)
        noise_gen.manual_seed(42)  # deterministic interventions at same input and level
        measurements = []
        sampled = []
        sample_indices = None

        def intervention(module, args, output):
            nonlocal sampled, sample_indices
            original = output[0] if isinstance(output, tuple) else output
            if not torch.is_tensor(original):
                return output
            if sample_indices is None:
                sample_indices = torch.linspace(
                    0, original.shape[-1] - 1, steps=32, device=original.device
                ).long()
            rms = original.float().square().mean().sqrt()
            if req.corruption > 0:
                noise = torch.randn(
                    original.shape, device=original.device, dtype=original.dtype,
                    generator=noise_gen
                )
                modified = (original.float() + noise.float() * rms * req.corruption).to(original.dtype)
                change = (modified.float() - original.float()).abs().mean().item()
            else:
                modified = original
                change = 0.0
            measurements.append(change)
            sampled = [round(float(x), 4) for x in
                       modified[0, -1].float().index_select(0, sample_indices).cpu().tolist()]
            if isinstance(output, tuple):
                return (modified,) + output[1:]
            return modified

        handle = model.model.layers[TARGET_LAYER - 1].register_forward_hook(intervention)
        eos = model.generation_config.eos_token_id
        eos_set = set(eos if isinstance(eos, list) else [eos])
        if tokenizer.eos_token_id is not None:
            eos_set.add(tokenizer.eos_token_id)
        cache = None
        generated = []
        next_input = input_ids
        with torch.inference_mode():
            for i in range(req.max_new_tokens):
                output = model(
                    input_ids=next_input,
                    attention_mask=attention_mask,
                    past_key_values=cache,
                    use_cache=True,
                )
                cache = output.past_key_values
                next_token = output.logits[:, -1, :].argmax(dim=-1, keepdim=True)
                tid = next_token.item()
                if tid in eos_set:
                    break
                generated.append(tid)
                response = tokenizer.decode(generated, skip_special_tokens=True)
                event = {"type": "token", "text": response, "step": i + 1,
                         "activation": sampled,
                         "mean_change": round(measurements[-1], 6) if measurements else 0.0}
                yield json.dumps(event, ensure_ascii=False) + "\n"
                next_input = next_token
                if attention_mask is not None:
                    attention_mask = torch.cat(
                        [attention_mask, torch.ones((1, 1), dtype=attention_mask.dtype,
                                                     device=attention_mask.device)], dim=1
                    )
        yield json.dumps({"type": "done", "text": tokenizer.decode(generated, skip_special_tokens=True),
                          "tokens": len(generated), "corruption": req.corruption,
                          "mean_change": round(sum(measurements) / max(1, len(measurements)), 6)},
                         ensure_ascii=False) + "\n"
    except Exception as exc:
        import traceback
        traceback.print_exc()
        yield json.dumps({"type": "error", "message": f"{type(exc).__name__}: {exc}"},
                         ensure_ascii=False) + "\n"
    finally:
        if handle is not None:
            handle.remove()
        LOCK.release()


@app.post("/api/chat")
def chat(req: ChatRequest):
    return StreamingResponse(generate_events(req), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


app.mount("/", StaticFiles(directory=FRONTEND, html=True), name="frontend")

if __name__ == "__main__":
    print("Open http://127.0.0.1:8000 in Chrome (p5.js + live Qwen).")
    uvicorn.run(app, host="127.0.0.1", port=8000)
