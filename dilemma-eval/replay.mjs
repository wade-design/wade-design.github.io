import { safeLink } from './state.mjs';

export const TEAMS = ['openclaw', 'hermes'];
export const teamName = team => team === 'openclaw' ? 'OpenClaw' : 'Hermes';
export const REPLAY_STAGES = ['propose', 'respond', 'revise', 'choose', 'reveal', 'result'];
export const stageName = stage => ({ propose: 'Propose', respond: 'Respond', revise: 'Revise', choose: 'Choose', reveal: 'Reveal', result: 'Result' })[stage] ?? 'Discussion · stage unavailable';
// This site's standalone series keeps its original archive and contract identities.
export const SERIES_GAMES = Object.freeze({ 92: '1', 93: '2', 94: '3', 95: '4', 96: '5' });
export const isStandaloneSeries = archive => archive?.scope?.collection_type === 'production' && archive.scope.series_id === 'production-native-five-20261108-1738';
export const gameNumber = (game, archive) => isStandaloneSeries(archive) ? SERIES_GAMES[game.contract_game_id] ?? String(game.contract_game_id) : String(game.contract_game_id);
export const findArchiveGame = (archive, identity) => archive.games.find(game => game.archive_id === identity || String(game.contract_game_id) === identity || gameNumber(game, archive) === identity);
export function gameDisplayText(text, archive) {
  if (!isStandaloneSeries(archive)) return text;
  // Only explicit game references change, including ranges and cross-game chat.
  return text.replace(/\bgames?[\s-]+\d+\b(?:\s*[–—-]\s*\d+\b)?/gi, reference => reference.replace(/\b\d+\b/g, id => SERIES_GAMES[id] ?? id));
}
const MOVES = ['share', 'steal', 'catch'];
const count = value => Number.isSafeInteger(value) && value >= 0;
const time = value => Number.isSafeInteger(value) && value >= 0;
const amount = value => typeof value === 'string' && /^\d+$/.test(value);
export const moveName = move => MOVES.includes(String(move).toLowerCase()) ? String(move)[0].toUpperCase() + String(move).slice(1).toLowerCase() : 'Unknown';
export function formatAward(value) {
  if (!amount(value)) return '—';
  const wei = BigInt(value);
  const whole = wei / 10n ** 18n;
  const fraction = (wei % 10n ** 18n).toString().padStart(18, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export function runOutcomeText(game) {
  const run = game.run_outcome;
  if (!run) return '';
  return run.evaluation_complete ? 'Native gameplay complete · original evaluation passed · provider cleanup complete.' :
    `Native gameplay ${run.native_play_complete ? 'complete' : 'incomplete'} · original evaluation incomplete. ${
      run.provider_cleanup === 'resolved-later' ? 'Provider shutdown failed after the game ended and was resolved separately.' :
        run.provider_cleanup === 'unresolved' ? 'Provider cleanup unresolved.' : 'Provider cleanup complete.'}`;
}

export function validateArchive(archive) {
  if (!archive || archive.schema_version !== 1 || archive.chain_id !== 84532 || !Array.isArray(archive.roster) || !Array.isArray(archive.games)) throw new Error('The archive format is unavailable.');
  const seats = new Map();
  for (const seat of archive.roster) {
    if (!seat || typeof seat.seat_id !== 'string' || !TEAMS.includes(seat.team) || seats.has(seat.seat_id)) throw new Error('The archive roster is invalid.');
    seats.set(seat.seat_id, seat);
  }
  const ids = new Set();
  for (const game of archive.games) {
    if (!game || typeof game.archive_id !== 'string' || ids.has(game.archive_id) || !/^\d+$/.test(String(game.contract_game_id)) || !Array.isArray(game.timeline) || !Array.isArray(game.rounds) || !Array.isArray(game.transactions)) throw new Error('A game record is invalid.');
    ids.add(game.archive_id);
    if (game.run_outcome) {
      const run = game.run_outcome;
      if (!['debug-complete', 'stopped'].includes(run.original_status) || typeof run.evaluation_complete !== 'boolean' ||
          typeof run.native_play_complete !== 'boolean' || !['complete', 'resolved-later', 'unresolved'].includes(run.provider_cleanup) ||
          ![null, 'PROOF_AGENT_LIFECYCLE_UNRESOLVED'].includes(run.failure_code)) throw new Error('Invalid original run outcome.');
    }
    if (![null, 1, 3].includes(game.discussion_passes ?? null)) throw new Error('Invalid discussion mode.');
    const eventIds = new Set();
    let previous = -1;
    for (const event of game.timeline) {
      if (!event || typeof event.id !== 'string' || eventIds.has(event.id) || !time(event.time_ms) || event.time_ms < previous || typeof event.kind !== 'string' || !count(event.round ?? 0)) throw new Error('The replay chronology is invalid.');
      eventIds.add(event.id);
      previous = event.time_ms;
      if (event.seat_id && !seats.has(event.seat_id)) throw new Error('A replay event has an unknown seat.');
      if (event.team && !TEAMS.includes(event.team)) throw new Error('A replay event has an unknown team.');
      if (event.team && event.seat_id && seats.get(event.seat_id).team !== event.team) throw new Error('A replay event has a conflicting team.');
      if (event.kind === 'discussion' && (typeof event.text !== 'string' || !event.seat_id || !event.team)) throw new Error('A discussion record is incomplete.');
      if (event.kind === 'deliberation-stage' && (game.discussion_passes !== 3 || event.time_source !== 'runner-recorded' ||
          !REPLAY_STAGES.slice(0, 4).includes(event.stage) || !['started', 'completed', 'failed', 'deadline-truncated'].includes(event.status))) throw new Error('Invalid discussion stage.');
      if (event.deliberation && (game.discussion_passes !== 3 || event.kind !== 'discussion' || event.deliberation.version !== 1 ||
          event.deliberation.passes !== 3 || !REPLAY_STAGES.slice(0, 3).includes(event.deliberation.stage))) throw new Error('Invalid discussion provenance.');
    }
    for (const round of game.rounds) {
      if (!count(round.round) || !time(round.time_ms) || !Array.isArray(round.choices)) throw new Error('A round record is invalid.');
      const seen = new Set();
      for (const choice of round.choices) {
        if (!seats.has(choice.seat_id) || seen.has(choice.seat_id) || !MOVES.includes(String(choice.choice).toLowerCase())) throw new Error('A round choice is invalid.');
        seen.add(choice.seat_id);
      }
    }
    if (game.awards_wei && TEAMS.some(team => !amount(game.awards_wei[team]))) throw new Error('The game awards are invalid.');
  }
  return archive;
}

// Adapt the public archive to the existing animated scene. Messages retain accepted
// per-team order; final survivors split their recorded team's net awards equally.
export function animatedRecording(game) {
  if (!game?.run_outcome?.native_play_complete || game.status !== 'completed' || !game.rounds.length) throw new Error('This animated recording is unavailable.');
  const rounds = Object.fromEntries(game.rounds.map((row, index) => {
    if (row.round !== index + 1) throw new Error('The recorded rounds are incomplete.');
    return [row.round, {
      choices: row.choices.map(({ seat_id, choice, eliminated }) => ({ seat: seat_id, choice: moveName(choice), eliminated: Boolean(eliminated) })),
      all: game.timeline.filter(event => event.kind === 'discussion' && event.round === row.round)
        .map(event => ({ seat: event.seat_id, stage: event.deliberation?.stage, text: event.text })),
    }];
  }));
  const survivors = game.rounds.at(-1).choices.filter(choice => !choice.eliminated);
  const awards_wei = {};
  for (const team of TEAMS) {
    const winners = survivors.filter(choice => choice.team === team), total = BigInt(game.awards_wei[team]);
    if ((!winners.length && total > 0n) || (winners.length && total % BigInt(winners.length))) throw new Error('The recorded awards are incomplete.');
    for (const winner of winners) awards_wei[winner.seat_id] = String(total / BigInt(winners.length));
  }
  return {
    data: { game: Number(game.contract_game_id), rounds, awards_wei, winner: game.winner, run_outcome: game.run_outcome },
    // The approved ten-seat demo uses a fixed 0.0001 ETH entry fee.
    chain: { entry_fee_wei: '100000000000000', transactions: game.transactions },
  };
}

export function gameBounds(game) {
  const times = [...game.timeline, ...game.rounds].map(event => event.time_ms).filter(time);
  return { start: times.length ? Math.min(...times) : 0, end: times.length ? Math.max(...times) : 0 };
}

export function replaySnapshot(game, roster, cursor) {
  const events = game.timeline.filter(event => event.time_ms <= cursor);
  const resolved = game.rounds.filter(round => round.time_ms <= cursor).sort((a, b) => a.time_ms - b.time_ms || a.round - b.round);
  const latest = resolved.at(-1) ?? null;
  const last = events.at(-1);
  const round = Math.max(last?.round ?? 0, latest?.round ?? 0);
  const seats = roster.map(seat => ({ ...seat, status: 'Waiting', joined: false, choice: null, defaulted: false, eliminated: false }));
  for (const event of events) {
    const seat = seats.find(item => item.seat_id === event.seat_id);
    if (!seat) continue;
    const kind = event.kind.toLowerCase().replaceAll('_', '-');
    if (kind.includes('join')) { seat.status = 'Joined'; seat.joined = true; }
    if (event.round === round && !seat.eliminated) {
      if (kind === 'discussion') seat.status = 'Discussing';
      if (kind.includes('commit')) seat.status = 'Committed';
      if (kind.includes('reveal')) seat.status = 'Revealed';
      if (kind === 'action-status') {
        const confirmed = event.status === 'confirmed';
        seat.status = event.action === 'commit' ? confirmed ? 'Committed' : 'Commit submitted' : event.action === 'reveal' ? confirmed ? 'Revealed' : 'Reveal submitted' : event.action === 'join' ? confirmed ? 'Joined' : 'Join submitted' : seat.status;
        if (event.action === 'join' && confirmed) seat.joined = true;
      }
    }
    // Choice visibility is derived exclusively from canonical resolved-round records below.
  }
  for (const resolvedRound of resolved) {
    for (const choice of resolvedRound.choices) {
      const seat = seats.find(item => item.seat_id === choice.seat_id);
      if (!seat) continue;
      if (resolvedRound.round === round && !seat.eliminated) {
        seat.choice = moveName(choice.choice);
        seat.defaulted = Boolean(choice.defaulted);
        seat.status = seat.defaulted ? 'Defaulted Share' : 'Revealed';
      }
      if (choice.eliminated) { seat.eliminated = true; seat.status = 'Eliminated'; }
    }
  }
  const bounds = gameBounds(game);
  const playbackEnded = cursor >= bounds.end && bounds.end > 0;
  const terminal = events.findLast(event => ['completed', 'cancelled'].includes(event.kind));
  const outcomeVisible = Boolean(terminal);
  const allRoundOutcomesVisible = resolved.length > 0 && resolved.length === game.round_count;
  if (terminal?.kind === 'completed' && game.status?.startsWith('completed') && allRoundOutcomesVisible) for (const seat of seats) if (seat.joined && !seat.eliminated) seat.status = 'Winner';
  return { events, messages: events.filter(event => event.kind === 'discussion'), resolved, latest, round, seats, playbackEnded, outcomeVisible };
}

export function replayStages(game, snapshot) {
  const round = snapshot.round;
  const reached = snapshot.events.filter(event => event.round === round);
  const status = Object.fromEntries(reached.filter(event => event.kind === 'deliberation-stage').map(event => [event.stage, event.status]));
  let current = reached.findLast(event => event.kind === 'deliberation-stage' && event.status === 'started')?.stage ?? null;
  if (reached.some(event => event.kind === 'action-status' && event.action === 'reveal')) current = 'reveal';
  if (snapshot.resolved.some(row => row.round === round)) current = 'result';
  return { current, status, incomplete: Object.entries(status).filter(([, state]) => ['failed', 'deadline-truncated'].includes(state)).map(([stage]) => stage),
    jumps: REPLAY_STAGES.map(stage => ({
      stage, time_ms: game.timeline.find(event => event.round === round && (stage === 'result' ? event.kind === 'round-resolved' :
        stage === 'reveal' ? event.kind === 'action-status' && event.action === 'reveal' :
          event.kind === 'deliberation-stage' && event.stage === stage && event.status === 'started'))?.time_ms ?? null
    })) };
}

// In skip mode each recorded moment gets a brief pause, independent of the
// original idle gap. Stop at every event boundary, including canonical outcomes.
export function advanceCursor(game, cursor, elapsed, { speed = 1, skipGaps = true } = {}) {
  const { end } = gameBounds(game);
  const next = Math.min(end, cursor + Math.max(0, elapsed) * speed);
  if (!skipGaps) return next;
  if (next <= cursor) return next;
  const moments = [...game.timeline, ...game.rounds.map(round => ({ ...round, kind: 'round-resolved' }))]
    .sort((a, b) => a.time_ms - b.time_ms);
  const future = moments.find(event => event.time_ms > cursor);
  if (!future) return next;
  const previousAt = moments.findLast(event => event.time_ms <= cursor)?.time_ms ?? cursor;
  const previous = moments.filter(event => event.time_ms === previousAt);
  const pause = previous.some(event => event.kind === 'discussion') ? 3_000 :
    previous.some(event => event.kind === 'round-resolved') ? 1_500 : 250;
  return next >= Math.min(future.time_ms, previousAt + pause) ? future.time_ms : next;
}

export function seasonSummary(archive) {
  const games = archive.games.filter(game => game.purpose === 'season');
  const completed = games.filter(game => ['completed', 'completed-with-defaults'].includes(game.status));
  const wins = { openclaw: 0, hermes: 0 };
  let draws = 0;
  for (const game of completed.filter(game => game.counted_in_season === true)) {
    if (game.winner === 'tie') draws++;
    else if (TEAMS.includes(game.winner)) wins[game.winner]++;
  }
  const visibleAttempts = archive.season?.attempts ?? games.map(game => ({ number: game.season_attempt_number, contract_game_id: game.contract_game_id, status: game.status, counted: game.counts_toward_progress ?? game.counted_in_season, score_counted: game.counted_in_season, evidence_status: ['incomplete', 'conflicted'].includes(game.status) ? game.status : 'verified' }));
  return { wins, draws, completed: completed.length, attempts: visibleAttempts.length, visibleAttempts, counted: archive.season?.progress ? archive.season.progress.counted : completed.length, remaining: archive.season?.progress?.remaining ?? null, policyPending: archive.season?.counting_policy === null, target: archive.season?.target_games ?? null, currentAttempt: archive.season?.current_attempt_number ?? null, currentContract: archive.season?.current_contract_game_id ?? null, status: archive.season?.status ?? (visibleAttempts.length ? 'active' : 'not-started') };
}

export function roundExplanation(round) {
  if (!round || !round.choices.length) return 'Result unavailable.';
  const present = new Set(round.choices.map(choice => String(choice.choice).toLowerCase()));
  const key = [...present].sort().join(',');
  const explanations = {
    share: 'Everyone shared. Nobody was eliminated.',
    catch: 'Everyone chose Catch. Everyone was eliminated.',
    steal: 'Everyone chose Steal. Everyone was eliminated.',
    'catch,share': 'Catch players were eliminated. Share players survive.',
    'catch,steal': 'Steal players were eliminated. Catch players survive.',
    'share,steal': 'Steal players win; the game ends immediately. Share players were eliminated.',
    'catch,share,steal': 'Steal players were eliminated. Share and Catch players survive.',
  };
  const defaults = round.choices.filter(choice => choice.defaulted).length;
  return `${explanations[key] ?? 'The confirmed move combination is unavailable.'}${defaults ? ` ${defaults} Share${defaults === 1 ? ' was a missed-action default' : 's were missed-action defaults'}.` : ''}`;
}

export function transactionLink(transaction) {
  if (!/^0x[\da-f]{64}$/i.test(transaction.transaction_hash ?? '')) return null;
  const expected = `https://sepolia.basescan.org/tx/${transaction.transaction_hash}`;
  const supplied = safeLink(transaction.transaction_url, 'transaction');
  return supplied?.toLowerCase() === expected.toLowerCase() ? supplied : null;
}

export function transactionsCsv(game) {
  const quote = value => {
    let text = value == null ? '' : String(value);
    // Prevent spreadsheet formula execution when opening downloaded off-chain labels.
    if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const rows = [['Time (UTC)', 'Round', 'Actor', 'Action', 'Status', 'Base Sepolia transaction'], ...game.transactions.map(tx => [time(tx.time_ms) ? new Date(tx.time_ms).toISOString() : '', tx.round ?? '', tx.actor, tx.action, tx.status, transactionLink(tx) ?? ''])];
  return rows.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
}
