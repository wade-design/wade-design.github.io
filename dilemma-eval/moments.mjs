import { character, coins, element } from './characters.mjs';
import { buildMoments, momentState, findMomentFrame, moveLabel, cardCopy } from './moments-data.mjs';
import { formatAward, runOutcomeText, stageName, teamName, transactionLink } from './replay.mjs';

const root = document.getElementById('dilemma-huddle-scene');
const q = selector => root.querySelector(selector);
let reel, index = 0, playing = false, timer = null, remaining = null, deadline = 0, anchorRound = null;
const bots = new Map();
const coarse = matchMedia('(pointer: coarse)');

function stacked() { return q('#k-scene').clientWidth < (coarse.matches ? 1100 : 680); }

// Use the recorded replay's room and center positions with the shared scene CSS.
function position(seat, central) {
  const local = Number(seat.seat_id.at(-1)) - 1, index = local + (seat.team === 'hermes' ? 5 : 0), width = q('#k-scene').clientWidth;
  if (central) {
    if (width < 600) return { x: (index < 5 ? [30,18,14,18,30] : [70,82,86,82,70])[local], y: [31,45,59,73,87][local] };
    const angle = (index < 5 ? -108-index*36 : -72+local*36)*Math.PI/180;
    return { x: 50+(width<1100?32:40)*Math.cos(angle), y: 60+23*Math.sin(angle) };
  }
  const angle = (-90+local*72)*Math.PI/180;
  if (stacked() && coarse.matches) return { x: [50,75,75,25,25][local], y: ((index<5?0:804)+[440,560,700,700,560][local])/1620*100 };
  if (stacked()) return { x: 50+31*Math.cos(angle), y: ((index<5?480:1204)+130*Math.sin(angle)+(local===0?80:0))/1460*100 };
  return { x: (index<5?24:76)+14*Math.cos(angle), y: coarse.matches ? 71+10*Math.sin(angle) : (500+130*Math.sin(angle)+(local===0?80:0))/744*100 };
}

function connectBubbles() {
  const world = q('#k-scene'), bounds = world.getBoundingClientRect();
  for (const team of ['oc','hs']) {
    const bubble = q(`.s-bubble[data-team="${team}"]`), thread = q(`.s-thread[data-team="${team}"]`);
    thread.toggleAttribute('hidden', bubble.hidden);
    if (bubble.hidden) continue;
    const box = bubble.getBoundingClientRect(), bot = bots.get(bubble.dataset.seat).getBoundingClientRect();
    const toX = bot.left-bounds.left+bot.width/2, toY = bot.top-bounds.top+10;
    const tail = Math.max(.15,Math.min(.85,(toX-(box.left-bounds.left))/box.width));
    const fromX = box.left-bounds.left+box.width*tail, fromY = box.bottom-bounds.top+8;
    thread.querySelector('path').setAttribute('d',`M${fromX},${fromY} Q${fromX},${(fromY+toY)/2} ${toX},${toY}`);
    bubble.style.setProperty('--tail',`calc(${tail*100}% - 11px)`);
  }
}

function showPlayer() {
  const target=q('#k-card');
  target.scrollIntoView({block:'start',behavior:'instant'});
}

function controls() {
  q('#k-play').textContent = playing ? 'Ⅱ Pause' : index === reel.frames.length - 1 ? '↻ Replay games' : '▶ Play replay';
  q('#k-back').disabled = index === 0;
  q('#k-next').disabled = index === reel.frames.length - 1;
  const next = reel.frames[index + 1];
  q('#k-next').textContent = next?.kind === 'game-end' ? 'Game end →' : next?.kind === 'series-end' ? 'Series finish →' : next && next.chapter.number !== reel.frames[index].chapter.number ? `Game ${next.chapter.number} →` : 'Next →';
  q('#k-scene').dataset.playing = String(playing);
  q('#k-start').hidden = index !== 0 || playing;
  root.dataset.playing = String(playing);
}

function pause() {
  if (playing) remaining = Math.max(0, deadline - performance.now());
  playing = false;
  clearTimeout(timer);
  timer = null;
  if (reel) controls();
}

function schedule() {
  clearTimeout(timer);
  if (!playing) return;
  const delay = remaining ?? reel.frames[index].duration;
  deadline = performance.now() + delay;
  timer = setTimeout(() => {
    if (index === reel.frames.length - 1) { pause(); remaining = null; return; }
    index++;
    anchorRound = null;
    remaining = null;
    render();
    schedule();
    const target=q('#k-card'),box=target.getBoundingClientRect();
    if(box.top<0||box.bottom>innerHeight-q('.s-bottom').offsetHeight)showPlayer();
  }, delay);
}

