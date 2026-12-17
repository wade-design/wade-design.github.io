import { safeLink } from './state.mjs';
import { TEAMS, teamName, formatAward, validateArchive, gameBounds, replaySnapshot, replayStages, stageName, advanceCursor, seasonSummary, roundExplanation, transactionLink, transactionsCsv, runOutcomeText, gameNumber, findArchiveGame, gameDisplayText, isStandaloneSeries } from './replay.mjs';

const $ = id => document.getElementById(id);
const put = (id, value) => { $(id).textContent = String(value); };
const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
};
const utc = value => Number.isFinite(value) ? new Date(value).toISOString().slice(11, 19) : 'Unavailable';
const duration = value => { const seconds = Math.max(0, Math.floor(value / 1000)); return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`; };
const statusLabel = value => ({ completed: 'Completed', 'completed-with-defaults': 'Completed with defaults', cancelled: 'Cancelled', incomplete: 'Incomplete record', conflicted: 'Conflicting evidence' })[value] ?? 'Status unavailable';
const firstDiscussionForView = game => game?.timeline.find(event => event.kind === 'discussion' && (!TEAMS.includes(view) || event.team === view));
let archive = null;
let selected = null;
let cursor = 0;
let playing = false;
let lastTick = performance.now();
let lastSignature = '';
let csvUrl = null;
const mobileView = matchMedia('(max-width: 720px)');
let view = mobileView.matches ? 'openclaw' : 'both';
let viewChosen = false;
let archiveLoading = false;

function link(node, url, label, missing) {
  node.textContent = url ? label : missing;
  if (url) {
    node.href = url;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
    node.removeAttribute('aria-disabled');
  } else {
    node.removeAttribute('href');
    node.removeAttribute('target');
    node.setAttribute('aria-disabled', 'true');
  }
}

function renderSeason() {
  $('season-section').hidden = archive.scope?.collection_type === 'production';
  if ($('season-section').hidden) return;
  const summary = seasonSummary(archive);
  put('season-oc', summary.wins.openclaw);
  put('season-hs', summary.wins.hermes);
  put('season-draws', summary.draws);
  put('season-state', summary.status === 'not-started' ? 'Season not started' : summary.status === 'complete' ? 'Season complete' : 'Season in progress');
  const progress = summary.counted === null ? 'Counting policy undecided' : `${summary.counted}${summary.target ? ` / ${summary.target}` : ''} games`;
  put('season-progress', summary.attempts ? progress : 'No season games yet');
  put('season-current', summary.currentContract ? `Now: Game ${summary.currentContract} · Attempt ${summary.currentAttempt ?? 'unassigned'}` : '');
  $('season-current').hidden = !summary.currentContract;
  const rehearsals = archive.games.filter(game => game.purpose !== 'season').length;
  put('season-note', `${rehearsals} practice game${rehearsals === 1 ? ' is' : 's are'} excluded from these standings.`);
  $('season-attempts-details').hidden = !summary.visibleAttempts.length;
  $('season-attempts-body').replaceChildren(...summary.visibleAttempts.map(attempt => {
    const row = make('tr');
    const cell = make('td');
    const game = archive.games.find(game => game.purpose === 'season' && String(game.contract_game_id) === String(attempt.contract_game_id));
    if (game) { const button = make('button', 'text-button', `Attempt ${attempt.number}`); button.addEventListener('click', () => { selectGame(game); $('archive-section').scrollIntoView({ behavior: 'smooth', block: 'start' }); }); cell.append(button); }
    else cell.textContent = `Attempt ${attempt.number}`;
    row.append(cell);
    for (const value of [attempt.contract_game_id === null ? 'Not created' : `#${attempt.contract_game_id}`, attempt.status, attempt.retry_of ? `Retry of ${attempt.retry_of}` : `Slot ${attempt.slot ?? attempt.number}`, attempt.counted === null ? 'Policy pending' : attempt.counted ? 'Counted' : 'Excluded', attempt.score_counted ? 'Included' : 'Excluded', attempt.evidence_status]) row.append(make('td', '', value));
    return row;
  }));
}

