/**
 * Check del parsing CSI: `bun src/lib/csi-core.test.ts`.
 * Con CSI_LIVE=1 verifica anche gli endpoint reali del portale.
 */
import assert from "node:assert/strict";
import {
  CSI_COPPA_PROJECT_ID,
  CSI_STAGIONE_INIZIO,
  NOME_OSCURATO,
  finestreCalendario,
  isNostraSquadra,
  matchDaPartitaCsi,
  parseClassifica,
  parseFormazioni,
  nomiDaRosa,
  raggruppaPerStagione,
  stagioneDaPartite,
  stagioneDi,
  parsePrecedenti,
  partiteDaEventi,
  partiteFormatoSospetto,
  partiteGiocate,
  unisciEventi,
  urlClassifica,
  urlPartita,
  urlPartite,
} from "@/lib/csi-core";

const htmlClassifica = `
<table class="ranking">
  <tr><th>Pos</th><th>Squadra</th></tr>
  <tr><td>1</td><td><a href="team_details.php?team_id=1">Altra Squadra Girone A</a></td>
      <td><b>40</b></td><td>16</td><td>13</td><td>3</td><td>2</td><td>1</td><td>42</td><td>18</td><td>24</td></tr>
</table>
<table class="ranking">
  <tr><th>Pos</th><th>Squadra</th></tr>
  <tr><td>1</td><td><a href="team_details.php?team_id=9">Paolo Poggi Volley &amp; C.</a></td>
      <td><b>40</b></td><td>16</td><td>13</td><td>3</td><td>2</td><td>1</td><td>43</td><td>17</td><td>26</td></tr>
  <tr class="align-middle">
    <!-- Posizione --><td>4</td>
    <td class="d-flex"><img src="images/teams/logos/CRAP_Volley_3359.jpg" alt="">
      <a href="team.php?team_id=3878">C.R.A.P. Volley                    </a></td>
    <td><b>30</b></td><td>16</td><td>10</td><td>6</td><td>3</td><td>3</td><td>36</td><td>28</td><td>8</td>
    <td>1427</td><td>1329</td><td>98</td><td>0.56</td><td>1.07</td>
    <td><svg viewBox="0 0 16 16"><path d="M16 8A8"/></svg></td>
  </tr>
</table>`;

const righe = parseClassifica(htmlClassifica);
assert.equal(righe.length, 2, "prende solo il girone che contiene la nostra squadra");
assert.deepEqual(righe[1], {
  pos: 4,
  squadra: "C.R.A.P. Volley",
  punti: 30,
  giocate: 16,
  vinte: 10,
  perse: 6,
  setFatti: 36,
  setSubiti: 28,
});
assert.equal(righe[0]!.squadra, "Paolo Poggi Volley & C.", "decodifica le entità HTML");
assert.deepEqual(parseClassifica("<p>pagina cambiata</p>"), [], "portale cambiato: nessun crash");

// La Coppa ha un girone più piccolo (poche squadre) ma la stessa struttura di tabella del
// campionato: `parseClassifica()` funziona invariata, non serve un parser dedicato.
const htmlCoppa = `
<table class="ranking">
  <tr><th>Pos</th><th>Squadra</th></tr>
  <tr><td>1</td><td><a href="team_details.php?team_id=2">Set in the City</a></td>
      <td><b>7</b></td><td>3</td><td>2</td><td>1</td><td>0</td><td>0</td><td>8</td><td>4</td></tr>
  <tr><td>2</td><td><a href="team.php?team_id=3878">C.R.A.P. Volley</a></td>
      <td><b>6</b></td><td>3</td><td>2</td><td>1</td><td>0</td><td>0</td><td>8</td><td>5</td></tr>
</table>`;
const righeCoppa = parseClassifica(htmlCoppa);
assert.equal(righeCoppa.length, 2, "girone di Coppa più piccolo del campionato: ok comunque");
assert.equal(righeCoppa[1]!.squadra, "C.R.A.P. Volley");

assert.ok(isNostraSquadra("CRAP Volley") && isNostraSquadra("C.R.A.P. Volley "));
assert.ok(!isNostraSquadra("CRAP Volley B"));

