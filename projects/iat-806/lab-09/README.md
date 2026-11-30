# little lying machines — V3 / IAT 806 Lab 09

Copy the entire lab-09 folder to projects/iat-806/ in your website. Open index.html with Live Server. Select an engine, provide your own OpenRouter key if needed, then Start Game. The model generates three fictional friends, their shared situation, secrets and opening messages. There is no prewritten society fallback. If generation fails, retry or change engines on Home.

Switch between the three private chats; each robot texts first. Replies change its trust and anger and animated expression. Every third successful player turn schedules one possible unsolicited message from another robot. This is event-driven, not continuous polling. The gear menu resets the original friendships and opening messages, generates a new AI society, or returns home. Secrets and histories are stored in the browser, not a security boundary; other characters' private chats are not included in prompts. Refresh clears the session. No key is saved.

## Engines
- OpenRouter: nvidia/nemotron-3.5-super-vl:free (availability may change). Visitors supply their own key.
- Ollama: gemma3:1b. Install Ollama, run `ollama pull gemma3:1b`, then `ollama run gemma3:1b`; type `/bye` and leave Ollama running. Use Live Server. For GitHub Pages, follow the course instructions for allowed origins, preferably restrict to your own site. It is not a public backend.
- WebLLM: Llama-3.2-1B-Instruct-q4f16_1-MLC using pinned WebLLM 0.2.89. Requires compatible WebGPU browser/hardware, localhost or HTTPS, and first-use download. One shared model, queued inference. If it fails, try another engine.

## Before submitting
1. Generate a society and test each conversation with OpenRouter. Test reset and new society. Try lying, kindness and reconciliation. Verify the unread badges and expressions.
2. Successfully try Ollama or WebLLM at least once. Replace the pending reflection in index.html with 2–3 sentences about what actually happened compared to OpenRouter. The About toggle contains both prompt templates and model information. If using Ollama include a screenshot or recording.
3. Add a link to projects/iat-806/index.html using your existing gallery structure (or `<a href="lab-09/index.html">Little Lying Machines</a>`). Commit, sync, and verify on GitHub Pages.
4. Submit the live page URL and the GitHub folder URL to Canvas.

## Implementation
index.html and style.css implement two phone screens with CSS and SVG, robot.js generates avatars, scenario.js validates AI-generated societies, app.js stores game state and conversations, and the three engine scripts provide chat(prompt) routing. All content is fictional. No custom backend or external image assets. Emotional scores are intentionally internal; visible expressions and text communicate them. The connectors are adapted from the course pattern, not verbatim starter files.

## V4 — Social dynamics and audio

Start generates three fictional adult human friends with robot avatars. Open the three direct chats, Group chat (public), or Intercepted (three read-only friend-to-friend conversations). Every second successful player turn schedules one bounded two-agent exchange: alternating pair and group. A player group message requests one reply from each friend, sequentially. Each character receives only its own private secret and recent conversations it belongs to. This is simulated privacy, not security: all state resides in the browser. Reset clears conversations and restores the generated openings. New society replaces the cast. Music starts after interaction, with original Web Audio melodies for both screens and effects for sending/receiving messages; settings include mute controls. All audio is synthesized, no downloaded assets. The first audio interaction may be silent on some browsers until the audio context resumes. Actual model reliability, especially on small models, still needs testing. Record real observations in the About panel before submitting.
