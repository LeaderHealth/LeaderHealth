import type { DarkUgcCreator, DarkUgcVideoStat } from "./darkugc";

export type ScoutStep = "videos" | "brief" | "fit" | "reach";
export type BriefLang = "es" | "en";
export type BriefLen = "15" | "30" | "60";
export type BriefPreset = "tired" | "cycle" | "labs" | "horm";
export type BriefAnswer = "labs" | "visit" | "panel";
export type ReachChannel = "dm" | "email";

export type FitCheck = {
  key: string;
  title: string;
  detail: string;
  ok: boolean;
  action: string;
  doneDetail: string;
};

export const BRIEF_PRESETS: Record<BriefPreset, { label: string; es: [string, string, string]; en: [string, string, string] }> = {
  tired: {
    label: "Always tired",
    es: ["¿Cansada todo el tiempo y nadie sabe por qué?", "El bajón de las 3pm que todas conocemos", "Pide tus análisis en la app de Leader Health y un clínico te explica los resultados"],
    en: ["Tired all the time and no one knows why?", "Act out the 3pm crash everyone knows", "Order labs in the Leader Health app and a clinician walks you through the results"],
  },
  cycle: {
    label: "Cycle changes",
    es: ["Mi ciclo cambió y no sé si es normal", "Revisa el calendario confundida", "Agenda un panel hormonal en la app y platícalo con un clínico"],
    en: ["My cycle changed and I don’t know if it’s normal", "Scrolls a period app, confused", "Book a hormone panel in the app and talk it over with a clinician"],
  },
  labs: {
    label: "Never had labs",
    es: ["¿Cuándo fue la última vez que te hiciste análisis?", "No se acuerda, busca fotos viejas", "Pide tus análisis desde la app y recibe los resultados explicados"],
    en: ["When did you last get labs done?", "Can’t remember, scrolls old photos", "Order labs from the app and get the results explained"],
  },
  horm: {
    label: "Hormone questions",
    es: ["Nadie me explicó mis hormonas", "Buscando síntomas a las 2am", "Pregúntale a un clínico de Leader Health qué dicen tus análisis"],
    en: ["No one ever explained my hormones", "Googling symptoms at 2am", "Ask a Leader Health clinician what your labs actually say"],
  },
};

export const BRIEF_ANSWERS: Record<BriefAnswer, { title: string; detail: string; es: string; en: string; onScreen: string }> = {
  labs: {
    title: "Order labs",
    detail: "They order a lab panel in the app",
    es: "Pide tus análisis en la app de Leader Health y un clínico te explica los resultados",
    en: "Order labs in the Leader Health app and a clinician walks you through the results",
    onScreen: "Screen-record ordering a lab panel in the app. Hide name, birthday and address.",
  },
  visit: {
    title: "Video visit",
    detail: "They book a clinician by video",
    es: "Agenda una videollamada con un clínico de Leader Health desde la app",
    en: "Book a video visit with a Leader Health clinician from the app",
    onScreen: "Show the booking screen, then cut to them on a call. No real clinician faces without consent.",
  },
  panel: {
    title: "Hormone panel",
    detail: "They pick a hormone lab panel",
    es: "Elige un panel hormonal en la app y platícalo con un clínico",
    en: "Pick a hormone panel in the app and talk it over with a clinician",
    onScreen: "Show the panel page and price, not results. No lab values on screen.",
  },
};

const BANNED = ["cure", "fix", "guarantee", "miracle", "lose weight", "cura", "arregla", "garantiza", "milagro", "bajar de peso"];
const SCRIPT_TIMES: Record<BriefLen, [string, string, string, string]> = {
  "15": ["0–2s", "2–6s", "6–13s", "13–15s"],
  "30": ["0–3s", "3–10s", "10–25s", "25–30s"],
  "60": ["0–3s", "3–20s", "20–50s", "50–60s"],
};

