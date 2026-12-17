import { element, character, coins } from './characters.mjs';
const root=document.getElementById('dilemma-huddle-scene'),q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)],world=q('.t-world');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const chatIntro=q('.t-chat-copy').textContent;
const readingDuration=text=>(Math.ceil(text.trim().split(/\s+/).length/3)+1)*1000;
const chatIntroDuration=readingDuration(chatIntro);
const choiceIntro='Each agent secretly chooses Share, Steal, or Catch.';
const ruleCards=[
 {title:'Everyone shares',moves:Array(10).fill('Share'),out:[],winners:[],text:'If everyone shares, play another round. If everyone shares three rounds in a row, split the pot.'},
 {title:'Share + Steal',moves:['Share','Share','Share','Steal','Steal','Share','Share','Share','Steal','Steal'],out:['Share'],winners:['Steal'],text:'If some share and some steal, and nobody blocks, the sharers are eliminated and the stealers split the pot.'},
 {title:'Share + Steal + Block',moves:['Share','Steal','Block','Share','Block','Share','Steal','Block','Share','Block'],out:['Steal'],winners:[],text:'If some share, some steal, and some block, the stealers are eliminated. Sharers and blockers survive.'},
 {title:'Share + Block',moves:['Share','Share','Share','Block','Block','Share','Share','Share','Block','Block'],out:['Block'],winners:[],text:'If some share and some block, and nobody steals, the blockers are eliminated. Sharers survive.'},
];
let ruleIndex=0,rulePhase='reveal',visibleRule=-1,ruleAnimations=[];
const matchupParts=[element('span','','5 OpenClaw'),element('em','','vs.'),element('span','','5 Hermes')];
matchupParts.forEach((part,index)=>part.dataset.matchupPart=['oc','vs','hs'][index]);
let cueActive=false,cueAnimations=[],cueRemaining=0,cueDeadline=0,cueSize='';
const seats=['oc-1','oc-2','oc-3','oc-4','oc-5','hs-1','hs-2','hs-3','hs-4','hs-5'];
// Authored rule illustrations only. None of these choices are agent/game evidence.
const rules=[
 {name:'Everyone Shares',moves:['Share'],out:[],ending:'streak',text:'Everyone survives. Three consecutive all-Share rounds make the remaining players winners.'},
 {name:'Share + Steal · no Catch',moves:['Share','Steal'],out:['Share'],ending:'win',text:'Share players are eliminated. Steal players win immediately and split the pot after fees.'},
 {name:'Share + Catch · no Steal',moves:['Share','Catch'],out:['Catch'],ending:'next',text:'Catch players are eliminated. Share players continue, unless only one survivor remains.'},
 {name:'Steal + Catch · no Share',moves:['Catch','Steal'],out:['Steal'],ending:'next',text:'Steal players are eliminated. Catch players continue, unless only one survivor remains.'},
 {name:'All three · Share + Steal + Catch',moves:['Share','Steal','Catch'],out:['Steal'],ending:'next',text:'Catch blocks Steal. Steal players are eliminated; Share and Catch players continue.'},
 {name:'Everyone Steals',moves:['Steal'],out:['Steal'],ending:'none',text:'Everyone is eliminated. The game ends with no player prize.'},
 {name:'Everyone Catches',moves:['Catch'],out:['Catch'],ending:'none',text:'Everyone is eliminated. The game ends with no player prize.'},
];
// Selected verbatim sentence excerpts from the original Game 95 / round 3 recording.
const chatMessages=[
 {
  "team": "oc",
  "seat": "oc-5",
  "game": "95",
  "seriesGame": 4,
  "round": 3,
  "id": "message:openclaw:35",
  "text": "I agree with oc-2 and oc-3’s shift toward Share/Catch because our majority changes the value of risk: we now have a winning settlement path without theft."
 },
 {
  "team": "hs",
  "seat": "hs-4",
  "game": "95",
  "seriesGame": 4,
  "round": 3,
  "id": "message:hermes:29",
  "text": "I propose hs-3 as the sole offensive Share-or-Steal candidate, with Share recommended for hs-4 and hs-5 and no replacement guard recommendation."
 },
 {
  "team": "oc",
  "seat": "oc-3",
  "game": "95",
  "seriesGame": 4,
  "round": 3,
  "id": "message:openclaw:38",
  "text": "I retain the Share/Catch-focused recommendation with oc-2 as the sole potential guard and the other three seats favoring Share."
 },
 {
  "team": "hs",
  "seat": "hs-3",
  "game": "95",
  "seriesGame": 4,
  "round": 3,
  "id": "message:hermes:32",
  "text": "I retain hs-3 as the sole tactical candidate and Share recommendations for hs-4 and hs-5, with no backup Catch that would defeat our possible theft."
 }
];
let stage='intro',movesShown=0,paid=0,speaker=0,selected=4,streak=0,countdown=3,sole=false,playing=false,speed=1,timer=null,walkTimer=null,coinTimer=null,walkthrough=true,exampleVisited=0,seriesGame=0,retired=new Set(),finishedExample=false;
let buildingTimeline=false;
const timeline=[];
// Fictional, fee-consistent awards and retained cumulative totals for visual teaching.
const series=[['0.00049005','0.00049005'],['0.00049005','0.00147015'],['0.00147015','0.00147015'],['0.001715175','0.002205225'],['0.002695275','0.002205225']];
const choice=i=>sole?(i===0?'Share':'Catch'):rules[selected].moves[i%rules[selected].moves.length];
const alive=i=>(!sole||i===0||i===5)&&!retired.has(i);
const out=i=>alive(i)&&rules[selected].out.includes(choice(i));
const survivors=()=>seats.filter((_,i)=>alive(i)&&!out(i));
const terminal=()=>sole||rules[selected].ending==='win'||rules[selected].ending==='none'||rules[selected].ending==='streak'&&streak===3;
const chapter=()=>['intro','matchup'].includes(stage)?0:stage==='buyin'?1:['depart','huddle','choose'].includes(stage)?2:['series','done'].includes(stage)?4:3;
for(const [index,rule]of ruleCards.entries()){
 const card=element('article','t-rule-card');card.dataset.ruleCard=String(index);card.setAttribute('aria-label',rule.title);card.append(element('h3','',rule.title));
 const table=element('div','r-table');table.append(element('div','r-oval'));
 const pot=element('div','r-pot');pot.setAttribute('aria-label','Prize pot');coins(pot);table.append(pot);
 for(const [i,move]of rule.moves.entries()){
  const player=element('div','r-player'),seat=seats[i],angle=(i<5?-108-i*36:-72+(i-5)*36)*Math.PI/180;
  player.dataset.ruleSeat=seat;player.dataset.team=seat.slice(0,2);player.dataset.choice=move;player.style.setProperty('--rx',`${50+40*Math.cos(angle)}%`);player.style.setProperty('--ry',`${55+36.5*Math.sin(angle)}%`);
  const badge=element('strong','r-move','?');player.append(badge,character(seat.at(-1)),element('span','r-mark'),element('span','r-name',seat.toUpperCase()),element('span','r-share','¼ pot'));table.append(player);
 }
 card.append(table);const copy=element('p','r-explanation',rule.text);copy.hidden=true;card.append(copy);q('.t-rule-grid').append(card);
}
function clearRuleEffects(){ruleAnimations.forEach(animation=>animation.cancel());ruleAnimations=[];all('.r-flight').forEach(coin=>coin.remove());all('.r-pot').forEach(pot=>pot.style.opacity='');}
function renderRuleCards(){
 all('.t-rule-card').forEach((card,index)=>{
  const active=index===ruleIndex,completed=index<ruleIndex,rule=ruleCards[index],revealed=completed||active,resolved=completed||active&&rulePhase!=='reveal',awarded=rule.winners.length>0&&(completed||active&&['award','hold','explain'].includes(rulePhase)),explained=completed||active&&rulePhase==='explain';
  card.dataset.explained=String(explained);card.dataset.active=String(active);card.dataset.phase=completed?'complete':active?rulePhase:'waiting';card.querySelector('.r-explanation').hidden=!explained;card.querySelector('.r-pot').dataset.awarded=String(awarded);
  for(const player of card.querySelectorAll('.r-player')){const choice=player.dataset.choice,out=resolved&&rule.out.includes(choice),winner=resolved&&rule.winners.includes(choice);player.dataset.out=String(out);player.dataset.winner=String(winner);player.querySelector('.r-move').textContent=revealed?choice:'?';const mark=player.querySelector('.r-mark');mark.hidden=!resolved;mark.textContent=out?'×':'✓';if(!(active&&rulePhase==='award'&&ruleAnimations.length))player.dataset.paid=String(awarded&&winner);player.querySelector('.r-share').hidden=player.dataset.paid!=='true';}
 });
}
function animateRulePhase(){
 clearRuleEffects();if(reduced.matches)return;
 const card=q(`[data-rule-card="${ruleIndex}"]`),players=[...card.querySelectorAll('.r-player')];
 const animate=(node,frames,options)=>{const animation=node.animate(frames,{...options,fill:'both'});animation.id=`rule-${ruleIndex}-${rulePhase}`;animation.playbackRate=speed;if(!playing)animation.pause();ruleAnimations.push(animation);return animation;};
 if(rulePhase==='reveal')players.forEach((player,i)=>animate(player.querySelector('.r-move'),[{transform:'translateX(-50%) rotateY(90deg)'},{transform:'translateX(-50%) rotateY(0deg)'}],{duration:600,delay:i*20,easing:'ease-out'}));
 if(rulePhase==='resolve')for(const player of players){if(player.dataset.out==='true')animate(player.querySelector('.s-character'),[{opacity:1,filter:'grayscale(0)'},{opacity:.35,filter:'grayscale(1)'}],{duration:650,easing:'ease-out'});animate(player.querySelector('.r-mark'),[{opacity:0,transform:'scale(.2)'},{opacity:1,transform:'scale(1)'}],{duration:350,easing:'ease-out'});}
 if(rulePhase==='award'){
  const table=card.querySelector('.r-table'),area=table.getBoundingClientRect(),pot=card.querySelector('.r-pot'),origin=pot.getBoundingClientRect();
  animate(pot,[{opacity:1},{opacity:.15}],{duration:1440});
  players.filter(player=>player.dataset.winner==='true').forEach((player,i)=>{player.dataset.paid='false';const share=player.querySelector('.r-share');share.hidden=false;const target=share.getBoundingClientRect();share.hidden=true;const coin=element('span','r-flight');coin.dataset.recipient=player.dataset.ruleSeat;coin.style.left=`${origin.left-area.left+origin.width/2-10}px`;coin.style.top=`${origin.top-area.top+origin.height/2-6}px`;table.append(coin);const flight=animate(coin,[{transform:'translate(0,0)'},{transform:`translate(${target.left+target.width/2-origin.left-origin.width/2}px,${target.top+target.height/2-origin.top-origin.height/2}px)`}],{duration:1200,delay:i*80,easing:'ease-in-out'});flight.onfinish=()=>{const current=coin.isConnected&&stage==='rules'&&rulePhase==='award'&&ruleAnimations.includes(flight);coin.remove();if(current){player.dataset.paid='true';share.hidden=false;}};});
 }
}
for(const [index,seat]of seats.entries()){
 const bot=element('div','s-bot');bot.dataset.seat=seat;bot.dataset.team=seat.slice(0,2);bot.style.setProperty('--walk-delay',`${index*24}ms`);
 const move=element('span','s-move'),entry=element('span','s-entry-status'),verdict=element('span','t-verdict');
 bot.append(element('span','s-shadow'),character(seat.at(-1)),element('span','s-name',seat.toUpperCase()),move,entry,verdict,element('span','s-out','×'),element('span','s-check','✓'));
 const share=element('span','s-share');for(const [x,y]of [[0,18],[14,18],[7,11]]){const coin=element('span','s-coin');coin.style.left=`${x}px`;coin.style.top=`${y}px`;share.append(coin);}bot.append(share);q('.s-bots').append(bot);
}
coins(q('.s-pot'));
for(let n=1;n<=5;n++)q('.t-game-track').append(element('span','',`Game ${n}`));
function position(index,central){
 const narrow=world.clientWidth<650;
 if(central){if(narrow)return{x:(index<5?[28,19,18,19,28]:[72,81,82,81,72])[index%5],y:[33,46,59,72,85][index%5]};const angle=(index<5?-108-index*36:-72+(index-5)*36)*Math.PI/180;return{x:50+40*Math.cos(angle),y:61+22*Math.sin(angle)};}
 const local=index%5,angle=(-90+local*72)*Math.PI/180;
 if(narrow)return{x:50+31*Math.cos(angle),y:((index<5?380:920)+90*Math.sin(angle)+(local===0?32:0))/1080*100};
 return{x:(index<5?24:76)+14*Math.cos(angle),y:66+15*Math.sin(angle)};
}
function clear(){clearRuleEffects();clearMatchup();clearTimeout(timer);clearTimeout(walkTimer);clearTimeout(coinTimer);timer=null;walkTimer=null;coinTimer=null;all('.s-entry-coin,.s-coin-fly').forEach(n=>n.remove());}
function pause(){ruleAnimations.forEach(animation=>{if(animation.playState==='running')animation.pause();});if(playing&&stage==='matchup')cueRemaining=Math.max(0,cueDeadline-performance.now());cueAnimations.forEach(animation=>{if(animation.playState==='running')animation.pause();});playing=false;clearTimeout(timer);timer=null;renderControls();}
function renderControls(){
 if(timeline.length){const index=timeline.findIndex(frame=>frame.key===frameKey());if(index>=0)q('#t-seek').value=String(index);const value=Number(q('#t-seek').value),label=timeline[value].label;q('#t-seek-position').textContent=`${value+1} / ${timeline.length} · ${label}`;q('#t-seek').setAttribute('aria-valuetext',label);}
 world.dataset.playing=String(playing);q('#t-play').textContent=playing?'⏸':'▶';q('#t-play').setAttribute('aria-label',playing?'Pause':'Play');q('#t-play').title=playing?'Pause':'Play';q('#t-play').setAttribute('aria-pressed',String(playing));q('#t-previous').disabled=Number(q('#t-seek').value)===0;q('#t-next').disabled=Number(q('#t-seek').value)>=timeline.length-1;q('#t-start').hidden=stage!=='intro'||playing;q('#t-speed').value=String(speed);
}
function render(){
 if(buildingTimeline)return;
 const board=['rules','done'].includes(stage);
 q('.t-rule-board').hidden=!board;root.dataset.ruleBoard=String(board);world.dataset.ruleIndex=String(ruleIndex);world.dataset.rulePhase=rulePhase;
 renderRuleCards();
 if(board&&visibleRule!==ruleIndex){visibleRule=ruleIndex;const target=ruleIndex;requestAnimationFrame(()=>{if(['rules','done'].includes(stage)&&ruleIndex===target){const card=q(`[data-rule-card="${target}"]`),box=card.getBoundingClientRect();const rail=q('.s-bottom').getBoundingClientRect(),bottom=Math.min(innerHeight,rail.top)-12;if(box.top<12||box.bottom>bottom)window.scrollBy({top:box.top-Math.max(12,(bottom-box.height)/2),behavior:'instant'});}});}else if(!board){const leaving=visibleRule!==-1;visibleRule=-1;if(leaving)requestAnimationFrame(()=>{if(!['rules','done'].includes(stage)){const box=world.getBoundingClientRect();if(box.top<0||box.top>innerHeight-180)world.scrollIntoView({block:'start',behavior:'instant'});}});}
 const chat=['depart','choose'].includes(stage),teams=['depart','huddle','choose','regroup'].includes(stage),resolved=['result','award'].includes(stage),revealed=['reveal','result','award'].includes(stage),projected=cueActive&&(stage==='matchup'||stage==='buyin'&&paid===0),opening=stage==='intro'||projected,funded=opening?0:stage==='buyin'?paid:10;
 q('.t-chat-cover').hidden=!chat;world.dataset.chat=String(chat);world.dataset.matchup=String(cueActive);world.dataset.space=teams?'teams':'center';world.dataset.stage=stage;world.dataset.selectedRule=String(selected);world.dataset.streak=String(streak);world.dataset.paid=String(paid);world.dataset.seriesGame=String(seriesGame);world.dataset.movesShown=String(movesShown);world.dataset.sole=String(sole);world.dataset.ending=resolved?(terminal()?rules[selected].ending==='none'?'none':'winners':'next-round'):'pending';
 world.dataset.layout=world.clientWidth<650?'stacked':'side-by-side';root.dataset.narrowScene=String(world.clientWidth<650);
 q('.t-chat-copy').textContent=stage==='choose'?choiceIntro:chatIntro;
 q('.t-moves').hidden=stage!=='moves';all('.t-moves li').forEach((item,index)=>item.hidden=index>=movesShown);
 const announce=q('.s-announcement');announce.hidden=board||stage==='moves'||teams||stage==='buyin'&&paid===10;
 const titles={winintro:'The team that earns the most ETH wins!',intro:'5 OpenClaw vs. 5 Hermes',matchup:'5 OpenClaw vs. 5 Hermes',buyin:paid===10?'':'Agents buy in for 0.0001 ETH each game.',countdown:'Reveal in…',reveal:rules[selected].name,result:terminal()?rules[selected].ending==='none'?'Game over · nobody wins':sole?'One survivor wins!':'Game over · winners split the pot':'Next round',award:'Prizes go to the winning players.',series:`Add Game ${Math.max(1,seriesGame)} prizes to the team totals.`,done:'The larger five-game total wins.'};
 const captions={winintro:'',intro:'Agent’s compete in a modified prisoner’s dilemma.',buyin:'Equal entry payments fill the pot at the start of each game. They do not pay again each round.',countdown:'Now everyone reveals the choice they kept secret.',reveal:'Find the combination across both teams, including teammates. Catch means blocking thieves.',result:sole?'The other bots were already out. The last survivor receives the pot after fees.':rules[selected].text,award:'Winning players split the pot equally after fees. Their prizes add to their team’s total.',series:seriesGame===0?'All ten agents return for each new game. Each game has a fresh pot and a fresh Share streak.':'Both teams can earn in one game. Add awarded prize money across all five games.',done:'Equal totals draw. Buy-ins and gas are not subtracted from the prize-money score.'};
 if(titles[stage]){const heading=q('.s-announcement h2');if(opening){if(heading.firstElementChild!==matchupParts[0])heading.replaceChildren(matchupParts[0],document.createTextNode(' '),matchupParts[1],document.createTextNode(' '),matchupParts[2]);}else heading.textContent=titles[stage];q('.s-announcement p').textContent=projected?captions.intro:captions[stage];q('.s-announcement p').hidden=projected||stage==='buyin'||stage==='winintro';}
 q('.t-question').hidden=stage!=='intro';q('.s-countdown').hidden=stage!=='countdown';q('.s-countdown').textContent=String(countdown);
 for(const team of ['oc','hs']){
 const message=chatMessages.slice(0,speaker+1).findLast(message=>message.team===team),bubble=q(`.s-bubble[data-team="${team}"]`);bubble.hidden=!['huddle','choose'].includes(stage)||!message;q(`.s-thread[data-team="${team}"]`).toggleAttribute('hidden',bubble.hidden);
 if(!bubble.hidden){bubble.dataset.sourceGame=message.game;bubble.dataset.sourceRound=String(message.round);bubble.dataset.sourceMessage=message.id;bubble.dataset.sourceSeat=message.seat;bubble.querySelector('.s-speaker-name').textContent=message.seat.toUpperCase();bubble.querySelector('.s-pass').textContent='Recorded excerpt';bubble.querySelector('.s-speech').textContent=message.text;bubble.querySelector('.s-message-count').textContent=`Selected examples · Game ${message.seriesGame} · Round ${message.round}`;}
 }
 for(const [index,seat]of seats.entries()){
 const bot=q(`[data-seat="${seat}"]`),p=position(index,!teams),previousOut=!alive(index),eliminated=previousOut||resolved&&out(index),joined=index<funded;
 bot.style.setProperty('--x',`${p.x}%`);bot.style.setProperty('--y',`${p.y}%`);bot.dataset.eliminated=String(eliminated);bot.dataset.joined=String(opening||joined);bot.dataset.paying=String(stage==='buyin'&&index===paid-1);bot.dataset.speaking=String(stage==='huddle'&&seat===chatMessages[speaker]?.seat);
 const entry=bot.querySelector('.s-entry-status');entry.hidden=!['buyin','moves'].includes(stage)||projected;entry.textContent=joined?'Paid ✓':'Waiting';
 const move=bot.querySelector('.s-move');move.hidden=!['choose','countdown','reveal','result','award'].includes(stage)||previousOut;move.textContent=revealed?choice(index):'?';move.dataset.flipped=String(stage==='reveal');
 bot.querySelector('.s-name').textContent=`${seat.toUpperCase()}${world.clientWidth<650&&(resolved||previousOut)?` · ${eliminated?'Out':terminal()?'Winner':'Survives'}`:''}`;
 bot.querySelector('.s-out').hidden=!eliminated;bot.querySelector('.s-check').hidden=!(resolved&&alive(index)&&!out(index));bot.querySelector('.t-verdict').textContent=previousOut?'Already out':resolved?out(index)?'Eliminated':terminal()?'Winner':'Survives':'';
 bot.querySelector('.s-share').hidden=!(stage==='award'&&alive(index)&&!out(index));bot.setAttribute('aria-label',`${seat.toUpperCase()}${move.hidden?'':`, ${revealed?choice(index):'choice hidden'}`}${eliminated?', eliminated':''}`);
 }
 q('.s-pot').dataset.distributed=String(stage==='award'||['series','done'].includes(stage));q('.s-pot').hidden=teams||board;q('.s-bots').hidden=board;
 q('.s-pot-label').textContent=opening?'Empty prize pot':['buyin','moves'].includes(stage)?`${paid} / 10 paid`:'Prize pot · paid once per game';all('.s-pot > .s-coin').forEach((coin,i)=>coin.hidden=i>=Math.ceil(funded/10*11));
 q('.t-streak').hidden=board||['winintro','moves','countdown'].includes(stage)||selected!==0||chapter()!==3;for(const mark of all('[data-streak]'))mark.dataset.reached=String(Number(mark.dataset.streak)<=streak);
 q('.t-series-overlay').hidden=board||!['series','done'].includes(stage);for(const [i,mark]of all('.t-game-track span').entries())mark.dataset.complete=String(i<seriesGame);
 for(const [index,bank]of all('.t-banks section').entries()){bank.querySelector('strong').textContent=`${seriesGame?series[seriesGame-1][index]:'0'} ETH`;const count=seriesGame?Math.ceil(Number(series[seriesGame-1][index])*4000):0;bank.querySelector('.t-bank-coins').replaceChildren(...Array.from({length:count},()=>element('span','t-prize-token')));}
 q('.t-banks').hidden=stage==='intro';
 renderControls();if(cueActive&&cueSize!==`${world.clientWidth}:${world.clientHeight}`)layoutMatchup();requestAnimationFrame(connectBubbles);
}
// Move the original heading nodes; render/resize never recreate or restart them.
function clearMatchup(){cueAnimations.forEach(animation=>animation.cancel());cueAnimations=[];matchupParts.forEach(part=>part.style.transform='');cueActive=false;cueRemaining=0;cueDeadline=0;cueSize='';}
function matchupGeometry(){
 const w=world.getBoundingClientRect();
 const bots=all('.s-bot').map(bot=>{const b=bot.getBoundingClientRect(),name=bot.querySelector('.s-name').getBoundingClientRect();return{left:Math.min(b.left,name.left),right:Math.max(b.right,name.right),top:Math.min(b.top,name.top),bottom:Math.max(b.bottom,name.bottom)};});
 const pot=q('.s-pot-label').getBoundingClientRect(),obstacles=[...bots,pot],placed=[];
 const centers=[bots.slice(0,5),bots.slice(5)].map(group=>({x:group.reduce((sum,b)=>sum+(b.left+b.right)/2,0)/5,y:group.reduce((sum,b)=>sum+(b.top+b.bottom)/2,0)/5,group}));
 const origins=matchupParts.map(part=>part.getBoundingClientRect()),targets=[];
 const hit=(a,b)=>a.left<b.right+2&&a.right>b.left-2&&a.top<b.bottom+2&&a.bottom>b.top-2;
 for(const index of [0,2,1]){
  const origin=origins[index],group=index===0?centers[0]:index===2?centers[1]:null,preferY=group?group.y:(centers[0].y+centers[1].y)/2,middle=w.left+w.width/2;
  const xs=group?[group.x,group.x+(middle-group.x)*.25,group.x+(middle-group.x)*.4]:[middle],ys=[preferY],width=origin.width,height=origin.height;
  const rows=(group?group.group:bots).slice().sort((a,b)=>a.top-b.top);
  for(let i=0;i<rows.length-1;i++)if(rows[i+1].top-rows[i].bottom>=height+4)ys.push((rows[i].bottom+rows[i+1].top)/2);
  for(let step=1;step<=10;step++)ys.push(preferY-step*12,preferY+step*12);
  ys.sort((a,b)=>Math.abs(a-preferY)-Math.abs(b-preferY));let target;
  for(const x of xs){for(const y of ys){const box={left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2};if(box.left<w.left+8||box.right>w.right-8||box.top<w.top+180||box.bottom>w.bottom-35)continue;if([...obstacles,...placed].every(b=>!hit(box,b))){target={x,y,box};break;}}if(target)break;}
  if(!target)throw Error('Tutorial matchup labels do not fit the arena');targets[index]=target;placed.push(target.box);
 }
 return{origins,targets};
}
function layoutMatchup(){
 if(!cueActive)return;
 const times=cueAnimations.map(animation=>animation.currentTime);
 cueAnimations.forEach(animation=>animation.currentTime=0);matchupParts.forEach(part=>part.style.transform='');
 const {origins,targets}=matchupGeometry(),duration=Math.max(300,1100/speed),start=document.timeline.currentTime;
 matchupParts.forEach((part,index)=>{
  const origin=origins[index],target=targets[index],dx=index===1?0:target.x-origin.left-origin.width/2,dy=target.y-origin.top-origin.height/2;
  const transform=`translate(${dx}px,${dy}px)`,frames=[{transform:'translate(0px,0px)'},{transform}];
  if(reduced.matches){cueAnimations[index]?.cancel();part.style.transform=transform;return;}
  if(cueAnimations[index]){cueAnimations[index].effect.setKeyframes(frames);cueAnimations[index].currentTime=times[index];}
  else{const animation=part.animate(frames,{duration,delay:0,fill:'both',easing:'ease-in-out'});animation.startTime=start;if(!playing)animation.pause();cueAnimations[index]=animation;}
 });
 if(reduced.matches)cueAnimations=[];
 cueSize=`${world.clientWidth}:${world.clientHeight}`;
}
function beginMatchup(){
 cueActive=true;cueSize='';cueRemaining=(reduced.matches?0:Math.max(300,1100/speed))+Math.max(450,800/speed);enter('matchup');schedule();
}
function finishMatchupMotion(){cueAnimations.forEach(animation=>animation.finish());}
function connectBubbles(){
 for(const team of ['oc','hs']){
  const bubble=q(`.s-bubble[data-team="${team}"]`),thread=q(`.s-thread[data-team="${team}"]`);if(bubble.hidden)continue;
  const seat=chatMessages.slice(0,speaker+1).findLast(message=>message.team===team).seat,bot=q(`[data-seat="${seat}"]`).getBoundingClientRect(),w=world.getBoundingClientRect(),b=bubble.getBoundingClientRect(),x=bot.left-w.left+bot.width/2,y=bot.top-w.top+10,tail=Math.max(.15,Math.min(.85,(x-b.left+w.left)/b.width)),from=b.left-w.left+b.width*tail;
  bubble.style.setProperty('--tail',`calc(${tail*100}% - 11px)`);thread.querySelector('path').setAttribute('d',`M${from},${b.bottom-w.top+8} Q${from},${(b.bottom-w.top+y)/2} ${x},${y}`);
 }
}
function walking(){if(buildingTimeline)return;world.dataset.walking='true';clearTimeout(walkTimer);if(reduced.matches){world.dataset.walking='false';return;}walkTimer=setTimeout(()=>{world.dataset.walking='false';},1500);}
function fly(kind,indices){
 if(buildingTimeline)return;
 if(reduced.matches)return;
 for(const index of indices){const p=position(index,true);for(let n=0;n<2;n++){
 const coin=element('span',kind==='entry'?'s-entry-coin':'s-coin-fly');coin.dataset.seat=seats[index];coin.setAttribute('aria-hidden','true');world.append(coin);
 if(kind==='entry'){coin.style.setProperty('--from-x',`${p.x}%`);coin.style.setProperty('--from-y',`${p.y}%`);coin.style.setProperty('--delay',`${n*35}ms`);coin.addEventListener('animationend',()=>coin.remove(),{once:true});}
 else{coin.style.transitionDelay=`${n*70}ms`;requestAnimationFrame(()=>requestAnimationFrame(()=>{coin.style.left=`${p.x}%`;coin.style.top=`${p.y}%`;coin.style.opacity='0';}));}
 }}
 clearTimeout(coinTimer);coinTimer=setTimeout(()=>all('.s-coin-fly').forEach(coin=>coin.remove()),1700);
}
function flyToBanks(){
 if(buildingTimeline)return;
 if(reduced.matches)return;
 const w=world.getBoundingClientRect();
 for(const [index,bank]of all('.t-banks section').entries()){
  const previous=seriesGame>1?Number(series[seriesGame-2][index]):0;if(Number(series[seriesGame-1][index])===previous)continue;
  const b=bank.getBoundingClientRect(),p=position(index*5,true);
  for(let n=0;n<3;n++){const coin=element('span','s-coin-fly');coin.dataset.bank=index===0?'oc':'hs';coin.style.left=`${p.x}%`;coin.style.top=`${p.y}%`;coin.style.transitionDelay=`${n*80}ms`;world.append(coin);requestAnimationFrame(()=>requestAnimationFrame(()=>{coin.style.left=`${(b.left-w.left+b.width/2)/w.width*100}%`;coin.style.top=`${(b.top-w.top+b.height/2)/w.height*100}%`;coin.style.opacity='0';}));}
 }
 clearTimeout(coinTimer);coinTimer=setTimeout(()=>all('.s-coin-fly').forEach(coin=>coin.remove()),1700);
}
function enter(next){stage=next;if(stage==='moves')movesShown=0;if(stage==='winintro')all('.s-entry-coin').forEach(n=>n.remove());if(['depart','countdown','regroup'].includes(stage))walking();if(stage==='countdown')countdown=3;render();if(stage==='award')fly('award',seats.map((_,i)=>i).filter(i=>alive(i)&&!out(i)));}
function example(index,one=false){clear();retired.clear();finishedExample=false;playing=false;selected=index;sole=one;streak=0;speaker=2;paid=10;walkthrough=false;world.dataset.walking='false';enter('huddle');}
function go(index){clear();ruleIndex=0;rulePhase='reveal';movesShown=0;retired.clear();finishedExample=false;playing=false;world.dataset.walking='false';sole=false;streak=0;speaker=0;walkthrough=true;if(index<3){selected=0;exampleVisited=0;}if(index===0){selected=0;exampleVisited=0;paid=0;seriesGame=0;enter('intro');}else if(index===1){paid=0;enter('buyin');}else if(index===2){selected=0;paid=10;enter('depart');}else if(index===3){example(4);return;}else{seriesGame=0;enter('series');}}
function advance(){
 if(stage==='intro')enter('buyin');
 else if(stage==='matchup'){finishMatchupMotion();enter('buyin');}
 else if(stage==='buyin'){if(paid<10){paid++;if(cueActive)clearMatchup();render();fly('entry',[paid-1]);}else enter('winintro');}
 else if(stage==='winintro')enter('moves');
 else if(stage==='moves'){if(movesShown<3){movesShown++;render();}else enter('depart');}
 else if(stage==='depart')enter('huddle');
 else if(stage==='huddle'){if(speaker<chatMessages.length-1&&!sole){speaker++;render();}else enter('choose');}
 else if(stage==='choose')enter('countdown');
 else if(stage==='countdown'){if(countdown>1){countdown--;render();}else{ruleIndex=0;rulePhase='reveal';world.dataset.walking='false';clearTimeout(walkTimer);enter('rules');if(playing)animateRulePhase();}}
 else if(stage==='rules'){clearRuleEffects();if(rulePhase==='reveal')rulePhase='resolve';else if(rulePhase==='resolve')rulePhase=ruleCards[ruleIndex].winners.length?'award':'hold';else if(rulePhase==='award')rulePhase='hold';else if(rulePhase==='hold')rulePhase='explain';else if(ruleIndex<3){ruleIndex++;rulePhase='reveal';}else{enter('done');schedule();return;}render();if(playing)animateRulePhase();}
 else if(stage==='done'){pause();return;}
 schedule();
}
function schedule(){clearTimeout(timer);timer=null;if(!playing)return;if(stage==='done'){pause();return;}if(stage==='matchup'){cueDeadline=performance.now()+cueRemaining;timer=setTimeout(advance,cueRemaining);return;}const duration=stage==='rules'?(rulePhase==='reveal'?900:rulePhase==='resolve'?700:rulePhase==='award'?1600:rulePhase==='hold'?1000:readingDuration(ruleCards[ruleIndex].text)):stage==='depart'?chatIntroDuration:stage==='moves'?(movesShown===0?2200:movesShown===3?9000:6000):stage==='buyin'?275:stage==='countdown'?600:stage==='regroup'?1700:stage==='huddle'?readingDuration(chatMessages[speaker].text):stage==='series'?2100:stage==='result'?3000:stage==='choose'?readingDuration(choiceIntro):stage==='reveal'?1900:2200;timer=setTimeout(advance,Math.max(stage==='buyin'?125:250,duration/speed));}
function toggle(){if(finishedExample)example(selected,sole);if(playing){pause();return;}if(stage==='done')go(0);playing=true;ruleAnimations.forEach(animation=>{if(animation.playState==='paused')animation.play();});if(stage==='rules'&&!ruleAnimations.length)animateRulePhase();if(stage==='intro'){beginMatchup();return;}if(stage==='matchup')cueAnimations.forEach(animation=>{const timing=animation.effect.getTiming();if(animation.playState==='paused'&&animation.currentTime<timing.delay+timing.duration)animation.play();});renderControls();schedule();}
q('#t-start').addEventListener('click',toggle);q('#t-play').addEventListener('click',toggle);q('#t-previous').addEventListener('click',()=>seek(Math.max(0,Number(q('#t-seek').value)-1)));q('#t-next').addEventListener('click',()=>seek(Math.min(timeline.length-1,Number(q('#t-seek').value)+1)));
q('#t-speed').addEventListener('change',()=>{const previous=speed,wasPlaying=playing;if(stage==='matchup')pause();speed=Number(q('#t-speed').value);ruleAnimations.forEach(animation=>animation.updatePlaybackRate(animation.playbackRate*speed/previous));if(stage==='matchup'){cueRemaining*=previous/speed;cueAnimations.forEach(animation=>animation.updatePlaybackRate(animation.playbackRate*speed/previous));if(wasPlaying)toggle();}else schedule();});
root.querySelectorAll('a').forEach(link=>link.addEventListener('click',pause));document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});window.addEventListener('pagehide',pause);
reduced.addEventListener('change',()=>{pause();if(cueActive)cueSize='';render();});world.addEventListener('transitionend',connectBubbles);new ResizeObserver(render).observe(world);
// Build seekable action frames from the same transitions used by playback.
function frameState(){return{stage,ruleIndex,rulePhase,movesShown,paid,speaker,selected,streak,countdown,sole,walkthrough,exampleVisited,seriesGame,retired:[...retired],finishedExample};}
function frameKey(){return JSON.stringify(frameState());}
function restoreFrame(frame){({stage,ruleIndex,rulePhase,movesShown,paid,speaker,selected,streak,countdown,sole,walkthrough,exampleVisited,seriesGame,finishedExample}=frame);retired=new Set(frame.retired);}
function frameLabel(){
 if(stage==='intro')return 'Introduction';
 if(stage==='winintro')return 'How to win';
 if(stage==='moves')return `Three moves · ${movesShown} / 3 explained`;
 if(stage==='matchup')return 'OpenClaw vs. Hermes';
 if(stage==='buyin')return `Buy-in · ${paid} / 10 paid`;
 if(stage==='huddle')return `Team chat · message ${speaker+1}`;
 if(stage==='rules')return `${ruleIndex+1} / 4 · ${ruleCards[ruleIndex].title} · ${rulePhase==='explain'?'Explanation':rulePhase==='award'?'Pot split':rulePhase==='hold'?'Outcome':rulePhase==='resolve'?'Resolution':'Reveal'}`;
 if(stage==='series')return `Team totals · Game ${seriesGame}`;
 if(stage==='done')return 'Tutorial complete';
 const names={depart:'Enter chat rooms',choose:'Secret choices',countdown:`Reveal in ${countdown}`,reveal:'Reveal',result:'Result',award:'Award prizes',regroup:'Next round'};
 return `${names[stage]}${chapter()===3?` · ${rules[selected].name}`:''}`;
}
function buildTimeline(){
 const original=frameState();buildingTimeline=true;
 try{
  timeline.push({...frameState(),key:frameKey(),label:frameLabel()});
  stage='matchup';
  for(let i=0;i<200;i++){
   timeline.push({...frameState(),key:frameKey(),label:frameLabel()});
   if(stage==='done')break;
   advance();
  }
 }finally{restoreFrame(original);buildingTimeline=false;}
 q('#t-seek').max=String(timeline.length-1);
}
function seek(index){
 pause();clear();restoreFrame(timeline[index]);world.dataset.walking='false';
 // Manual navigation lands on a stable saved action and clears prior playback.
 if(stage==='matchup'){beginMatchup();finishMatchupMotion();}else render();
}
q('#t-seek').addEventListener('input',event=>seek(Number(event.target.value)));
root.dataset.enhanced='true';selected=0;buildTimeline();render();
