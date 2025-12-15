import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import fs from "fs";
import {novantData,novantAPIspaces,novantAPIassets,novantAPIpointsByAsset,novantAPIvaluesByAsset,findAssetByName,selectedAssetId,chatgptApi,resetConversation,} from "./novantlogic.js";

dotenv.config({ path: "secrets.env" });
const PORT = process.env.PORT || 10000;
const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json());

// statiska filer
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, "public")));


export function saveNovantDataToFile(filename = "novantData.json") {
  const filepath = path.join(process.cwd(), filename); // sparas i projektmappen
  fs.writeFileSync(filepath, JSON.stringify(novantData, null, 2), "utf8");
  console.log("novantData sparad till:", filepath);
}

// 1 hämta spaces o assets
// 2 hitta asset via namnet användaren skrev t.ex. LB16
// 3 hämta points för det asset_id
app.post("/chat", async (req, res) => {
  try {
    const userMessage = (req.body?.message || "").trim();
    if (!userMessage) return res.json({ reply: "Skriv ett systemnamn, t.ex. LB16." });

    // hämta spaces & assets (alltid)
    await novantAPIspaces();
    await novantAPIassets();

    // hitta asset
     if (!selectedAssetId) {
      const asset = findAssetByName(userMessage); // försök tolka meddelandet som systemnamn
      if (!asset) {
        return res.json({ reply: `Hittade ingen asset som matchar "${userMessage}". Skriv ett systemnamn (t.ex. LB16).` });
      }
      // selectedAssetId/Name sätts i findAssetByName
      await novantAPIpointsByAsset(selectedAssetId);
      await novantAPIvaluesByAsset(selectedAssetId);
    } else {
      // Följdfråga vi har redan en valt asset, hoppa över söket
      // uppdatera values 
      await novantAPIvaluesByAsset(selectedAssetId);
    }

    saveNovantDataToFile();
    console.dir(novantData, { depth: null, maxArrayLength: null });

    const reply = await chatgptApi(userMessage, novantData);
    return res.json({ reply });
    
  } catch (e) {
    console.error(e);
    res.status(500).json({ reply: "Fel i backend vid hämtning av data." });
  }
});

app.post("/reset", (_req, res) => {
  resetConversation();
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Servern kör på http://localhost:${PORT}`);
});