const eventi = [
  {
    id: 1,
    start: "2025-11-12T22:00:00",
    team1: "C.R.A.P. Volley",
    team1_logo: "images/teams/logos/CRAP_Volley_3359.jpg",
    team2: "AMCM",
    team2_logo: "images/teams/logos/AMCM_1943.JPG",
    result: "3 - 1",
    partials: "25 - 23</br>23 - 25</br>25 - 18</br>25 - 22</br>",
    field: "Sabin Piccolo",
    project: "PVM - Campionato Open Misto Eccellenza",
    group: "Girone B",
    match_number: "5/XEB",
    referees:
      '<p><b>1° Arbitro</b> <a href="https://livescore.csibologna.it/person.php?id=7">Baldacci&nbsp;Fabrizio</a></p>',
    link: "https://livescore.csibologna.it/game.php?id=1",
  },
  {
    id: 2,
    start: "2025-11-19T22:00:00",
    team1: "Gnu Tim SdC",
    team2: "C.R.A.P. Volley",
    result: "3 - 2",
    partials: "25 - 21</br>18 - 25</br>",
    field: "BVI",
    project: "PVM - Campionato Open Misto Eccellenza",
  },
  { id: 3, start: "2026-09-10T21:00:00", team1: "C.R.A.P. Volley", team2: "Esselle", result: "" },
  { id: 4, start: "2025-10-01T21:00:00", team1: "Esselle", team2: "AMCM", result: "3 - 0" },
];

const partite = partiteDaEventi(eventi);
assert.equal(partite.length, 3, "scarta le gare di altre squadre");
assert.equal(partite[0]!.data, "2026-09-10", "ordinate dalla più recente");
assert.equal(partite[0]!.setNostri, null, "gara futura senza risultato");

const casa = partite.find((p) => p.id === "1")!;
assert.deepEqual([casa.casa, casa.avversario, casa.setNostri, casa.setLoro], [true, "AMCM", 3, 1]);
assert.deepEqual(casa.parziali[1], [23, 25]);
assert.equal(casa.ora, "22:00");
assert.equal(
  casa.logoAvversario,
  "images/teams/logos/AMCM_1943.JPG",
  "logo dell'avversario, non il nostro",
);
assert.equal(casa.girone, "Girone B");
assert.equal(casa.numeroGara, "5/XEB");
assert.equal(casa.link, "https://livescore.csibologna.it/game.php?id=1");
assert.equal(casa.arbitro, "Baldacci Fabrizio", "solo il nome, senza etichetta né markup");

const trasferta = partite.find((p) => p.id === "2")!;
assert.deepEqual(
  [trasferta.casa, trasferta.avversario, trasferta.setNostri, trasferta.setLoro],
  [false, "Gnu Tim SdC", 2, 3],
  "in trasferta il punteggio va ribaltato",
);
assert.deepEqual(trasferta.parziali[0], [21, 25], "anche i parziali");

assert.equal(partiteGiocate(partite).length, 2);
assert.deepEqual(partiteDaEventi("non è un array"), [], "risposta inattesa: nessun crash");
assert.equal(
  partiteDaEventi([eventi[0], eventi[0]]).length,
  1,
  "una gara a cavallo di due finestre non si conta due volte",
);

// --- calendario a finestre: il portale accetta al massimo 45 giorni per richiesta -----------
const finestre = finestreCalendario(2026);
assert.equal(CSI_STAGIONE_INIZIO, 2026);
assert.equal(finestre.length, 9);
assert.deepEqual(finestre[0], { start: "2026-08-01", end: "2026-09-15" });
assert.deepEqual(finestre.at(-1), { start: "2027-07-27", end: "2027-08-01" });
for (const [i, f] of finestre.entries()) {
  const giorni = (Date.parse(f.end) - Date.parse(f.start)) / 86_400_000;
  assert.ok(giorni > 0 && giorni <= 45, `finestra ${i}: ${giorni} giorni`);
  if (i > 0)
    assert.equal(f.start, finestre[i - 1]!.end, "consecutive, senza buchi né sovrapposizioni");
}
assert.equal(
  urlPartite("2026-11-01", "2026-12-01", 3878),
  "https://livescore.csibologna.it/assets/json/getEventsByTeamMonth.php?team_id=3878&start=2026-11-01&end=2026-12-01",
);
assert.deepEqual(unisciEventi([[1], [2, 3], []]), [1, 2, 3]);
assert.equal(unisciEventi([[1], { error: "Intervallo non valido" }]), null, "una finestra rotta");
assert.equal(
  partiteFormatoSospetto(unisciEventi([[1], "html"]), []),
  true,
  "finestra non array: formato sospetto",
);

// --- matchDaPartitaCsi: i campi leggeri (logo, girone, n° gara, arbitro, link) arrivano
// fino alla forma usata nelle liste risultati, non solo nel tipo interno --------------------
assert.deepEqual(matchDaPartitaCsi(casa), {
  id: "1",
  data: "2025-11-12",
  avversario: "AMCM",
  logoAvversario: "images/teams/logos/AMCM_1943.JPG",
  casa: true,
  setNostri: 3,
  setLoro: 1,
  parziali: casa.parziali,
  campo: "Sabin Piccolo",
  girone: "Girone B",
  numeroGara: "5/XEB",
  arbitro: "Baldacci Fabrizio",
  link: "https://livescore.csibologna.it/game.php?id=1",
});