function filteredGames() {
  const filter = $('archive-filter').value;
  return archive.games.filter(game => filter === 'all' || filter === 'season' && game.purpose === 'season' || filter === 'debug' && game.purpose !== 'season' || filter === 'issues' && (game.default_count > 0 || !['completed', 'cancelled'].includes(game.status) || game.run_outcome?.evaluation_complete === false));
}

function renderArchiveList() {
  const games = filteredGames();
  $('archive-list').replaceChildren(...games.map(game => {
    const button = make('button', 'archive-game');
    button.type = 'button';
    button.dataset.archiveId = game.archive_id;
    button.setAttribute('aria-pressed', String(selected?.archive_id === game.archive_id));
    const top = make('span', 'archive-game-top');
    top.append(make('span', 'archive-game-title', `Game ${gameNumber(game, archive)}`), make('span', 'archive-game-arrow', '→'));
    button.append(top);
    if (game.purpose === 'season') button.append(make('span', 'archive-game-scope', `Attempt ${game.season_attempt_number ?? 'unassigned'}`));
    button.append(make('span', 'archive-game-status', `${statusLabel(game.status)} · ${game.round_count ?? '?'} round${game.round_count === 1 ? '' : 's'}`));
    if (game.default_count > 0) button.append(make('span', 'archive-game-warning', `${game.default_count} defaults`));
    button.addEventListener('click', () => selectGame(game));
    return button;
  }));
  if (!games.length) $('archive-list').append(make('p', 'empty-state', 'No archived games match this filter.'));
  put('archive-count', `${archive.games.length} game${archive.games.length === 1 ? '' : 's'}`);
}

function setPlaying(value) {
  playing = value;
  lastTick = performance.now();
  $('replay-play').replaceChildren(document.createTextNode(playing ? 'Ⅱ ' : '▶ '), make('span', '', playing ? 'Pause' : 'Play'));
  $('replay-play').setAttribute('aria-label', playing ? 'Pause replay' : 'Play replay');
}

function seek(value) {
  if (!selected) return;
  const bounds = gameBounds(selected);
  cursor = Math.min(bounds.end, Math.max(bounds.start, value));
  lastTick = performance.now();
  renderReplay({ follow: true });
}

function selectGame(game, updateUrl = true) {
  setPlaying(false);
  selected = game;
  lastSignature = '';
  const bounds = gameBounds(game);
  // Begin immediately before the first recorded event: never prefill future discussion or moves.
  cursor = bounds.start;
  put('replay-title', `Game ${gameNumber(game, archive)}`);
  put('replay-purpose', archive.scope?.collection_type === 'production' ? 'Production native game' : game.label?.startsWith('[Fixture]') ? 'Synthetic fixture' : game.purpose === 'season' ? 'Season game' : 'Practice game');
  put('replay-identity', game.purpose === 'season' ? `Season attempt ${game.season_attempt_number ?? 'unassigned'}` : '');
  $('replay-identity').hidden = game.purpose !== 'season';
  put('replay-run-outcome', runOutcomeText(game));
  $('replay-run-outcome').hidden = !game.run_outcome;
  put('replay-date', bounds.start ? new Date(bounds.start).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'Date unavailable');
  $('replay-content').hidden = false;
  $('replay-player').dataset.empty = String(!game.timeline.length);
  $('replay-empty').hidden = Boolean(game.timeline.length);
  $('replay-player').setAttribute('aria-busy', 'false');
  if (!game.timeline.length) {
    $('replay-empty').replaceChildren(make('span', '', '◎'), make('h4', '', 'Replay unavailable'), make('p', '', 'This game has no timed replay records.'));
  }
  const roundStarts = new Map();
  for (const event of game.timeline) if (event.round > 0 && !roundStarts.has(event.round)) roundStarts.set(event.round, event.time_ms);
  $('replay-rounds').replaceChildren(...[...roundStarts].map(([round, at]) => {
    const button = make('button', '', `R${round}`);
    button.title = `Jump to round ${round}`;
    button.addEventListener('click', () => { setPlaying(false); seek(at); });
    return button;
  }));
  for (const team of TEAMS) {
    const url = safeLink(game.telegram?.[team] ?? archive.telegram?.[team], 'telegram');
    link($(`replay-telegram-${team}`), url, 'Telegram ↗', '');
    $(`replay-telegram-${team}`).hidden = !url;
  }
  renderTransactions();
  renderArchiveList();
  renderReplay();
  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set('game', isStandaloneSeries(archive) ? gameNumber(game, archive) : game.archive_id);
    history.replaceState(null, '', url);
  }
}

