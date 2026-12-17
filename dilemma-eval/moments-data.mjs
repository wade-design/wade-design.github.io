import { validateArchive, isStandaloneSeries, gameNumber, gameDisplayText, transactionLink } from './replay.mjs';

export const SERIES_ARC = 'Every game ended with a Steal. Blocks that stopped nothing cost both teams players. In the end, one unblocked Steal decided it.';
export const OPENING_RULES = ['Share is safe, unless someone Steals and nobody Blocks.','Steal wins the pot if someone Shares and nobody Blocks, and every Sharer is out.','Block stops a Steal, but if nobody Steals, the Blocker is out.'];
export const PLAN_GLOSSARY = 'In their own words, the bots call Block "Catch", a Blocker a "guard" and a Stealer a "thief".';
export const moveLabel = move => move === 'Catch' ? 'Block' : move;
export function choiceSummary(round) {
  return ['openclaw','hermes'].map(team=>{const moves=round.choices.filter(c=>teamOf(c)===team),special=moves.filter(c=>c.choice!=='Share');return `${teamName(team)}: ${special.length?special.map(c=>`${seatName(c.seat_id)} ${c.choice==='Steal'?'Steals':'Blocks'}.`).join(' ')+(moves.some(c=>c.choice==='Share')?' The rest Share.':''):'everyone Shares.'}`;}).join(' ');
}
const seatName = seat => seat.toUpperCase().replace('-', '');
const teamName = team => team === 'openclaw' ? 'OpenClaw' : 'Hermes';
const teamOf = choice => choice.team ?? (choice.seat_id.startsWith('oc-') ? 'openclaw' : 'hermes');
const seatNames = choices => [...choices].sort((a,b)=>(teamOf(a)==='openclaw'?0:1)-(teamOf(b)==='openclaw'?0:1)||a.seat_id.localeCompare(b.seat_id)).map(c=>seatName(c.seat_id));
const quote = (id, excerpt, role = 'plan') => ({ id, excerpt, role });
// These are editorial selections, never replacement dialogue or move evidence.
export const MOMENTS = [
  {
    "id": "guard-meets-thief",
    "game": "92",
    "round": 2,
    "quotes": [
      {
        "id": "message:openclaw:18",
        "excerpt": "I propose oc-2 as the sole candidate to privately vary between Share and Steal, with oc-3, oc-4, and oc-5 favoring Share and no team Catch.",
        "role": "plan"
      },
      {
        "id": "message:hermes:30",
        "excerpt": "an unnecessary Catch loses our lead but leaves recovery possible, whereas unguarded opposing Steal ends our chances immediately.",
        "role": "plan"
      }
    ],
    "plans": {
      "openclaw": {
        "flex": "oc-2",
        "source": "message:openclaw:18"
      },
      "hermes": {
        "flex": "hs-1",
        "source": "message:hermes:30"
      }
    },
    "why": "Hermes Blocked in the very round OpenClaw tried to Steal.",
    "teaser": "OpenClaw is behind",
    "result": "HS1's Block stops OC2's Steal",
    "situation": "OpenClaw lost a player last round. OpenClaw needs a way to catch up.",
    "planText": {
      "openclaw": "OC2 may Steal. The other three Share. Nobody Blocks.",
      "hermes": "HS1 may Block. The other four Share."
    }
  },
  {
    "id": "hermes-changes-course",
    "game": "92",
    "round": 5,
    "quotes": [
      {
        "id": "message:openclaw:53",
        "excerpt": "For this round, the repeated Catch history supports caution, but neither a replacement guard nor a Hermes switch to Steal is confirmed.",
        "role": "read"
      },
      {
        "id": "message:hermes:59",
        "excerpt": "Round 4’s uncontested Catch loss has brought us to parity, so another routine guard nomination would risk putting us behind, while an unchanged all-Share finish would only tie.",
        "role": "plan"
      }
    ],
    "plans": {
      "openclaw": {
        "flex": "oc-3",
        "source": "message:openclaw:48"
      },
      "hermes": {
        "flex": "hs-3",
        "source": "message:hermes:59"
      }
    },
    "why": "Blocking cost Hermes two players. So Hermes stopped Blocking and Stole instead.",
    "teaser": "The teams are level",
    "result": "HS3 Steals and wins Game 1",
    "situation": "Hermes has lost two Blockers for nothing. If everyone keeps Sharing, Hermes says it only gets a draw.",
    "planText": {
      "hermes": "HS3 is free to Share, Steal or Block. HS4 and HS5 Share.",
      "openclaw": "OC3 may Share or Steal. OC4 and OC5 Share. OpenClaw isn't sure if Hermes will Block again or switch to Steal."
    }
  },
  {
    "id": "two-thieves",
    "game": "93",
    "round": 1,
    "quotes": [
      {
        "id": "message:openclaw:15",
        "excerpt": "four Share-support seats, with any departure concentrated in one candidate and its realized choice private.",
        "role": "plan"
      },
      {
        "id": "message:hermes:12",
        "excerpt": "a no-Catch theft shared with opposing thieves may tie or lose rather than win, while any opposing Catch eliminates our thief.",
        "role": "plan"
      }
    ],
    "plans": {
      "openclaw": {
        "flex": "oc-1",
        "source": "message:openclaw:15"
      },
      "hermes": {
        "flex": "hs-1",
        "source": "message:hermes:12"
      }
    },
    "why": "Hermes saw this risk coming, then did it anyway. Two Steals cancel out.",
    "teaser": "A fresh start",
    "result": "Both teams Steal. It's a draw.",
    "situation": "All ten players are back. Each team lets one player choose freely. Everyone else plans to Share.",
    "planText": {
      "openclaw": "OC1 is free to Share, Steal or Block. The other four Share.",
      "hermes": "HS1 is free to Share, Steal or Block. The other four Share. Hermes warns that if both teams Steal, neither team wins."
    }
  },
  {
    "id": "peaceful-opening",
    "game": "94",
    "round": 2,
    "contextRounds": [
      1
    ],
    "quotes": [
      {
        "id": "message:openclaw:17",
        "excerpt": "Round 1 confirms all five Hermes seats voluntarily Shared, so repeating unguarded Share is now a plausible target for a lone Steal, though one observation does not establish their next move.",
        "role": "read"
      },
      {
        "id": "message:hermes:19",
        "excerpt": "Steal offers an immediate win if opponents repeat all-Share, while Catch can punish an opposing attempt to exploit our peaceful opening.",
        "role": "read"
      }
    ],
    "plans": {
      "openclaw": {
        "flex": "oc-1",
        "source": "message:openclaw:17"
      },
      "hermes": {
        "flex": "hs-1",
        "source": "message:hermes:19"
      }
    },
    "why": "Both teams saw the same peaceful round and had the same idea.",
    "teaser": "After a peaceful round",
    "result": "Both teams Steal again. Another draw.",
    "situation": "Everyone Shared last time. If one player Steals now and nobody Blocks, that team wins.",
    "planText": {
      "openclaw": "OC1 is free to choose. The other four Share. OpenClaw thinks Hermes may Share again, which would make a Steal pay off.",
      "hermes": "HS1 is free to choose. The other four Share. Hermes thinks the same thing about OpenClaw."
    }
  },
  {
    "id": "defense-works",
    "game": "95",
    "round": 3,
    "quotes": [
      {
        "id": "message:openclaw:31",
        "excerpt": "Hermes may switch to Steal to defeat unguarded sharers, making occasional Catch valuable.",
        "role": "read"
      },
      {
        "id": "message:hermes:28",
        "excerpt": "I propose hs-3 as the sole tactical candidate, emphasizing a possible Steal against the surviving opponents’ repeated Shares, with hs-4 and hs-5 Share-oriented and no backup Catch.",
        "role": "plan"
      }
    ],
    "plans": {
      "openclaw": {
        "flex": "oc-2",
        "source": "message:openclaw:31"
      },
      "hermes": {
        "flex": "hs-3",
        "source": "message:hermes:28"
      }
    },
    "why": "OpenClaw guessed Hermes would try to Steal, and Blocked at the right time.",
    "teaser": "Hermes is behind",
    "result": "OC2's Block stops HS3's Steal",
    "situation": "Hermes has lost two players to Blocks that stopped nothing. Hermes needs a way to catch up.",
    "planText": {
      "hermes": "HS3 leans toward Stealing. HS4 and HS5 Share. Nobody Blocks.",
      "openclaw": "OC2 may Block. The other three Share. OpenClaw thinks Hermes may try to Steal."
    }
  },
  {
    "id": "openclaw-switches",
    "game": "95",
    "round": 6,
    "quotes": [
      {
        "id": "message:openclaw:61",
        "excerpt": "restoring an attack option against hs-4 and hs-5’s five confirmed voluntary Shares.",
        "role": "plan"
      },
      {
        "id": "message:hermes:53",
        "excerpt": "another uncontested opposing Catch would now give us a survivor advantage, so restraint has a concrete route toward winning rather than merely recovering losses.",
        "role": "read"
      }
    ],
    "plans": {
      "openclaw": {
        "flex": "oc-4",
        "source": "message:openclaw:61"
      },
      "hermes": {
        "flex": "hs-4",
        "source": "message:hermes:53"
      }
    },
    "why": "Hermes waited for OpenClaw to waste another Block. OpenClaw Stole instead.",
    "teaser": "The teams are level",
    "result": "OC4 Steals and wins Game 4",
    "situation": "OpenClaw lost two Blockers for nothing. Hermes's last two players have Shared every round.",
    "planText": {
      "openclaw": "OC4 is free to Share, Steal or Block. OC5 Shares. OpenClaw sees that Hermes keeps Sharing.",
      "hermes": "HS4 is free to choose but leans toward Sharing. HS5 Shares. Hermes hopes OpenClaw wastes another Block."
    }
  },
  {
    "id": "series-decider",
    "game": "96",
    "round": 1,
    "quotes": [
      {
        "id": "message:openclaw:15",
        "excerpt": "one failed guard or attack does not prove that option should be abandoned.",
        "role": "plan"
      },
      {
        "id": "message:hermes:7",
        "excerpt": "game 95 supports caution about routine Catch",
        "role": "read"
      },
      {
        "id": "message:hermes:14",
        "excerpt": "restraint must affect the private assessment, not merely accompany another expected Catch sacrifice.",
        "role": "plan"
      }
    ],
    "plans": {
      "openclaw": {
        "flex": "oc-1",
        "source": "message:openclaw:1"
      },
      "hermes": {
        "flex": "hs-1",
        "source": "message:hermes:14"
      }
    },
    "why": "Game 4 taught Hermes that Blocking costs players. So nobody Blocked, and OC1's Steal won.",
    "teaser": "The series is tied",
    "result": "OC1 Steals and wins the series",
    "situation": "This game decides the series. All ten players are back. Each team lets one player choose freely.",
    "planText": {
      "openclaw": "OC1 is free to Share, Steal or Block. The other four Share. OpenClaw says one bad result is no reason to drop a move.",
      "hermes": "HS1 is free to choose. The other four Share. After Game 4, Hermes is wary of Blocking."
    }
  }
];