// --- partiteFormatoSospetto: distingue "nessuna gara ancora" da "formato rotto" -------------
assert.equal(
  partiteFormatoSospetto(eventi, partite),
  false,
  "eventi grezzi presenti e riconosciuti: nessun sospetto",
);
assert.equal(
  partiteFormatoSospetto([], []),
  false,
  "nessun evento grezzo: probabilmente solo una stagione senza gare, non un formato rotto",
);
assert.equal(
  partiteFormatoSospetto("non è un array", []),
  true,
  "la risposta non è più un array: il formato è cambiato",
);
const eventiSenzaCampiRiconosciuti = [
  { id: 1, quando: "2025-11-12", squadraCasa: "C.R.A.P. Volley", squadraOspite: "AMCM" },
];
assert.equal(
  partiteFormatoSospetto(
    eventiSenzaCampiRiconosciuti,
    partiteDaEventi(eventiSenzaCampiRiconosciuti),
  ),
  true,
  "eventi presenti ma con campi rinominati: nessuno riconosciuto, sospetto fondato",
);

// --- parseFormazioni: titolari/panchina/staff di entrambe le squadre, noi riconosciuti
// tramite isNostraSquadra() e non un ordine fisso ------------------------------------------
const persona = (numero: string, id: number, nome: string, ruolo: string) => `
    <li class="list-group-item">
      <div class="d-flex align-items-center">
        ${numero ? `<div class="flex-shrink-0 me-2"><span class="badge bg-primary rounded-pill fs-6" aria-label="Numero di maglia">${numero}</span></div>` : ""}
        <div class="flex-grow-1 ms-2">
          <strong><a href="person.php?id=${id}">${nome}</a></strong>
          <div class="small">${ruolo}</div>
        </div>
      </div>
    </li>`;
const divisore = (testo: string) =>
  `<li class="list-group-item bg-light text-center"><strong>${testo}</strong></li>`;
const oscurato = "<i>VnE2Vlgwd</i><i>&nbsp;T1pwVkYyQ</i>";
const htmlFormazioni = `
<header><nav><ul class="list-group"><li class="list-group-item">Menu fuori dalla sezione</li></ul></nav></header>
<section id="match-players" class="live-game-panel">
<!-- SQUADRA CASA -->
<div class="col-12 col-md-6 mt-4">
  <strong><a href="team.php?team_id=3878">C.R.A.P. Volley</a></strong>
  <ul class="list-group mt-2">
    ${persona("73", 1, "Bologna&nbsp;Mattias", "Centrale")}
    ${persona("11", 2, "Chilese&nbsp;Silvia", "Libero")}
    ${persona("21", 9, oscurato, "Palleggiatore")}
    ${divisore("A DISPOSIZIONE")}
    ${persona("14", 3, "Di Castelnuovo&nbsp;Carlo", "")}
    ${divisore("STAFF")}
    ${persona("", 4, "Ricci&nbsp;Iacopo", "Allenatore")}
  </ul>
</div>
<!-- SQUADRA OSPITE -->
<div class="col-12 col-md-6 mt-4">
  <strong><a href="team.php?team_id=3904">AMCM</a></strong>
  <ul class="list-group mt-2">
    ${persona("7", 5, "Rossi&nbsp;Anna", "")}
  </ul>
</div>
</section>
<section id="match-map"><ul class="list-group"><li class="list-group-item">Mappa fuori dalla sezione</li></ul></section>`;
const formazioni = parseFormazioni(htmlFormazioni)!;
assert.equal(formazioni.noi.squadra, "C.R.A.P. Volley");
assert.equal(
  formazioni.avversario.squadra,
  "AMCM",
  "riconosciuta come avversario anche da seconda posizione",
);
assert.deepEqual(formazioni.noi.titolari, [
  { numero: "73", nome: "Bologna Mattias", ruolo: "Centrale" },
  { numero: "11", nome: "Chilese Silvia", ruolo: "Libero" },
  { numero: "21", nome: "", ruolo: "Palleggiatore" },
]);
assert.equal(
  formazioni.noi.titolari[2]!.nome,
  "",
  "nome oscurato dal portale: vuoto, non illeggibile",
);
assert.deepEqual(formazioni.noi.panchina, [
  { numero: "14", nome: "Di Castelnuovo Carlo", ruolo: "" },
]);
assert.deepEqual(formazioni.noi.staff, [{ nome: "Ricci Iacopo", ruolo: "Allenatore" }]);
assert.equal(formazioni.avversario.titolari.length, 1);
assert.equal(
  formazioni.avversario.panchina.length,
  0,
  "niente dalle sezioni fuori da match-players",
);
assert.deepEqual(parseFormazioni("<p>pagina cambiata</p>"), null, "portale cambiato: nessun crash");
assert.equal(
  parseFormazioni(htmlFormazioni.replace(/<li class="list-group-item">\s*<div[\s\S]*?<\/li>/g, "")),
  null,
  "gara non ancora schierata: nomi delle squadre ma nessun giocatore",
);