function go(next, keepPlaying = false, round = null) {
  if (!keepPlaying) pause();
  clearTimeout(timer);
  index = Math.max(0, Math.min(reel.frames.length - 1, next));
  anchorRound = round;
  remaining = null;
  render();
  schedule();
  showPlayer();
}

function render() {
  const frame=reel.frames[index],{chapter}=frame,state=momentState(reel,frame,anchorRound),segment=state.segment,round=segment.round,number=chapter.number,game=chapter.game;
  root.dataset.chapter=chapter.id;root.dataset.game=number;root.dataset.frame=String(index);root.dataset.kind=frame.kind;root.dataset.context=String(frame.kind==='context');root.dataset.round=String(round.round);root.dataset.pattern=segment.pattern;
  q('#k-location').textContent=frame.kind==='series-open'?'The five-game arc':frame.kind==='series-end'?'Games 1–5 · Series finish':state.terminal?`Game ${number} · Game end`:`Game ${number} · Round ${round.round}`;
  q('#k-position').textContent=state.terminal?`Game ${number} of 5`:`Round ${round.round} of ${game.rounds.length}`;
  q('#k-game-select').value=number;
  if(q('#k-round-select').dataset.game!==number){q('#k-round-select').replaceChildren(...game.rounds.map(row=>new Option(`Round ${row.round}`,String(row.round))),new Option('Game end','end'),...(game===reel.games.at(-1)?[new Option('Series finish','series')]:[]));q('#k-round-select').dataset.game=number;}
  q('#k-round-select').value=frame.kind==='series-end'?'series':state.terminal?'end':String(round.round);
  q('#k-score-oc').textContent=`${formatAward(String(state.score.openclaw))} ETH`;q('#k-score-hs').textContent=`${formatAward(String(state.score.hermes))} ETH`;
  const completed=Number(number)-(state.terminal?0:1);q('#k-score-note').textContent=`${completed?`After Game ${completed}`:'Before Game 1'} · Awarded prizes`;
  for(const button of root.querySelectorAll('[data-moment]'))button.setAttribute('aria-current',button.dataset.moment===chapter.id?'step':'false');
  const world=q('#k-scene');world.dataset.space=frame.kind==='plan'?'teams':'center';world.dataset.stage=state.terminal?'winner':frame.kind==='plan'?'huddle':state.resolved?'outcome':'reveal';world.dataset.layout=stacked()?'stacked':'side-by-side';root.dataset.narrowScene=String(world.clientWidth<600);
  for(const seat of state.seats){const bot=bots.get(seat.seat_id),point=position(seat,frame.kind!=='plan');bot.style.setProperty('--x',`${point.x}%`);bot.style.setProperty('--y',`${point.y}%`);bot.dataset.eliminated=String(seat.out);bot.dataset.speaking=String(seat.speaking);bot.dataset.winner=String(Boolean(seat.winner));bot.dataset.spotlight=String(['reveal','plan-broken'].includes(frame.kind)&&seat.choice!==null&&seat.choice!=='Share');bot.dataset.sharer=String(['reveal','plan-broken'].includes(frame.kind)&&seat.choice==='Share');const move=bot.querySelector('.s-move');move.hidden=!state.revealed||seat.earlierOut;move.textContent=moveLabel(seat.choice)??'?';move.dataset.flipped=String(frame.kind==='reveal'&&playing);bot.querySelector('.s-out').hidden=!seat.out;bot.querySelector('.s-check').hidden=!state.resolved||seat.out;bot.querySelector('.s-share').hidden=!seat.winner;bot.querySelector('.s-name').textContent=seat.seat_id.toUpperCase().replace('-','');bot.setAttribute('aria-label',`${seat.seat_id.toUpperCase()}: ${moveLabel(seat.choice)??(seat.earlierOut?'no move this round':'move hidden')}, ${seat.out?'is out':seat.winner?'wins':state.resolved?'survives':state.revealed?'move revealed':'choice hidden'}`);}
  q('.s-pot').dataset.distributed=String(state.terminal);
  const alive=state.seats.filter(s=>!s.out).length;q('#k-scene-note').textContent=`Game ${number} · Round ${round.round} · ${state.resolved?'Confirmed moves · × out':state.revealed?'Confirmed choices':'Choices remain private'}`;
  for(const team of ['oc','hs']){const bubble=q(`.s-bubble[data-team="${team}"]`),quotes=frame.kind==='plan'?chapter.quotes.filter(q=>q.event.seat_id.startsWith(team)):[];bubble.hidden=!quotes.length;bubble.dataset.active=String(quotes.length>0);if(!quotes.length)continue;bubble.dataset.seat=quotes[0].event.seat_id;bubble.querySelector('.s-speaker-name').textContent=[...new Set(quotes.map(q=>q.event.seat_id.toUpperCase().replace('-','')))].join(' · ');bubble.querySelector('.s-pass').textContent='Recorded excerpts';bubble.querySelector('.s-speech').replaceChildren(...quotes.map(quote=>{const block=element('blockquote','k-excerpt'),text=element('span','k-excerpt-text',quote.text),cite=element('cite','',`${team==='oc'?'OpenClaw':'Hermes'}’s ${quote.role} · ${quote.event.seat_id.toUpperCase().replace('-','')} · R${round.round} · ${new Date(quote.event.time_ms).toISOString().slice(11,19)} UTC`);block.dataset.source=quote.id;block.append(text,cite);return block;}));bubble.querySelector('.s-message-count').textContent=`Game ${number} · Round ${round.round} · Selected recorded excerpts`;}
  const text=cardCopy(reel,frame,anchorRound),card=q('#k-card');card.hidden=false;card.dataset.kind=frame.kind;card.dataset.eventId=frame.event?.id??'';card.dataset.planHeld=['consequence','why','plan-broken'].includes(frame.kind)&&chapter.check?String(chapter.check.held):'';
  q('#k-kind').textContent=text.label;q('#k-speaker').textContent=text.heading;q('#k-copy').textContent=text.body;
  q('#k-counts').hidden=text.counts===null;q('#k-counts').textContent=text.counts??'';q('#k-glossary').hidden=text.glossary===null;q('#k-glossary').textContent=text.glossary??'';
  q('#k-copy').dataset.planSources=frame.kind==='plan'?JSON.stringify(chapter.planSources):'';
  q('#k-prize').hidden=!state.terminal;if(state.terminal)q('#k-prize').textContent=`${frame.kind==='series-end'?'Final series':'Series so far'}: OpenClaw ${formatAward(String(state.score.openclaw))} ETH · Hermes ${formatAward(String(state.score.hermes))} ETH`;
  const bridgeRead=frame.quotes?.[0];q('#k-bridge-source').hidden=!bridgeRead;q('#k-bridge-read').replaceChildren(...(bridgeRead?[element('span','k-excerpt-text',bridgeRead.text),element('cite','',`${bridgeRead.event.seat_id.toUpperCase().replace('-','')} · Recorded read · ${bridgeRead.id}`)]:[]));
  q('#k-bridge-receipts').replaceChildren(...(state.revealed?(state.terminal?[{receipt:frame.receipt}]:frame.segments??[segment]).map(s=>{const a=element('a','',state.terminal?frame.kind==='series-end'?'Final game completion receipt ↗':'Game completion receipt ↗':`Round ${s.round.round} receipt ↗`);a.href=transactionLink(s.receipt);a.target='_blank';a.rel='noopener noreferrer';return a;}):[]));
  q('#k-caveat').hidden=game.run_outcome.evaluation_complete;q('#k-caveat').textContent=`Game ${number}: ${runOutcomeText(game)}`;q('#k-full').href=`/dilemma-eval/game/${number}`;q('#k-full').textContent=`Watch the full Game ${number} replay →`;q('#k-receipt').hidden=!state.revealed;q('#k-receipt').href=transactionLink(frame.receipt??segment.receipt);q('#k-receipt').textContent=state.terminal?'Game completion receipt ↗':'Round receipt ↗';q('#k-source').textContent=frame.kind==='plan'?chapter.quotes.map(q=>`${q.id} · ${new Date(q.event.time_ms).toISOString()}`).join(' · ')+' · Verbatim recorded excerpts.':state.terminal?`${frame.event.id} · ${new Date(frame.event.time_ms).toISOString()} · Confirmed completion.`:`Game ${number} · Round ${round.round} · ${new Date(round.time_ms).toISOString()} · ${state.revealed?'Confirmed resolution.':'Moves remain private.'}`;
  if(chapter.plans&&['plan','consequence','why','plan-broken'].includes(frame.kind))q('#k-source').textContent+=` Plan sources: OpenClaw ${chapter.plans.openclaw.source}. Hermes ${chapter.plans.hermes.source}.`;
  const steps=reel.frames.flatMap((beat,at)=>{const ending=['game-end','series-end'].includes(beat.kind);if(beat.chapter.game!==game||(!ending&&beat.kind!=='series-open'&&!(beat.segments??[beat.segment]).some(s=>s.round===round))||(ending&&round!==game.rounds.at(-1)))return[];const item=element('li',''),button=element('button','s-step'),label=({'series-open':'Series arc',situation:'Situation',plan:'Plans & reads',reveal:'Reveal','plan-broken':'Plan broken',consequence:'Consequence',why:'Why it matters',bridge:'Round bridge',context:'All Share','game-end':'Game end','series-end':'Series finish'})[beat.kind];button.type='button';button.dataset.frame=String(at);button.append(element('span','s-step-round',`Game ${number}`),element('span','s-step-name',label));button.setAttribute('aria-current',at===index?'step':'false');button.addEventListener('click',()=>go(at,false,String(round.round)));item.append(button);return[item];});q('#k-beats').replaceChildren(...steps);root.style.setProperty('--k-step-count',String(steps.length));
  const url=new URL(location.href);url.searchParams.set('game',number);url.searchParams.set('round',state.terminal?frame.kind==='series-end'?'series':'end':String(round.round));if(!state.terminal&&reel.chapters.includes(chapter))url.searchParams.set('chapter',chapter.id);else url.searchParams.delete('chapter');history.replaceState(null,'',url);controls();requestAnimationFrame(connectBubbles);
}