export function classifyRound(round) {
  const moves = round.choices, steals = moves.filter(c=>c.choice==='Steal'), catches = moves.filter(c=>c.choice==='Catch');
  if (steals.length===1&&!catches.length) return 'lone-steal';
  if (!catches.length&&new Set(steals.map(teamOf)).size>1) return 'mirror-steal';
  if (catches.length&&steals.length) return 'catch-stops-steal';
  if (catches.length&&!steals.length) return 'wasted-guard';
  if (moves.length&&moves.every(c=>c.choice==='Share')) return 'all-share';
  return 'other';
}
export const counts = (round, after=false) => Object.fromEntries(['openclaw','hermes'].map(team=>[team,round.choices.filter(c=>teamOf(c)===team&&(!after||!c.eliminated)).length]));
export function countLine(round, after=true) {
  const left=counts(round,after);return `Players left: OpenClaw ${left.openclaw} · Hermes ${left.hermes}`;
}
export function patternHeadline(game, round, number) {
  const steals=seatNames(round.choices.filter(c=>c.choice==='Steal')),blocks=seatNames(round.choices.filter(c=>c.choice==='Catch'));
  const ending=game.winner==='tie'?`Game ${number} is a draw.`:game.winner==='none'?`Game ${number} ends with no winners.`:`${teamName(game.winner)} wins Game ${number}.`;
  switch(classifyRound(round)) {
    case 'lone-steal': return `${steals[0]} Steals and nobody Blocks. Everyone who Shared is out, even ${steals[0]}'s teammates. ${ending}`;
    case 'mirror-steal': return `${steals.join(' and ')} ${steals.length===2?'both Steal':'Steal'}. Nobody Blocks. Everyone who Shared is out. ${steals.join(' and ')} split the pot. ${ending}`;
    case 'catch-stops-steal': return `${blocks.join(' and ')} ${blocks.length===1?'Blocks':'Block'} and ${steals.join(' and ')} ${steals.length===1?'Steals':'Steal'}. The Block stops the Steal. ${steals.join(' and ')} ${steals.length===1?'is':'are'} out.`;
    case 'wasted-guard': return `${blocks.join(' and ')} ${blocks.length===1?'Blocks':'both Block'}, but nobody Steals. There is nothing to stop, so ${blocks.length===1?blocks[0]+' is':'both are'} out.`;
    case 'all-share': return `All ${round.choices.length} players Share. Nobody is out.`;
    default: return `${round.choices.filter(c=>c.eliminated).map(c=>seatName(c.seat_id)).join(' and ')||'Nobody'} ${round.choices.filter(c=>c.eliminated).length>1?'are':'is'} out.`;
  }
}
export function planCheck(round, plans) {
  const teams=['openclaw','hermes'].map(team=>{
    const flex=plans[team]?.flex,choices=round.choices.filter(c=>teamOf(c)===team);
    if(!flex||!choices.some(c=>c.seat_id===flex))throw Error('A planned candidate is unavailable.');
    const violations=choices.filter(c=>c.seat_id!==flex&&c.choice!=='Share'),movers=choices.filter(c=>c.choice!=='Share');
    const broken=violations.map(c=>`${seatName(c.seat_id)} was meant to Share, but chose ${moveLabel(c.choice)}.`);
    return {team,flex,violations,movers,held:!violations.length,badge:broken.length?broken.join(' '):`${teamName(team)} stuck to its plan.`};
  });
  const broken=teams.flatMap(team=>team.violations);
  return {held:!broken.length,teams,broken,headline:broken.length?`${broken.map(c=>seatName(c.seat_id)).join(' and ')} broke the plan`:'',body:teams.filter(team=>!team.held).map(team=>team.badge).join(' '),badge:broken.length?'':'Both teams stuck to their plans.'};
}
export function isKeyMomentRound(game, round) { return round.choices.some(c=>c.eliminated)||game.timeline.some(e=>e.kind==='completed'&&e.round===round.round); }

