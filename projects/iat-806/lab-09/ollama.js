const OLLAMA_MODEL = "gemma3:1b";
async function ollamaChat(prompt) {
  const response = await fetch("http://localhost:11434/api/chat", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:OLLAMA_MODEL,messages:[{role:"user",content:prompt}],stream:false,format:"json"})
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data.message?.content || "";
}