function messageElement(event, combined = false) {
  const node = make('article', `replay-message${event.kind !== 'discussion' ? ' replay-chain-event' : ''}`);
  node.dataset.eventId = event.id;
  node.dataset.team = event.team ?? 'chain';
  const meta = make('div', 'message-meta');
  const timestamp = make('time', 'message-time', duration(event.time_ms - gameBounds(selected).start));
  timestamp.dateTime = new Date(event.time_ms).toISOString();
  timestamp.title = event.time_source === 'telegram-delivered' ? 'Original public Telegram delivery time (UTC)' : event.time_source === 'runner-recorded' ? 'Runner-recorded action time (UTC)' : event.time_source === 'accepted-log' ? 'Accepted team-log time (UTC)' : 'Confirmed chain-block time (UTC)';
  timestamp.title += `: ${timestamp.dateTime}. Displayed as elapsed replay time.`;
  if (event.kind === 'discussion') {
    meta.append(make('strong', 'message-author', event.seat_id), make('span', '', `${combined ? `${teamName(event.team)} · ` : ''}R${event.round}`), timestamp);
    node.append(meta, make('p', 'message-body', gameDisplayText(event.text, archive)));
  } else {
    const labels = { created: 'Game created', joined: `${event.seat_id ?? 'Player'} joined`, 'round-resolved': `Round ${event.round} resolved`, completed: 'Game completed', cancelled: 'Game cancelled', 'action-status': `${event.seat_id ?? 'Player'} · ${event.action ?? 'action'} ${event.status ?? ''}` };
    meta.append(make('strong', 'message-author', event.kind === 'round-resolved' ? 'ROUND RESULT' : 'CHAIN / STATUS'), timestamp);
    node.append(meta, make('p', 'message-body', event.kind === 'deliberation-stage' ?
      `${stageName(event.stage)} · ${event.status === 'deadline-truncated' ? 'incomplete — deadline cutoff' : event.status}` : labels[event.kind] ?? event.kind.replaceAll('-', ' ')));
  }
  return node;
}

function groupedMessages(events) {
  let previous = null;
  return events.flatMap(event => {
    const group = `${event.round}:${event.deliberation?.stage ?? 'unavailable'}`;
    const nodes = [];
    if (event.kind === 'discussion' && selected.discussion_passes === 3 && group !== previous) {
      nodes.push(make('h5', 'discussion-separator', `R${event.round} · ${stageName(event.deliberation?.stage)}`));
      previous = group;
    }
    nodes.push(messageElement(event));
    return nodes;
  });
}

