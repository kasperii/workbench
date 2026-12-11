import Anthropic from "https://esm.sh/@anthropic-ai/sdk@1.20.0";
import { AREAS, SCENARIOS } from "./scenarios.js";
import { EXAMPLE } from "./example.js";
import {
  MOODS, SKILLS, PITFALLS,
  characterSystem, CHARACTER_SCHEMA, coachSystem, COACH_SCHEMA, debriefSystem, DEBRIEF_SCHEMA,
} from "./prompts.js";

const $app = document.getElementById("app");
const MOCK = new URLSearchParams(location.search).has("mock");

// ---------- Inställningar ----------

const settings = {
  get key() { return localStorage.getItem("st.key") || ""; },
  set key(v) { v ? localStorage.setItem("st.key", v) : localStorage.removeItem("st.key"); },
  get model() { return localStorage.getItem("st.model") || "claude-opus-5-5"; },
  set model(v) { localStorage.setItem("st.model", v); },
};
const MODELS = {
  "claude-opus-5-5": "Claude Opus 5.5 (bäst kvalitet)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 (snabbare, billigare)",
};

// ---------- Hjälpfunktioner ----------

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (name) => name.split(" ").map((p) => p[0]).join("").slice(0, 2);
const words = (t) => t.trim().split(/\s+/).filter(Boolean).length;
const firstName = (s) => s.person.name.split(" ")[0];
const byId = (id) => SCENARIOS.find((s) => s.id === id);

function avatar(s, size = "lg") {
  const h = s.person.hue;
  return `<div class="avatar ${size}" style="--h:${h}" aria-hidden="true"><span>${esc(initials(s.person.name))}</span></div>`;
}

// ---------- Claude ----------

