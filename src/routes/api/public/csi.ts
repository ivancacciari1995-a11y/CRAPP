import { createFileRoute } from "@tanstack/react-router";
import {
  CSI_COPPA_PROJECT_ID,
  CSI_GIRONE,
  finestreCalendario,
  parseClassifica,
  partiteDaEventi,
  partiteFormatoSospetto,
  unisciEventi,
  urlClassifica,
  urlPartite,
  type DatiCsi,
} from "@/lib/csi-core";

const SCADENZA_MS = 6 * 60 * 60 * 1000;

// ponytail: cache in memoria del processo, si perde ai cold start e non è
// condivisa tra istanze. Basta per una squadra; se il portale CSI diventa
// lento o le richieste crescono, spostare i dati in una tabella Supabase
// riempita da un job cron (stesso pattern di promemoria-palloni).
let cache: DatiCsi | undefined;
let scadenza = 0;

async function scarica(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "CrAPP/1.0 (+https://crapvolley.it)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`CSI ${res.status} su ${url}`);
  return res.text();
}

async function leggiCsi(): Promise<DatiCsi> {
  const [html, htmlCoppa, ...jsonFinestre] = await Promise.all([
    scarica(urlClassifica()),
    // Non blocca la risposta se fallisce: la Coppa è un dato supplementare, non critico
    // come classifica/partite del girone (vedi il controllo sotto).
    CSI_COPPA_PROJECT_ID === null
      ? Promise.resolve("")
      : scarica(urlClassifica(CSI_COPPA_PROJECT_ID)).catch(() => ""),
    // Il calendario del portale accetta al massimo 45 giorni per richiesta: la stagione si
    // legge a finestre (9), in parallelo. Se una fallisce la lettura è incompleta e l'errore
    // è fatale, così non si mette in cache un calendario monco per 6 ore.
    ...finestreCalendario().map((f) => scarica(urlPartite(f.start, f.end))),
  ]);
  const classifica = parseClassifica(html);
  const classificaCoppa = parseClassifica(htmlCoppa);
  const eventiGrezzi = unisciEventi(jsonFinestre.map((json) => JSON.parse(json)));
  const partite = partiteDaEventi(eventiGrezzi);
  if (classifica.length === 0 && partite.length === 0) {
    throw new Error("CSI: risposta senza classifica né partite");
  }
  // La classifica basta a evitare l'errore sopra, ma se solo le partite si rompono (formato di
  // getEventsByTeamMonth.php cambiato) la route tornerebbe comunque 200 senza che nessuno se ne
  // accorga: le vittorie degli obiettivi di squadra resterebbero ferme a 0% in silenzio. Oltre
  // al log server, il flag arriva fino a `/classifica` (badge discreto) perché qualcuno se ne
  // accorga anche senza guardare i log.
  const formatoSospetto = partiteFormatoSospetto(eventiGrezzi, partite);
  if (formatoSospetto) {
    console.error(
      "csi: il formato di getEventsByTeamMonth.php sembra cambiato, nessuna partita riconosciuta",
    );
  }
  return {
    classifica,
    classificaCoppa,
    partite,
    girone: CSI_GIRONE,
    aggiornato: new Date().toISOString(),
    formatoSospetto,
  };
}

export const Route = createFileRoute("/api/public/csi")({
  server: {
    handlers: {
      GET: async () => {
        if (cache && Date.now() < scadenza) return Response.json(cache);
        try {
          cache = await leggiCsi();
          scadenza = Date.now() + SCADENZA_MS;
        } catch (error) {
          console.error("csi", error);
          // Meglio un dato vecchio che nessun dato: il portale CSI cambia raramente.
          if (!cache) return new Response("CSI non raggiungibile", { status: 503 });
        }
        return Response.json(cache);
      },
    },
  },
});
