# Modulo — Collegamento CSI

**Stato:** implementato (stagione 2026/27); adattato al portale rifatto il 15/12/2026
**Route interessate:** `/classifica` (classifica e storico), `/partita/$id` e `/partita-csi/$id`
(dettaglio di una gara: formazioni e scontri diretti)

---

## Obiettivo

Mostrare nell'app la classifica e i risultati **ufficiali** del campionato CSI, al posto
dei dati dimostrativi hardcoded in `crapp-data.ts`. Nessun inserimento manuale da parte
degli amministratori: è esattamente il tipo di lavoro amministrativo che CrAPP deve togliere.

---

## Sorgente dati

Portale **Livescore CSI Bologna** (`https://livescore.csibologna.it`).

Il portale **non espone un'API pubblica documentata**. Vengono usati gli stessi endpoint
che il sito chiama internamente via ajax: sono raggiungibili senza autenticazione e senza
API key, ma **non offrono alcuna garanzia di stabilità**.

**Il portale è stato rifatto** (verificato il 15/12/2026): gli endpoint `components/*.php` e
`assets/json/getEventsByTeamId.php` non esistono più (404, o 200 con corpo vuoto) e le pagine
`league_details.php`/`team_details.php`/`match_details.php` rispondono con un redirect 301 alle
nuove `league.php`, `team.php`, `game.php`. Gli id (`project_id`, `team_id`, id gara) sono
rimasti gli stessi. Le pagine servono per la consultazione manuale (ritrovare un `project_id`):
il codice chiama solo gli endpoint della tabella sotto e `game.php`. Gli indirizzi vennero
dedotti leggendo i JavaScript delle pagine (`project-sections.js`, `live-calendar.js`).

### Identificativi (stagione 2026/27)

| Cosa                  | Valore                                 |
| --------------------- | -------------------------------------- |
| Campionato            | PVM - Campionato Open Misto Eccellenza |
| `project_id` (girone) | `933`                                  |
| Coppa                 | nessuna: la squadra non è iscritta     |
| `project_id` (coppa)  | `null`                                 |
| Squadra sul portale   | `C.R.A.P. Volley`                      |
| `team_id`             | `3878`                                 |
| Girone                | B (7 squadre)                          |

`project_id` (933), `CSI_COPPA_PROJECT_ID` (`null`) e `team_id` (3878) sono costanti in
`src/lib/csi-core.ts`.

**A ogni stagione il CSI crea una nuova squadra, con un nuovo `team_id`.** Il 2025/26 era
`3359` (campionato `767`, Coppa `848`); verificato il 29/10/2026 che `getEventsByTeamId.php`
per `3878` restituisce solo le 12 gare 2026/27 (4/11/2026 – 11/3/2027), nessuna giocata, e per
`3359` solo quelle del 2025/26. Cambiando `team_id` lo storico della stagione scorsa sparisce
da `/classifica`: è voluto, si lascia perdere la stagione passata. A inizio stagione la
classifica è tutta a zero (giocate 0): non è un errore di parsing.