function client() {
  return new Anthropic({ apiKey: settings.key, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

// Ett anrop som returnerar JSON enligt schemat. Fallbacks är påslagna så att ett
// avböjt svar körs om på en reservmodell i stället för att samtalet stannar.
async function ask({ kind, system, messages, schema, effort }) {
  if (MOCK) return mock(kind, messages);
  const params = {
    model: settings.model,
    max_tokens: 16000,
    system,
    messages,
    output_config: { effort, format: { type: "json_schema", schema } },
  };
  let res;
  try {
    res = await client().beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  } catch (e) {
    if (e?.status === 400 && /fallback/i.test(e.message)) res = await client().messages.create(params);
    else throw e;
  }
  if (res.stop_reason === "refusal") throw new Error("Modellen avböjde att svara på den här repliken. Försök formulera om dig.");
  if (res.stop_reason === "max_tokens") throw new Error("Svaret blev för långt och klipptes av. Försök igen.");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

function friendlyError(e) {
  if (e?.status === 401) return "API-nyckeln godkändes inte. Kontrollera den under Inställningar.";
  if (e?.status === 429) return "För många anrop just nu. Vänta en stund och försök igen.";
  if (e?.status >= 500) return "Tjänsten är tillfälligt överbelastad. Försök igen om en stund.";
  return e?.message || String(e);
}

// Låtsassvar för att testa gränssnittet utan nyckel (?mock i adressen).
async function mock(kind, messages) {
  await new Promise((r) => setTimeout(r, 400));
  const last = messages.at(-1).content;
  if (kind === "character") return { reply: "Mm. Jag vet inte riktigt vad jag ska säga om det.", mood: last.includes("?") ? "oppen" : "avvaktande", openness: 4 };
  if (kind === "coach") return last.includes("?") ? { skills: ["oppen_fraga"], pitfalls: [], comment: "En öppen fråga som bjuder in." } : { skills: [], pitfalls: ["oombett_rad"], comment: "Pröva att fråga i stället för att föreslå." };
  return structuredClone(EXAMPLE.debrief);
}

// ---------- Tal ----------

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voice = {
  supported: { stt: !!Recognition, tts: "speechSynthesis" in window },
  pickVoice(s) {
    const sv = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("sv"));
    if (!sv.length) return null;
    const female = /(alva|klara|sofie|hillevi|astrid|female|kvinna)/i;
    const male = /(oskar|mattias|male|man\b)/i;
    const want = s.person.pronoun === "hon" ? female : male;
    return sv.find((v) => want.test(v.name)) || sv[s.person.hue % sv.length];
  },
  speak(text, s, onStart, onEnd) {
    if (!this.supported.tts) return onEnd?.();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/…/g, ", "));
    u.lang = "sv-SE";
    const v = this.pickVoice(s);
    if (v) u.voice = v;
    u.rate = 0.98;
    u.onstart = onStart;
    u.onend = u.onerror = onEnd;
    speechSynthesis.speak(u);
  },
};
if (voice.supported.tts) speechSynthesis.getVoices();

// ---------- Tillstånd ----------

let state = null; // det pågående samtalet

function newSession(s, challenges, opts) {
  return {
    scenario: s,
    challenges,
    live: opts.live,
    speak: opts.speak,
    turns: [{ who: "med", text: s.opening, mood: "neutral" }],
    history: [
      { role: "user", content: "(Mötet börjar. Ni har precis satt er ner.)" },
      { role: "assistant", content: JSON.stringify({ reply: s.opening, mood: "neutral", openness: 3 }) },
    ],
    mood: "neutral",
    busy: false,
    error: "",
    started: Date.now(),
    debrief: null,
    debriefPromise: null,
    example: false,
  };
}

// ---------- Vyer ----------

let current = ["home", []];
function go(view, ...args) {
  current = [view, args];
  window.scrollTo(0, 0);
  speechSynthesis?.cancel?.();
  views[view](...args);
}

const views = {
  home() {
    const areas = Object.entries(AREAS).map(([key, a]) => {
      const list = SCENARIOS.filter((s) => s.area === key).map((s) => `
        <button class="scenario" data-id="${s.id}">
          ${avatar(s, "sm")}
          <span><strong>${esc(s.title)}</strong><small>${esc(s.person.name)} · ${esc(s.person.role)}</small></span>
        </button>`).join("");
      return `
        <section class="area area-${key}">
          <header><h2>${a.name}</h2><p>${a.lead}</p></header>
          <div class="scenarios">${list}</div>
        </section>`;
    }).join("");
    $app.innerHTML = `
      <section class="intro">
        <h1>Samtalsträning för chefer</h1>
        <p>Öva på svåra samtal med en fiktiv medarbetare. Välj ett samtalsområde och en situation. Du får löpande återkoppling på dina samtalsfärdigheter och en fördjupad genomgång efteråt, med utgångspunkt i motiverande samtal.</p>
        <p class="muted">Inget samtal sparas. Använd inte riktiga namn eller uppgifter om verkliga personer.</p>
        <p><button class="link" id="example">Se ett exempelsamtal med återkoppling →</button></p>
      </section>
      <div class="areas">${areas}</div>`;
    $app.querySelectorAll(".scenario").forEach((b) => b.onclick = () => go("brief", byId(b.dataset.id)));
    $app.querySelector("#example").onclick = () => {
      const s = byId(EXAMPLE.scenarioId);
      state = newSession(s, EXAMPLE.challenges, { live: true, speak: false });
      state.turns = structuredClone(EXAMPLE.turns);
      state.debrief = structuredClone(EXAMPLE.debrief);
      state.example = true;
      go("debrief");
    };
  },

  brief(s) {
    const a = AREAS[s.area];
    const needKey = !settings.key && !MOCK;
    $app.innerHTML = `
      <button class="back link" id="back">← Alla situationer</button>
      <article class="brief">
        <header class="brief-head">
          ${avatar(s, "md")}
          <div>
            <p class="eyebrow">${a.name}</p>
            <h1>${esc(s.title)}</h1>
            <p class="muted">${esc(s.person.name)}, ${s.person.age} år · ${esc(s.person.role)}</p>
          </div>
        </header>
        <div class="brief-grid">
          <div>
            <h3>Uppgift</h3><p>${esc(s.task)}</p>
            <h3>Bakgrund</h3><p>${esc(s.background)}</p>
            <h3>Din uppgift som chef</h3><ul>${s.managerTasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
          </div>
          <aside>
            <h3>Träningsfokus</h3>
            <ul class="tags">${s.focus.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
            <h3>Extra utmaning</h3>
            <p class="muted small">Välj en eller flera, eller låt det bli en överraskning.</p>
            <div class="checks">
              ${s.challenges.map((c, i) => `<label><input type="checkbox" name="ch" value="${i}"> ${esc(c)}</label>`).join("")}
              <label><input type="checkbox" id="surprise"> Överraska mig</label>
            </div>
            <h3>Inställningar</h3>
            <div class="checks">
              <label><input type="checkbox" id="live" checked> Visa återkoppling under samtalet</label>
              <label><input type="checkbox" id="speak" ${voice.supported.tts ? "" : "disabled"}> ${esc(firstName(s))} pratar med röst${voice.supported.tts ? "" : " (stöds inte i den här webbläsaren)"}</label>
            </div>
            ${needKey ? `<p class="notice">En API-nyckel behövs för att starta samtalet. <button class="link" id="keylink">Ange nyckel</button></p>` : ""}
            <button class="primary" id="start" ${needKey ? "disabled" : ""}>Starta samtalet</button>
          </aside>
        </div>
      </article>`;
    $app.querySelector("#back").onclick = () => go("home");
    $app.querySelector("#keylink")?.addEventListener("click", () => openSettings(() => go("brief", s)));
    $app.querySelector("#start").onclick = () => {
      let chosen = [...$app.querySelectorAll('input[name="ch"]:checked')].map((i) => s.challenges[+i.value]);
      if ($app.querySelector("#surprise").checked) {
        const rest = s.challenges.filter((c) => !chosen.includes(c));
        if (rest.length) chosen.push(rest[Math.floor(Math.random() * rest.length)]);
      }
      state = newSession(s, chosen, { live: $app.querySelector("#live").checked, speak: $app.querySelector("#speak").checked });
      go("call");
    };
  },

  call() {
    const s = state.scenario;
    $app.innerHTML = `
      <section class="call">
        <header class="call-bar">
          <div><strong>${esc(s.person.name)}</strong><span class="muted"> · ${esc(s.title)}</span></div>
          <span class="timer" id="timer">00:00</span>
        </header>
        <div class="stage">
          <div class="who">
            <div class="ring" id="ring" data-mood="${state.mood}">${avatar(s, "xl")}</div>
            <p class="mood" id="mood">${MOODS[state.mood]}</p>
          </div>
          <div class="log" id="log" aria-live="polite"></div>
        </div>
        <p class="error" id="error" hidden></p>
        <form class="composer" id="composer">
          ${voice.supported.stt ? `<button type="button" class="mic" id="mic" title="Håll in för att tala" aria-label="Håll in för att tala"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button>` : ""}
          <textarea id="input" rows="2" placeholder="Skriv vad du säger till ${esc(firstName(s))}…" autocomplete="off"></textarea>
          <button class="primary" id="send">Säg</button>
        </form>
        <footer class="call-tools">
          <button class="ghost" id="timeout">Time-out</button>
          <button class="ghost" id="undo">Ångra senaste</button>
          <span class="spacer"></span>
          <button class="danger" id="end">Avsluta samtalet</button>
        </footer>
        <dialog id="timeoutDialog"></dialog>
      </section>`;
    renderLog();
    const timer = setInterval(() => {
      const el = document.getElementById("timer");
      if (!el) return clearInterval(timer);
      const sec = Math.floor((Date.now() - state.started) / 1000);
      el.textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
    }, 1000);

    const input = $app.querySelector("#input");
    $app.querySelector("#composer").onsubmit = (e) => { e.preventDefault(); send(input.value); };
    input.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input.value); } };
    $app.querySelector("#end").onclick = () => {
      if (state.turns.filter((t) => t.who === "chef").length < 2 && !confirm("Samtalet är väldigt kort. Vill du ändå avsluta och få återkoppling?")) return;
      go("reflect");
    };
    $app.querySelector("#undo").onclick = undo;
    $app.querySelector("#timeout").onclick = timeout;
    if (voice.supported.stt) setupMic($app.querySelector("#mic"), input);
    if (state.speak && state.turns.length === 1) say(state.turns[0].text);
    input.focus();
  },

  reflect() {
    const s = state.scenario;
    startDebrief();
    $app.innerHTML = `
      <article class="reflect">
        <p class="eyebrow">Samtalet är avslutat</p>
        <h1>Reflektera först</h1>
        <p>Innan du ser analysen: stanna upp en stund och tänk själv. Dina svar sparas inte, de är bara för dig.</p>
        <label>Vad gjorde du som skapade förtroende hos ${esc(firstName(s))}?<textarea rows="3"></textarea></label>
        <label>Vad hade du kunnat göra annorlunda?<textarea rows="3"></textarea></label>
        <label>Vad vill du träna mer på i nästa samtal?<textarea rows="3"></textarea></label>
        <button class="primary" id="show">Visa analysen</button>
      </article>`;
    $app.querySelector("#show").onclick = () => go("debrief");
  },

  async debrief() {
    const s = state.scenario;
    if (!state.debrief) {
      $app.innerHTML = `<div class="loading"><div class="spinner"></div><p>Handledaren går igenom samtalet…</p></div>`;
      try {
        state.debrief = await startDebrief();
      } catch (e) {
        state.debriefPromise = null;
        $app.innerHTML = `<div class="loading"><p class="error">${esc(friendlyError(e))}</p><button class="primary" id="retry">Försök igen</button></div>`;
        $app.querySelector("#retry").onclick = () => go("debrief");
        return;
      }
    }
    renderDebrief(s, state.debrief);
  },
};

