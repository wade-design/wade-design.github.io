import {validateArchive,isStandaloneSeries,gameNumber,transactionLink,TEAMS} from './replay.mjs';

// Score only the five approved native game completions. No provisional totals.
export function seriesResults(input) {
  const archive=validateArchive(input);
  if(!isStandaloneSeries(archive)||archive.games.length!==5)throw Error('The complete five-game recording is unavailable.');
  const games=['92','93','94','95','96'].map(id=>{
    const game=archive.games.find(g=>g.contract_game_id===id&&g.archive_id===`debug-${id}`);
    if(!game||game.status!=='completed'||!game.run_outcome?.native_play_complete||!game.rounds.length||!['openclaw','hermes','tie','none'].includes(game.winner))throw Error('A completed native game is unavailable.');
    const completions=game.timeline.filter(event=>event.kind==='completed'),last=game.rounds.at(-1);
    if(completions.length!==1)throw Error('A unique game completion is unavailable.');
    const event=completions[0];
    if(event.round!==last.round||event.time_ms<last.time_ms||event.winner!==game.winner||TEAMS.some(team=>event.awards_wei?.[team]!==game.awards_wei?.[team]))throw Error('Game completion totals do not match.');
    const receipts=game.transactions.filter(tx=>tx.transaction_hash===event.id.split(':')[0]),receipt=receipts[0];
    if(receipts.length!==1||receipt.status!=='confirmed'||receipt.action!=='resolve-and-complete'||receipt.round!==event.round||receipt.block_number!==event.block_number||receipt.time_ms!==event.time_ms||!transactionLink(receipt))throw Error('A confirmed game completion receipt is unavailable.');
    const awards=Object.fromEntries(TEAMS.map(team=>[team,BigInt(game.awards_wei[team])]));
    const awardWinner=awards.openclaw===awards.hermes?'tie':awards.openclaw>awards.hermes?'openclaw':'hermes';
    if(game.winner!==awardWinner&&!(game.winner==='none'&&awards.openclaw===0n&&awards.hermes===0n))throw Error('The game winner does not match its awards.');
    return {number:gameNumber(game,archive),winner:game.winner,awards,receiptUrl:transactionLink(receipt),evaluationComplete:game.run_outcome.evaluation_complete,runOutcome:game.run_outcome};
  });
  const totals=Object.fromEntries(TEAMS.map(team=>[team,games.reduce((sum,game)=>sum+game.awards[team],0n)]));
  return {games,totals,winner:totals.openclaw===totals.hermes?'tie':totals.openclaw>totals.hermes?'openclaw':'hermes',wins:Object.fromEntries(TEAMS.map(team=>[team,games.filter(game=>game.winner===team).length])),draws:games.filter(game=>game.winner==='tie').length};
}