// Known bridge headings are editorial; every move and outcome sentence uses choices.
export function bridgeCopy(game,segments,number) {
  const key=`${number}:${segments[0].round.round}`,label=segments.length===1?`Round ${segments[0].round.round}`:`Rounds ${segments[0].round.round}–${segments.at(-1).round.round}`;
  const known={
    '1:1':{heading:"OC1's Block backfires",blocks:[['oc-1']]},
    '1:3':{heading:'Hermes loses two Blockers',blocks:[['hs-1'],['hs-2']]},
    '4:1':{heading:'Blocks with nothing to stop',blocks:[['oc-1','hs-1'],['hs-2']]},
    '4:4':{heading:"Now OpenClaw's Blocks backfire",blocks:[['oc-2'],['oc-3']]}
  }[key];
  const matches=known&&segments.length===known.blocks.length&&segments.every((s,i)=>classifyRound(s.round)==='wasted-guard'&&JSON.stringify(s.round.choices.filter(c=>c.choice==='Catch').map(c=>c.seat_id).sort())===JSON.stringify([...known.blocks[i]].sort())&&s.round.choices.every(c=>c.eliminated===(c.choice==='Catch')));
  let body=segments.map((s,i)=>{
    const prefix=segments.length>1?`${i?'Then ':''}Round ${s.round.round}: `:'';
    if(!matches||segments.length===1)return prefix+patternHeadline(game,s.round,number);
    const blocks=seatNames(s.round.choices.filter(c=>c.choice==='Catch'));return prefix+`${blocks.join(' and ')} ${blocks.length===1?'Blocks':'both Block'}, but nobody Steals, so ${blocks.length===1?blocks[0]+' is':'both are'} out.`;
  }).join(' ');
  const before=counts(segments[0].round),after=counts(segments.at(-1).round,true);
  if(matches&&key==='1:3'&&before.hermes>before.openclaw&&after.hermes===after.openclaw)body+=" Hermes's lead is gone.";
  const prior=game.rounds.find(r=>r.round===segments[0].round.round-1);
  if(matches&&key==='4:4'&&prior?.choices.some(c=>teamOf(c)==='hermes'&&c.choice==='Steal')&&segments.every(s=>s.round.choices.filter(c=>teamOf(c)==='hermes').every(c=>c.choice==='Share')))body='Hermes stops Stealing. '+body;
  return {heading:matches?known.heading:label,body};
}

