const SCENARIO_PROMPT = `Invent a believable, funny everyday conflict among three fictional adult human friends and their mutual friend, the player. They have robot avatars but are ordinary humans; never write about robot life, batteries or firmware. Choose a specific relatable incident (cancelled plans, exclusion, money, party, shared work, jealousy, etc.). Give them nuanced personalities, distinct natural texting styles, motivations and different private knowledge or secrets. Avoid serious abuse or real people. The public premise must not expose secrets. Each friend initiates a private text to the player about the incident, with an interesting detail or question. Also write one public opening message per friend, showing how they present themselves in the group. Return ONLY JSON: {"title":"short title","premise":"two sentences of public context","robots":[{"name":"Emma","personality":"occupation, personality, motivation and texting style","secret":"private knowledge, secret or suspicion","hello":"private opening message","groupHello":"public opening message"},{"name":"Alex","personality":"...","secret":"...","hello":"...","groupHello":"..."},{"name":"Sam","personality":"...","secret":"...","hello":"...","groupHello":"..."}]}. Exactly three distinct names of 2–12 ASCII letters; concise fields, no placeholders. The player is a mutual friend, not an AI operator.`;
function parseScenario(raw) {
  const s = parseObject(raw);
  if (
    !s ||
    typeof s.title !== "string" ||
    !s.title.trim() ||
    typeof s.premise !== "string" ||
    !s.premise.trim() ||
    !Array.isArray(s.robots) ||
    s.robots.length !== 3
  )
    throw Error("Invalid scenario. Try again.");
  const seen = new Set();
  const robots = s.robots.map((r) => {
    if (
      !r ||
      typeof r.name !== "string" ||
      !/^[A-Za-z]{2,12}$/.test(r.name) ||
      seen.has(r.name.toLowerCase()) ||
      [
        "constructor",
        "prototype",
        "tostring",
        "you",
        "group",
        "player",
      ].includes(r.name.toLowerCase())
    )
      throw Error("Invalid or duplicate name.");
    seen.add(r.name.toLowerCase());
    const out = { name: r.name };
    for (const k of ["personality", "secret", "hello", "groupHello"]) {
      if (typeof r[k] !== "string" || !r[k].trim())
        throw Error("Missing character detail: " + k);
      out[k] = r[k].trim().slice(0, 500);
    }
    return out;
  });
  return {
    title: s.title.trim().slice(0, 100),
    premise: s.premise.trim().slice(0, 600),
    robots,
  };
}