// --- nomiDaRosa: il nome oscurato si ricava dalla nostra rosa col numero di maglia -----------
const rosaProva = [
  { numero: 21, nome: "Mattia", cognome: "Catalano" },
  { numero: 73, nome: "Mattias", cognome: "Bologna" },
];
const completata = nomiDaRosa(formazioni.noi, rosaProva);
assert.equal(completata.titolari[2]!.nome, "Catalano Mattia", "numero 21 → giocatore in rosa");
assert.equal(completata.titolari[0]!.nome, "Bologna Mattias", "i nomi del portale non si toccano");
assert.equal(formazioni.noi.titolari[2]!.nome, "", "l'originale non viene modificato");
assert.equal(
  nomiDaRosa(formazioni.noi, [...rosaProva, { numero: 21, nome: "Altro", cognome: "Doppio" }])
    .titolari[2]!.nome,
  "",
  "due giocatori con lo stesso numero: non si indovina",
);
assert.equal(nomiDaRosa(formazioni.noi, []).titolari[2]!.nome, "", "numero assente in rosa");
assert.equal(NOME_OSCURATO, "Nome non disponibile");
assert.deepEqual(
  parseFormazioni(htmlFormazioni.replace("C.R.A.P. Volley", "Un'altra squadra")),
  null,
  "nessuna delle due è la nostra squadra: formato non riconosciuto",
);

// --- parsePrecedenti: storico scontri diretti e probabilità di vittoria da match-stats.php --
const htmlPrecedenti = `
<div>Squadra casa fuori sezione <a href="team.php?team_id=1">Altra</a></div>
<section id="match-stats">
<div class="col-12 col-md-6 my-3">Squadra casa
  <strong><a href="team.php?team_id=3878">C.R.A.P. Volley</a></strong>
</div>
<div class="col-12 col-md-6 my-3">Squadra ospite
  <strong><a href="team.php?team_id=3904">AMCM</a></strong>
</div>
<div><span class="text-muted">Precedenti:</span> <b><a href="#" data-bs-toggle="modal">5</a></b></div>
<div class="d-flex justify-content-between pt-2 px-5">
  <div><b>3</b></div>
  <div class="">vittorie</div>
  <div><b>2</b></div>
</div>
<div class="d-flex justify-content-between small text-muted px-5">
  <div><b>1</b></div>
  <div>in casa</div>
  <div><b>1</b></div>
</div>
<div class="d-flex justify-content-between small text-muted px-5">
  <div><b>2</b></div>
  <div>fuori</div>
  <div><b>1</b></div>
</div>
<div class="progress-bar bg-success" style="width: 56.97%;">56.97%</div>
<div class="progress-bar bg-danger" style="width: 43.03%;">43.03%</div>
</section>
<section id="match-overview"><div class="progress-bar" style="width: 10%;">fuori sezione</div></section>`;
assert.deepEqual(parsePrecedenti(htmlPrecedenti), {
  totale: 5,
  vinteNoi: 3,
  vinteAvversario: 2,
  casaNoi: 1,
  casaAvversario: 1,
  fuoriNoi: 2,
  fuoriAvversario: 1,
  probabilitaNoi: 56.97,
  probabilitaAvversario: 43.03,
});
// Se siamo la squadra ospite invece che casa, i numeri vanno scambiati di conseguenza.
const precedentiOspiti = parsePrecedenti(
  htmlPrecedenti
    .replace("C.R.A.P. Volley", "__TMP__")
    .replace("AMCM", "C.R.A.P. Volley")
    .replace("__TMP__", "AMCM"),
)!;
assert.deepEqual(
  [precedentiOspiti.vinteNoi, precedentiOspiti.vinteAvversario, precedentiOspiti.probabilitaNoi],
  [2, 3, 43.03],
  "noi/avversario scambiati quando siamo la squadra ospite",
);
assert.equal(parsePrecedenti("<p>pagina cambiata</p>"), null, "portale cambiato: nessun crash");

