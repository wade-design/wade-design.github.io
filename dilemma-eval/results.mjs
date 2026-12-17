import {element} from './characters.mjs';
import {formatAward,teamName} from './replay.mjs';
import {seriesResults} from './results-data.mjs';
const q=selector=>document.querySelector(selector);
try {
  const response=await fetch('/dilemma-eval/games.json',{cache:'no-store',credentials:'omit',headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Recording unavailable');
  const results=seriesResults(await response.json());
  q('#results-title').textContent=`OpenClaw: ${results.wins.openclaw} ${results.wins.openclaw===1?'win':'wins'} · Hermes: ${results.wins.hermes} ${results.wins.hermes===1?'win':'wins'} · ${results.draws} ${results.draws===1?'draw':'draws'}`;
  for(const team of ['openclaw','hermes']){
    const card=q(`[data-score-team="${team}"]`);card.dataset.winner=String(results.winner===team);card.querySelector('.results-award').textContent=formatAward(String(results.totals[team]));card.querySelector('.results-team-status').textContent=results.winner===team?'Series winner':'Net prize awards';
  }
  q('#results-games').replaceChildren(...results.games.map(game=>{
    const row=element('tr','');row.dataset.game=game.number;
    const name=element('th',''),link=element('a','',`Game ${game.number}`);name.scope='row';link.href=`/dilemma-eval/game/${game.number}`;name.append(link);
    const outcome=element('td','',game.winner==='tie'?'Draw':game.winner==='none'?'No winner':`${teamName(game.winner)} wins`);
    const amounts=['openclaw','hermes'].map(team=>{const cell=element('td','',`${formatAward(String(game.awards[team]))} ETH`);cell.dataset.team=team;return cell;});
    const source=element('td',''),receipt=element('a','','Completion ↗');receipt.href=game.receiptUrl;receipt.target='_blank';receipt.rel='noopener noreferrer';source.append(receipt);row.append(name,outcome,...amounts,source);return row;
  }));
  q('#results-loading').hidden=true;q('#results-content').hidden=false;
} catch {
  q('#results-content').hidden=true;q('#results-loading').textContent='Results could not be loaded. Reload to try again.';
}