function compactNumber(value: string) {
  const match = value.trim().replace(/,/g, "").match(/^([\d.]+)\s*([KMB])?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = (match[2] ?? "").toUpperCase();
  if (unit === "K") return amount * 1_000;
  if (unit === "M") return amount * 1_000_000;
  if (unit === "B") return amount * 1_000_000_000;
  return amount;
}

function dayValue(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function daysSince(value: string, now = new Date()) {
  const day = dayValue(value);
  if (!day) return null;
  const then = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(then)) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(0, Math.round((today - then) / 86_400_000));
}

function looksSpanish(text: string) {
  return /[áéíóúñ¿¡]/i.test(text) || /\b(que|pero|tengo|hola|porque|cuando|cómo|como)\b/i.test(text);
}

export function inferBriefLang(creator: DarkUgcCreator): BriefLang {
  const lines = creator.topVideos.map((video) => video.openingLine).join(" ");
  return looksSpanish(lines) ? "es" : "en";
}

export function dmChannelLabel(platform: string) {
  if (platform === "Instagram") return "Instagram DM";
  if (platform === "TikTok") return "TikTok DM";
  return "Direct message";
}

export function briefBaseLines(preset: BriefPreset, lang: BriefLang, answer: BriefAnswer | "") {
  const lines = BRIEF_PRESETS[preset][lang];
  return [lines[0], lines[1], answer ? BRIEF_ANSWERS[answer][lang] : lines[2]] as [string, string, string];
}

type BriefBank = {
  problems: Record<BriefLang, string[]>;
  relates: Record<BriefLang, string[]>;
};

const BRIEF_BANKS: Record<BriefPreset, BriefBank> = {
  tired: {
    problems: {
      en: [
        "Tired all the time and no one knows why?",
        "Why am I exhausted even after a full night of sleep?",
        "I crash every afternoon and I still don’t know why",
        "Coffee stopped working and I’m still wiped",
        "I used to have energy. Now I don’t.",
        "Why do I feel tired before the day even starts?",
        "Everyone says I’m just busy. I don’t think that’s it.",
        "I sleep, I wake up, and I’m still tired",
        "The 3pm wall hits me every single day",
        "I’m running on empty and I want a real next step",
        "Why does rest not feel like rest anymore?",
        "I keep pushing through, and I’m still exhausted",
      ],
      es: [
        "¿Cansada todo el tiempo y nadie sabe por qué?",
        "¿Por qué sigo agotada aunque dormí toda la noche?",
        "Me caigo todas las tardes y todavía no sé por qué",
        "El café ya no me hace nada y sigo sin energía",
        "Antes tenía energía. Ahora no.",
        "¿Por qué me siento cansada antes de empezar el día?",
        "Todos dicen que solo estoy ocupada. Yo no lo creo.",
        "Duermo, me despierto y sigo cansada",
        "El bajón de las 3pm me pega todos los días",
        "Estoy sin energía y quiero un siguiente paso claro",
        "¿Por qué descansar ya no se siente como descanso?",
        "Sigo empujando y sigo agotada",
      ],
    },
    relates: {
      en: [
        "Act out the 3pm crash everyone knows",
        "Stare at a full coffee, still exhausted",
        "Hit snooze, then sit on the edge of the bed",
        "Yawn through a meeting and try to hide it",
        "Cancel plans because there is no energy left",
        "Check the clock. It’s only 2pm, already done.",
        "Drag through the grocery store on autopilot",
        "Sit in the car before going inside, too tired to move",
        "Open the laptop, then close it again",
        "Laugh it off, then admit the crash is real",
        "Look at yesterday’s to-do list, still unfinished",
        "Put on workout clothes, then sit back down",
      ],
      es: [
        "El bajón de las 3pm que todas conocemos",
        "Mira el café lleno y sigue agotada",
        "Pone snooze y se queda sentada en la cama",
        "Bosteza en una junta e intenta disimularlo",
        "Cancela planes porque ya no le queda energía",
        "Mira el reloj. Apenas son las 2pm y ya no puede.",
        "Camina el súper en automático",
        "Se queda en el carro antes de entrar, demasiado cansada",
        "Abre la laptop y la vuelve a cerrar",
        "Se ríe, luego admite que el bajón es real",
        "Mira la lista de ayer, todavía sin terminar",
        "Se pone ropa de ejercicio y se vuelve a sentar",
      ],
    },
  },
  cycle: {
    problems: {
      en: [
        "My cycle changed and I don’t know if it’s normal",
        "My period is late again and I’m tired of guessing",
        "Why did my cycle suddenly get so different?",
        "I track everything and I still don’t understand my cycle",
        "Cramps, mood swings, and no clear next step",
        "Is this cycle change something I should ask about?",
        "My app says one thing. My body says another.",
        "I keep waiting for my cycle to go back to normal",
        "Nobody explained why my cycle feels off this month",
        "I don’t want another guess. I want a next step.",
        "Why is this cycle so much heavier than last month?",
        "I used to know my cycle. Now I don’t.",
      ],
      es: [
        "Mi ciclo cambió y no sé si es normal",
        "Otra vez se me atrasó y ya no quiero seguir adivinando",
        "¿Por qué mi ciclo de pronto se siente tan distinto?",
        "Lo anoto todo y todavía no entiendo mi ciclo",
        "Cólicos, cambios de humor y ningún siguiente paso claro",
        "¿Este cambio en mi ciclo es algo que debo preguntar?",
        "La app dice una cosa. Mi cuerpo dice otra.",
        "Sigo esperando que mi ciclo vuelva a ser el de siempre",
        "Nadie me explicó por qué este mes mi ciclo se siente raro",
        "No quiero otra suposición. Quiero un siguiente paso.",
        "¿Por qué este ciclo viene mucho más fuerte que el mes pasado?",
        "Antes conocía mi ciclo. Ahora no.",
      ],
    },
    relates: {
      en: [
        "Scrolls a period app, confused",
        "Checks the calendar twice, still unsure",
        "Texts a friend: “Is this normal?”",
        "Opens notes from last month and compares dates",
        "Sits with a heating pad, still looking for answers",
        "Refreshes the cycle app and sighs",
        "Looks at last month’s symptoms, then this month’s",
        "Starts a search, then closes the tab",
        "Marks the calendar, then unmarks it",
        "Holds the phone, waiting for the app to explain it",
        "Counts the days again on their fingers",
        "Puts the tracker away, still without an answer",
      ],
      es: [
        "Revisa el calendario confundida",
        "Mira el calendario dos veces y sigue sin saber",
        "Le escribe a una amiga: “¿Esto es normal?”",
        "Abre las notas del mes pasado y compara fechas",
        "Se sienta con la bolsa de agua, todavía buscando respuestas",
        "Actualiza la app del ciclo y suspira",
        "Mira los síntomas del mes pasado y los de este mes",
        "Empieza a buscar y cierra la pestaña",
        "Marca el calendario y luego lo borra",
        "Sostiene el teléfono, esperando que la app lo explique",
        "Vuelve a contar los días con los dedos",
        "Guarda el tracker, todavía sin respuesta",
      ],
    },
  },
  labs: {
    problems: {
      en: [
        "When did you last get labs done?",
        "I haven’t had labs in years and I keep putting it off",
        "Everyone talks about labs. I have never done them.",
        "I don’t even know which labs I would ask for",
        "My last labs were so long ago I can’t remember the results",
        "I keep meaning to get labs and then the week gets away",
        "No one ever told me when to get labs done",
        "I want a baseline, and I don’t know where to start",
        "I’ve never seen my own lab results",
        "Is it weird that I’ve never had labs done?",
        "I wait until something feels off, then I still don’t book labs",
        "I want labs, and I want someone to explain them",
      ],
      es: [
        "¿Cuándo fue la última vez que te hiciste análisis?",
        "Hace años que no me hago análisis y lo sigo dejando",
        "Todos hablan de análisis. Yo nunca me los he hecho.",
        "Ni siquiera sé qué análisis pediría",
        "Mis últimos análisis fueron hace tanto que no recuerdo los resultados",
        "Siempre digo que me haré análisis y la semana se me va",
        "Nadie me dijo cuándo hacerme análisis",
        "Quiero un punto de partida y no sé por dónde empezar",
        "Nunca he visto mis propios resultados de laboratorio",
        "¿Es raro que nunca me haya hecho análisis?",
        "Espero a sentirme mal y aun así no agendo análisis",
        "Quiero análisis, y quiero que alguien me los explique",
      ],
    },
    relates: {
      en: [
        "Can’t remember, scrolls old photos",
        "Opens email, searches “lab”, finds nothing",
        "Asks a friend when they last got labs",
        "Looks at a dusty folder, then closes it",
        "Checks the calendar for a free morning, then skips it",
        "Starts booking, then backs out",
        "Shrugs: “I feel fine, so I never went”",
        "Finds an old reminder and swipes it away",
        "Opens a portal login they no longer remember",
        "Writes “book labs” on a list, still unchecked",
        "Looks at a friend’s lab screenshot, then puts the phone down",
        "Sits with the question and no date to point to",
      ],
      es: [
        "No se acuerda, busca fotos viejas",
        "Abre el correo, busca “análisis” y no encuentra nada",
        "Le pregunta a una amiga cuándo se hizo análisis",
        "Mira una carpeta vieja y la cierra",
        "Busca una mañana libre en el calendario y lo deja pasar",
        "Empieza a agendar y se echa para atrás",
        "Se encoge de hombros: “Me siento bien, por eso nunca fui”",
        "Encuentra un recordatorio viejo y lo desliza",
        "Abre un portal y ya no recuerda la clave",
        "Escribe “pedir análisis” en una lista, todavía sin marcar",
        "Mira la captura de análisis de una amiga y baja el teléfono",
        "Se queda con la pregunta y sin una fecha",
      ],
    },
  },
  horm: {
    problems: {
      en: [
        "No one ever explained my hormones",
        "I have hormone questions and nowhere clear to take them",
        "Why do my hormones feel like a guessing game?",
        "I read about hormones at night and still feel lost",
        "Everyone has a hormone opinion. I want a next step.",
        "I don’t know which hormone questions are worth asking",
        "My symptoms don’t match the advice I keep seeing",
        "I want my hormone questions answered in plain language",
        "I’ve been told to wait it out. I want a clearer path.",
        "Hormone talk online is loud. I still don’t know what to do.",
        "I have questions about my hormones and no one to ask",
        "I want to understand my hormones without guessing",
      ],
      es: [
        "Nadie me explicó mis hormonas",
        "Tengo preguntas de hormonas y ningún lugar claro para llevarlas",
        "¿Por qué mis hormonas se sienten como un juego de adivinanzas?",
        "Leo sobre hormonas en la noche y sigo perdida",
        "Todos opinan de hormonas. Yo quiero un siguiente paso.",
        "No sé qué preguntas de hormonas vale la pena hacer",
        "Mis síntomas no coinciden con el consejo que sigo viendo",
        "Quiero que me expliquen mis hormonas en palabras simples",
        "Me dijeron que esperara. Yo quiero un camino más claro.",
        "En internet se habla mucho de hormonas. Yo sigo sin saber qué hacer.",
        "Tengo preguntas sobre mis hormonas y a nadie a quién preguntarle",
        "Quiero entender mis hormonas sin adivinar",
      ],
    },
    relates: {
      en: [
        "Googling symptoms at 2am",
        "Saves five videos, still confused",
        "Opens a notes app full of hormone questions",
        "Pauses a video and rewinds the same sentence",
        "Asks a friend, then gets three different answers",
        "Scrolls comments looking for someone like them",
        "Closes the search, then opens it again",
        "Writes questions down, then doesn’t know who to ask",
        "Watches a hormone explainer and still has questions",
        "Looks at a symptom list and checks every box",
        "Puts the phone down, then picks it back up",
        "Sits with a notebook of questions and no next step",
      ],
      es: [
        "Buscando síntomas a las 2am",
        "Guarda cinco videos y sigue confundida",
        "Abre una nota llena de preguntas de hormonas",
        "Pausa un video y regresa a la misma frase",
        "Le pregunta a una amiga y recibe tres respuestas distintas",
        "Lee comentarios buscando a alguien como ella",
        "Cierra la búsqueda y la vuelve a abrir",
        "Anota preguntas y no sabe a quién hacérselas",
        "Ve un video de hormonas y todavía tiene dudas",
        "Mira una lista de síntomas y marca casi todos",
        "Deja el teléfono y lo vuelve a tomar",
        "Se sienta con un cuaderno de preguntas y sin siguiente paso",
      ],
    },
  },
};

const BRIEF_ANSWER_LINES: Record<BriefAnswer, Record<BriefLang, string[]>> = {
  labs: {
    en: [
      "Order labs in the Leader Health app and a clinician walks you through the results",
      "Start in the Leader Health app, order labs, and review the results with a clinician",
      "Open the Leader Health app, pick a lab panel, and book time with a clinician",
      "Use the Leader Health app to order labs, then talk through the next step with a clinician",
    ],
    es: [
      "Pide tus análisis en la app de Leader Health y un clínico te explica los resultados",
      "Entra a la app de Leader Health, pide tus análisis y revísalos con un clínico",
      "Abre la app de Leader Health, elige un panel y agenda tiempo con un clínico",
      "Usa la app de Leader Health para pedir análisis y luego habla el siguiente paso con un clínico",
    ],
  },
  visit: {
    en: [
      "Book a video visit with a Leader Health clinician from the app",
      "Open the Leader Health app and book a video visit with a clinician",
      "From the Leader Health app, schedule a video visit and bring your questions",
      "Book a Leader Health video visit in the app and talk with a clinician",
    ],
    es: [
      "Agenda una videollamada con un clínico de Leader Health desde la app",
      "Abre la app de Leader Health y agenda una videollamada con un clínico",
      "Desde la app de Leader Health, agenda una videollamada y lleva tus preguntas",
      "Agenda una videollamada de Leader Health en la app y habla con un clínico",
    ],
  },
  panel: {
    en: [
      "Pick a hormone panel in the app and talk it over with a clinician",
      "Choose a hormone panel in the Leader Health app, then review it with a clinician",
      "Open the Leader Health app, select a hormone panel, and book a clinician visit",
      "Start with a hormone panel in the Leader Health app and walk through it with a clinician",
    ],
    es: [
      "Elige un panel hormonal en la app y platícalo con un clínico",
      "Elige un panel hormonal en la app de Leader Health y revísalo con un clínico",
      "Abre la app de Leader Health, elige un panel hormonal y agenda con un clínico",
      "Empieza con un panel hormonal en la app de Leader Health y revísalo con un clínico",
    ],
  },
};

export type GeneratedBrief = {
  problem: string;
  relate: string;
  answer: string;
  seed: number;
};

export function generateBrief({
  category,
  lang,
  answer,
  seed,
}: {
  category: BriefPreset;
  lang: BriefLang;
  answer: BriefAnswer;
  seed: number;
}): GeneratedBrief {
  const safeSeed = Number.isFinite(seed) ? Math.max(0, Math.floor(seed)) : 0;
  if (safeSeed === 0) {
    const lines = briefBaseLines(category, lang, answer);
    return { problem: lines[0], relate: lines[1], answer: lines[2], seed: 0 };
  }
  const bank = BRIEF_BANKS[category];
  const problems = bank.problems[lang];
  const relates = bank.relates[lang];
  const answers = BRIEF_ANSWER_LINES[answer][lang];
  const cycle = Math.floor(safeSeed / problems.length);
  const problem = problems[safeSeed % problems.length];
  const relate = relates[(safeSeed + cycle) % relates.length];
  const answerLine = answers[(safeSeed + cycle) % answers.length];
  return { problem, relate, answer: answerLine, seed: safeSeed };
}

export function bannedBriefWord(problem: string, relate: string, answer: string) {
  const all = `${problem} ${relate} ${answer}`.toLowerCase();
  return BANNED.find((word) => all.includes(word)) ?? "";
}

export function briefShowsNextStep(answer: string) {
  return /leader health|app|clínico|clinician/.test(answer.toLowerCase());
}

export function briefReady(problem: string, relate: string, answer: string) {
  return !bannedBriefWord(problem, relate, answer) && briefShowsNextStep(answer) && Boolean(problem.trim()) && Boolean(answer.trim());
}

export function briefGuards(problem: string, relate: string, answer: string, refCount: number) {
  const hit = bannedBriefWord(problem, relate, answer);
  const next = briefShowsNextStep(answer);
  const guard = (ok: boolean, label: string, optional = false) => ({
    label,
    mark: ok ? "✓" : optional ? "–" : "!",
    tone: ok ? "ok" : optional ? "opt" : "bad",
  });
  return [
    guard(!hit, hit ? "Promises a result" : "No promises of results"),
    guard(next, next ? "Leader Health shown as the next step" : "Show Leader Health as the next step"),
    guard(true, "#ad and “Paid partnership” added at the end"),
    guard(refCount > 0, refCount ? `Uses ${refCount} of their hooks as reference` : "Optional: add one of their videos as reference", true),
  ];
}

export function scriptPreview(problem: string, relate: string, answer: string, len: BriefLen) {
  const times = SCRIPT_TIMES[len];
  return [
    { time: times[0], title: "Problem", value: problem || "—", color: "#E37A6E" },
    { time: times[1], title: "Relate", value: relate || "—", color: "#E0A86A" },
    { time: times[2], title: "Leader Health answer", value: answer || "—", color: "#7FC79A" },
    { time: times[3], title: "End card", value: "#ad · Paid partnership with Leader Health · link in caption", color: "#F3CFCB" },
  ];
}

export function briefScriptText(problem: string, relate: string, answer: string, lang: BriefLang, len: BriefLen) {
  return scriptPreview(problem, relate, answer, len)
    .map((line) => `${line.time} · ${line.title}\n${line.value}`)
    .join("\n\n")
    .concat(`\n\n${lang === "es" ? "Spanish" : "English"} · ${len}s`);
}

function winningFormat(videos: DarkUgcVideoStat[]) {
  const counts = new Map<string, number>();
  for (const video of videos) {
    if (!video.format) continue;
    counts.set(video.format, (counts.get(video.format) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [format, count] of counts) {
    if (count > bestCount) {
      best = format;
      bestCount = count;
    }
  }
  return best;
}

export function fitChecks(creator: DarkUgcCreator, now = new Date()): FitCheck[] {
  const typical = compactNumber(creator.typicalViews);
  const followers = compactNumber(creator.followers);
  const ratio = typical != null && followers != null && followers > 0 ? typical / followers : null;
  const format = winningFormat(creator.topVideos);
  const lang = inferBriefLang(creator);
  const hasLangSignal = creator.topVideos.some((video) => video.openingLine);
  const country = creator.country.trim();
  const us = /^(us|usa|united states|u\.s\.a\.?)$/i.test(country);
  const lastDays = daysSince(creator.lastPost, now);
  const stale = lastDays != null && lastDays >= 60;
  const nicheOk = Boolean(creator.matchingVideos || creator.brands.length);
  const reachOk = ratio != null ? ratio >= 2 : Boolean(creator.typicalViews);
  const formatOk = Boolean(format);
  const langOk = hasLangSignal;
  const locationOk = Boolean(country) && us;
  const activityOk = lastDays != null && !stale;

  return [
    {
      key: "niche",
      title: "Niche",
      detail: nicheOk
        ? creator.brands[0]
          ? `Posted for ${creator.brands[0]}`
          : `${creator.matchingVideos} videos match this search`
        : "Confirm the niche from the profile and videos",
      ok: nicheOk,
      action: "Mark as checked",
      doneDetail: "Checked: niche looks close enough",
    },
    {
      key: "reach",
      title: "Reach",
      detail: ratio != null && ratio >= 2
        ? `About ${Math.round(ratio)}× views vs. followers`
        : creator.typicalViews
          ? `Typical views ${creator.typicalViews}`
          : "Typical views are missing",
      ok: reachOk,
      action: "Mark as checked",
      doneDetail: "Checked: reach is usable",
    },
    {
      key: "lang",
      title: "Language",
      detail: langOk
        ? lang === "es"
          ? "Opening lines look Spanish"
          : "Opening lines look English"
        : "Confirm language from the videos",
      ok: langOk,
      action: "Mark as checked",
      doneDetail: "Checked: language works for this brief",
    },
    {
      key: "format",
      title: "Format",
      detail: formatOk ? format : "No shared winning format in the top videos",
      ok: formatOk,
      action: "Mark as checked",
      doneDetail: "Checked: format is usable",
    },
    {
      key: "loc",
      title: "Audience location",
      detail: !country
        ? "Country is missing. Confirm the audience we can serve."
        : us
          ? `Based in ${country}`
          : `Based in ${country}. Confirm the audience is in a state we can serve.`,
      ok: locationOk,
      action: "Mark as checked",
      doneDetail: "Checked: audience location works",
    },
    {
      key: "active",
      title: "Activity",
      detail: lastDays == null
        ? "Last post date is missing"
        : stale
          ? `Last post ${lastDays} days ago`
          : `Last post ${lastDays === 0 ? "today" : `${lastDays} day${lastDays === 1 ? "" : "s"} ago`}`,
      ok: activityOk,
      action: "Mark as checked",
      doneDetail: "Checked: still posting",
    },
  ];
}

export function outreachMessage({
  name,
  lang,
  len,
  problem,
}: {
  name: string;
  lang: BriefLang;
  len: BriefLen;
  problem: string;
}) {
  const handle = name.replace(/^@/, "");
  if (lang === "es") {
    return `Hola ${handle}, soy del equipo de Leader Health. Nos encantan tus videos. Queremos proponerte un video pagado de ${len}s con tu estilo, empezando con: “${problem}”. ¿Te interesa? Te mando el brief y la tarifa.`;
  }
  return `Hi ${handle}, I’m with the Leader Health team. We love your videos. We’d like to offer you a paid ${len}s video in your style, opening with: “${problem}”. Interested? I can send the brief and rate.`;
}

export function outreachPayload({
  message,
  attachBrief,
  attachApp,
  script,
  applicationUrl = "",
}: {
  message: string;
  attachBrief: boolean;
  attachApp: boolean;
  script: string;
  applicationUrl?: string;
}) {
  const parts = [message.trim()];
  if (attachBrief && script.trim()) parts.push(script.trim());
  if (attachApp) parts.push(applicationUrl.trim() || "I’ll send the affiliate application invite with this message.");
  return parts.filter(Boolean).join("\n\n");
}

export function nextStepCopy({
  refs,
  briefSaved,
  fitReviewed,
  openFit,
  copied,
}: {
  refs: number;
  briefSaved: boolean;
  fitReviewed: boolean;
  openFit: number;
  copied: boolean;
}): { text: string; button: string; step: ScoutStep } {
  if (!refs) return { text: "Pick one of their videos to use as a reference.", button: "Review videos", step: "videos" };
  if (!briefSaved) return { text: "Turn their format into a Leader Health brief.", button: "Build the brief", step: "brief" };
  if (!fitReviewed || openFit) {
    return {
      text: openFit
        ? `${openFit} fit item${openFit > 1 ? "s" : ""} to confirm before outreach.`
        : "Review the fit checks before outreach.",
      button: "Check fit",
      step: "fit",
    };
  }
  if (!copied) return { text: "Everything’s ready. Copy the message and send it yourself.", button: "Reach out", step: "reach" };
  return { text: "Message copied. Send it from TikTok, Instagram, or email.", button: "Reach out", step: "reach" };
}