// ---------- Samtalet ----------

function renderLog() {
  const log = document.getElementById("log");
  if (!log) return;
  let n = 0;
  log.innerHTML = state.turns.map((t) => {
    if (t.who === "med") return `<div class="msg med"><span class="who-label">${esc(firstName(state.scenario))}</span>${esc(t.text)}</div>`;
    n++;
    return `<div class="msg chef"><span class="who-label">Du</span>${esc(t.text)}${state.live ? coachChips(t.coach) : ""}</div>`;
  }).join("") + (state.busy ? `<div class="msg med typing"><span></span><span></span><span></span></div>` : "");
  log.scrollTop = log.scrollHeight;
  const send = document.getElementById("send");
  if (send) send.disabled = state.busy;
  const err = document.getElementById("error");
  if (err) { err.hidden = !state.error; err.textContent = state.error; }
}

function coachChips(c) {
  if (c === undefined) return "";
  if (c === null) return `<div class="coach pending">·</div>`;
  if (c.error) return "";
  const chips = [
    ...c.skills.map((k) => `<span class="chip good">✦ ${SKILLS[k]}</span>`),
    ...c.pitfalls.map((k) => `<span class="chip warn">${PITFALLS[k]}</span>`),
  ].join("");
  return `<div class="coach ${c.fresh ? "fresh" : ""}">${chips}<span class="coach-note">${esc(c.comment)}</span></div>`;
}

