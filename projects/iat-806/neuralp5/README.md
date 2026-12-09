# NeuralField — p5.js + Live Qwen (v1)

This is an **independent experimental branch**, based on the working p5.js Lighting v2. It does not modify your Three.js/Codex project.

## Run on Windows (existing NeuralField Python 3.11 .venv)

Extract the ZIP anywhere. In VS Code / PowerShell:

```powershell
# Activate your existing NeuralField virtual environment first (adjust path if necessary)
C:\Users\Lenovo\Documents\NeuralField\.venv\Scripts\Activate.ps1
cd path\to\NeuralField_p5_Live_v1\backend
python -m pip install -r requirements.txt
python server.py
```

Open **http://127.0.0.1:8000/** in Chrome. The backend serves the frontend on the same origin, so no Live Server is necessary. The p5.js library and Google fonts load from CDNs, so those assets initially require internet access.

Press **START FIELD**, **CONNECT LOCAL QWEN**, and send a message. The first message may load model weights from Hugging Face if the model is not cached.

## Mechanism

1. The chat UI sends the previous turns and slider corruption to a local FastAPI endpoint.
2. `Qwen/Qwen3-0.6B` generates using cached autoregressive inference.
3. The server hooks transformer layer 14, measures mean activation changes, injects seeded noise (strength 0–0.5), and streams 32 sampled hidden-state values per token over NDJSON.
4. The p5.js client displays generated text as it arrives; every 12 model tokens it turns real samples into 4–9 new 3D streamlines. Activation features modulate cluster seed, deviation strength, Z offset, growth duration, and count; mean intervention change influences deformation. This is an **artistic projection**, not a literal depiction of thoughts.
5. The baseline field remains intact. Corruption at zero still produces new fibers when the model responds, but does not inject noise.

The existing manual Add Lines and all lighting controls still work without the backend.

## Important limits

- Offline: visualization loads without Qwen once CDN assets are reachable; **only the live chat needs the local Python server**.
- Local only: FastAPI binds **127.0.0.1:8000**. Other people on the internet cannot use the GPU backend.
- CPU inference possible but slow. An NVIDIA CUDA environment with existing PyTorch/Transformers is recommended.
- Sequential inference: server serializes requests with a lock; no multi-user support.
- Bound to 900 total fibers to avoid uncontrolled geometry growth. For further conversations restart the field to reset.
- Generated activations are sampled only from the current forward pass and linearly projected to visual parameters. These are not explanations of model reasoning.
- The current corruption selector only affects **future** forward passes, not already generated model responses.
- Chrome/browser rendering and CUDA model execution have **not been verified** here; syntax and static checks were performed.

## Project files

`frontend/index.html`, `style.css`, `sketch.js`, `chat.js`; `backend/server.py`, `requirements.txt`.