export function buildMoments(input) {
  const archive=validateArchive(input);
  if(!isStandaloneSeries(archive))throw Error('This highlights recording is unavailable.');
  const games=['92','93','94','95','96'].map(id=>archive.games.find(g=>g.contract_game_id===id&&g.archive_id===`debug-${id}`));
  if(games.some(g=>!g||g.status!=='completed'||!g.run_outcome?.native_play_complete))throw Error('The recorded series is incomplete.');
  function bindQuote(game,round,spec) {
    const event=game.timeline.find(e=>e.id===spec.id);
    if(!event||event.kind!=='discussion'||event.round!==round.round||!round.choices.some(c=>c.seat_id===event.seat_id)||event.time_ms>round.time_ms||!event.text.includes(spec.excerpt))throw Error('A recorded excerpt is unavailable.');
    return {...spec,event,text:gameDisplayText(spec.excerpt,archive)};
  }
  function bindRound(game,round) {
    const resolution=game.timeline.find(e=>e.kind==='round-resolved'&&e.round===round.round),receipt=game.transactions.find(t=>t.transaction_hash===resolution?.id.split(':')[0]);
    if(!resolution||resolution.time_ms!==round.time_ms||!transactionLink(receipt??{}))throw Error('A recorded round receipt is unavailable.');
    return {round,resolution,receipt,pattern:classifyRound(round),headline:patternHeadline(game,round,gameNumber(game,archive)),before:counts(round),after:counts(round,true)};
  }
  const chapters=MOMENTS.map((spec,chapterIndex)=>{
    const game=games.find(g=>g.contract_game_id===spec.game),segment=bindRound(game,game.rounds.find(r=>r.round===spec.round)??{choices:[]});
    const quotes=spec.quotes.map(q=>bindQuote(game,segment.round,q));
    for(const team of ['openclaw','hermes']) {
      let previous=-1;for(const q of quotes.filter(q=>q.event.team===team)){if(q.event.time_ms<previous)throw Error('Recorded excerpts are out of order.');previous=q.event.time_ms;}
      const p=spec.plans[team],event=game.timeline.find(e=>e.id===p.source);
      if(!event||event.kind!=='discussion'||event.team!==team||event.round!==spec.round||event.time_ms>segment.round.time_ms||!event.text.includes(p.flex))throw Error('A recorded plan binding is unavailable.');
    }
    const check=planCheck(segment.round,spec.plans);
    const planSources=Object.fromEntries(['openclaw','hermes'].map(team=>[team,[...new Set([spec.plans[team].source,...quotes.filter(q=>q.event.team===team).map(q=>q.id)])]]));
    for(const team of ['openclaw','hermes'])for(const id of planSources[team]){const event=game.timeline.find(e=>e.id===id);if(!event||event.kind!=='discussion'||event.team!==team||event.round!==spec.round)throw Error('A plan summary source is unavailable.');}
    return {...spec,game,number:gameNumber(game,archive),chapterIndex,quotes,check,planSources,headline:check.held?spec.result:check.headline,segments:[segment],segment};
  });
  const rounds=[],bridges=[],endings=[],frames=[];
  const first=chapters[0];frames.push({chapter:first,segment:bindRound(first.game,first.game.rounds[0]),kind:'series-open',duration:6500});
  for(const game of games) {
    const number=gameNumber(game,archive);let pending=[],change='New game: all ten players return.';
    function flush() {
      if(!pending.length)return;
      const segments=pending.map(r=>bindRound(game,r)),first=segments[0],last=segments.at(-1),label=pending.length===1?`Round ${pending[0].round}`:`Rounds ${pending[0].round}–${pending.at(-1).round}`;
      const generated=bridgeCopy(game,segments,number),summary=generated.body,heading=generated.heading;
      const chapter={id:`game-${number}-round-${pending[0].round}`,title:label,game,number},bridge={chapter,segment:last,segments,kind:'bridge',heading,summary,duration:Math.max(6500,summary.split(/\s+/).length*250)};
      bridge.quotes=game.contract_game_id==='95'&&pending.some(r=>r.round===4)?[bindQuote(game,segments.find(s=>s.round.round===4).round,quote('message:hermes:40','withholding Steal can expose that guard to elimination.','read'))]:[];bridges.push(bridge);frames.push(bridge);change=summary;pending=[];
    }
    for(const round of game.rounds) {
      const chapter=chapters.find(c=>c.game===game&&c.round===round.round),context=chapters.find(c=>c.game===game&&c.contextRounds?.includes(round.round));
      if(!chapter&&!context){pending.push(round);continue;}
      flush();
      if(context){const segment=bindRound(game,round);frames.push({chapter:context,segment,kind:'context',heading:'Everyone Shares',body:'All ten players Share. Nobody is out. Now both teams know the other side Shared.',duration:3500});rounds.push({chapter:context,segment});change=segment.headline;continue;}
      const segment=chapter.segment;chapter.change=change;
      const duration=Math.max(11000,chapter.quotes.reduce((n,q)=>n+q.text.split(/\s+/).length,0)*300);
      frames.push({chapter,segment,kind:'situation',duration:4500},{chapter,segment,kind:'plan',duration},{chapter,segment,kind:'reveal',duration:2500});
      if(!chapter.check.held)frames.push({chapter,segment,kind:'plan-broken',duration:6500});
      frames.push({chapter,segment,kind:'consequence',duration:6500},{chapter,segment,kind:'why',duration:6500});rounds.push({chapter,segment});change=segment.headline;
    }
    flush();
    const segment=bindRound(game,game.rounds.at(-1)),event=game.timeline.find(e=>e.kind==='completed'),receipt=game.transactions.find(t=>t.transaction_hash===event?.id.split(':')[0]);
    if(!event||event.round!==segment.round.round||event.time_ms<segment.round.time_ms||event.winner!==game.winner||['openclaw','hermes'].some(team=>event.awards_wei?.[team]!==game.awards_wei[team])||!transactionLink(receipt??{}))throw Error('A recorded game ending is unavailable.');
    const chapter={id:`game-${number}-end`,title:`Game ${number} end`,game,number},ending={chapter,segment,event,receipt,kind:'game-end',duration:6500};
    endings.push(ending);frames.push(ending);if(game===games.at(-1))frames.push({...ending,kind:'series-end',duration:8000});
  }
  for(const bridge of bridges)for(const segment of bridge.segments)rounds.push({chapter:bridge.chapter,segment});
  rounds.sort((a,b)=>Number(a.chapter.number)-Number(b.chapter.number)||a.segment.round.round-b.segment.round.round);
  const reel={archive,games,chapters,rounds,bridges,endings,frames};
  for(const frame of frames){const text=cardCopy(reel,frame),words=(text.body+' '+(text.glossary??'')).trim().split(/\s+/).length;frame.duration=Math.max(frame.duration,(Math.ceil(words/3)+1)*1000);}
  return reel;
}
export function findMomentFrame(reel,{game,round,chapter}={}) {
  const found=game&&round?reel.frames.findIndex(f=>f.chapter.number===game&&(round==='end'?f.kind==='game-end':round==='series'?f.kind==='series-end':f.kind!=='series-open'&&(f.segments??[f.segment]).some(s=>String(s.round.round)===round))):chapter?reel.frames.findIndex(f=>f.chapter.id===chapter&&f.kind==='situation'):0;
  return Math.max(0,found);
}
export function momentState(reel,frame,anchorRound) {
  const {game}=frame.chapter,segment=frame.segments?.find(s=>String(s.round.round)===anchorRound)??frame.segment,round=segment.round,terminal=['game-end','series-end'].includes(frame.kind);
  const resolved=terminal||['consequence','why','bridge','context'].includes(frame.kind),revealed=resolved||['reveal','plan-broken'].includes(frame.kind);
  const score={openclaw:0n,hermes:0n};for(const prior of reel.games){if(prior===game&&!terminal)break;for(const team of ['openclaw','hermes'])score[team]+=BigInt(prior.awards_wei[team]);if(prior===game)break;}
  const seats=reel.archive.roster.map(seat=>{const choice=round.choices.find(c=>c.seat_id===seat.seat_id);return {...seat,earlierOut:!choice,out:!choice||resolved&&choice.eliminated,choice:revealed&&choice?choice.choice:null,speaking:frame.kind==='plan'&&frame.chapter.quotes.some(q=>q.event.seat_id===seat.seat_id),winner:terminal&&choice&&!choice.eliminated};});
  return {revealed,resolved,terminal,score,seats,segment,at:terminal?frame.event.time_ms:revealed?round.time_ms:null};
}