Per ritrovare gli id a ogni cambio stagione: il `project_id` si legge dall'indirizzo della pagina
del campionato (`league.php?project_id=…`), il `team_id` dal link della squadra nella sua
classifica (`team.php?team_id=…`). Se il CSI crea una Coppa e la squadra vi è iscritta, si
mette il suo id in `CSI_COPPA_PROJECT_ID` e la sezione ricompare in `/classifica`. Va
aggiornato anche `CSI_STAGIONE_INIZIO` (l'anno in cui inizia la stagione: 2026 = 2026/27),
da cui dipendono le finestre del calendario.

### Endpoint usati dall'app

| Endpoint                                                                    | Formato | Uso                                                                                         |
| --------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------- |
| `assets/json/getProjectSheetSection.php?project_id=933&section=ranking`     | HTML    | Classifica completa dei gironi di campionato                                                |
| `assets/json/getProjectSheetSection.php?project_id=<Coppa>&section=ranking` | HTML    | Classifica del girone di Coppa, solo se `CSI_COPPA_PROJECT_ID` non è `null` (vedi limite 4) |
| `assets/json/getEventsByTeamMonth.php?team_id=3878&start=<data>&end=<data>` | JSON    | Gare della squadra nell'intervallo (**al massimo 45 giorni**, `end` escluso)                |

Il calendario non si legge in un colpo solo: `finestreCalendario()` divide la stagione (1° agosto
→ 1° agosto) in 9 finestre consecutive, lette in parallelo e unite da `unisciEventi()`;
`partiteDaEventi()` scarta i doppioni per id. Se una finestra fallisce l'intera lettura fallisce
(meglio nessun aggiornamento che un calendario monco in cache per 6 ore). `section=ranking` è
una delle sezioni della scheda campionato (le altre — `results`, `scorers`, `mvp`, `measures` —
non sono usate).

**Formato di `getProjectSheetSection.php`** — tabella HTML per girone (una per `<table>`,
`parseClassifica()` in `csi-core.ts` prende quella che contiene il nome della squadra).
Colonne per `<td>` (0-indicizzate): `0` Pos · `1` Squadra (nome + logo + link a
`team.php?team_id=…`) · `2` Punti · `3` Partite giocate · `4` Vinte · `5` Perse ·
`6`-`7` Tie-break vinti/persi (non lette) · `8` Set fatti · `9` Set subiti · poi punti
fatti/subiti, quoziente, ultime cinque (non lette). Stessa struttura per il campionato
(`project_id=933`) e per la fase a gironi della Coppa, quando c'è: `parseClassifica()` è
condivisa, nessun parser dedicato per la Coppa.

**Formato di `getEventsByTeamMonth.php`** — array JSON, un oggetto per gara (girone **e**
Coppa insieme, vedi limite 4), con: `id`, `start` (`"2026-11-04T22:00:00"`, data+ora
locale), `team1`/`team2` (nomi squadre), `result` (`"3 - 1"`, stringa libera), `partials`
(`"25 - 23<br>23 - 25<br>..."`, HTML nei separatori), `field` (impianto), `project`
(nome campionato, usato per distinguere le competizioni, vedi limite 4), `league`, `group`
(es. `"Girone B"`), `match_number`. Il nuovo formato aggiunge anche `score_summary`/
`partial_rows` (punteggio strutturato, non letti: il parsing resta su `result`/`partials`).
Letto da `partiteDaEventi()` in `csi-core.ts`, che estrae punteggio/parziali con le regex
`punteggio()`/`parziali()` — vedi limite 5 sui rischi di questo parsing.

**Campi leggeri aggiuntivi letti dallo stesso JSON** (nessuna fetch in più, solo campi in
più letti dallo stesso `evento`): `team1_logo`/`team2_logo` (URL del logo, quello
dell'avversario finisce in `PartitaCsi.logoAvversario`), `group` (girone, es. `"Girone
B"`), `match_number` (n° gara, es. `"5/XEB"`), `referees` (arbitro, spesso vuoto), `link`
(URL della pagina della gara, `game.php?id=…`). `referees` è HTML (`<p><b>1° Arbitro</b> <a>Cognome
Nome</a></p>`): `arbitri()` tiene solo i nomi.

Il portale ha anche `getEventsByProjectMonth.php` (tutte le gare del campionato),
`getTeamCurrentForm.php` (stato di forma della squadra) e altre sezioni di
`getProjectSheetSection.php`: non usati.

### Dettaglio di una singola gara (formazioni e scontri diretti)

La pagina pubblica della gara, `game.php?id=<matchId>` (`matchId` è l'`id` restituito dal
calendario), è già completa lato server: **una sola richiesta** contiene tutto quello che serve.
Le sezioni si riconoscono dagli `id` HTML:

| Sezione              | Uso                                                                 |
| -------------------- | ------------------------------------------------------------------- |
| `id="match-players"` | Formazioni: titolari, panchina, staff di entrambe le squadre        |
| `id="match-stats"`   | Storico scontri diretti e probabilità di vittoria calcolata dal CSI |

Le altre sezioni (mappa dell'impianto, «la gara in numeri», diretta) non sono usate. Il vecchio
campo «giornata» e la nota «pubblico ammesso» non esistono più nella pagina: sono stati tolti
dall'app insieme a `parseInfoPartita()`.

**`match-players`** — `parseFormazioni()` legge due blocchi `<div class="col-12 col-md-6 mt-4">`,
separati dal commento `<!-- SQUADRA OSPITE -->`, ciascuno con una `<ul class="list-group">` in
ordine titolari → divisore «A DISPOSIZIONE» → panchina → divisore «STAFF» → staff (numero maglia
nell'`aria-label="Numero di maglia"`, nome, ruolo; lo staff non ha numero). Quale blocco sia
«noi» si riconosce con `isNostraSquadra()`, non assumendo un ordine fisso. `null` se nessuno dei
due nomi è la nostra squadra, o se la gara non è ancora schierata (le due squadre ci sono ma
senza giocatori).

**Nomi oscurati** — Per alcune persone il portale non pubblica il nome: al posto del testo
c'è una coppia di `<i>` con una stringa illeggibile (`<i>VnE2Vlgwd</i><i>&nbsp;T1pwVkYyQ</i>`),
sia tra i nostri sia tra gli avversari. Non si tenta di decodificarla: `parseFormazioni()` lascia
`nome: ""` e l'interfaccia mostra «Nome non disponibile» (`NOME_OSCURATO`). Per la **nostra**
squadra `DettaglioCsiEsteso` applica `nomiDaRosa()`, che abbina il numero di maglia alla rosa
dell'app e mostra il nome che abbiamo noi (es. il 21 → «Catalano Mattia»); se il numero non
identifica un solo giocatore il nome resta oscurato. Si fa nel browser e non nell'API pubblica
perché `giocatori_squadra` è leggibile solo da chi ha fatto accesso: `/api/public/csi-partita`
continua a restituire il nome vuoto.

**`match-stats`** — `parsePrecedenti()` legge il blocco di riepilogo (non la lista
partita-per-partita in `historyModal`, che può contenere gare di **altre squadre** — dato non
affidabile): numero di precedenti, vittorie totali/in casa/fuori di entrambe, probabilità di
vittoria calcolata dal CSI. **Insidia verificata sui dati reali**: le due barre di probabilità
sono colorate per chi è favorito (verde = più alta), **non** per casa/ospite; il parser usa
l'ordine di apparizione nel markup (prima barra = squadra casa, seconda = ospite), coerente
con i blocchi «Squadra casa»/«Squadra ospite» della stessa sezione. Con «0 precedenti» il CSI
omette le righe vittorie/in-casa/fuori (restano a `0`) ma la probabilità resta presente:
`parsePrecedenti()` distingue «0 precedenti» (oggetto con `totale: 0`) da «formato non
riconosciuto» (`null`).

**Formato di `DettaglioPartitaCsi`**: `{ formazioni: { noi, avversario } | null, precedenti:
PrecedentiCsi | null }`, dove ogni `FormazioneSquadra` è `{ squadra, titolari:
GiocatoreFormazione[], panchina, staff: StaffFormazione[] }` e `GiocatoreFormazione` è
`{ numero, nome, ruolo }`.

---

## Implementazione

```
CSI (portale)
      ↓  fetch server-side (2 classifiche + 9 finestre di calendario), cache 6 ore
/api/public/csi              → src/routes/api/public/csi.ts
      ↓  JSON { classifica, classificaCoppa, partite, girone, aggiornato }
useCsi()                     → src/lib/csi.ts (React Query, staleTime 6h)
      ↓
/classifica                  → src/routes/classifica.tsx (tab "Classifica": Coppa sopra, Girone
                                sotto; tab "Storico partite": ogni squadra col proprio logo,
                                chevron di dettaglio sulle gare cliccabili, gare divise
                                per stagione; stagione anche nel sottotitolo dell'header)

CSI (portale, pagina game.php)
      ↓  fetch server-side on-demand, cache per-partita 6 ore
/api/public/csi-partita/$id  → src/routes/api/public/csi-partita.$id.ts
      ↓  JSON DettaglioPartitaCsi { formazioni, precedenti }
useCsiPartita()              → src/lib/csi-partita.ts (React Query, staleTime 6h)
      ↓
DettaglioCsiEsteso           → src/components/crapp/DettaglioCsi.tsx (formazioni + scontri diretti)
      ↓
/partita/$id (evento CrAPP collegato) o /partita-csi/$id (nessun evento collegato)
```

- **`src/lib/csi-core.ts`** — costanti, tipi e funzioni pure: `parseClassifica()` (HTML → righe,
  usata sia per `classifica` sia per `classificaCoppa`), `partiteDaEventi()` (JSON → partite),
  `isNostraSquadra()`, `partiteGiocate()`, `matchDaPartitaCsi()` (porta i campi leggeri —
  logo, girone, n° gara, arbitro, link — nella forma usata dalle liste), `finestreCalendario()`,
  `unisciEventi()`, `parseFormazioni()`, `parsePrecedenti()`, `nomiDaRosa()` (vedi sezione
  precedente).
- **`src/routes/api/public/csi.ts`** — unica route che contatta il CSI per classifica e
  partite: fetch in parallelo di classifica girone, classifica Coppa e 9 finestre di calendario. Cache in
  memoria di 6 ore; in caso di errore restituisce l'ultimo dato buono (`503` solo se non ne
  esiste uno). Se solo la Coppa fallisce (`scarica(...).catch(() => "")`) la risposta resta
  comunque `200` con `classificaCoppa: []`: è un dato supplementare, non blocca la classifica
  del girone.
- **`src/routes/api/public/csi-partita.$id.ts`** — route separata per il dettaglio di una
  singola gara: una sola fetch di `game.php?id=…`. Cache
  in memoria **per `matchId`** (una `Map`, non un singolo valore come `csi.ts`), stessa
  finestra di 6 ore. A differenza di `/api/public/csi`, qui un fallimento del fetch è fatale
  (`503`, nessun fallback "meglio un dato vecchio"): non c'è ancora una cache da riusare la
  prima volta che qualcuno apre una gara, e un errore upstream reale (verificato: CSI risponde
  `404` su `game.php` per un id inventato) va distinto da "gara senza formazioni ancora
  pubblicate" (la pagina esiste con le sezioni vuote: `parseFormazioni()` restituisce `null`,
  non è un errore HTTP).
- **`src/lib/csi.ts`** / **`src/lib/csi-partita.ts`** — hook client React Query, stessa
  `staleTime` di 6h. `useCsiPartita(matchId)` è `enabled` solo quando `matchId` è definito:
  va montato solo nel dettaglio di una gara, mai in una lista (altrimenti sarebbe una fetch
  per riga, vedi "Regole rispettate" sotto).
- **`src/components/crapp/DettaglioCsi.tsx`** — UI condivisa tra `/partita/$id` e
  `/partita-csi/$id`: `LogoSquadra` (logo con hotlink diretto al portale CSI, si nasconde da
  sola se l'immagine non carica invece di mostrare un'icona rotta), `MetaPartitaCsi` (girone,
  n° gara, arbitro, link al referto — campi leggeri, zero fetch aggiuntive), `DettaglioCsiEsteso`
  (formazioni + scontri diretti, monta `useCsiPartita()`; completa i nomi oscurati della nostra
  squadra con `nomiDaRosa()`).
- **`src/routes/partita-csi.$id.tsx`** — dettaglio "solo CSI" per le gare **senza** un evento
  CrAPP collegato (l'app non crea ancora eventi automaticamente dal calendario CSI, vedi
  "Evoluzioni possibili"): nessuna convocazione/presenza/MVP/scout, solo risultato, parziali
  e i dati CSI di questa sezione. `id` è l'`id` della gara sul portale CSI
  (`PartitaCsi.id`), non un evento CrAPP.
- **`src/routes/partita.$id.tsx`** — per le gare **con** un evento CrAPP collegato, mostra le
  stesse informazioni CSI (logo, metadati, formazioni, scontri diretti) in più rispetto a
  prima, quando `csiMatch` esiste per quella data.
- **`test/unit/csi-core.test.ts`** — check del parsing: `bun test/unit/csi-core.test.ts`.
  Con `CSI_LIVE=1` verifica anche gli endpoint reali (classifica, tutte le finestre del
  calendario, formazioni e precedenti di una gara giocata): **è il controllo da lanciare quando
  si sospetta che il portale sia cambiato**, perché gli altri test saltano se il CSI non
  risponde.

### Regole rispettate

- **Nessuna chiamata dal browser per classifica/partite**: il portale viene contattato solo
  lato server, al massimo 4 volte al giorno per `/api/public/csi` (11 richieste ogni volta: 2 classifiche e 9
  finestre di calendario), indipendentemente da quanti giocatori aprono l'app (regola
  anti-consumo). **`/api/public/csi-partita/$id` è
  diverso di proposito**: è on-demand, chiamato solo quando un giocatore apre il dettaglio
  di una gara specifica (mai precaricato in una lista, vedi `useCsiPartita()` sopra) — non
  rientra nel limite delle 4 chiamate/giorno perché non è un dato mostrato a tutti a ogni
  apertura dell'app, ma cache comunque 6 ore per evitare rifetch ripetuti sulla stessa gara.
- **Nessuna dipendenza nuova**: parsing con espressioni regolari sulla struttura della
  tabella/lista, sia per classifica/partite sia per formazioni/precedenti.
- **Fallback**: se il CSI non risponde, l'endpoint `/api/public/csi` restituisce l'ultimo
  dato buono in cache; se non ne ha ancora uno, la classifica resta vuota e i risultati
  ricadono sulle partite dello Scout Live che hanno un punteggio (`useScoutMatches()` filtrato con
  `haPunteggio()`: quelle di sole valutazioni non sono un risultato).
  `/api/public/csi-partita/$id` non ha questo fallback sulla prima chiamata per una gara mai
  vista (vedi sopra): fallisce con `503`, e la UI (`DettaglioCsiEsteso`) semplicemente non
  mostra la sezione formazioni/scontri diretti, senza rompere il resto della pagina.
- **Portabilità (DD-013)**: endpoint HTTP standard, nessun servizio esclusivo.

---

## Limiti noti

1. **La classifica si legge da HTML.** Se il portale cambia la struttura della tabella il
   parsing restituisce un array vuoto: `/classifica` non si rompe, ma mostra "Classifica non
   ancora disponibile" (o l'ultimo dato buono in cache, se ce n'è uno) e i risultati ricadono
   sulle partite dello Scout Live con punteggio, non su dati demo — non esistono più in `crapp-data.ts`.
   Il check con `CSI_LIVE=1` serve a scoprire il problema di parsing.
2. **`project_id` e `team_id` sono legati alla stagione.** Per il 2027/28 serviranno due nuovi
   id (vedi "Sorgente dati" sopra per come ritrovarli): vanno aggiornati a mano in
   `csi-core.ts`, e lo storico della stagione precedente sparisce (DD-032 non lo conserva).
   L'etichetta «Stagione 2026/27» di `/classifica` invece non va toccata: il portale non
   espone il nome della stagione, quindi `stagioneDi()`/`stagioneDaPartite()` la ricavano
   dalla data delle gare (l'anno cambia ad agosto) e segue da sola il nuovo `project_id`.
3. **La cache vive nel processo del server.** Si perde a ogni cold start e non è condivisa tra
   istanze — vale sia per `/api/public/csi` sia per la `Map` per-partita di
   `/api/public/csi-partita/$id`. Sufficiente per una squadra; se serve di più, spostare i
   dati in una tabella Supabase riempita da un job cron (stesso pattern di
   `promemoria-palloni`).
4. **Le partite includono sia il girone di campionato sia la Coppa, mescolate.**
   `getEventsByTeamMonth.php?team_id=3878` è per squadra, non per competizione (vedi tabella
   endpoint sopra): risponde con tutte le gare di `C.R.A.P. Volley`. Il campo `project`
   distingue le due nel JSON grezzo, ma `partiteDaEventi()` (`csi-core.ts`) oggi non lo usa
   per filtrare: tutte le gare finiscono in `DatiCsi.partite` senza distinzione (`storico
partite` in `/classifica` le mostra tutte insieme). Se in futuro servisse separarle, il
   filtro va aggiunto su `evento.project` in `partiteDaEventi()`.
   **La classifica della Coppa, invece, è mostrata quando c'è** (sopra quella del girone in
   `/classifica`; nel 2026/27 `CSI_COPPA_PROJECT_ID` è `null` e la sezione non compare). Nel
   2025/26 era `project_id=848`: `project-sheets.php` ha la stessa
   struttura a tabella-per-girone del campionato, quindi `parseClassifica()` funziona
   invariata — nessun parser dedicato. Resta un limite: quella pagina copre **solo la fase a
   gironi**. La Coppa (PVM Coppa CSI Misto Silver) prevede due gironi da 4 squadre sola
   andata seguiti da una finale secca tra le due vincenti, disputata in un `project_id`
   figlio separato generato a fine fase a gironi (verificato con `curl` diretto:
   `project-main.php?project_id=848` (2025/26) descrive il regolamento — "due gironi sola andata, le
   due vincenti in finale, gare 3 set su 5" — e `project-sheets.php?project_id=848` mostra
   sia le due classifiche a girone sia, in un'altra sezione della stessa risposta, il
   tabellone a eliminazione con quel `project_id` figlio). Se la squadra arrivasse in
   finale, `/classifica` continuerebbe a mostrare la classifica (ormai chiusa) del proprio
   girone di Coppa, non l'esito della finale: non c'è codice che segua quel `project_id`
   figlio, che oltretutto cambia a ogni edizione della Coppa e non è noto in anticipo.
5. **Le partite si leggono da JSON, con parsing fragile su campi testuali.** `result` e
   `partials` in `getEventsByTeamMonth.php` sono stringhe libere tipo `"3-1"`, lette con
   un'espressione regolare (`punteggio()`/`parziali()` in `csi-core.ts`). Se il portale CSI
   cambiasse formato (es. `"3:1"`, o un punteggio come oggetto invece che stringa), la regex
   non troverebbe corrispondenza e la partita risulterebbe "non ancora giocata"
   (`setNostri`/`setLoro` a `null`) — silenziosamente, senza errori. Se invece la risposta
   cambiasse forma radicalmente (non più un array), `partiteDaEventi()` torna `[]`.
   **Conseguenza sugli obiettivi di squadra**: le "vittorie in campionato" (`obiettivi.ts`,
   obiettivi o3/o4/o5) dipendono da `partiteGiocate(csi.partite)` — se il parsing delle partite
   si rompe così, questi tre obiettivi restano bloccati a 0% anche a fronte di vittorie reali.
   **Il fallback della route non se ne accorgerebbe da solo**: `/api/public/csi` lancia un
   errore solo se _sia_ la classifica _sia_ le partite sono vuote insieme
   (`classifica.length === 0 && partite.length === 0`); se si rompe solo il parsing delle
   partite mentre la classifica HTML continua a funzionare, la route risponde comunque `200`
   con `partite: []`. Per questo `leggiCsi()` confronta il JSON grezzo con il risultato di
   `partiteDaEventi()` tramite `partiteFormatoSospetto()` (`csi-core.ts`): se ci sono eventi
   grezzi ma nessuno è stato riconosciuto come nostra partita, logga un `console.error` —
   distingue così un vero "formato cambiato" da un legittimo "nessuna gara ancora in
   programma" (dove gli eventi grezzi stessi sono vuoti). Il flag `formatoSospetto` viaggia
   anche nella risposta JSON (`DatiCsi.formatoSospetto`) fino a `/classifica`
   (`src/routes/classifica.tsx`), dove mostra un badge discreto ("Il portale CSI potrebbe aver
   cambiato formato: dati da verificare.") al posto della normale riga "Dati CSI aggiornati
   alle...": un log server passa inosservato per settimane, un badge visibile a chi apre la
   pagina campionato molto meno. Il fix, quando succede, è isolato a
   `partiteDaEventi()`/`punteggio()`/`parziali()` in `csi-core.ts` (gli endpoint stessi
   cambiano solo se cambia il dominio o serve autenticazione, nel qual caso va toccata anche
   `src/routes/api/public/csi.ts`); va poi aggiornato anche `test/unit/csi-core.test.ts` con
   fixture nel nuovo formato.
6. **Il portale può essere del tutto irraggiungibile, non solo cambiare formato.** Scenario
   diverso dal punto 5 (lì il JSON è valido ma non riconosciuto, qui la risposta non è
   nemmeno JSON): l'8 settembre 2026 `getEventsByTeamId.php` ha risposto con `200` ma un
   errore SQL del loro backend in chiaro al posto del JSON
   (`Query non valida (getProjectTeams): Table 'uqc2os2x_livescore.seasons' doesn't exist`,
   verificato con `curl` diretto sul loro dominio). `leggiCsi()` (`src/routes/api/public/
csi.ts`) intercetta l'eccezione di `JSON.parse` nel `try/catch` della route e risponde
   `503 "CSI non raggiungibile"` (o serve la cache se ce n'è una) — nessun crash, ma nessun
   dato nuovo finché il portale non torna. **Effetto sulla suite test**: i test di
   `test/integration/api.test.ts` che leggono il CSI reale sondano `/api/public/csi` una
   volta prima di partire; se risponde con errore li salta (`salta()`, non `prova()`) invece
   di farli fallire, loggando il motivo — la suite resta verde durante un'indisponibilità
   temporanea del portale, senza che quei 5 test vengano cancellati o disattivati in modo
   permanente: tornano a girare da soli non appena il CSI risponde di nuovo con `200`.
   **Il 15/12/2026 il portale è stato rifatto** (nuovo layout, endpoint spostati): per giorni
   l'app ha risposto `503` perché il 404 sul calendario faceva fallire l'intera route, e la
   suite è rimasta verde proprio per il salto descritto sopra. Il segnale affidabile è
   `CSI_LIVE=1 bun test/unit/csi-core.test.ts`, che **fallisce** se gli endpoint non rispondono o
   non sono più riconosciuti: lanciarlo quando `/classifica` mostra «Classifica non ancora
   disponibile». Il fix dell'epoca è nella sezione «Sorgente dati» (nuovi indirizzi, calendario a
   finestre, dettaglio gara da `game.php`).
7. **I loghi delle squadre sono "hotlinked" direttamente dal browser al portale CSI**
   (`LogoSquadra` in `DettaglioCsi.tsx` punta a `logoAvversario`, un URL
   `livescore.csibologna.it/images/...`). È un'eccezione consapevole alla regola "nessuna
   chiamata dal browser al CSI": un'immagine, a differenza dei dati, non ha bisogno di
   passare dalla cache server per restare aggiornata, e proxarla/cacherla lato server per
   ogni squadra avversaria (potenzialmente decine a stagione) sarebbe uno sforzo sproporzionato
   al beneficio. Se un logo non carica (URL cambiato, squadra senza foto),
   `LogoSquadra` si nasconde da sola (`onError` → `null`) invece di mostrare un'icona rotta.
8. **L'ordine "titolari"/"A disposizione" in `parseFormazioni()` è quello del referto CSI,
   non necessariamente il sestetto che è sceso davvero in campo al fischio d'inizio.** Il
   CSI non separa esplicitamente "chi ha giocato titolare" da "chi era comunque convocato e
   in lista gara": il divisore "A DISPOSIZIONE" nella pagina sembra riflettere l'ordine di
   inserimento nel referto più che le sostituzioni reali. Va quindi presentato come "referto
   del CSI", non come cronaca esatta di chi ha giocato quanto.

---

## Evoluzioni possibili

- Prossima partita ufficiale nella home e nel calendario (i dati sono già disponibili).
- Creazione automatica degli eventi partita da calendario CSI — risolverebbe anche il
  limite 4 di sopra: ogni gara avrebbe un evento CrAPP e andrebbe sempre su `/partita/$id`,
  senza più bisogno di `/partita-csi/$id` per le gare "orfane".
- Confronto tra i parziali ufficiali e quelli dello Scout Live.
- Tabellone a eliminazione della fase finale di Coppa (limite 4): oggi non tracciato, il
  `project_id` figlio (es. `905`) andrebbe scoperto a runtime leggendo il link dentro
  `project-sheets.php?project_id=848` invece di essere una costante.
