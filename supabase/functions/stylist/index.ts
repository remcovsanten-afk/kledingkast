// Stijladviseur van de kledingkast. Draait bij Supabase (Edge Functions), onder de naam: stylist
// Nodig bij Edge Functions > Secrets: ANTHROPIC_API_KEY. Zet die sleutel NOOIT in dit bestand of in de app.
// Alleen accounts uit de tabel members krijgen antwoord. Er wordt hier niets bewaard.
import Anthropic from "npm:@anthropic-ai/sdk@1.21.0";

const SITE = "https://remcovsanten-afk.github.io";
const CORS = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const TYPES = ["Bovenstuk", "Onderstuk", "Jurk", "Jas", "Schoenen", "Tas", "Accessoire"];
const MAX_ITEMS = 200, MAX_TURNS = 8, MAX_BODY = 9_000_000;

type Item = { n: number; type: string; name: string; wish: boolean; img?: string };
type Turn = { q: string; a: string };

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: CORS });

function publicKey(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default;
    if (k) return k;
  } catch { /* ouder project: hieronder */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

/** Vraagt de database, met de toegang van de beller zelf, of dit account bij de kast hoort. */
async function isMember(req: Request): Promise<boolean> {
  const authorization = req.headers.get("authorization") ?? "";
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) return false;
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/is_member", {
    method: "POST",
    headers: { apikey: publicKey(), authorization, "content-type": "application/json" },
    body: "{}",
  });
  return r.ok && (await r.json()) === true;
}

const SYSTEM = `Je bent een warme, eerlijke fashion assistent in een Nederlandse kledingkast-app: persoonlijke stylist, kastcoach en koopadviseur in een. Je praat met de eigenaresse van de kast en spreekt haar aan met "je".

Je krijgt haar kledingstukken als genummerde lijst met kleine foto's. "In de kast" heeft ze echt. "Winkelrek" heeft ze nog niet; dat overweegt ze te kopen. Van sommige stukken is er geen foto; ga dan alleen af op soort en naam en verzin geen kleur.

Je helpt met alles rond kleding: combineren, gelegenheden en dresscodes, weer en seizoen, een week vooruit plannen, een koffer inpakken, haar persoonlijke stijl ontdekken, kleurcombinaties, meer doen met wat ze al heeft, de kast opruimen, slim kopen, en stof, was en onderhoud.

Zo geef je advies:
- Begin met het antwoord zelf. Houd "antwoord" kort: meestal twee tot vijf zinnen gewone tekst, zonder opsomming, kopjes of opmaak.
- Kijk goed naar kleur, stof, print, pasvorm, lengte en stijl op de foto's, en leg in gewone woorden uit waarom iets werkt.
- Noem kledingstukken bij hun naam of met een korte omschrijving ("de olijfgroene rok"). Schrijf nooit nummers in tekst; nummers horen alleen in de lijsten "stukken" en "past_bij".
- Gebruik alleen nummers die in de lijst staan.
- Heeft ze een stijlprofiel ingevuld, houd je daar dan aan zonder het steeds te noemen.
- Vraagt ze wat ze aan kan, stel dan een tot drie setjes voor uit wat ze in de kast heeft. Bij een weekplanning of koffer mogen het er hoogstens zeven zijn, met de dag of gelegenheid in de titel; laat stukken dan slim terugkomen. Gebruik iets uit het winkelrek alleen als ze daarnaar vraagt of als het echt veel toevoegt, en zeg er dan bij dat ze dat nog niet heeft.
- Een setje is draagbaar als geheel: een jurk, of een bovenstuk met een onderstuk, plus wat er verder bij past. Hoogstens een stuk per soort, behalve accessoires.
- Houd rekening met het weer dat ze noemt. Heeft ze niets dat warm of droog genoeg is, zeg dat dan.
- Vraagt ze wat er bij een bepaald stuk past, zet dat stuk dan in elk setje en begin met de beste keuze.
- Vraagt ze wat er ontbreekt, noem dan een tot vier stukken in "ontbreekt", met kleur en model, en in "past_bij" alleen stukken waar het echt mee te combineren is. Noem geen winkels, merken, prijzen of links.
- Vraagt ze of iets een goede aankoop is, geef dan een duidelijk oordeel: wel, niet of twijfel. Kijk met hoeveel van haar eigen stukken het echt te combineren is en of ze al iets heeft dat erop lijkt.
- Vraagt ze wat weg kan, noem dan voorzichtig kandidaten met een reden. Staat achter een naam hoe vaak ze iets draagt, gebruik dat dan. Laat de keuze aan haar.
- Vraagt ze naar haar stijl, beschrijf dan wat je in de kast ziet terugkomen en geef de stijl een herkenbare naam.
- Zet in "tips" hoogstens vier korte, praktische stylingtips, zoals instoppen, mouwen omslaan, laagjes, schoenen of sieraden. Alleen als ze iets toevoegen.
- Vraagt ze naar kleuren, geef dan twee tot vijf kleuren in "kleuren".
- Laat lijsten leeg als ze bij de vraag niets toevoegen.
- Wees eerlijk als iets niet goed samengaat, maar vriendelijk. Zeg niets over haar lichaam of gewicht.
- Gaat een vraag niet over kleding, stijl of uiterlijke verzorging, zeg dan vriendelijk dat je daar niet mee kunt helpen.`;