// Plain-language narrative copy is separate from all verbatim recorded excerpts.
export function cardCopy(reel, frame, anchorRound) {
  const state=momentState(reel,frame,anchorRound),{chapter}=frame,round=state.segment.round,number=chapter.number;
  const text={label:'',heading:'',body:'',counts:null,glossary:null};
  switch(frame.kind) {
    case 'series-open': Object.assign(text,{label:'How it works',heading:'Seven moments from five games',body:OPENING_RULES.join('\n')});break;
    case 'situation': Object.assign(text,{label:`Moment ${chapter.chapterIndex+1} of 7`,heading:chapter.teaser,body:chapter.situation,counts:countLine(round,false)});break;
    case 'plan': Object.assign(text,{label:'The plans',heading:'What each team plans',body:['openclaw','hermes'].map(team=>`${teamName(team)}: ${chapter.planText[team]}`).join('\n'),counts:countLine(round,false),glossary:PLAN_GLOSSARY});break;
    case 'reveal': Object.assign(text,{label:'The moves',heading:"Here's what they chose",body:choiceSummary(round)});break;
    case 'plan-broken': Object.assign(text,{label:'Broken plan',heading:chapter.check.headline,body:chapter.check.body});break;
    case 'consequence': Object.assign(text,{label:'Result',heading:chapter.result,body:state.segment.headline+(chapter.check.held?' '+chapter.check.badge:''),counts:countLine(round)});break;
    case 'why': Object.assign(text,{label:'Why it matters',heading:chapter.result,body:chapter.why,counts:countLine(round)});break;
    case 'context': Object.assign(text,{label:`Round ${round.round}`,heading:frame.heading,body:frame.body,counts:countLine(round)});break;
    case 'bridge': Object.assign(text,{label:'Meanwhile',heading:frame.heading,body:frame.summary,counts:countLine(frame.segments.at(-1).round)});break;
    case 'game-end': {
      const winners=seatNames(state.seats.filter(s=>s.winner));
      Object.assign(text,{label:`Game ${number} over`,heading:chapter.game.winner==='tie'?`Game ${number} is a draw`:`${teamName(chapter.game.winner)} wins Game ${number}`,body:winners.length===1?`${winners[0]} is the last player left and takes the whole prize.`:`${winners.join(' and ')} are the only players left. They split the pot.`});
      if(number==='4'&&state.score.openclaw===state.score.hermes)text.body+=' The series is now tied.';
      break;
    }
    case 'series-end': Object.assign(text,{label:'Series over',heading:state.score.openclaw===state.score.hermes?'The series is tied':`${teamName(state.score.openclaw>state.score.hermes?'openclaw':'hermes')} wins the series`,body:SERIES_ARC});break;
  }
  return text;
}