function setMood(m) {
  state.mood = MOODS[m] ? m : state.mood;
  const ring = document.getElementById("ring");
  if (ring) ring.dataset.mood = state.mood;
  const label = document.getElementById("mood");
  if (label) label.textContent = MOODS[state.mood];
}

function say(text) {
  const ring = () => document.getElementById("ring");
  voice.speak(text, state.scenario, () => ring()?.classList.add("speaking"), () => ring()?.classList.remove("speaking"));
}

function transcript(turns, numbered = false) {
  let n = 0;
  return turns.map((t) => {
    if (t.who === "med") return `${state.scenario.person.name}: ${t.text}`;
    n++;
    const tags = numbered && t.coach && !t.coach.error
      ? ` [markeringar: ${[...t.coach.skills, ...t.coach.pitfalls].join(", ") || "inga"}]` : "";
    return `${numbered ? `Chef (replik ${n})` : "Chef"}: ${t.text}${tags}`;
  }).join("\n");
}

async function send(raw) {
  const text = raw.trim();
  if (!text || state.busy) return;
  const input = document.getElementById("input");
  if (input) input.value = "";
  speechSynthesis?.cancel?.();
  state.error = "";
  const turn = { who: "chef", text, coach: state.live ? null : undefined };
  state.turns.push(turn);
  state.busy = true;
  renderLog();

  const s = state.scenario;
  const context = transcript(state.turns.slice(-7, -1));
  ask({
    kind: "coach",
    system: coachSystem(),
    effort: "low",
    schema: COACH_SCHEMA,
    messages: [{ role: "user", content: `Situation: ${s.title}. ${s.task}\n\nSenaste i samtalet:\n${context}\n\nChefens replik att bedöma:\n"${text}"` }],
  }).then((c) => { turn.coach = { ...c, fresh: true }; }, () => { turn.coach = { error: true }; })
    .finally(() => { renderLog(); if (turn.coach) delete turn.coach.fresh; });

  const messages = [...state.history, { role: "user", content: text }];
  try {
    const r = await ask({ kind: "character", system: characterSystem(s, state.challenges), effort: "low", schema: CHARACTER_SCHEMA, messages });
    state.history = [...messages, { role: "assistant", content: JSON.stringify(r) }];
    state.turns.push({ who: "med", text: r.reply, mood: r.mood, openness: r.openness });
    setMood(r.mood);
    if (state.speak) say(r.reply);
  } catch (e) {
    state.turns.splice(state.turns.indexOf(turn), 1);
    if (input && !input.value) input.value = text;
    state.error = friendlyError(e);
  } finally {
    state.busy = false;
    renderLog();
  }
}

