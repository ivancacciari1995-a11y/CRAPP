import type { RigaClassifica } from "./crapp-data";

/**
 * Lettura dei dati ufficiali dal portale Livescore CSI Bologna.
 * Non esiste un'API documentata: usiamo gli stessi endpoint che il sito chiama
 * via ajax (e la pagina pubblica della gara). Nessuna autenticazione, ma nessuna garanzia
 * di stabilità: ogni funzione qui deve fallire in modo pulito (array vuoto), mai lanciare.
 */

export const CSI_BASE = "https://livescore.csibologna.it";
/** Campionato Open Misto Eccellenza 2026/27. Cambia a ogni stagione. */
export const CSI_PROJECT_ID = 933;
/**
 * Anno in cui inizia la stagione di `CSI_TEAM_ID` (2026 = 2026/27). Il calendario del portale
 * si legge a finestre di date: servono per sapere quali (vedi `finestreCalendario()`).
 * Cambia a ogni stagione insieme agli id.
 */
export const CSI_STAGIONE_INIZIO = 2026;
/**
 * Coppa CSI della stagione in corso, `null` se la squadra non è iscritta (nel 2026/27 non c'è).
 * Stesso formato di tabella del campionato (girone all'italiana), solo con meno squadre:
 * `parseClassifica()` funziona invariata. Cambia a ogni stagione come CSI_PROJECT_ID, vedi
 * docs/modules/collegamento-csi.md.
 */
export const CSI_COPPA_PROJECT_ID: number | null = null;
/** C.R.A.P. Volley sul portale CSI: l'id cambia a ogni stagione (2025/26 era 3359). */
export const CSI_TEAM_ID = 3878;
export const CSI_GIRONE = "Girone B";
export const CSI_NOME_SQUADRA = "C.R.A.P. Volley";

/**
 * Stagione sportiva di una data `YYYY-MM-DD`, nel formato "2025/26". Il portale CSI non
 * espone il nome della stagione (né nella classifica né nel calendario della squadra):
 * si ricava dalla data della gara, con l'anno che cambia ad agosto — le gare di
 * settembre-dicembre aprono la stagione, quelle di gennaio-luglio la chiudono.
 */
export function stagioneDi(dataIso: string): string {
  const anno = Number(dataIso.slice(0, 4));
  const mese = Number(dataIso.slice(5, 7));
  const inizio = mese >= 8 ? anno : anno - 1;
  return `${inizio}/${String((inizio + 1) % 100).padStart(2, "0")}`;
}

/** Stagione del campionato letto dal CSI: quella della prima gara, null se non ce ne sono. */
export function stagioneDaPartite(partite: ReadonlyArray<{ data: string }>): string | null {
  const date = partite.map((p) => p.data).filter((d) => /^\d{4}-\d{2}/.test(d));
  if (date.length === 0) return null;
  return stagioneDi(date.reduce((a, b) => (a < b ? a : b)));
}

/**
 * Storico partite diviso per stagione, nell'ordine in cui arrivano: le gare scoutate in
 * locale possono essere di stagioni diverse, quelle CSI sono tutte dello stesso campionato.
 */
export function raggruppaPerStagione<T extends { data: string }>(
  match: readonly T[],
): Array<{ stagione: string; match: T[] }> {
  const gruppi: Array<{ stagione: string; match: T[] }> = [];
  for (const m of match) {
    const stagione = stagioneDi(m.data);
    const gruppo = gruppi.find((g) => g.stagione === stagione);
    if (gruppo) gruppo.match.push(m);
    else gruppi.push({ stagione, match: [m] });
  }
  return gruppi;
}

/** Classifica di tutti i gironi del campionato/coppa: tabelle HTML pronte (sezione "ranking"). */
export const urlClassifica = (projectId = CSI_PROJECT_ID) =>
  `${CSI_BASE}/assets/json/getProjectSheetSection.php?project_id=${projectId}&section=ranking`;

/** Lunghezza massima di un intervallo del calendario: oltre, il portale risponde 400. */
const GIORNI_FINESTRA = 45;
const GIORNO_MS = 24 * 60 * 60 * 1000;

