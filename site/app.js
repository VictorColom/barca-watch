const club = 'FC Barcelona';
const competitions = {
  liga: { name: 'La Liga', short: 'Liga', source: 'https://www.laliga.com/laliga-easports/clasificacion', icon: 'league' },
  copa: { name: 'Copa del Rey', short: 'Copa', source: 'https://rfef.es/es/noticias/competiciones-masculinas/copa-del-rey', icon: 'cup' },
  champions: { name: 'Champions League', short: 'Champions', source: 'https://it.uefa.com/uefachampionsleague/standings/', icon: 'star' },
};
const championsBreaks = { 9: 'playoff', 25: 'out' };
const ligaZoneNames = { champions: 'Champions League', europa: 'Europa League', conference: 'Conference League', relegation: 'Retrocessione' };
const icons = {
  league: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14M3 9h3v6H3m18-6h-3v6h3"/><circle cx="12" cy="12" r="2"/>',
  cup: '<path d="M7 3h10v7a5 5 0 0 1-10 0V3Zm0 2H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4M12 15v5m-4 1h8"/>',
  star: '<path d="m12 2 3.1 6.4 7 .9-5.1 5 1.3 7-6.3-3.4-6.3 3.4 1.3-7-5.1-5 7-.9L12 2Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4m-4 6v5m-2.5-2.5h5"/>',
  news: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
};
const facts = [
  { title: '1899 · La fondazione', body: 'Il 29 novembre Joan Gamper e altri undici appassionati si riunirono al Gimnasio Solé per fondare il club.', url: 'https://www.fcbarcelona.com/en/news/643865/1899-1909-foundation-and-survival' },
  { title: '1992 · La prima Coppa dei Campioni', body: 'Il Barça vinse la sua prima Coppa dei Campioni a Wembley, battendo la Sampdoria.', url: 'https://www.fcbarcelona.com/en/champions-league' },
  { title: '2009 · Sei trofei in un anno', body: 'La squadra di Pep Guardiola chiuse il 2009 con sei trofei, dalla Liga al Mondiale per club.', url: 'https://www.fcbarcelona.com/en/champions-league' },
];
const $ = (id) => document.getElementById(id);
const safe = (value) => String(value ?? '').replace(/[&<>"']/g, (letter) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[letter]);
const icon = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${icons[name]}</svg>`;
const format = (options) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', ...options });
const longDate = format({ weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = format({ day: 'numeric', month: 'short', year: 'numeric' });
const hour = format({ hour: '2-digit', minute: '2-digit' });
const updated = format({ day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const month = format({ month: 'short' });
const number = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
const todayFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', dateStyle: 'short' });
const dateOf = (date) => new Date(`${date}T12:00:00Z`);
const isUpcoming = (match) => match.kickoff ? Date.parse(match.kickoff) > Date.now() : match.date >= todayFormatter.format(new Date());
const teamName = (match) => `${match.home} – ${match.away}`;
const roundName = (round) => {
  const stages = { 'Round of 32': 'Sedicesimi', 'Round of 16': 'Ottavi', 'Quarter-finals': 'Quarti di finale', 'Semi-finals': 'Semifinale', 'Final': 'Finale' };
  return (stages[round] ?? round).replace(/^Matchday (\d+)/, 'Giornata $1');
};
const matchTime = (match) => match.kickoff ? hour.format(new Date(match.kickoff)) : 'Data e ora da confermare';
const resultName = (match) => `${match.home} ${match.score.join('–')} ${match.away}`;
const minutesPlayed = (match, player) => match.playerTracking?.[player.shirt]?.minutes ?? player.minutes;
const empty = (message) => `<p class="empty">${safe(message)}</p>`;
const statLabels = { possessionPct: ['Possesso', '%'], shots: ['Tiri', ''], shotsOnTarget: ['Tiri in porta', ''], accuratePasses: ['Passaggi riusciti', ''], corners: ['Calci d’angolo', ''], offsides: ['Fuorigioco', ''], fouls: ['Falli', ''], yellowCards: ['Gialli', ''], redCards: ['Rossi', ''] };
const clubAliases = { 'sporting lisbon': 'sporting cp', 'sporting portugal': 'sporting cp', 'como 1907': 'como', 'feyenoord rotterdam': 'feyenoord', 'inter milan': 'internazionale', 'fc internazionale': 'internazionale', 'psg': 'paris saint germain' };
const teamKey = (team) => {
  const normalized = team.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return clubAliases[normalized] ?? normalized;
};

let data;
let selectedCompetition = '';
let fixtureFilter = 'all';
let statsFilter = 'all';
let statsOrder = 'goals';
let shown = 6;
let calendarObjectUrl;
const getItems = (key) => data?.[key]?.items ?? [];
const upcoming = () => getItems('schedule').filter(isUpcoming);
const filterBy = (items, filter) => filter === 'all' ? items : items.filter((item) => item.competition === filter);

function team(name, badge) {
  const logo = badge && /^[\w-]+$/.test(badge)
    ? `<img class="team-logo" src="https://resources.fcbarcelona.pulselive.com/badges/club/40/${badge}.png" alt="" width="28" height="28">` : '';
  return `<span class="team">${logo}<span>${safe(name)}</span></span>`;
}

function calendarButton(match, className = 'button-outline') {
  return `<button class="button ${className}" type="button" data-calendar="${safe(match.id)}" aria-label="${safe(`Aggiungi ${teamName(match)} al calendario`)}">${icon('calendar')} Aggiungi</button>`;
}

function renderNext() {
  const next = upcoming()[0];
  if (!next) {
    $('next-card').innerHTML = '<p class="eyebrow">Prossima partita</p><p>In attesa del calendario ufficiale.</p>';
    return;
  }
  const { name } = competitions[next.competition];
  $('next-card').innerHTML = `<p class="eyebrow">Prossima partita</p><span class="tag ${next.competition}">${name}</span>
    <div class="hero-match">${team(next.home, next.badges[0])}${team(next.away, next.badges[1])}</div>
    <p class="hero-meta hero-date">${longDate.format(dateOf(next.date))} · ${matchTime(next)}</p>
    <p class="hero-meta">${safe(next.venue)}</p>
    ${next.kickoff ? calendarButton(next, 'button-primary') : `<a class="button button-outline" href="${safe(next.url)}">Scheda partita</a>`}`;
}

function renderCompetitions() {
  $('competition-grid').innerHTML = Object.entries(competitions).map(([key, item]) => {
    const rank = getItems(key).find((row) => row.barca);
    const next = filterBy(upcoming(), key)[0];
    const last = filterBy(getItems('results'), key)[0];
    const copaStage = data?.season === 2026 && !last ? 'Ingresso ai sedicesimi' : 'Torneo a eliminazione';
    const summary = rank ? `${rank.position}º posto · ${rank.points} pt · ${rank.played} partite`
      : key === 'copa' ? safe(roundName(next?.round || last?.round || copaStage)) : 'Classifica in attesa di dati';
    return `<button type="button" class="competition ${key}" data-competition="${key}" aria-expanded="false" aria-controls="competition-panel">
      <span class="comp-icon">${icon(item.icon)}</span><span class="comp-name">${item.name}</span>
      <span class="comp-status">${summary}</span><span class="comp-cta">${key === 'copa' ? 'Turni e partite' : 'Classifica e partite'}</span></button>`;
  }).join('');
}

function renderCompetitionPanel() {
  const panel = $('competition-panel');
  for (const card of $('competition-grid').children) card.setAttribute('aria-expanded', String(card.dataset.competition === selectedCompetition));
  panel.hidden = !selectedCompetition;
  if (!selectedCompetition) return;
  const key = selectedCompetition;
  const item = competitions[key];
  const upcomingMatches = filterBy(upcoming(), key).slice(0, 5);
  const results = filterBy(getItems('results'), key).slice(0, 6);
  const rows = getItems(key);
  const opponents = key === 'champions' ? new Set(filterBy(upcoming(), key).map((match) => teamKey(match.home === club ? match.away : match.home))) : new Set();
  const zones = key === 'liga' ? ligaZones(rows) : [];
  const separators = key === 'champions' ? championsBreaks : Object.fromEntries(zones.map(({ style, start, end }) =>
    [style === 'relegation' ? start : end + 1, style]));
  const qualificationHelp = key === 'champions'
    ? 'A fine fase campionato, le prime otto accedono direttamente agli ottavi, dalla nona alla ventiquattresima si giocano gli spareggi e dalla venticinquesima sono eliminate.'
    : zones.map(({ style, start, end }) => `${ligaZoneNames[style]}, ${start === end ? `posizione ${start}` : `dalla posizione ${start} alla ${end}`}.`).join(' ');
  const table = rows.length ? `<details><summary>Classifica completa${key === 'champions' ? ' · fase campionato' : ''}</summary>
    <p id="qualification-help" class="sr-only">${qualificationHelp}${key === 'liga' ? ' Le fasce europee seguono la tabella ufficiale LALIGA e possono variare con la Copa del Rey e i posti aggiuntivi UEFA.' : ''}</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Classifica ${item.name}" aria-describedby="qualification-help"><table><thead><tr>
    <th scope="col">Pos.</th><th scope="col">Squadra</th><th scope="col">Pt</th><th scope="col">PG</th><th scope="col">V</th><th scope="col">N</th><th scope="col">P</th><th scope="col">DR</th></tr></thead><tbody>
    ${rows.map((row) => {
      const opponent = opponents.has(teamKey(row.team));
      const separator = separators[row.position];
      const classes = [row.barca ? 'barca' : '', opponent ? 'next-opponent' : '', separator ? `qualification-break ${separator}` : ''].filter(Boolean).join(' ');
      return `<tr class="${classes}"><td>${row.position}</td><th scope="row">${safe(row.team)}${opponent ? '<span class="opponent-label">Prossima avversaria</span>' : ''}</th><td>${row.points}</td><td>${row.played}</td><td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td><td>${row.gd}</td></tr>`;
    }).join('')}</tbody></table></div></details>` : '';
  const list = (matches, label, summary, fallback) => `<h3>${label}</h3>${matches.length ? `<ul class="panel-list">${matches.map((match) => `<li><a class="fixture-name" href="${safe(match.url)}">${safe(summary(match))}</a><span class="fixture-meta">${shortDate.format(dateOf(match.date))} · ${safe(roundName(match.round))}${match.score ? '' : ` · ${matchTime(match)}`}</span></li>`).join('')}</ul>` : `<p class="supporting">${fallback}</p>`}`;
  panel.innerHTML = `<h3>${item.name}</h3>${table}${list(upcomingMatches, 'Prossimi incontri', teamName, 'Nessun incontro pubblicato nel calendario del club.')}
    ${list(results, 'Ultimi risultati', resultName, 'Nessun risultato disponibile per questa stagione.')}
    <p class="list-footer"><a class="text-link" href="${item.source}">${key === 'copa' ? 'Copa del Rey sul sito RFEF' : 'Classifica ufficiale'}</a></p>`;
}

function ligaZones(rows) {
  const groups = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && last.style === row.zone) last.end = row.position;
    else groups.push({ style: row.zone, start: row.position, end: row.position });
  }
  return groups.filter(({ style }) => style);
}

function setupFilters(id, update) {
  $(id).innerHTML = [['all', 'Tutte'], ...Object.entries(competitions).map(([key, item]) => [key, item.short])]
    .map(([key, name]) => `<button class="filter" type="button" data-filter="${key}" aria-pressed="${key === 'all'}">${name}</button>`).join('');
  $(id).addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    for (const filter of $(id).children) filter.setAttribute('aria-pressed', String(filter === button));
    update(button.dataset.filter);
  });
}

function renderFixtures() {
  const matches = filterBy(upcoming(), fixtureFilter);
  $('fixtures').innerHTML = matches.slice(0, shown).map((match) => `<article class="fixture-row">
    <time class="fixture-date" datetime="${safe(match.date)}"><strong>${match.date.slice(-2)}</strong><small>${month.format(dateOf(match.date))}</small></time>
    <div><a class="fixture-name" href="${safe(match.url)}">${safe(teamName(match))}</a><p class="fixture-meta">${safe([roundName(match.round), matchTime(match), match.venue].filter(Boolean).join(' · '))}</p></div>
    <span class="fixture-category"><span class="tag ${match.competition}">${competitions[match.competition].name}</span></span>
    ${match.kickoff ? calendarButton(match) : ''}</article>`).join('') || empty('Nessuna prossima partita pubblicata per questa selezione.');
  $('list-footer').hidden = shown >= matches.length;
}

function renderNews() {
  $('news-list').innerHTML = getItems('news').filter((item) => item.publisher).slice(0, 6).map((item) => `<article class="news-card">
    <span class="news-icon">${icon('news')}</span><div><time datetime="${safe(item.publishedAt)}">${shortDate.format(dateOf(item.date))} · ${safe(item.publisher)}</time>
    <a href="${safe(item.url)}" lang="it">${safe(item.title)}</a></div></article>`).join('') || empty('Nessuna notizia recente dalle fonti italiane selezionate.');
}

function renderFacts() {
  $('facts').innerHTML = facts.map((fact) => `<article class="fact"><h3>${fact.title}</h3><p>${fact.body}</p><a class="text-link" href="${fact.url}">Approfondisci sul sito del club</a></article>`).join('');
}

function renderStats() {
  const stats = filterBy(getItems('stats'), statsFilter);
  const totals = new Map();
  const playerTotal = (name) => {
    if (!totals.has(name)) totals.set(name, { name, goals: 0, assists: 0, minutes: null });
    return totals.get(name);
  };
  for (const match of stats) {
    for (const goal of match.goals ?? []) {
      if (!goal.ownGoal) playerTotal(goal.player).goals += 1;
    }
    for (const player of match.players ?? []) {
      const minutes = minutesPlayed(match, player);
      if (player.assists || minutes != null) {
        const total = playerTotal(player.player);
        total.assists += player.assists;
        if (minutes != null) total.minutes = (total.minutes ?? 0) + minutes;
      }
    }
  }
  const distanceRows = stats.filter((match) => match.metrics?.distanceKm != null);
  const goalCoverage = stats.filter((match) => Array.isArray(match.goals)).length;
  const assistCoverage = stats.filter((match) => match.players?.length).length;
  const minuteCoverage = stats.filter((match) => match.players?.length && match.players.every((player) => minutesPlayed(match, player) != null)).length;
  const leaderboard = `<article class="panel stat-card"><h3>Gol, assist e minuti</h3>
    ${totals.size ? `<p class="supporting">Copertura su ${stats.length} partite · Gol ${goalCoverage}, assist ${assistCoverage}, minuti ${minuteCoverage}</p>
    <div class="filters" id="leaderboard-sort" aria-label="Ordina i giocatori"><button class="filter" type="button" data-order="goals">Per gol</button><button class="filter" type="button" data-order="assists">Per assist</button><button class="filter" type="button" data-order="minutes">Per minuti</button></div>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Classifica giocatori del Barça"><table class="player-table"><thead><tr><th scope="col">Giocatore</th><th scope="col" id="goals-heading">Gol</th><th scope="col" id="assists-heading">Assist</th><th scope="col" id="minutes-heading">Minuti</th></tr></thead><tbody id="leaderboard"></tbody></table></div>` : '<p class="supporting">Nessuna statistica dei giocatori disponibile per questa selezione.</p>'}</article>`;
  $('stats').innerHTML = `<article class="panel stat-card"><h3>Partita per partita</h3>
    ${stats.length ? `<label class="supporting" for="match-stats-select">Scegli una partita conclusa</label><select id="match-stats-select">${stats.map((match, index) => `<option value="${index}">${shortDate.format(dateOf(match.date))} · ${safe(resultName(match))}</option>`).join('')}</select><div id="stat-detail" aria-live="polite"></div>` : '<p class="supporting">Nessuna partita conclusa con statistiche disponibili per questa selezione.</p>'}
    ${distanceRows.length ? `<details class="distance-list" open><summary>Chilometri del Barça per partita (${distanceRows.length})</summary><table class="player-table" aria-label="Chilometri del Barcellona per partita"><thead><tr><th scope="col">Partita di Champions</th><th scope="col">Km</th></tr></thead><tbody>${distanceRows.map((match) => `<tr><th scope="row"><a class="text-link" href="${safe(match.trackingUrl)}">${safe(teamName(match))}</a></th><td>${number.format(match.metrics.distanceKm)}</td></tr>`).join('')}</tbody></table></details>` : ''}</article>${leaderboard}`;
  if (totals.size) {
    const controls = $('leaderboard-sort');
    const updateLeaderboard = () => {
      const secondary = statsOrder === 'goals' ? 'assists' : 'goals';
      const rows = [...totals.values()].sort((a, b) => (b[statsOrder] ?? -1) - (a[statsOrder] ?? -1) || b[secondary] - a[secondary] || a.name.localeCompare(b.name, 'it'));
      $('leaderboard').innerHTML = rows.map(({ name, goals, assists, minutes }) => `<tr><th scope="row">${safe(name)}</th><td>${goals}</td><td>${assists}</td><td>${minutes == null ? '—' : number.format(minutes)}</td></tr>`).join('');
      for (const control of controls.children) {
        const active = control.dataset.order === statsOrder;
        control.setAttribute('aria-pressed', String(active));
        const heading = $(`${control.dataset.order}-heading`);
        if (active) heading.setAttribute('aria-sort', 'descending');
        else heading.removeAttribute('aria-sort');
      }
    };
    controls.addEventListener('click', (event) => {
      const order = event.target.closest('[data-order]');
      if (!order) return;
      statsOrder = order.dataset.order;
      updateLeaderboard();
    });
    updateLeaderboard();
  }
  if (stats.length) {
    const picker = $('match-stats-select');
    picker.addEventListener('change', () => renderMatchStats(stats[Number(picker.value)]));
    renderMatchStats(stats[0]);
  }
}

function renderMatchStats(match) {
  const numbers = Object.entries(statLabels).map(([key, [label, unit]]) => {
    const value = match.metrics?.[key];
    return value == null ? '' : `<div><dt>${label}</dt><dd>${number.format(value) + unit}</dd></div>`;
  }).join('');
  const distance = match.metrics?.distanceKm;
  const goals = match.goals?.map((goal) => `${goal.player}${goal.minute ? ` ${goal.minute}` : ''}${goal.ownGoal ? ' (autogol avversario)' : ''}`);
  const players = match.players ?? [];
  const playerSource = match.playerTracking ? 'Minuti ufficiali e chilometri UEFA dove disponibili.' : 'Minuti stimati da formazioni, sostituzioni ed espulsioni ESPN.';
  const playerStats = players.length ? `<details><summary>Minuti, chilometri e statistiche per giocatore</summary><p class="supporting">${playerSource} Minuti al netto del recupero.</p><div class="table-scroll" tabindex="0" role="region" aria-label="Statistiche giocatori del Barça per partita"><table class="player-table"><thead><tr><th scope="col">Giocatore</th><th scope="col">Minuti</th><th scope="col">Km</th><th scope="col">Gol</th><th scope="col">Assist</th><th scope="col">Tiri</th></tr></thead><tbody>${players.map((player) => {
    const km = match.playerTracking?.[player.shirt]?.distanceKm;
    return `<tr><th scope="row">${safe(player.player)}</th><td>${minutesPlayed(match, player) ?? '—'}</td><td>${km == null ? '—' : number.format(km)}</td><td>${player.goals}</td><td>${player.assists}</td><td>${player.shots}</td></tr>`;
  }).join('')}</tbody></table></div></details>` : '';
  $('stat-detail').innerHTML = `<p class="stats-score">${safe(resultName(match))}</p>
    <dl class="match-highlights"><div><dt>Chilometri del Barça</dt><dd${distance == null ? ' class="stat-unavailable"' : ''}>${distance == null ? 'Dato non disponibile' : `${number.format(distance)} km`}</dd></div><div><dt>Durata della partita</dt><dd${match.matchMinutes == null ? ' class="stat-unavailable"' : ''}>${match.matchMinutes == null ? 'Dato non disponibile' : `${match.matchMinutes} min`}</dd></div></dl>
    <p class="supporting">Marcatori Barça · ${goals?.length ? safe(goals.join(', ')) : Array.isArray(goals) ? 'Nessun gol' : 'Dati non disponibili'}</p>
    ${playerStats}<dl class="numbers">${numbers}</dl>
    <p class="list-footer">${match.url ? `<a class="text-link" href="${safe(match.url)}">Tabellino ESPN</a>` : ''}${match.trackingUrl ? ` · <a class="text-link" href="${safe(match.trackingUrl)}">Dati UEFA</a>` : ''}</p>`;
}

const icsDate = (date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
const icsText = (text) => text.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[;,]/g, '\\$&');

function foldIcs(line) {
  const encoder = new TextEncoder();
  const parts = [''];
  let size = 0;
  for (const char of line) {
    const width = encoder.encode(char).length;
    if (size + width > 75) { parts.push(' '); size = 1; }
    parts[parts.length - 1] += char;
    size += width;
  }
  return parts.join('\r\n');
}

function openCalendar(match) {
  const start = new Date(match.kickoff);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const title = teamName(match);
  const description = `${competitions[match.competition].name}\n${match.url}`;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${icsDate(start)}/${icsDate(end)}`, details: description, location: match.venue, ctz: 'Europe/Rome' });
  $('calendar-match').textContent = `${title} · ${longDate.format(start)} · ${hour.format(start)}`;
  $('google-event').href = `https://calendar.google.com/calendar/render?${params}`;
  const event = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Barca Watch//Calendario FC Barcelona//IT', 'BEGIN:VEVENT',
    `UID:barca-${match.id}@barca-watch`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(description)}`, `LOCATION:${icsText(match.venue)}`, `URL:${match.url}`, 'END:VEVENT', 'END:VCALENDAR', ''];
  if (calendarObjectUrl) URL.revokeObjectURL(calendarObjectUrl);
  calendarObjectUrl = URL.createObjectURL(new Blob([event.map(foldIcs).join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  $('download-event').href = calendarObjectUrl;
  $('download-event').download = `barca-${match.date}.ics`;
  $('calendar-dialog').showModal();
}

setupFilters('filters', (value) => { fixtureFilter = value; shown = 6; renderFixtures(); });
setupFilters('stats-filters', (value) => { statsFilter = value; renderStats(); });
$('more-fixtures').addEventListener('click', () => { shown += 6; renderFixtures(); });
$('competition-grid').addEventListener('click', (event) => {
  const card = event.target.closest('[data-competition]');
  if (!card) return;
  selectedCompetition = selectedCompetition === card.dataset.competition ? '' : card.dataset.competition;
  renderCompetitionPanel();
});
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-calendar]');
  if (!button) return;
  const match = getItems('schedule').find(({ id }) => id === button.dataset.calendar);
  if (match?.kickoff) openCalendar(match);
});
document.querySelector('.main-nav').addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;
  for (const item of event.currentTarget.querySelectorAll('a')) item.removeAttribute('aria-current');
  link.setAttribute('aria-current', 'location');
});
$('copy-feed').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('calendar-feed').href);
    $('calendar-status').textContent = 'Link copiato. Incollalo nel tuo calendario come abbonamento tramite URL.';
  } catch {
    $('calendar-status').textContent = `Indirizzo del calendario da copiare: ${$('calendar-feed').href}`;
  }
});

renderFacts();
try {
  const response = await fetch('./data/snapshot.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  data = await response.json();
  $('season').textContent = `Stagione ${data.season}/${String(data.season + 1).slice(-2)}`;
  $('season').hidden = false;
  const timestamps = Object.values(data).map((section) => Date.parse(section?.updatedAt)).filter(Number.isFinite);
  const stale = ['schedule', 'results', 'liga', 'champions', 'news', 'stats'].some((key) =>
    !data[key]?.updatedAt || Date.now() - Date.parse(data[key].updatedAt) > 48 * 60 * 60 * 1000);
  $('data-status').textContent = timestamps.length ? `Ultimo aggiornamento · ${updated.format(Math.max(...timestamps))}${stale ? ' · Alcune fonti attendono un aggiornamento' : ''}` : '';
} catch {
  $('data-status').textContent = 'Dati temporaneamente indisponibili. Riprova più tardi.';
}
renderNext();
renderCompetitions();
renderFixtures();
renderStats();
renderNews();