function undo() {
  if (state.busy) return;
  const i = state.turns.findLastIndex((t) => t.who === "chef");
  if (i < 0) return;
  const removed = state.turns.splice(i);
  state.history = state.history.slice(0, -2);
  const prev = state.turns.findLast((t) => t.who === "med");
  setMood(prev?.mood || "neutral");
  const input = document.getElementById("input");
  if (input) input.value = removed[0].text;
  renderLog();
}

function timeout() {
  const s = state.scenario;
  const last = state.turns.findLast((t) => t.who === "chef" && t.coach && !t.coach.error);
  const d = document.getElementById("timeoutDialog");
  d.innerHTML = `
    <h2>Time-out</h2>
    <p>Ta ett andetag. ${esc(firstName(s))} väntar.</p>
    ${last ? `<h3>Om din senaste replik</h3><p>${esc(last.coach.comment)}</p>` : ""}
    <h3>Träningsfokus</h3>
    <ul>${s.focus.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
    <h3>Påminnelse</h3>
    <p class="small">Öppna frågor, bekräftelser, reflektioner och sammanfattningar. Utforska innan du löser. Låt ${esc(firstName(s))} komma fram till egna idéer.</p>
    <form method="dialog"><button class="primary">Tillbaka till samtalet</button></form>`;
  d.showModal();
}

function setupMic(btn, input) {
  let rec = null;
  let base = "";
  const start = (e) => {
    e.preventDefault();
    if (rec || state.busy) return;
    speechSynthesis?.cancel?.();
    rec = new Recognition();
    rec.lang = "sv-SE";
    rec.interimResults = true;
    rec.continuous = true;
    base = input.value ? input.value.trim() + " " : "";
    rec.onresult = (ev) => {
      input.value = base + [...ev.results].map((r) => r[0].transcript).join("");
    };
    rec.onerror = (ev) => { if (ev.error === "not-allowed") { state.error = "Mikrofonen är blockerad. Tillåt den i webbläsaren, eller skriv i stället."; renderLog(); } };
    rec.onend = () => {
      btn.classList.remove("on");
      const finished = rec?.sendOnEnd;
      rec = null;
      if (finished) send(input.value);
    };
    rec.start();
    btn.classList.add("on");
  };
  const stop = () => { if (rec) { rec.sendOnEnd = true; rec.stop(); } };
  btn.addEventListener("pointerdown", start);
  btn.addEventListener("pointerup", stop);
  btn.addEventListener("pointerleave", stop);
  btn.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) start(e); });
  btn.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") stop(); });
}

