// The same chat(prompt) pattern as the lab starter, with a user-entered key.
const OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
async function openRouterChat(prompt) {
  const key = document.querySelector("#key").value.trim();
  if (!key) throw new Error("Paste your OpenRouter API key first.");
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST", headers: {Authorization: `Bearer ${key}`, "Content-Type": "application/json"},
    body: JSON.stringify({model: OPENROUTER_MODEL, messages: [{role:"user",content:prompt}], temperature:0.7})
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || response.statusText);
  return data.choices?.[0]?.message?.content || "";
}
async function chat(prompt) {
  const engine = document.querySelector("#engine").value;
  return engine === "ollama" ? ollamaChat(prompt) : engine === "webllm" ? webLLMChat(prompt) : openRouterChat(prompt);
}