/**
 * Il calendario della squadra si legge a intervalli di date e il portale ne accetta al massimo
 * 45 giorni: la stagione (1° agosto → 1° agosto dell'anno dopo) si divide in finestre
 * consecutive, `end` escluso. Sono 9 richieste, tutte server-side e coperte dalla cache.
 */
export function finestreCalendario(
  annoInizio = CSI_STAGIONE_INIZIO,
): Array<{ start: string; end: string }> {
  const fine = Date.UTC(annoInizio + 1, 7, 1);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const finestre: Array<{ start: string; end: string }> = [];
  for (let da = Date.UTC(annoInizio, 7, 1); da < fine; da += GIORNI_FINESTRA * GIORNO_MS) {
    finestre.push({ start: iso(da), end: iso(Math.min(da + GIORNI_FINESTRA * GIORNO_MS, fine)) });
  }
  return finestre;
}

export const urlPartite = (start: string, end: string, teamId = CSI_TEAM_ID) =>
  `${CSI_BASE}/assets/json/getEventsByTeamMonth.php?team_id=${teamId}&start=${start}&end=${end}`;

/**
 * Pagina pubblica della gara (server-side, senza JS): contiene formazioni di entrambe le
 * squadre, storico scontri diretti e probabilità di vittoria. È anche il referto ufficiale.
 */
export const urlPartita = (matchId: string) =>
  `${CSI_BASE}/game.php?id=${encodeURIComponent(matchId)}`;

export type PartitaCsi = {
  id: string;
  data: string;
  ora: string;
  avversario: string;
  /** URL del logo avversario sul portale CSI, vuoto se non presente. */
  logoAvversario: string;
  casa: boolean;
  /** null finché la gara non è stata giocata. */
  setNostri: number | null;
  setLoro: number | null;
  parziali: Array<[number, number]>;
  campo: string;
  competizione: string;
  /** Es. "Girone B". */
  girone: string;
  /** Es. "5/XEB". */
  numeroGara: string;
  arbitro: string;
  /** Pagina della gara (referto ufficiale) su livescore.csibologna.it. */
  link: string;
};

/**
 * `nome` è vuoto quando il portale lo oscura (nomi illeggibili al posto di cognome e nome):
 * lo si mostra come `NOME_OSCURATO`, o lo si ricava dalla rosa con `nomiDaRosa()`.
 */
export type GiocatoreFormazione = { numero: string; nome: string; ruolo: string };
export type StaffFormazione = { nome: string; ruolo: string };
export const NOME_OSCURATO = "Nome non disponibile";
export type FormazioneSquadra = {
  squadra: string;
  titolari: GiocatoreFormazione[];
  panchina: GiocatoreFormazione[];
  staff: StaffFormazione[];
};

export type PrecedentiCsi = {
  totale: number;
  vinteNoi: number;
  vinteAvversario: number;
  casaNoi: number;
  casaAvversario: number;
  fuoriNoi: number;
  fuoriAvversario: number;
  /** Percentuale 0-100, null se il CSI non la pubblica (es. sport senza storico). */
  probabilitaNoi: number | null;
  probabilitaAvversario: number | null;
};

export type DettaglioPartitaCsi = {
  /** null se il referto non ha ancora le formazioni (partita non ancora giocata/schierata). */
  formazioni: { noi: FormazioneSquadra; avversario: FormazioneSquadra } | null;
  /** null solo se il formato non è riconosciuto; con 0 precedenti i campi restano a 0. */
  precedenti: PrecedentiCsi | null;
};

export type DatiCsi = {
  classifica: RigaClassifica[];
  /** Classifica del girone di Coppa (`CSI_COPPA_PROJECT_ID`). Vuota se il parsing fallisce. */
  classificaCoppa: RigaClassifica[];
  partite: PartitaCsi[];
  girone: string;
  aggiornato: string;
  /** true se il formato delle partite sembra cambiato (vedi `partiteFormatoSospetto`). */
  formatoSospetto: boolean;
};