// --- URL del portale ----------------------------------------------------------------------
assert.equal(urlPartita("45769"), "https://livescore.csibologna.it/game.php?id=45769");
assert.equal(
  urlClassifica(933),
  "https://livescore.csibologna.it/assets/json/getProjectSheetSection.php?project_id=933&section=ranking",
);

if (process.env["CSI_LIVE"]) {
  const [html, htmlCoppa, ...jsonFinestre] = await Promise.all([
    fetch(urlClassifica()).then((r) => r.text()),
    CSI_COPPA_PROJECT_ID === null
      ? Promise.resolve("")
      : fetch(urlClassifica(CSI_COPPA_PROJECT_ID)).then((r) => r.text()),
    ...finestreCalendario().map((f) =>
      fetch(urlPartite(f.start, f.end)).then((r) => {
        assert.equal(r.status, 200, `calendario ${f.start}: HTTP ${r.status}`);
        return r.json();
      }),
    ),
  ]);
  const live = parseClassifica(html);
  const nostra = live.find((r) => isNostraSquadra(r.squadra));
  assert.ok(nostra, "la nostra squadra è in classifica");
  assert.ok(live.length >= 7); // a inizio stagione le giocate sono ancora 0
  const liveCoppa = parseClassifica(htmlCoppa);
  if (CSI_COPPA_PROJECT_ID !== null) {
    assert.ok(
      liveCoppa.some((r) => isNostraSquadra(r.squadra)),
      "la nostra squadra è nel girone di Coppa",
    );
  }
  const eventiLive = unisciEventi(jsonFinestre);
  assert.ok(eventiLive, "tutte le finestre del calendario sono array");
  const livePartite = partiteDaEventi(eventiLive);
  const liveGiocate = partiteGiocate(livePartite);
  assert.ok(livePartite.length > 0, "calendario presente"); // liveGiocate può essere vuoto a inizio stagione
  assert.equal(partiteFormatoSospetto(eventiLive, livePartite), false);
  assert.ok(
    liveGiocate.every((p) => p.link.startsWith("https://")),
    "ogni partita ha un referto",
  );

  // A inizio stagione nessuna gara è ancora giocata: niente referto da leggere.
  if (liveGiocate.length === 0) {
    console.log(`live: ${live.length} squadre, ${livePartite.length} partite, nessuna giocata`);
  } else {
    const primaGiocata = liveGiocate[0]!;
    const pagina = await fetch(urlPartita(primaGiocata.id)).then((r) => r.text());
    const liveFormazioni = parseFormazioni(pagina);
    assert.ok(liveFormazioni, "formazioni riconosciute per una gara già giocata");
    assert.ok(isNostraSquadra(liveFormazioni!.noi.squadra));
    assert.ok(liveFormazioni!.noi.titolari.length > 0, "almeno un titolare");
    const livePrecedenti = parsePrecedenti(pagina);
    assert.ok(livePrecedenti, "precedenti riconosciuti");
    console.log(
      `live: ${live.length} squadre, ${livePartite.length} partite (${liveGiocate.length} giocate), ` +
        `noi ${nostra.pos}°, formazione ${liveFormazioni!.noi.titolari.length} titolari`,
    );
  }
}

// --- stagioneDi / stagioneDaPartite: l'anno cambia ad agosto ------------------
assert.equal(stagioneDi("2025-11-12"), "2025/26");
assert.equal(stagioneDi("2026-05-20"), "2025/26");
assert.equal(stagioneDi("2026-07-31"), "2025/26");
assert.equal(stagioneDi("2026-08-01"), "2026/27");
assert.equal(stagioneDi("2099-10-01"), "2099/00");
assert.equal(stagioneDi("2026-11-04"), "2026/27", "prima gara del campionato 2026/27");
assert.equal(stagioneDi("2027-03-11"), "2026/27", "ultima gara del campionato 2026/27");
assert.equal(stagioneDaPartite([]), null);
assert.equal(
  stagioneDaPartite([{ data: "2026-03-04" }, { data: "2025-11-12" }, { data: "" }]),
  "2025/26",
);

assert.deepEqual(
  raggruppaPerStagione([
    { id: "a", data: "2026-04-10" },
    { id: "b", data: "2025-10-01" },
    { id: "c", data: "2025-05-02" },
  ]),
  [
    {
      stagione: "2025/26",
      match: [
        { id: "a", data: "2026-04-10" },
        { id: "b", data: "2025-10-01" },
      ],
    },
    { stagione: "2024/25", match: [{ id: "c", data: "2025-05-02" }] },
  ],
);

console.log("csi-core: ok");
