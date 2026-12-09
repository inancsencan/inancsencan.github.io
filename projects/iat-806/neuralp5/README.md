# NeuralField V3.3.3 — Model calibration + Audio-only test

## Updates
- Keeps V3.3.2 audio, conversational memory, persistence and all graphics.
- The visible corruption percentage is **not changed**. Qwen hook strength is now mapped separately:
  `hook = 0.5 * (max(0,(visual / 100 - 0.15) / 0.85) ** 3.4)`.
  The 0–15% band has no model intervention, and stronger language degradation is intended to emerge around 50% and higher, but this remains model-dependent and must be tested.
- Developer mode shows model hook strength after a message is sent.
- Developer mode, below the sound controls: `AUDIO-ONLY CORRUPTION TEST` + slider, starting at 100%. It overrides audio synthesis only; it does NOT affect model or visual corruption. Disable checkbox to return to live audio mapping.
- Experiment mode continues auto +5% per reply, stateless model queries, persistent visual corruption.

## Install
Replace the whole `frontend` folder in `neuralp5` with the files in this ZIP. Backend unchanged. Restart `python server.py`, open `http://127.0.0.1:8000`, Ctrl+Shift+R.

## Demo testing
1. Test a few short independent Qwen questions at 10–45% visual corruption; track whether answers remain intelligible.
2. Switch Alt+M to Developer Mode, click ENABLE SOUND, keep volume low (20–30%), tick AUDIO-ONLY CORRUPTION TEST and move its slider between 0 and 100. No Qwen messages are required to hear the timbral comparison.
3. Disable AUDIO-ONLY CORRUPTION TEST to return to the live-corruption audio behavior.

**Note:** A 50% display value does not guarantee a precise semantic break point. Compare at the same prompt across levels. Sound is synthesized in-browser and has not been audited with real speakers.