/** "C.R.A.P. Volley" e "CRAP Volley" devono confrontarsi uguali. */
function normalizza(nome: string): string {
  return nome.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isNostraSquadra(nome: string): boolean {
  return normalizza(nome) === normalizza(CSI_NOME_SQUADRA);
}

const entita: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
  deg: "°",
  apos: "'",
};

function testo(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|[a-z]+);/gi, (intero, codice: string) =>
      codice.startsWith("#")
        ? String.fromCharCode(Number(codice.slice(1)))
        : (entita[codice.toLowerCase()] ?? intero),
    )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Estrae la classifica dal frammento HTML di `project-sheets.php`.
 * Il campionato ha due gironi: prendiamo la tabella che contiene la nostra
 * squadra. Colonne (indice del `<td>`): 0 Pos · 1 Squadra · 2 Punti ·
 * 3 Giocate · 4 Vinte · 5 Perse · 8 Set fatti · 9 Set subiti.
 */
export function parseClassifica(html: string): RigaClassifica[] {
  const tabelle = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  const nostra = tabelle.find((t) => normalizza(testo(t)).includes(normalizza(CSI_NOME_SQUADRA)));
  if (!nostra) return [];

  const righe: RigaClassifica[] = [];
  for (const riga of nostra.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const celle = (riga.match(/<td[\s\S]*?<\/td>/gi) ?? []).map(testo);
    if (celle.length < 10) continue;
    const pos = Number(celle[0]);
    if (!Number.isFinite(pos) || pos === 0 || !celle[1]) continue;
    righe.push({
      pos,
      squadra: celle[1],
      punti: Number(celle[2]) || 0,
      giocate: Number(celle[3]) || 0,
      vinte: Number(celle[4]) || 0,
      perse: Number(celle[5]) || 0,
      setFatti: Number(celle[8]) || 0,
      setSubiti: Number(celle[9]) || 0,
    });
  }
  return righe;
}

type EventoCsi = {
  id?: number | string;
  start?: string;
  team1?: string;
  team1_logo?: string;
  team2?: string;
  team2_logo?: string;
  result?: string;
  partials?: string;
  field?: string;
  project?: string;
  group?: string;
  match_number?: string;
  referees?: string;
  link?: string;
};