function renderReplay({ follow = false } = {}) {
  if (!selected) return;
  const bounds = gameBounds(selected);
  const snapshot = replaySnapshot(selected, archive.roster, cursor);
  const firstDiscussion = firstDiscussionForView(selected);
  const waiting = !snapshot.messages.some(event => !TEAMS.includes(view) || event.team === view);
  $('replay-conversations').dataset.waiting = String(waiting);
  $('replay-waiting').hidden = !waiting;
  $('replay-first-discussion').hidden = !firstDiscussion || firstDiscussion.time_ms <= cursor;
  put('replay-waiting-text', firstDiscussion ? 'No discussion yet.' : 'No discussion recorded.');
  const span = bounds.end - bounds.start;
  $('replay-seek').value = span ? String(Math.round((cursor - bounds.start) / span * 1000)) : '0';
  $('replay-seek').setAttribute('aria-valuetext', `${duration(cursor - bounds.start)} of ${duration(span)}, round ${snapshot.round || 'not started'}`);
  put('replay-clock', `${duration(cursor - bounds.start)} / ${duration(span)}`);
  const last = snapshot.events.at(-1);
  const stages = replayStages(selected, snapshot);
  const phase = last?.kind === 'completed' ? 'Completed' : last?.kind === 'cancelled' ? 'Cancelled' : last?.kind === 'discussion' ? stageName(last.deliberation?.stage).replace(' · stage unavailable', '') : last?.kind === 'deliberation-stage' ? stageName(stages.current) : last?.kind === 'action-status' ? `${last.action === 'commit' ? 'Locking in moves' : last.action === 'reveal' ? 'Revealing moves' : 'Joining'}` : last?.kind === 'round-resolved' ? 'Round result' : 'Joining';
  put('replay-phase', `${snapshot.round ? `Round ${snapshot.round} · ` : ''}${phase}`);
  const alive = snapshot.seats.filter(seat => seat.joined && !seat.eliminated).length;
  put('replay-alive', phase === 'Joining' ? `${alive} / ${archive.roster.length} joined` : `${alive} playing`);
  let streak = 0;
  for (const round of snapshot.resolved) streak = round.choices.length && round.choices.every(choice => String(choice.choice).toLowerCase() === 'share') ? streak + 1 : 0;
  put('replay-streak', `All Share ${streak} / 3`);
  $('replay-streak').hidden = streak === 0;
  put('replay-outcome', snapshot.outcomeVisible ? statusLabel(selected.status) : snapshot.playbackEnded ? 'End of timed record' : playing ? 'Replaying' : 'Replay paused');
  $('replay-outcome').hidden = !snapshot.outcomeVisible && !snapshot.playbackEnded;
  const signature = `${selected.archive_id}:${snapshot.events.length}:${snapshot.resolved.length}:${snapshot.round}`;
  if (signature !== lastSignature || follow) {
    lastSignature = signature;
    $('replay-stages').hidden = selected.discussion_passes !== 3;
    if (selected.discussion_passes === 3) {
      $('replay-stages').replaceChildren(make('span', 'stage-round', `Round ${snapshot.round || '—'}`), ...stages.jumps.map(({ stage, time_ms }, index) => {
        const button = make('button', 'stage-button', `${index ? '→ ' : ''}${stageName(stage)}`);
        button.type = 'button';
        button.dataset.stage = stage;
        button.dataset.status = stages.status[stage] ?? 'unreached';
        button.setAttribute('aria-current', stages.current === stage ? 'step' : 'false');
        button.disabled = time_ms === null;
        button.title = `${stageName(stage)}${stages.status[stage] ? ` · ${stages.status[stage]}` : ''}`;
        button.addEventListener('click', () => {
          const focused = document.activeElement === button;
          setPlaying(false); seek(time_ms);
          if (focused) $('replay-stages').querySelector(`[data-stage="${stage}"]`)?.focus({ preventScroll: true });
        });
        return button;
      }));
    }
    put('replay-discussion-mode', selected.discussion_passes === 3 ? stages.incomplete.length ? `${stages.incomplete.map(stageName).join(', ')} incomplete` :
      (snapshot.outcomeVisible || snapshot.playbackEnded) && selected.discussion_mechanics?.complete !== true ? 'Discussion incomplete' : '' :
      selected.discussion_passes === 1 ? 'Single-pass discussion' : 'Discussion · stage unavailable');
    $('replay-discussion-mode').hidden = !$('replay-discussion-mode').textContent;
    $('discussion-evidence').hidden = selected.discussion_passes !== 3;
    const inputs = [...snapshot.messages.filter(row => row.input_coverage).map(row => ({ ...row, stage: row.deliberation.stage })),
      ...(selected.decision_inputs ?? []).filter(row => row.time_ms <= cursor).map(row => ({ ...row, stage: 'choose' }))];
    $('discussion-coverage').replaceChildren(...inputs.map(row => {
      const detail = make('details', 'input-record');
      detail.append(make('summary', '', `R${row.round} · ${row.seat_id} · ${stageName(row.stage)} · ${row.input_coverage.messages.length} messages supplied`),
        make('p', '', `Earlier messages omitted: ${row.deliberation.omitted_earlier_messages}. Input digest: ${row.input_coverage.digest}`));
      for (const message of row.input_coverage.messages) detail.append(make('p', '', `#${message.sequence} · ${message.request_id} · ${message.message_digest}`));
      return detail;
    }));
    for (const team of TEAMS) {
      const seats = snapshot.seats.filter(seat => seat.team === team);
      $(`replay-seats-${team}`).replaceChildren(...seats.map(seat => {
        const node = make('div', 'replay-seat');
        node.dataset.status = seat.status;
        node.append(make('strong', '', seat.seat_id), make('span', '', seat.eliminated ? 'Eliminated' : seat.choice ? `${seat.choice}${seat.defaulted ? ' · default' : ''}` : seat.status));
        node.title = `${seat.seat_id}: ${seat.status}${seat.choice ? ` · ${seat.choice}` : ''}`;
        return node;
      }));
      const messages = snapshot.messages.filter(event => event.team === team);
      put(`replay-count-${team}`, `${messages.length} messages`);
      const timeline = snapshot.events.filter(event => event.kind === 'discussion' ? event.team === team : ['round-resolved', 'completed', 'cancelled'].includes(event.kind));
      const box = $(`replay-messages-${team}`);
      const hasArchivedMessages = selected.timeline.some(event => event.kind === 'discussion' && event.team === team);
      box.replaceChildren(...(timeline.length ? groupedMessages(timeline) : [make('p', 'empty-state', hasArchivedMessages ? '—' : 'No discussion recorded.') ]));
      if (playing || follow) box.scrollTop = box.scrollHeight;
    }
    const combined = $('replay-combined');
    combined.replaceChildren(...(snapshot.events.length ? snapshot.events.filter(event => event.kind !== 'deliberation-stage' || event.status !== 'completed').map(event => messageElement(event, true)) : [make('p', 'empty-state', 'No recorded events yet.') ]));
    if (playing || follow) combined.scrollTop = combined.scrollHeight;
    put('round-outcome-title', snapshot.latest ? `Round ${snapshot.latest.round} result` : 'Result');
    put('round-explanation', roundExplanation(snapshot.latest));
    put('round-outcome-count', snapshot.latest ? `${snapshot.latest.choices.filter(choice => choice.eliminated).length} eliminated` : 'Choices hidden');
    $('round-choices').replaceChildren(...(snapshot.latest?.choices ?? []).map(choice => {
      const node = make('span', 'choice-chip', `${choice.seat_id} · ${choice.choice}${choice.defaulted ? ' · DEFAULT' : ''}${choice.eliminated ? ' · out' : ''}`);
      node.dataset.defaulted = String(Boolean(choice.defaulted));
      return node;
    }));
  }
  const outcome = selected.winner === 'tie' ? 'Draw' : TEAMS.includes(selected.winner) ? `${teamName(selected.winner)} wins` : 'Team result unavailable';
  put('game-awards', snapshot.outcomeVisible && selected.status?.startsWith('completed') ? `${outcome} · Net awards: OpenClaw ${formatAward(selected.awards_wei?.openclaw)} ETH · Hermes ${formatAward(selected.awards_wei?.hermes)} ETH` : snapshot.playbackEnded && !snapshot.outcomeVisible ? 'Final result unavailable: completion time missing.' : '');
  $('game-awards').hidden = !$('game-awards').textContent;
  $('round-outcome').hidden = !snapshot.latest && !$('game-awards').textContent;
  const missing = selected.evidence?.missing_timestamps;
  put('replay-provenance', `${isStandaloneSeries(archive) ? 'Accepted team discussion · game references use series numbering' : 'Exact accepted team discussion'} · chain outcomes on Base Sepolia · one synchronized UTC timeline. Discussion uses accepted-log timestamps; confirmed transactions use chain-block timestamps. ${selected.timeline.some(event => event.time_source === 'telegram-delivered') ? 'Some event times are original Telegram delivery times, not block timestamps. ' : ''}${selected.timeline.some(event => event.time_source === 'runner-recorded') ? 'Some action times are runner records. ' : ''}${missing ? `${missing} untimed records are omitted from playback; see transaction table. ` : ''}No move is shown before its recorded resolution.`);
  if (cursor >= bounds.end) setPlaying(false);
}

