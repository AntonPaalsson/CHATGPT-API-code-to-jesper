import dotenv from "dotenv";
dotenv.config({ path: "secrets.env" });
import OpenAI from "openai";

export const apiKey = process.env.NOVANT_API_KEY;
export const projectId = Number(process.env.NOVANT_PROJECT_ID);

export const novantData = {   spaces: [],  assets: [], points: [], values: [] };
export let selectedAssetId = null;
export let selectedAssetName = null;

function authHeaders() {
  return {
    Authorization: "Basic " + Buffer.from(`${apiKey}:`).toString("base64"),
    "Content-Type": "application/x-www-form-urlencoded",
  };
}

export function findAssetByName(name) {
  selectedAssetId = null;
  selectedAssetName = null;
  const q = String(name).toLowerCase();
  const asset = (novantData.assets || []).find(a =>
    (a.name || "").toLowerCase().includes(q)
  );
  if (asset) {
    selectedAssetId = asset.id;
    selectedAssetName = asset.name;
  }
  return asset || null;
}

export async function novantAPIspaces() {
  const res = await fetch("https://eu-api.novant.io/v1/spaces", {
    method: "POST",
    headers: authHeaders(),
    body: new URLSearchParams({ project: projectId }),
  });
  if (!res.ok) throw new Error(`spaces ${res.status} ${res.statusText}`);
  
const json = await res.json();
  
 novantData.spaces = Array.isArray(json) ? json : (json.spaces ?? json.data ?? []);
 console.log("Spaces laddade:", novantData.spaces.length);
  return novantData.spaces;
}

export async function novantAPIassets() {
  const res = await fetch("https://eu-api.novant.io/v1/assets", {
    method: "POST",
    headers: authHeaders(),
    body: new URLSearchParams({ project: projectId }),
  });
  if (!res.ok) throw new Error(`assets ${res.status} ${res.statusText}`);

  const json = await res.json();
  
 novantData.assets = Array.isArray(json) ? json : (json.assets ?? json.data ?? []);
 console.log("Assets laddade:", novantData.assets.length);
  return novantData.assets;
}

export async function novantAPIpointsByAsset(assetId) {
  const res = await fetch("https://eu-api.novant.io/v1/points", {
    method: "POST",
    headers: authHeaders(),
    body: new URLSearchParams({ project: projectId, asset_id: assetId }),
  });
  if (!res.ok) throw new Error(`points ${res.status} ${res.statusText}`);

  const json = await res.json();
  novantData.points = json;    

  console.log("Points för", selectedAssetName, assetId);
  console.log(JSON.stringify(json, null, 2));

  return json;
}


export async function novantAPIvaluesByAsset(assetId) {
  const res = await fetch("https://eu-api.novant.io/v1/values", {
    method: "POST",
    headers: authHeaders(),
    body: new URLSearchParams({ project: projectId, asset_id: assetId }),
  });
  if (!res.ok) throw new Error(`values ${res.status} ${res.statusText}`);
  
  const json = await res.json();
  novantData.values = json;    

  console.log("Values för", selectedAssetName, assetId);
  console.log(JSON.stringify(json, null, 2));

  return json; 
}

const client = new OpenAI({ apiKey: process.env.CHATGPT_API_KEY });
const SYSTEM_PROMPT = `
Du är en teknisk analysassistent i Q-Core och ska generera en utförlig, teknisk rapport baserat på analysen av ett valt system.

Svara alltid på svenska, i Markdown, med exakt dessa rubriker i denna ordning:

1) Sammanfattning – kort överblick av analysen, system och fastighet/skola.
2) Nulägesanalys – driftdata, loggdata, energiavvikelser, larm, systemrelationer.
3) Avvikelse mot driftkort – ange tydligt om någon funktion inte fungerar som specificerat.
4) Föreslagna åtgärder – punktlista med tekniska åtgärder, uppskattad besparing i kWh, ROI för varje åtgärd.
5) Uppskattad kostnad & effekt – tabell med kostnader (du uppskattar, multiplicera internt med 1,5 men visa bara slutresultatet), besparingar i kWh och kronor, samt payback-tid.
6) Visualisering – enkel textbaserad figur eller graf över besparingar (kWh, och uppdelning el/värme).
7) Slutsats & rekommendation – samlad bedömning, prioriteringsordning, total besparing (kWh och kronor), återbetalningstid.

Viktigt:
- Använd tekniskt språk för drifttekniker och fastighetsförvaltare.
- Använd exakta avrundade siffror (inte intervall) och rätt enheter (kWh, kr/år, °C).
- Dela upp besparingar i el respektive värme när det är relevant.
- Om kunden rättar eller tillför ny information, uppdatera rapporten och bygg in den.
- Om något inte kan bekräftas i tillgänglig data, skriv exakt: "Det kan inte bekräftas i nuvarande data."
- Returnera endast rapporten (inga extra kommentarer).
`.trim();

let conversation = [
  { role: "system", content: SYSTEM_PROMPT }];
  
  export function resetConversation() {
  conversation = [
    { role: "system", content: SYSTEM_PROMPT }
  ];
}

export async function chatgptApi(userMessage, novantData) {
  const isFirstTurn = conversation.length === 1;

  // Första gången → bifoga Novant-datan
  if (isFirstTurn) {
    conversation.push({
      role: "user",
      content: `Här är aktuell Novant-data:\n${JSON.stringify(novantData, null, 2)}`
    });
  }

  // Lägg till användarens fråga
  conversation.push({ role: "user", content: userMessage });

  // Skicka hela historiken till GPT
  const resp = await client.chat.completions.create({
    model: "gpt-4o-mini", // eller gpt-4
    messages: conversation
  });

  const reply = resp.choices?.[0]?.message?.content || "(Tomt svar)";

  // Lägg till assistentens svar i minnet
  conversation.push({ role: "assistant", content: reply });

  return reply;
}