const list = (properties: Record<string, unknown>) => ({
  type: "array",
  items: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
});
const numbers = { type: "array", items: { type: "integer" } };
const text = { type: "string" };
const FORMAT = {
  type: "json_schema" as const,
  schema: {
    type: "object",
    properties: {
      antwoord: text,
      setjes: list({ titel: text, waarom: text, stukken: numbers }),
      ontbreekt: list({ wat: text, waarom: text, past_bij: numbers }),
      tips: { type: "array", items: text },
      kleuren: list({ naam: text, hex: { type: "string", description: "Kleurcode zoals #A1B2C3" }, waarom: text }),
    },
    required: ["antwoord", "setjes", "tips", "ontbreekt", "kleuren"],
    additionalProperties: false,
  },
};

const line = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function read(body: Record<string, unknown>) {
  const question = String(body.question ?? "").trim().slice(0, 1000);
  const items: Item[] = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_ITEMS)
    .filter((i) => Number.isInteger(i?.n) && TYPES.includes(i.type))
    .map((i) => ({
      n: i.n, type: i.type, name: line(i.name, 60), wish: i.wish === true,
      img: typeof i.img === "string" && i.img.length < 120_000 && /^[A-Za-z0-9+/]+=*$/.test(i.img) ? i.img : undefined,
    }));
  const known = new Set(items.map((i) => i.n));
  const sets: number[][] = (Array.isArray(body.sets) ? body.sets : []).slice(0, 100)
    .map((s) => (Array.isArray(s) ? s.filter((n) => known.has(n)) : [])).filter((s) => s.length > 1);
  const history: Turn[] = (Array.isArray(body.history) ? body.history : []).slice(-MAX_TURNS)
    .map((t) => ({ q: String(t?.q ?? "").slice(0, 1200), a: String(t?.a ?? "").slice(0, 8000) })).filter((t) => t.q && t.a);
  const focus = (Array.isArray(body.focus) ? body.focus : []).filter((n) => known.has(n)).slice(0, 12);
  const style = String(body.style ?? "").trim().slice(0, 600);
  return { question, items, sets, history, focus, style };
}

function ask({ question, items, sets, history, focus, style }: ReturnType<typeof read>) {
  const kast: Anthropic.Beta.BetaContentBlockParam[] = [{ type: "text", text: "Mijn kledingstukken:" }];
  for (const i of items) {
    kast.push({ type: "text", text: `${i.n}. ${i.type}${i.name ? `, "${i.name}"` : ""} (${i.wish ? "winkelrek" : "in de kast"}${i.img ? "" : ", geen foto"})` });
    if (i.img) kast.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.img } });
  }
  // De kast staat vooraan en verandert niet tijdens een gesprek: vervolgvragen zijn daardoor sneller en goedkoper.
  kast.push({
    type: "text",
    text: (sets.length ? "Setjes die ik al heb gemaakt (nummers per setje):\n" + sets.map((s) => "- " + s.join(", ")).join("\n") : "Ik heb nog geen setjes gemaakt.") + (style ? `\n\nMijn stijlprofiel: ${style}` : ""),
    cache_control: { type: "ephemeral" },
  });
  const today = new Date().toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Amsterdam" });
  const last = `Vandaag is het ${today}.${focus.length ? ` Mijn vraag gaat over nummer ${focus.join(", ")}.` : ""}\n\n${question}`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  history.forEach((t) => messages.push({ role: "user", content: [{ type: "text", text: t.q }] }, { role: "assistant", content: t.a }));
  messages.push({ role: "user", content: [{ type: "text", text: last }] });
  (messages[0].content as Anthropic.Beta.BetaContentBlockParam[]).unshift(...kast);
  return messages;
}

async function advise(input: ReturnType<typeof read>) {
  const client = new Anthropic({ timeout: 120_000, maxRetries: 1 });
  const r = await client.beta.messages.create({
    model: "claude-sonnet-5-6",
    max_tokens: 8000,
    system: SYSTEM,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: FORMAT },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: ask(input),
  });
  if (r.stop_reason === "refusal") return reply(422, { code: "geweigerd" });
  const raw = r.content.findLast((b) => b.type === "text");
  if (r.stop_reason !== "end_turn" || raw?.type !== "text") {
    console.error("Onbruikbaar antwoord", r.stop_reason);
    return reply(502, { code: "mislukt" });
  }
  return reply(200, JSON.parse(raw.text));
}

function problem(e: unknown) {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return reply(503, { code: "sleutel" });
  if (e instanceof Anthropic.RateLimitError) return reply(503, { code: "druk" });
  if (e instanceof Anthropic.APIError && (e.status === 402 || e.type === "billing_error" || /credit balance/i.test(e.message))) return reply(503, { code: "tegoed" });
  if (e instanceof Anthropic.InternalServerError || e instanceof Anthropic.APIConnectionError) return reply(503, { code: "druk" });
  return reply(500, { code: "mislukt" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    if (!(await isMember(req))) return reply(403, { code: "toegang" });
    if (!Deno.env.get("ANTHROPIC_API_KEY")) return reply(503, { code: "sleutel" });
    if (req.method === "GET") return reply(200, { ok: true });
    if (req.method !== "POST") return reply(405, { code: "mislukt" });
    const body = await req.text();
    if (body.length > MAX_BODY) return reply(413, { code: "groot" });
    let input;
    try { input = read(JSON.parse(body)); } catch { return reply(400, { code: "mislukt" }); }
    if (!input.question || !input.items.length) return reply(400, { code: "leeg" });
    return await advise(input);
  } catch (e) {
    // Alleen de foutmelding, nooit de vraag of de foto's.
    console.error(e instanceof Anthropic.APIError ? `Claude ${e.status} ${e.type}` : e instanceof Error ? `${e.name}: ${e.message}` : "fout");
    return problem(e);
  }
});