function renderTransactions() {
  put('transaction-count', `(${selected.transactions.length})`);
  const rows = selected.transactions.map(tx => {
    const row = make('tr');
    for (const value of [utc(tx.time_ms), tx.round || '—', tx.actor ?? 'Unknown', tx.action ?? 'Unknown', tx.status ?? 'Unknown']) row.append(make('td', '', value));
    if (Number.isFinite(tx.time_ms)) row.firstElementChild.title = new Date(tx.time_ms).toISOString();
    const cell = make('td');
    const url = transactionLink(tx);
    if (url) { const a = make('a', '', 'View ↗'); link(a, url, 'View ↗', 'Unavailable'); cell.append(a); }
    else cell.textContent = 'Unavailable';
    row.append(cell);
    return row;
  });
  if (!rows.length) { const row = make('tr'); const cell = make('td', '', 'No confirmed transaction records are available.'); cell.colSpan = 6; row.append(cell); rows.push(row); }
  $('transactions-body').replaceChildren(...rows);
}

async function loadArchive(preservePosition = false) {
  if (archiveLoading) return;
  archiveLoading = true;
  $('archive-retry').hidden = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const practice = new URL(location.href).searchParams.get('collection') === 'practice';
    const response = await fetch(practice ? '/dilemma-eval/practice.json' : '/dilemma-eval/games.json', { cache: 'no-store', credentials: 'omit', signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Archive unavailable');
    archive = validateArchive(await response.json());
    archive = {...archive, games: archive.games.filter(game => String(game.contract_game_id) !== '63')};
    const production = archive.scope?.collection_type === 'production';
    put('archive-title', production ? gameDisplayText(archive.scope.label, archive) : 'Practice replays');
    $('archive-collection').href = production ? '/dilemma-eval/archive/?collection=practice' : '/dilemma-eval/archive/';
    put('archive-collection', production ? 'Earlier practice games →' : 'Production Games 1–5 →');
    for (const option of $('archive-filter').options) if (['debug', 'season'].includes(option.value)) option.hidden = production;
    renderSeason();
    $('archive-notice').dataset.state = 'ready';
    $('archive-notice').hidden = archive.games.length > 0;
    put('archive-notice', archive.games.length ? '' : 'No recorded games yet.');
    renderArchiveList();
    const retained = preservePosition && selected && archive.games.find(game => game.archive_id === selected.archive_id);
    if (retained) {
      selected = retained;
      lastSignature = '';
      cursor = Math.min(cursor, gameBounds(retained).end);
      renderTransactions();
      renderReplay();
      return;
    }
    const requested = new URL(location.href).searchParams.get('game');
    const match = findArchiveGame(archive, requested);
    const game = match ?? archive.games[0];
    if (requested && !match) { $('archive-notice').hidden = false; put('archive-notice', `Game unavailable.${game ? ` Showing Game ${gameNumber(game, archive)}.` : ''}`); }
    if (game) selectGame(game, Boolean(requested));
    else { $('replay-player').setAttribute('aria-busy', 'false'); $('replay-empty').replaceChildren(make('span', '', '◎'), make('h4', '', 'No recorded games yet'), make('p', '', 'Accepted messages and confirmed results will appear after a game is archived.')); }
  } catch {
    $('archive-retry').hidden = false;
    $('archive-notice').dataset.state = 'error';
    $('archive-notice').hidden = false;
    put('archive-notice', archive ? 'Refresh failed. Showing saved records.' : 'Could not load games. Please retry.');
    if (!archive) {
      put('season-state', 'Season data unavailable');
      put('season-progress', 'Season records could not be loaded.');
      put('season-current', 'Current game unknown');
      put('archive-count', 'Archive unavailable');
      $('replay-player').setAttribute('aria-busy', 'false');
      $('replay-empty').replaceChildren(make('span', '', '◎'), make('h4', '', 'Archive unavailable'), make('p', '', 'Recorded messages and results could not be loaded. Use Retry archive to try again.'));
    }
  } finally { clearTimeout(timeout); archiveLoading = false; }
}

$('archive-filter').addEventListener('change', () => { if (archive) renderArchiveList(); });
$('how-to-play').addEventListener('click', () => { $('rules').open = true; $('rules-title').focus({ preventScroll: true }); });
$('archive-retry').addEventListener('click', () => loadArchive(Boolean(archive)));
$('replay-play').addEventListener('click', () => {
  if (!selected) return;
  if (cursor >= gameBounds(selected).end) seek(gameBounds(selected).start);
  setPlaying(!playing);
  renderReplay();
});
$('replay-seek').addEventListener('input', () => { setPlaying(false); const bounds = gameBounds(selected); seek(bounds.start + ($('replay-seek').valueAsNumber / 1000) * (bounds.end - bounds.start)); });
$('replay-end').addEventListener('click', () => { if (selected) { setPlaying(false); seek(gameBounds(selected).end); } });
$('replay-first-discussion').addEventListener('click', () => {
  const first = firstDiscussionForView(selected);
  if (first) { setPlaying(false); seek(first.time_ms); }
});
$('download-csv').addEventListener('click', () => {
  if (!selected) return;
  if (csvUrl) URL.revokeObjectURL(csvUrl);
  csvUrl = URL.createObjectURL(new Blob([transactionsCsv(selected)], { type: 'text/csv;charset=utf-8' }));
  const a = make('a');
  a.href = csvUrl;
  a.download = isStandaloneSeries(archive) ? `game-${gameNumber(selected, archive)}-transactions.csv` : `contract-game-${selected.contract_game_id}-transactions.csv`;
  a.click();
});
function setView(next, userChosen = false) {
  if (userChosen) viewChosen = true;
  view = next;
  $('replay-conversations').dataset.view = view;
  $('replay-conversations').setAttribute('aria-labelledby', `view-${view}`);
  for (const tab of document.querySelectorAll('[data-view][role="tab"]')) {
    tab.setAttribute('aria-selected', String(tab.dataset.view === view));
    tab.tabIndex = tab.dataset.view === view ? 0 : -1;
  }
  if (selected) renderReplay({ follow: true });
}
for (const tab of document.querySelectorAll('[data-view][role="tab"]')) {
  tab.addEventListener('click', () => setView(tab.dataset.view, true));
  tab.addEventListener('keydown', event => {
    const tabs = [...document.querySelectorAll('[data-view][role="tab"]')];
    const at = tabs.indexOf(tab);
    const index = event.key === 'ArrowRight' ? (at + 1) % tabs.length : event.key === 'ArrowLeft' ? (at + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null;
    if (index !== null) { event.preventDefault(); setView(tabs[index].dataset.view, true); tabs[index].focus(); }
  });
}
setView(view);
mobileView.addEventListener('change', () => { if (!viewChosen) setView(mobileView.matches ? 'openclaw' : 'both'); });
setInterval(() => {
  const now = performance.now();
  const elapsed = Math.min(1_000, now - lastTick);
  lastTick = now;
  if (!playing || !selected || document.hidden) return;
  cursor = advanceCursor(selected, cursor, elapsed, { speed: Number($('replay-speed').value), skipGaps: $('replay-gaps').checked });
  renderReplay();
}, 100);
document.addEventListener('visibilitychange', () => { lastTick = performance.now(); });
loadArchive();
setInterval(() => { if (!document.hidden) loadArchive(true); }, 20_000);