// ---------- Återkoppling ----------

function startDebrief() {
  if (state.debriefPromise) return state.debriefPromise;
  const s = state.scenario;
  const content = `# Scenario: ${s.title} (${AREAS[s.area].name})
Chefens uppgift: ${s.task}
Bakgrund: ${s.background}
Träningsfokus: ${s.focus.join(", ")}

# Medarbetaren: ${s.person.name}
Perspektiv: ${s.perspective.join(" ")}
Dold agenda: ${s.hidden}
Valda extra utmaningar: ${state.challenges.join(" ") || "inga"}

# Samtalet
${transcript(state.turns, true)}`;
  state.debriefPromise = ask({ kind: "debrief", system: debriefSystem(), effort: "high", schema: DEBRIEF_SCHEMA, messages: [{ role: "user", content }] });
  state.debriefPromise.catch(() => {});
  return state.debriefPromise;
}

function stats() {
  const chef = state.turns.filter((t) => t.who === "chef");
  const count = (k) => chef.filter((t) => t.coach?.skills?.includes(k)).length;
  const pit = (k) => chef.filter((t) => t.coach?.pitfalls?.includes(k)).length;
  const wc = words(chef.map((t) => t.text).join(" "));
  const wm = words(state.turns.filter((t) => t.who === "med").map((t) => t.text).join(" "));
  return {
    replies: chef.length,
    oars: { open_questions: count("oppen_fraga"), affirmations: count("bekraftelse"), reflections: count("reflektion"), summaries: count("sammanfattning") },
    selfLead: count("sjalvledarskap"),
    pitfalls: Object.fromEntries(Object.keys(PITFALLS).map((k) => [k, pit(k)])),
    chefShare: wc + wm ? Math.round((100 * wc) / (wc + wm)) : 0,
  };
}

const JDN_LABEL = { ja: "Ja", delvis: "Delvis", nej: "Nej", ej_aktuellt: "Ej aktuellt" };

