// One browser model, shared by all agents. Each request carries its own context.
const WEBLLM_MODEL = "Llama-3.2-1B-Instruct-q4f16_1-MLC";
let webEnginePromise;
let webQueue = Promise.resolve();
function webLLMChat(prompt) {
  const job = webQueue.then(async () => {
    if (!navigator.gpu)
      throw new Error(
        "WebGPU unavailable. Try Chrome or Edge, or select another engine.",
      );
    const status = document.querySelector("#modelStatus");
    if (!webEnginePromise) {
      webEnginePromise = (async () => {
        status.textContent = "Loading browser model…";
        const { CreateMLCEngine } =
          await import("https://esm.run/@mlc-ai/web-llm@0.2.89");
        return CreateMLCEngine(WEBLLM_MODEL, {
          initProgressCallback: (r) => {
            status.textContent = r.text;
          },
        });
      })().catch((e) => {
        webEnginePromise = undefined;
        throw e;
      });
    }
    try {
      const engine = await webEnginePromise;
      status.textContent = "Browser model generating…";
      const result = await engine.chat.completions.create({
        messages: [{ role: "user", content: prompt }],
        temperature: 0.7,
        max_tokens: 2048,
      });
      const content = result.choices[0].message.content;

      console.log("WebLLM raw response:", content);
      console.log("Finish reason:", result.choices[0].finish_reason);

      return content;
    } finally {
      status.textContent = "";
    }
  });
  webQueue = job.catch(() => {});
  return job;
}