function punteggio(result: string | undefined): [number, number] | null {
  const m = /(\d+)\s*-\s*(\d+)/.exec(result ?? "");
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function parziali(partials: string | undefined): Array<[number, number]> {
  return [...(partials ?? "").matchAll(/(\d+)\s*-\s*(\d+)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
}

/**
 * Arbitri dal markup `<p><b>1° Arbitro</b> <a>Cognome Nome</a></p>`: solo i nomi, separati da
 * virgola (l'etichetta del ruolo nell'interfaccia c'è già: «Arbitro: …»).
 */
function arbitri(html: string | undefined): string {
  const nomi = [...(html ?? "").matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => testo(m[1] ?? ""))
    .filter(Boolean);
  return nomi.length > 0 ? nomi.join(", ") : testo(html ?? "");
}

/**
 * Unisce le risposte delle finestre di `getEventsByTeamMonth.php` in un solo elenco. `null` se
 * una non è un array (errore o formato cambiato): è il segnale per `partiteFormatoSospetto()`.
 */
export function unisciEventi(finestre: readonly unknown[]): unknown[] | null {
  return finestre.every(Array.isArray) ? finestre.flat() : null;
}

/** Converte gli eventi di `getEventsByTeamMonth.php` nel formato usato dall'app. */
export function partiteDaEventi(eventi: unknown): PartitaCsi[] {
  if (!Array.isArray(eventi)) return [];
  const partite: PartitaCsi[] = [];
  const viste = new Set<string>();
  for (const evento of eventi as EventoCsi[]) {
    const team1 = testo(evento.team1 ?? "");
    const team2 = testo(evento.team2 ?? "");
    const casa = isNostraSquadra(team1);
    if (!casa && !isNostraSquadra(team2)) continue;

    const [dataIso, oraIso] = (evento.start ?? "").split("T");
    if (!dataIso) continue;

    const set = punteggio(evento.result);
    const tutti = parziali(evento.partials);
    const id = String(evento.id ?? `${dataIso}-${team1}-${team2}`);
    // Le finestre sono consecutive: una gara a cavallo di due può comparire due volte.
    if (viste.has(id)) continue;
    viste.add(id);
    partite.push({
      id,
      data: dataIso,
      ora: (oraIso ?? "").slice(0, 5),
      avversario: casa ? team2 : team1,
      logoAvversario: (casa ? evento.team2_logo : evento.team1_logo)?.trim() ?? "",
      casa,
      setNostri: set ? (casa ? set[0] : set[1]) : null,
      setLoro: set ? (casa ? set[1] : set[0]) : null,
      parziali: casa ? tutti : tutti.map(([a, b]) => [b, a] as [number, number]),
      campo: testo(evento.field ?? ""),
      competizione: testo(evento.project ?? ""),
      girone: testo(evento.group ?? ""),
      numeroGara: testo(evento.match_number ?? ""),
      arbitro: arbitri(evento.referees),
      link: evento.link?.trim() ?? "",
    });
  }
  return partite.sort((a, b) => b.data.localeCompare(a.data));
}

/** Solo le gare già giocate, dalla più recente. */
export function partiteGiocate(partite: PartitaCsi[]): PartitaCsi[] {
  return partite.filter((p) => p.setNostri !== null && p.setLoro !== null);
}

/**
 * True se il formato di `getEventsByTeamMonth.php` sembra cambiato: `partiteDaEventi()` fallisce
 * in modo silenzioso (nessun array o campi non riconosciuti), quindi un array vuoto da solo non
 * distingue "il portale CSI ha cambiato formato" da "la squadra non ha ancora gare in
 * programma". Qui invece si confronta con la risposta grezza: se contiene eventi ma nessuno è
 * stato riconosciuto come nostra partita, è quasi certamente un problema di parsing, non una
 * stagione senza gare. Usata da `/api/public/csi` per loggare il caso invece di lasciarlo
 * silenzioso — vedi "Limiti noti" in docs/modules/collegamento-csi.md.
 */
export function partiteFormatoSospetto(eventiGrezzi: unknown, partite: PartitaCsi[]): boolean {
  if (!Array.isArray(eventiGrezzi)) return true;
  return eventiGrezzi.length > 0 && partite.length === 0;
}

/** Converte una gara CSI già giocata nella forma comune usata nelle liste risultati. */
export function matchDaPartitaCsi(p: PartitaCsi) {
  return {
    id: p.id,
    data: p.data,
    avversario: p.avversario,
    logoAvversario: p.logoAvversario,
    casa: p.casa,
    setNostri: p.setNostri ?? 0,
    setLoro: p.setLoro ?? 0,
    parziali: p.parziali,
    campo: p.campo,
    girone: p.girone,
    numeroGara: p.numeroGara,
    arbitro: p.arbitro,
    link: p.link,
  };
}

/** Il pezzo di pagina tra due marcatori `id="…"`, "" se il primo manca (formato cambiato). */
function sezione(html: string, da: string, a: string): string {
  const inizio = html.indexOf(da);
  if (inizio === -1) return "";
  const fine = html.indexOf(a, inizio + da.length);
  return html.slice(inizio, fine === -1 ? undefined : fine);
}

/** Nome di una persona nel referto; vuoto se il portale lo oscura (due `<i>` illeggibili). */
function nomePersona(html: string): string {
  return /<i[\s>]/i.test(html) ? "" : testo(html);
}

/**
 * Una squadra dentro la sezione formazioni di `game.php`: una `<ul class="list-group">` di `<li>`, in
 * ordine titolari → divisore "A DISPOSIZIONE" → panchina → divisore "STAFF" → staff. I
 * membri dello staff hanno la stessa struttura dei giocatori ma senza numero di maglia.
 */
function parseBloccoSquadraFormazione(blocco: string): FormazioneSquadra | null {
  const nomeM = /team\.php\?team_id=\d*"[^>]*>([^<]+)<\/a>/.exec(blocco);
  const squadra = nomeM ? testo(nomeM[1] ?? "") : "";
  if (!squadra) return null;

  const titolari: GiocatoreFormazione[] = [];
  const panchina: GiocatoreFormazione[] = [];
  const staff: StaffFormazione[] = [];
  let parte: "titolari" | "panchina" | "staff" = "titolari";
  for (const voce of blocco.match(/<li class="list-group-item[\s\S]*?<\/li>/gi) ?? []) {
    if (/<strong>\s*A DISPOSIZIONE\s*<\/strong>/.test(voce)) {
      parte = "panchina";
      continue;
    }
    if (/<strong>\s*STAFF\s*<\/strong>/.test(voce)) {
      parte = "staff";
      continue;
    }
    const nomePersonaM = /person\.php\?id=\d+">([\s\S]*?)<\/a>/.exec(voce);
    if (!nomePersonaM) continue;
    const nome = nomePersona(nomePersonaM[1] ?? "");
    const ruoloM = /<div class="small">([^<]*)<\/div>/.exec(voce);
    const ruolo = ruoloM ? testo(ruoloM[1] ?? "") : "";
    if (parte === "staff") {
      staff.push({ nome, ruolo });
      continue;
    }
    const numeroM = /aria-label="Numero di maglia">(\d+)</.exec(voce);
    const giocatore = { numero: numeroM?.[1] ?? "", nome, ruolo };
    (parte === "titolari" ? titolari : panchina).push(giocatore);
  }
  return { squadra, titolari, panchina, staff };
}

/**
 * Formazioni di entrambe le squadre dalla sezione `id="match-players"` di `game.php`. Il markup
 * non distingue esplicitamente casa/ospite, ma le racchiude in due blocchi separati dal
 * commento `<!-- SQUADRA OSPITE -->`; qui si riconosce la nostra tramite `isNostraSquadra()`
 * invece di assumere un ordine fisso.
 */
export function parseFormazioni(
  pagina: string,
): { noi: FormazioneSquadra; avversario: FormazioneSquadra } | null {
  const html = sezione(pagina, 'id="match-players"', 'id="match-map"');
  const idx = html.indexOf("SQUADRA OSPITE");
  if (idx === -1) return null;
  const primo = parseBloccoSquadraFormazione(html.slice(0, idx));
  const secondo = parseBloccoSquadraFormazione(html.slice(idx));
  if (!primo || !secondo) return null;
  const noi = isNostraSquadra(primo.squadra)
    ? primo
    : isNostraSquadra(secondo.squadra)
      ? secondo
      : null;
  if (!noi) return null;
  const avversario = noi === primo ? secondo : primo;
  // Gara non ancora schierata: la pagina ha i due nomi ma nessun giocatore.
  const vuota = (f: FormazioneSquadra) => f.titolari.length + f.panchina.length === 0;
  if (vuota(noi) && vuota(avversario)) return null;
  return { noi, avversario };
}

/**
 * Storico scontri diretti e probabilità di vittoria dalla sezione `id="match-stats"` di
 * `game.php`. Il blocco di
 * riepilogo (non la lista partita-per-partita nel modal, meno affidabile da interpretare)
 * riporta i numeri nell'ordine squadra-casa/squadra-ospite di *questa* gara: qui si
 * riconosce quale delle due siamo noi tramite `isNostraSquadra()`, come in
 * `parseFormazioni()`. Con "0 precedenti" il CSI omette del tutto le righe
 * vittorie/in-casa/fuori (restano a 0) ma la probabilità resta comunque presente.
 */
export function parsePrecedenti(pagina: string): PrecedentiCsi | null {
  const html = sezione(pagina, 'id="match-stats"', 'id="match-overview"');
  const idxCasa = html.indexOf("Squadra casa");
  const idxOspite = html.indexOf("Squadra ospite");
  if (idxCasa === -1 || idxOspite === -1) return null;
  const nomeCasaM = /team\.php\?team_id=\d+"[^>]*>([^<]+)<\/a>/.exec(
    html.slice(idxCasa, idxOspite),
  );
  const nomeOspiteM = /team\.php\?team_id=\d+"[^>]*>([^<]+)<\/a>/.exec(html.slice(idxOspite));
  const nomeCasa = nomeCasaM ? testo(nomeCasaM[1] ?? "") : "";
  const nomeOspite = nomeOspiteM ? testo(nomeOspiteM[1] ?? "") : "";
  const noiECasa = isNostraSquadra(nomeCasa);
  if (!noiECasa && !isNostraSquadra(nomeOspite)) return null;

  const totaleM = /Precedenti:<\/span>\s*<b><a[^>]*>(\d+)<\/a><\/b>/.exec(html);
  const vittorieM =
    /<div><b>(\d+)<\/b><\/div>\s*<div[^>]*>vittorie<\/div>\s*<div><b>(\d+)<\/b><\/div>/.exec(html);
  const inCasaM =
    /<div><b>(\d+)<\/b><\/div>\s*<div>in casa<\/div>\s*<div><b>(\d+)<\/b><\/div>/.exec(html);
  const fuoriM = /<div><b>(\d+)<\/b><\/div>\s*<div>fuori<\/div>\s*<div><b>(\d+)<\/b><\/div>/.exec(
    html,
  );
  // Le due barre "progress-bar" appaiono nell'ordine casa/ospite: il colore (verde/rosso)
  // segue chi è favorito, non la posizione, quindi qui si usa l'ordine nel markup e non la
  // classe CSS per capire quale percentuale è "nostra".
  const percentuali = [...html.matchAll(/progress-bar[\s\S]*?width:\s*([\d.]+)%/g)].map((m) =>
    Number(m[1]),
  );
  const [probCasa, probOspite] = percentuali;

  // I due gruppi di ogni regex sono nell'ordine squadra-casa/squadra-ospite di questa gara:
  // `casaIndice`/`ospiteIndice` scelgono quale dei due è "noi" in base a `noiECasa`.
  const casaIndice = noiECasa ? 1 : 2;
  const ospiteIndice = noiECasa ? 2 : 1;
  const numero = (m: RegExpExecArray | null, indice: 1 | 2) => (m ? Number(m[indice]) : 0);

  return {
    totale: totaleM ? Number(totaleM[1]) : 0,
    vinteNoi: numero(vittorieM, casaIndice),
    vinteAvversario: numero(vittorieM, ospiteIndice),
    casaNoi: numero(inCasaM, casaIndice),
    casaAvversario: numero(inCasaM, ospiteIndice),
    fuoriNoi: numero(fuoriM, casaIndice),
    fuoriAvversario: numero(fuoriM, ospiteIndice),
    probabilitaNoi: (noiECasa ? probCasa : probOspite) ?? null,
    probabilitaAvversario: (noiECasa ? probOspite : probCasa) ?? null,
  };
}

/**
 * Completa i nomi oscurati dal portale con quelli della nostra rosa, abbinando il numero di
 * maglia. Solo per la formazione della nostra squadra e solo se il numero identifica un solo
 * giocatore: altrimenti il nome resta vuoto (si mostra `NOME_OSCURATO`). Va applicata
 * nell'interfaccia, non nell'API pubblica: la rosa è visibile solo a chi ha fatto accesso.
 */
export function nomiDaRosa(
  squadra: FormazioneSquadra,
  rosa: ReadonlyArray<{ numero: number; nome: string; cognome: string }>,
): FormazioneSquadra {
  const completa = (g: GiocatoreFormazione): GiocatoreFormazione => {
    if (g.nome) return g;
    const candidati = rosa.filter((r) => String(r.numero) === g.numero);
    const unico = candidati.length === 1 ? candidati[0] : undefined;
    // Il portale scrive «Cognome Nome»: stesso ordine delle altre righe della lista.
    return unico ? { ...g, nome: `${unico.cognome} ${unico.nome}`.trim() } : g;
  };
  return {
    ...squadra,
    titolari: squadra.titolari.map(completa),
    panchina: squadra.panchina.map(completa),
  };
}