function renderDebrief(s, d) {
  const st = stats();
  const oarsRows = [
    ["open_questions", "Öppna frågor", "I vilken utsträckning bjöd du in till reflektion, utforskande och egna resonemang?"],
    ["affirmations", "Bekräftelser", "Hur väl uppmärksammades styrkor, ansträngningar och resurser?"],
    ["reflections", "Reflektioner", "Hur väl visade du förståelse för medarbetarens perspektiv?"],
    ["summaries", "Sammanfattningar", "Hur hjälpte sammanfattningarna samtalet framåt och skapade struktur?"],
  ];
  const spiritRows = [
    ["respect", "Visade respekt för medarbetarens perspektiv"],
    ["partnership", "Arbetade tillsammans med medarbetaren snarare än ovanifrån"],
    ["curiosity", "Visade nyfikenhet och genuint intresse"],
    ["autonomy", "Stödde autonomi och eget ansvarstagande"],
    ["non_judging", "Undvek att döma eller argumentera"],
  ];
  const resRows = [
    ["listened_first", "Lyssnade innan lösningar föreslogs"],
    ["avoided_arguing", "Undvek att argumentera"],
    ["explored_perspective", "Utforskade medarbetarens perspektiv"],
    ["showed_understanding", "Visade förståelse för medarbetarens situation"],
    ["own_solutions", "Hjälpte medarbetaren formulera egna lösningar"],
  ];
  const slRows = [["ideas", "Egna idéer"], ["solutions", "Lösningar"], ["motives", "Motiv för förändring"], ["decisions", "Egna beslut"], ["next_steps", "Konkreta nästa steg"]];
  const pitList = Object.entries(st.pitfalls).filter(([, n]) => n).map(([k, n]) => `<li>${PITFALLS[k]} <b>${n}</b></li>`).join("");
  const style = Math.max(0, Math.min(100, d.style));
  const pill = (v) => `<span class="pill v-${v}">${JDN_LABEL[v]}</span>`;

  $app.innerHTML = `
    <article class="debrief">
      <header class="brief-head">
        ${avatar(s, "md")}
        <div>
          <p class="eyebrow">Återkoppling${state.example ? " · exempel" : ""}</p>
          <h1>${esc(s.title)}</h1>
          <p class="muted">Samtal med ${esc(s.person.name)} · ${st.replies} repliker från dig</p>
        </div>
      </header>
      ${state.example ? `<p class="notice">Det här är ett påhittat exempelsamtal som visar hur återkopplingen ser ut.</p>` : ""}

      <section class="card lead"><p>${esc(d.overall)}</p></section>

      <section class="grid2">
        <div class="card">
          <h2>Samtalsfärdigheter (OARS)</h2>
          ${oarsRows.map(([k, name, q]) => `
            <div class="oars">
              <div class="oars-head"><h3>${name}</h3><span class="count">${st.oars[k]}</span></div>
              <p class="q">${q}</p>
              <p>${esc(d.oars[k])}</p>
            </div>`).join("")}
          <p class="small muted">Frågor som främjar självledarskap: <b>${st.selfLead}</b></p>
        </div>
        <div>
          <div class="card">
            <h2>Samtalets karaktär</h2>
            <div class="scale"><span>Styrande</span><div class="track"><div class="dot" style="left:${style}%"></div></div><span>Utforskande</span></div>
            <h3>Talutrymme</h3>
            <div class="share"><div style="width:${st.chefShare}%">Du ${st.chefShare}%</div><div>${esc(firstName(s))} ${100 - st.chefShare}%</div></div>
            ${pitList ? `<h3>Fallgropar som observerades</h3><ul class="pits">${pitList}</ul>` : ""}
          </div>
          <div class="card">
            <h2>Respektfullt förhållningssätt (MI-andan)</h2>
            <table class="rating">${spiritRows.map(([k, label]) => `
              <tr><td>${label}</td><td>${[1, 2, 3, 4, 5].map((n) => `<span class="box ${n === d.spirit[k] ? "on" : ""}">${n}</span>`).join("")}</td></tr>`).join("")}
            </table>
            <p class="small">${esc(d.spirit_comment)}</p>
          </div>
        </div>
      </section>

      <section class="grid2">
        <div class="card">
          <h2>Hantering av motstånd och tveksamhet</h2>
          <table class="jdn">${resRows.map(([k, label]) => `<tr><td>${label}</td><td>${pill(d.resistance[k])}</td></tr>`).join("")}</table>
        </div>
        <div class="card">
          <h2>Främjande av självledarskap</h2>
          <p class="small muted">I vilken grad formulerade medarbetaren själv:</p>
          <table class="jdn">${slRows.map(([k, label]) => `<tr><td>${label}</td><td>${pill(d.self_leadership[k])}</td></tr>`).join("")}</table>
        </div>
      </section>

      <section class="card">
        <h2>Nyckelögonblick</h2>
        ${d.moments.map((m) => `
          <div class="moment ${m.kind}">
            <p class="eyebrow">${m.kind === "styrka" ? "Styrka" : "Pröva nästa gång"} · replik ${m.turn}</p>
            <blockquote>${esc(m.quote)}</blockquote>
            <p>${esc(m.comment)}</p>
            ${m.try_instead ? `<p class="try"><span>Pröva:</span> ”${esc(m.try_instead)}”</p>` : ""}
          </div>`).join("")}
      </section>

      <section class="grid3">
        <div class="card"><h3>Det som skapade förtroende</h3><p>${esc(d.trust_builders)}</p></div>
        <div class="card"><h3>Din starkaste färdighet</h3><p>${esc(d.strongest_skill)}</p></div>
        <div class="card"><h3>Träna mer på</h3><p>${esc(d.train_next)}</p></div>
      </section>

      <section class="card hidden-agenda">
        <h2>Det ${esc(firstName(s))} bar på</h2>
        <p class="eyebrow">${d.hidden_agenda_revealed ? "Kom fram i samtalet" : "Kom inte fram i samtalet"}</p>
        <p>${esc(d.hidden_agenda_comment)}</p>
      </section>

      <details class="card">
        <summary><h2>Hela samtalet</h2></summary>
        <div class="log static">${state.turns.map((t) => t.who === "med"
          ? `<div class="msg med"><span class="who-label">${esc(firstName(s))}</span>${esc(t.text)}</div>`
          : `<div class="msg chef"><span class="who-label">Du</span>${esc(t.text)}${coachChips(t.coach)}</div>`).join("")}</div>
      </details>

      <section class="card">
        <h2>Frågor att diskutera i gruppen</h2>
        <ol class="small">
          <li>Hur väl lyckades du lyssna och sammanfatta?</li>
          <li>Hur stor del av samtalet talade du respektive medarbetaren?</li>
          <li>Hur hanterades motstånd, frustration eller starka känslor?</li>
          <li>I vilken grad skapades delaktighet?</li>
          <li>Vilka frågor ledde till reflektion och eget tänkande?</li>
          <li>Vilka beteenden bidrog till ökat ansvarstagande?</li>
        </ol>
      </section>

      <div class="actions">
        <button class="ghost" id="print">Skriv ut / spara som PDF</button>
        <button class="ghost" id="download">Ladda ner samtalet</button>
        ${state.example ? "" : `<button class="ghost" id="again">Gör om samma situation</button>`}
        <button class="primary" id="home">Välj en ny situation</button>
      </div>
    </article>`;

  $app.querySelector("#print").onclick = () => { $app.querySelectorAll("details").forEach((x) => x.open = true); print(); };
  $app.querySelector("#download").onclick = () => {
    const blob = new Blob([`Samtalsträning: ${s.title}\n${new Date().toLocaleString("sv-SE")}\n\n${transcript(state.turns)}\n`], { type: "text/plain;charset=utf-8" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `samtal-${s.id}.txt` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $app.querySelector("#again")?.addEventListener("click", () => go("brief", s));
  $app.querySelector("#home").onclick = () => go("home");
}

// ---------- Inställningsdialog ----------

function openSettings(after) {
  const d = document.getElementById("settings");
  d.innerHTML = `
    <form method="dialog" id="settingsForm">
      <h2>Inställningar</h2>
      <label>Anthropic API-nyckel
        <input type="password" id="key" value="${esc(settings.key)}" placeholder="sk-ant-…" autocomplete="off" spellcheck="false">
      </label>
      <p class="small muted">Nyckeln sparas bara i den här webbläsaren och skickas direkt till Anthropic. Samtalen skickas till Anthropic för att generera svar men sparas inte av den här sidan. I en skarp version ligger nyckeln på en server i stället.</p>
      <label>Modell
        <select id="model">${Object.entries(MODELS).map(([id, name]) => `<option value="${id}" ${id === settings.model ? "selected" : ""}>${name}</option>`).join("")}</select>
      </label>
      <div class="actions">
        ${settings.key ? `<button type="button" class="ghost" id="clear">Ta bort nyckeln</button>` : ""}
        <button class="primary" value="save">Spara</button>
      </div>
    </form>`;
  d.querySelector("#clear")?.addEventListener("click", () => { settings.key = ""; d.close(); after?.(); });
  d.querySelector("#settingsForm").onsubmit = () => {
    settings.key = d.querySelector("#key").value.trim();
    settings.model = d.querySelector("#model").value;
    setTimeout(() => after?.());
  };
  d.showModal();
}

document.getElementById("openSettings").onclick = () => openSettings(() => {
  if (current[0] === "home" || current[0] === "brief") go(current[0], ...current[1]);
});
document.getElementById("brand").onclick = (e) => {
  e.preventDefault();
  if (document.querySelector(".call") && state.turns.length > 1 && !confirm("Lämna samtalet? Det går inte att återuppta.")) return;
  go("home");
};

go("home");