try {
  const response = await fetch('/dilemma-eval/games.json', { cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Recording unavailable');
  reel = buildMoments(await response.json());
  for (const seat of reel.archive.roster) {
    const local = Number(seat.seat_id.at(-1)) - 1, hermes = seat.team === 'hermes';
    const bot = element('div', 's-bot');
    bot.dataset.seat = seat.seat_id;
    bot.dataset.team = hermes ? 'hs' : 'oc';
    bot.setAttribute('role', 'listitem');
    bot.append(element('span', 's-shadow'), character(local + 1), element('span', 's-name', seat.seat_id.toUpperCase()), element('span', 's-move'), element('span', 's-out', '×'), element('span', 's-check', '✓'));
    const share = element('span', 's-share');
    for (const [left, top] of [[0, 12], [9, 4]]) {
      const coin = element('span', 's-coin');
      coin.style.left = `${left}px`; coin.style.top = `${top}px`; share.append(coin);
    }
    bot.append(share);
    for (const node of bot.querySelectorAll('.s-character,.s-shadow,.s-out,.s-check,.s-share')) node.setAttribute('aria-hidden', 'true');
    bots.set(seat.seat_id, bot);
    q('#k-bots').append(bot);
  }
  coins(q('.s-pot'));
  q('#k-game-select').replaceChildren(...reel.games.map((game, at) => new Option(`Game ${at + 1}`, String(at + 1))));
  q('#k-game-select').addEventListener('change', () => go(findMomentFrame(reel, { game: q('#k-game-select').value, round: '1' }),false,'1'));
  q('#k-round-select').addEventListener('change', () => go(findMomentFrame(reel, { game: q('#k-game-select').value, round: q('#k-round-select').value }),false,q('#k-round-select').value));
  q('#k-moment-index').replaceChildren(...reel.chapters.map(chapter=>{const li=element('li',''),button=element('button','');button.type='button';button.dataset.moment=chapter.id;const icon=String(chapter.chapterIndex+1);button.append(element('span','',`${icon} G${chapter.number} · R${chapter.contextRounds?'1–2':chapter.round}`),element('strong','',chapter.teaser));button.addEventListener('click',()=>go(reel.frames.findIndex(f=>f.chapter===chapter&&['context','situation'].includes(f.kind)),false,String(chapter.contextRounds?.[0]??chapter.round)));li.append(button);return li;}));
  const togglePlayback = () => {
    if (playing) { pause(); return; }
    if (index === reel.frames.length - 1) go(0);
    playing = true; render(); schedule(); showPlayer();
  };
  q('#k-play').addEventListener('click', togglePlayback);
  q('#k-start').addEventListener('click', togglePlayback);
  q('#k-next').addEventListener('click', () => go(index + 1));
  q('#k-back').addEventListener('click', () => go(index - 1));
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', pause);
  window.addEventListener('resize', () => { if (reel) render(); });
  coarse.addEventListener('change', () => { if (reel) render(); });
  q('#k-scene').addEventListener('transitionend', connectBubbles);
  const params = new URL(location.href).searchParams;
  index = findMomentFrame(reel, { game: params.get('game'), round: params.get('round'), chapter: params.get('chapter') });
  anchorRound=params.get('round');
  q('#k-load').hidden = true;
  q('#k-content').hidden = false;
  render();
} catch {
  q('#k-content').hidden = true;
  q('#k-load').textContent = 'The recorded highlights could not be loaded. Reload to try again, or open the full series from the navigation.';
}
