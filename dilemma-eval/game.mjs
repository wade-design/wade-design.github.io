import { character, coins } from './characters.mjs';
import { animatedRecording, runOutcomeText, validateArchive, SERIES_GAMES, findArchiveGame, gameNumber, gameDisplayText } from './replay.mjs';

(async () => {
  const root=document.getElementById('dilemma-huddle-scene');
  const q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const gameId=location.pathname.match(/\/game\/(\d+)\/?$/)?.[1]??'1';
  if(gameId==='63'){location.replace('/dilemma-eval/game/1/');return;}
  const displayId=SERIES_GAMES[gameId]??gameId;
  if(gameId!==displayId)history.replaceState(null,'',`/dilemma-eval/game/${displayId}${location.search}${location.hash}`);
  q('#s-game-select').value=displayId;
  q('#s-game-select').addEventListener('change',()=>{location.assign(`/dilemma-eval/game/${q('#s-game-select').value}`);});
  let data,chain,archive;
  try {
    const response=await fetch('/dilemma-eval/games.json',{cache:'no-store',credentials:'omit',headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('Recording unavailable');
    archive=validateArchive(await response.json());
    const game=findArchiveGame(archive,gameId);
    if(!game||gameNumber(game,archive)!==displayId)throw new Error('Recording unavailable');
    ({data,chain}=animatedRecording(game));
  }catch{
    q('.s-load-status').textContent=`Game ${displayId} could not be loaded. Reload to try again or select another game.`;
    q('.s-bottom').hidden=true;q('.s-chain-record').hidden=true;return;
  }
  const transactions=chain.transactions,joins=transactions.filter(t=>t.action==='joined'),entryFee=BigInt(chain.entry_fee_wei);
  const roundNumbers=Object.keys(data.rounds).map(Number),lastRound=roundNumbers.at(-1),messageCount=roundNumbers.reduce((n,r)=>n+data.rounds[r].all.length,0);
  root.setAttribute('aria-label',`Game ${displayId} recorded replay`);root.dataset.game=String(data.game);
  q('.s-journey').setAttribute('aria-label',`Game ${displayId} playback steps`);
  q('.s-practice').textContent=data.game===63?'Recorded practice game':'Production native game';
  q(data.game===63?'[data-practice-nav]':'[data-production-nav]')?.setAttribute('aria-current','page');
  q('.s-run-outcome').textContent=runOutcomeText(data);q('.s-run-outcome').hidden=!data.run_outcome;
  root.dataset.longGame=String(lastRound>3);
  root.dataset.roundCount=String(lastRound);
  q('.s-chain-record summary span').textContent=`${transactions.length} recorded receipts · Base Sepolia`;
  const world=q('.s-world'),teams=['oc','hs'],bubbles=Object.fromEntries(teams.map(team=>[team,q(`.s-bubble[data-team="${team}"]`)]));
  const seats=['oc-1','oc-2','oc-3','oc-4','oc-5','hs-1','hs-2','hs-3','hs-4','hs-5'];
  let round=1,stage='create',joinedCount=0,messageIndex=0,messageIndices={oc:0,hs:0},nextTeam='oc',betweenMessages=false,inspected={oc:null,hs:null},countdown=3,awardsArrived=false,playing=false,speed=6,timer=null,walkTimer=null,coinTimer=null;
  const writerId=globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const coarse=matchMedia('(pointer: coarse)'),passes=['propose','respond','revise'];
  const settings={secondsPerMessage:6,speakerGapMs:450};
  const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const stacked=()=>world.clientWidth<(coarse.matches?1100:680);
  const chats=team=>data.rounds[round].all.filter(c=>c.seat.startsWith(team));
  const indexFor=team=>messageIndices[team];
  const canAdvance=team=>indexFor(team)<chats(team).length-1;
  const current=team=>inspected[team]??chats(team)[indexFor(team)];
  const inGap=team=>betweenMessages&&team===nextTeam;
  const awardFor=seat=>BigInt(data.awards_wei[seat]??'0');
  const formatEth=wei=>{const n=BigInt(wei),fraction=(n%1000000000000000000n).toString().padStart(18,'0').replace(/0+$/,'');return `${n/1000000000000000000n}${fraction?'.'+fraction:''}`;};
  const winners=()=>data.rounds[lastRound].choices.filter(c=>awardFor(c.seat)>0n);
  const winnerTitle=()=>data.winner==='tie'?'The teams draw!':data.winner==='hermes'?'Hermes wins!':data.winner==='none'?'No winners': 'OpenClaw wins!';
  const resolution=txRound=>transaction('resolve-and-complete',null,txRound)??transaction('round-resolved',null,txRound);
  const setup=()=>stage==='create'||stage==='join';
  const transaction=(action,actor,txRound)=>transactions.find(t=>t.action===action&&(!actor||t.actor===actor)&&(txRound===undefined||t.round===txRound));
  function receipt(tx,label){
    if(!tx||tx.transaction_url!==`https://sepolia.basescan.org/tx/${tx.transaction_hash}`||!/^0x[0-9a-f]{64}$/.test(tx.transaction_hash))throw new Error('Invalid recorded transaction');
    const link=make('a','s-tx-link cursor-interaction',label);link.href=tx.transaction_url;link.target='_blank';link.rel='noopener noreferrer';
    link.dataset.hash=tx.transaction_hash;link.dataset.action=tx.action;link.dataset.actor=tx.actor;link.dataset.round=String(tx.round);
    link.setAttribute('aria-label',`${label}, ${tx.actor==='operator'?'game operator':tx.actor.toUpperCase()}${tx.round?`, Round ${tx.round}`:''}, transaction on BaseScan`);
    link.addEventListener('click',pause);return link;
  }
  function setReceipts(container,items){
    const key=items.map(([tx,label])=>`${tx.transaction_hash}:${label}`).join('|');
    container.hidden=!items.length;
    if(container.dataset.receipts===key)return;
    container.dataset.receipts=key;container.replaceChildren(...items.map(([tx,label])=>receipt(tx,label)));
  }
  function save(){if(window.openai?.setWidgetState)window.openai.setWidgetState({modelContent:{mockup:'Animated huddles',round,stage},privateContent:{version:8,writerId,game:data.game,joinedCount,messageIndex,messageIndices:{...messageIndices},nextTeam,countdown,inspected:Object.fromEntries(teams.map(team=>[team,inspected[team]?{seat:inspected[team].seat,stage:inspected[team].stage}:null]))}}).catch(()=>{});}
  function clearTimers(){clearTimeout(timer);clearTimeout(walkTimer);clearTimeout(coinTimer);timer=null;walkTimer=null;coinTimer=null;all('.s-entry-coin').forEach(n=>n.remove());}
  function pause(){playing=false;clearTimeout(timer);timer=null;if(betweenMessages){betweenMessages=false;render();}else renderControls();save();}
  function inspectMessage(seat,pass){if(stage!=='huddle'||!data.rounds[round].all.some(c=>c.seat===seat&&c.stage===pass))return;inspected[seat.slice(0,2)]=data.rounds[round].all.find(c=>c.seat===seat&&c.stage===pass)??null;pause();render();}
  const steps=[{round:1,stage:'create',name:'Create game'},{round:1,stage:'join',name:'Join & fund pot'},...roundNumbers.flatMap(n=>[
    {round:n,stage:'huddle',name:'Strategize'},
    {round:n,stage:'gather',name:'Reveal & results'},
  ]),{round:lastRound,stage:'winner',name:'Game winner'}];
  const stepIndex=()=>stage==='create'?0:['join','depart'].includes(stage)?1:stage==='winner'?steps.length-1:2+(round-1)*2+(stage==='huddle'?0:1);
  for(const [index,step] of steps.entries()){
    const item=make('li',''),button=make('button','s-step cursor-interaction');button.type='button';button.dataset.step=String(index);
    button.append(make('span','s-step-round',index<2?'Opening':index===steps.length-1?'Finish':`Round ${step.round}`),make('span','s-step-name',step.name));
    button.setAttribute('aria-label',index<2||index===steps.length-1?step.name:`Round ${step.round}: ${step.name}`);
    button.addEventListener('click',()=>{reset(step.round,step.stage);});item.append(button);q('.s-steps').append(item);
  }
  for(const txRound of [0,...roundNumbers]){
    const group=make('section',''),heading=make('h3','',txRound?`Round ${txRound}`:'Create & join');group.append(heading);
    const operatorLinks=make('div','s-chain-operator');
    const operatorItems=txRound?[[transaction('advance-commit',null,txRound),'Open reveals'],[resolution(txRound),'Resolve round']]:[[transaction('created'),'Create game'],[transaction('advance-join'),'Start Round 1']];
    setReceipts(operatorLinks,operatorItems);group.append(operatorLinks);
    const table=make('table',''),caption=make('caption','',txRound?`Round ${txRound} agent transactions`:'Entry fee transactions');caption.hidden=true;table.append(caption);
    const head=make('thead',''),header=make('tr','');for(const label of txRound?['Agent','Commit','Reveal']:['Agent','Entry fee']){const th=make('th','',label);th.scope='col';header.append(th);}head.append(header);table.append(head);
    const body=make('tbody','');
    for(const seat of txRound?data.rounds[txRound].choices.map(c=>c.seat):joins.map(t=>t.actor)){
      const row=make('tr',''),name=make('th','',seat.toUpperCase());name.scope='row';row.append(name);
      for(const action of txRound?['commit','reveal']:['joined']){const cell=make('td','');cell.append(receipt(transaction(action,seat,txRound),txRound?'TX':`${formatEth(entryFee)} ETH`));row.append(cell);}
      body.append(row);
    }
    table.append(body);group.append(table);q('.s-chain-groups').append(group);
  }
  q('.s-chain-record').addEventListener('toggle',()=>{if(q('.s-chain-record').open)pause();});
  for(const [i,seat] of seats.entries()){
    const bot=make('div','s-bot');bot.dataset.seat=seat;bot.dataset.team=seat.slice(0,2);bot.dataset.speaking='false';bot.dataset.eliminated='false';bot.style.setProperty('--walk-delay',`${i*28}ms`);
    const hit=make('button','s-bot-hit cursor-interaction');hit.type='button';bot.append(hit);
    bot.append(make('span','s-shadow'));
    bot.append(character(seat.at(-1)),make('span','s-name',seat.toUpperCase()));
    bot.append(make('span','s-entry-status'),make('div','s-receipts'));
    const move=make('span','s-move');move.hidden=true;bot.append(move);
    const out=make('span','s-out','×');out.hidden=true;out.setAttribute('aria-hidden','true');bot.append(out);
    const check=make('span','s-check','✓');check.hidden=true;check.setAttribute('aria-hidden','true');bot.append(check);
    const share=make('span','s-share');share.hidden=true;share.setAttribute('aria-hidden','true');
    for(const [x,y] of [[0,18],[14,18],[7,11],[7,4]]){const coin=make('span','s-coin');coin.style.left=`${x}px`;coin.style.top=`${y}px`;share.append(coin);}bot.append(share);
    hit.addEventListener('click',()=>inspectMessage(seat,current(seat.slice(0,2))?.stage));
    const messages=make('div','s-messages');messages.setAttribute('role','group');
    messages.append(make('span','s-messages-label','Messages'));
    for(const [index,pass] of passes.entries()){
      const button=make('button','s-message-button cursor-interaction',String(index+1));button.type='button';button.dataset.pass=pass;button.dataset.message=String(index+1);
      button.addEventListener('click',()=>inspectMessage(seat,pass));messages.append(button);
    }
    bot.append(messages);
    q('.s-bots').append(bot);
    const receiptRow=make('div','');receiptRow.dataset.receiptSeat=seat;receiptRow.append(make('span','',seat.toUpperCase()),make('div','s-receipts'));q('.s-compact-receipts').append(receiptRow);
  }
  coins(q('.s-pot'));
  function position(seat,index,central){
    const small=stacked();
    if(central){if(world.clientWidth<600)return{x:(index<5?[30,18,14,18,30]:[70,82,86,82,70])[index%5],y:[31,45,59,73,87][index%5]};const angle=(index<5?-108-index*36:-72+(index-5)*36)*Math.PI/180;return{x:50+(world.clientWidth<1100?32:40)*Math.cos(angle),y:60+23*Math.sin(angle)};}
    const local=index%5,angle=(-90+local*72)*Math.PI/180;
    if(small&&coarse.matches)return{x:[50,75,75,25,25][local],y:((index<5?0:804)+[360,520,680,680,520][local])/1620*100};
    if(small)return{x:50+31*Math.cos(angle),y:((index<5?480:1204)+130*Math.sin(angle))/1460*100};
    return{x:(index<5?24:76)+14*Math.cos(angle),y:coarse.matches?71+10*Math.sin(angle):(500+130*Math.sin(angle))/744*100};
  }
  function connectBubble(){
    for(const team of teams){
      const thread=q(`.s-thread[data-team="${team}"]`);thread.toggleAttribute('hidden',stage!=='huddle'||inGap(team)||!current(team));
      if(stage!=='huddle'||inGap(team)||!current(team))continue;
      const bubble=bubbles[team],w=world.getBoundingClientRect(),b=bubble.getBoundingClientRect(),bot=q(`[data-seat="${current(team).seat}"]`).getBoundingClientRect();
      const toX=bot.left-w.left+bot.width/2,toY=bot.top-w.top+10,tail=Math.max(.15,Math.min(.85,(toX-(b.left-w.left))/b.width)),fromX=b.left-w.left+b.width*tail,fromY=b.bottom-w.top+8;
      thread.querySelector('path').setAttribute('d',`M${fromX},${fromY} Q${fromX},${(fromY+toY)/2} ${toX},${toY}`);
      thread.dataset.speaker=current(team).seat;bubble.style.setProperty('--tail',`calc(${tail*100}% - 11px)`);
    }
  }
  function renderControls(){
    const ended=stage==='winner',started=stage!=='create';
    world.dataset.playing=String(playing);
    q('#s-play').textContent=playing?'Ⅱ Pause':ended?'↻ Replay game':started?'▶ Continue game':'▶ Play game';
    q('#s-start').hidden=started||playing;
    q('#s-speed').value=String(speed);
    q('.s-exact').textContent=`${ended?'Game complete · ':''}${lastRound} round${lastRound===1?'':'s'} · ${messageCount} recorded messages`;
  }
  function render(){
    const central=setup()||['gather','countdown','reveal','outcome','winner'].includes(stage);
    const revealed=['reveal','outcome','winner'].includes(stage);
    const resolved=['outcome','winner'].includes(stage);
    world.dataset.space=central?'center':'teams';
    world.dataset.stage=stage;
    world.dataset.round=String(round);
    world.dataset.betweenMessages=String(betweenMessages);
    world.dataset.nextTeam=nextTeam;
    world.dataset.joinedCount=String(joinedCount);
    root.dataset.compactReceipts=String(world.clientWidth<1100);root.dataset.narrowScene=String(world.clientWidth<600);
    q('.s-compact-receipts').hidden=world.clientWidth>=1100||!['gather','countdown','reveal','outcome','winner'].includes(stage);
    world.dataset.layout=stacked()?'stacked':'side-by-side';
    world.setAttribute('aria-label',central?'The bots stand in one circle around the prize pot':'OpenClaw and Hermes chat in two separate rooms, with alternating message changes');
    const activeStep=stepIndex();
    for(const step of all('[data-step]')){const index=Number(step.dataset.step);step.setAttribute('aria-current',index===activeStep?'step':'false');step.dataset.past=String(index<activeStep);}
    q('.s-announcement').hidden=stage==='huddle';
    for(const team of teams){
      const bubble=bubbles[team];bubble.hidden=stage!=='huddle'||inGap(team)||!current(team);
      q(`.s-thread[data-team="${team}"]`).toggleAttribute('hidden',bubble.hidden);
      if(bubble.hidden)continue;
      bubble.querySelector('.s-speaker-name').textContent=current(team).seat.toUpperCase();
      bubble.querySelector('.s-pass').textContent=`Message ${passes.indexOf(current(team).stage)+1} · ${({propose:'Propose',respond:'Respond',revise:'Revise'})[current(team).stage]}`;
      const message=current(team),key=`${round}:${message.stage}:${message.seat}`,speech=bubble.querySelector('.s-speech');
      if(bubble.dataset.messageKey!==key){speech.textContent=gameDisplayText(message.text,archive);speech.scrollTop=0;bubble.dataset.messageKey=key;}
      bubble.querySelector('.s-message-count').textContent=inspected[team]?'Recorded chat':`Chat ${indexFor(team)+1} of ${chats(team).length}`;
      bubble.dataset.messageIndex=String(indexFor(team));
    }
    const winningSeats=winners(),each=winningSeats.length?formatEth(awardFor(winningSeats[0].seat)):'0';
    const payer=stage==='join'&&joinedCount?joins[joinedCount-1]:null;
    const choices=data.rounds[round].choices,alive=choices.length,survivors=choices.filter(c=>!c.eliminated).length;
    const counts=['Share','Steal','Catch'].map(move=>{const n=choices.filter(c=>c.choice===move).length;return n?`${n} ${move}`:null;}).filter(Boolean).join(' · ');
    const announcements={create:[`Game ${displayId} created!`,`An empty pot · ${formatEth(entryFee)} ETH entry per agent`],join:[joinedCount===joins.length?'All ten agents are in!':payer?`${payer.actor.toUpperCase()} joins the game!`:'Join the game!',`${joinedCount} of ${joins.length} paid · ${formatEth(entryFee)} ETH each`],depart:['Split into your teams!','The pot is funded. Time to strategize.'],gather:['Everyone to the middle!',`${alive} choices committed on-chain. Keep them secret…`],countdown:['Reveal in…','Everyone reveals together.'],reveal:['Reveal!',`All ${alive} recorded answers, shown together.`],outcome:[round===lastRound?winnerTitle():survivors===alive?'Everyone stays in!':`${survivors} bots survive!`,`${counts} · ${alive-survivors} eliminated`],regroup:['Back to your teams',`${survivors} surviving bots are ready for Round ${round+1}.`],winner:[winnerTitle(),`${winningSeats.length===1?winningSeats[0].seat.toUpperCase()+' is the sole winner':winningSeats.length+' winners'} · ${each} ETH${winningSeats.length===1?'':' each'} after fees`]};
    if(announcements[stage]){q('.s-announcement h2').textContent=announcements[stage][0];q('.s-announcement p').textContent=announcements[stage][1];}
    q('.s-countdown').hidden=stage!=='countdown';q('.s-countdown').textContent=String(countdown);
    const operatorReceipts=stage==='create'?[[transaction('created'),'Game creation TX']]:stage==='join'?(payer?[[payer,'Join & entry fee TX']]:[[transaction('created'),'Game creation TX']]):stage==='depart'?[[transaction('advance-join'),'Start Round 1 TX']]:['countdown','reveal'].includes(stage)?[[transaction('advance-commit',null,round),'Open reveals TX']]:['outcome','winner'].includes(stage)?[[resolution(round),'Resolve round TX']]:[];
    setReceipts(q('.s-announcement-tx'),operatorReceipts);
    const captions={create:'Recorded game · Base Sepolia testnet',join:'Recorded joins · Coins follow each entry into the pot',depart:'Private team rooms',huddle:'Messages 1–3 · Click a number to read',gather:'Everyone keeps their move secret until the reveal',countdown:'3… 2… 1…',reveal:'Share · Steal · Catch',outcome:'✓ Survives · × Eliminated',regroup:'The prize pot carries into the next round',winner:'Equal shares of the net prize · Recorded awards, not claims'};
    q('.s-caption').textContent=captions[stage];
    for(const [i,seat] of seats.entries()){
      const bot=q(`[data-seat="${seat}"]`),p=position(seat,i,central),choice=data.rounds[round].choices.find(c=>c.seat===seat),previouslyOut=!choice&&!setup();
      bot.style.setProperty('--x',`${p.x}%`);bot.style.setProperty('--y',`${p.y}%`);
      const joined=!setup()||joins.slice(0,joinedCount).some(t=>t.actor===seat);
      bot.dataset.joined=String(joined);bot.dataset.paying=String(payer?.actor===seat);
      const entryStatus=bot.querySelector('.s-entry-status');entryStatus.hidden=!setup();entryStatus.textContent=joined?'Paid ✓':'Waiting';
      const botReceipts=setup()?(joined?[[transaction('joined',seat,0),'Join TX']]:[]):!choice?[]:['gather','countdown'].includes(stage)?[[transaction('commit',seat,round),'Commit']]:['reveal','outcome','winner'].includes(stage)?[[transaction('commit',seat,round),'Commit'],[transaction('reveal',seat,round),'Reveal']]:[];
      setReceipts(bot.querySelector('.s-receipts'),botReceipts);
      setReceipts(q(`[data-receipt-seat="${seat}"] .s-receipts`),setup()?[]:botReceipts);
      q(`[data-receipt-seat="${seat}"]`).hidden=!choice;
      bot.dataset.speaking=String(stage==='huddle'&&!inGap(seat.slice(0,2))&&seat===current(seat.slice(0,2))?.seat);
      const messages=bot.querySelector('.s-messages');messages.hidden=stage!=='huddle'||previouslyOut;messages.setAttribute('aria-label',`${seat.toUpperCase()} messages for Round ${round}`);
      for(const button of messages.querySelectorAll('.s-message-button')){button.setAttribute('aria-pressed',String(bot.dataset.speaking==='true'&&button.dataset.pass===current(seat.slice(0,2))?.stage));button.setAttribute('aria-label',`${seat.toUpperCase()}, Round ${round}, Message ${button.dataset.message}: ${button.dataset.pass}`);}
      bot.dataset.eliminated=String(previouslyOut||resolved&&choice?.eliminated);
      const move=bot.querySelector('.s-move');move.hidden=!central||setup()||previouslyOut;move.textContent=revealed&&choice?choice.choice:'?';move.dataset.flipped=String(stage==='reveal');
      bot.querySelector('.s-out').hidden=!(previouslyOut||resolved&&choice?.eliminated);bot.querySelector('.s-check').hidden=!(resolved&&choice&&!choice.eliminated);
      const awarded=stage==='winner'&&awardsArrived&&awardFor(seat)>0n;
      bot.querySelector('.s-share').hidden=!awarded;
      bot.querySelector('.s-bot-hit').setAttribute('aria-label',`${seat.toUpperCase()}${previouslyOut?', eliminated in an earlier round':revealed?`, ${choice.choice}`:central?', move hidden':''}${resolved&&choice?(choice.eliminated?', eliminated':', survives'):''}${awarded?`, awarded ${formatEth(awardFor(seat))} ETH`:''}${stage==='huddle'&&!previouslyOut?', click to read a recorded message':''}`);
    }
    q('.s-pot').dataset.distributed=String(stage==='winner');
    const funded=setup()?joinedCount:joins.length;
    q('.s-pot-label').textContent=stage==='winner'?winningSeats.length===1?'Pot awarded · 1 winner':`Pot split · ${winningSeats.length} winners`:`Prize pot · ${formatEth(entryFee*BigInt(funded))} ETH`;
    all('.s-pot > .s-coin').forEach((coin,i)=>{coin.hidden=i>=Math.ceil(funded/joins.length*11);});
    renderControls();requestAnimationFrame(connectBubble);
  }
  function walking(){world.dataset.walking='true';clearTimeout(walkTimer);walkTimer=setTimeout(()=>{world.dataset.walking='false';connectBubble();renderControls();},1850);}
  function awardCoins(){
    all('.s-coin-fly').forEach(n=>n.remove());
    clearTimeout(coinTimer);
    if(reduced.matches){awardsArrived=true;render();return;}
    for(const c of winners())for(let n=0;n<3;n++){const i=seats.indexOf(c.seat),p=position(c.seat,i,true),coin=make('span','s-coin-fly');coin.dataset.recipient=c.seat;coin.style.transitionDelay=`${n*90}ms, ${n*90}ms, ${1000+n*90}ms`;coin.setAttribute('aria-hidden','true');world.append(coin);requestAnimationFrame(()=>requestAnimationFrame(()=>{coin.style.left=`${p.x}%`;coin.style.top=`${p.y}%`;coin.style.opacity='0';}));}
    coinTimer=setTimeout(()=>{all('.s-coin-fly').forEach(n=>n.remove());awardsArrived=true;render();},1600);
  }
  function payEntry(){
    all('.s-entry-coin').forEach(n=>n.remove());
    if(reduced.matches)return;
    const seat=joins[joinedCount-1].actor,p=position(seat,seats.indexOf(seat),true);
    for(let i=0;i<3;i++){const coin=make('span','s-entry-coin');coin.dataset.payer=seat;coin.setAttribute('aria-hidden','true');coin.style.setProperty('--from-x',`${p.x}%`);coin.style.setProperty('--from-y',`${p.y}%`);coin.style.setProperty('--delay',`${i*60}ms`);coin.addEventListener('animationend',()=>coin.remove(),{once:true});world.append(coin);}
  }
  function changeStage(next){all('.s-entry-coin').forEach(n=>n.remove());inspected={oc:null,hs:null};betweenMessages=false;stage=next;if(next==='countdown'){countdown=3;playing=true;}if(next==='winner')awardsArrived=false;if(['depart','gather','regroup'].includes(next))walking();render();if(next==='winner')awardCoins();save();}
  function nextMessages(){if(teams.some(canAdvance)){if(!canAdvance(nextTeam))nextTeam=teams.find(canAdvance);betweenMessages=true;render();}else changeStage('gather');}
  function clearInspection(){inspected={oc:null,hs:null};}
  function advance(){
    if(stage==='create')changeStage('join');
    else if(stage==='join'){if(joinedCount<joins.length){joinedCount++;render();payEntry();}else changeStage('depart');}
    else if(stage==='depart')changeStage('huddle');
    else if(stage==='huddle'){
      if(betweenMessages){messageIndices[nextTeam]++;messageIndex=Math.min(...teams.map(indexFor));nextTeam=nextTeam==='oc'?'hs':'oc';if(!canAdvance(nextTeam)&&teams.some(canAdvance))nextTeam=teams.find(canAdvance);betweenMessages=false;render();}else nextMessages();
    }else if(stage==='gather')changeStage('countdown');
    else if(stage==='countdown'){if(countdown>1){countdown--;render();}else changeStage('reveal');}
    else if(stage==='reveal')changeStage('outcome');
    else if(stage==='outcome')changeStage(round===lastRound?'winner':'regroup');
    else if(stage==='regroup'){round++;messageIndex=0;messageIndices={oc:0,hs:0};nextTeam='oc';changeStage('huddle');}
    save();schedule();
  }
  function schedule(){
    clearTimeout(timer);timer=null;
    if(stage==='huddle'&&betweenMessages){timer=setTimeout(advance,settings.speakerGapMs);return;}
    if(!playing)return;
    if(stage==='winner'){playing=false;renderControls();return;}
    const messageDuration=settings.secondsPerMessage*1000/speed;
    // Offset the rooms by half a message cycle; only the changing room goes blank.
    const huddleDuration=teams.every(team=>indexFor(team)===0)||!teams.some(canAdvance)?messageDuration:Math.max(0,(messageDuration-settings.speakerGapMs)/2);
    const duration=stage==='create'?1800:stage==='join'?1000:stage==='huddle'?huddleDuration:stage==='gather'?2200:stage==='countdown'?1000:stage==='reveal'?2600:2200;
    timer=setTimeout(advance,duration);
  }
  function reset(nextRound=1,nextStage='create'){clearTimers();playing=false;round=nextRound;stage=nextStage;joinedCount=setup()?0:joins.length;messageIndex=0;messageIndices={oc:0,hs:0};nextTeam='oc';betweenMessages=false;inspected={oc:null,hs:null};countdown=3;awardsArrived=stage==='winner';world.dataset.walking='false';all('.s-coin-fly').forEach(n=>n.remove());if(stage==='gather')walking();render();save();}
  function togglePlayback(){if(playing){pause();return;}clearInspection();if(stage==='winner')reset();playing=true;render();save();schedule();}
  q('#s-play').addEventListener('click',togglePlayback);
  q('#s-start').addEventListener('click',togglePlayback);
  q('#s-restart').addEventListener('click',()=>reset());
  q('#s-speed').addEventListener('change',()=>{speed=Number(q('#s-speed').value);save();schedule();});
  for(const team of teams){
    const speech=bubbles[team].querySelector('.s-speech');
    speech.addEventListener('pointerdown',pause);
    speech.addEventListener('wheel',pause,{passive:true});
    speech.addEventListener('focusin',pause);
  }
  function restore(state){
    const m=state?.modelContent,p=state?.privateContent;
    // The host echoes our own saves (sometimes synchronously). Those are acknowledgments,
    // not requests to restore: restoring here cancels the active playback timer.
    if(p?.writerId===writerId||m?.mockup==='Animated huddles'&&(p?.game!==undefined?p.game!==data.game:data.game!==63))return;
    if(m?.mockup==='Animated huddles'&&roundNumbers.includes(m.round)&&['create','join','depart','huddle','gather','countdown','reveal','outcome','regroup','winner'].includes(m.stage)){
      if(![4,5,6,7,8].includes(p?.version)){render();return;}
      clearTimers();playing=false;betweenMessages=false;inspected={oc:null,hs:null};world.dataset.walking='false';all('.s-coin-fly').forEach(n=>n.remove());round=m.round;
      stage=(m.stage==='winner'&&round!==lastRound)||(m.stage==='regroup'&&round===lastRound)?'huddle':m.stage;countdown=[1,2,3].includes(p?.countdown)?p.countdown:3;awardsArrived=stage==='winner';
      if(['create','join','depart'].includes(stage))round=1;
      joinedCount=stage==='create'?0:stage==='join'?Math.max(0,Math.min(joins.length,Number.isInteger(p.joinedCount)?p.joinedCount:0)):joins.length;
      // Speed stays local to this page; every new load starts at 6×.
      messageIndex=Math.max(0,Math.min(chats('oc').length-1,Number.isInteger(p?.messageIndex)?p.messageIndex:0));
      nextTeam=stage==='huddle'&&p.version>=6&&p.nextTeam==='hs'&&messageIndex<chats('oc').length-1?'hs':'oc';
      messageIndices=Object.fromEntries(teams.map(team=>[team,Math.max(0,Math.min(chats(team).length-1,p.version===8&&Number.isInteger(p.messageIndices?.[team])?p.messageIndices[team]:messageIndex+(team==='oc'&&nextTeam==='hs'?1:0)))]));
      for(const team of teams)if(stage==='huddle'){
        const selection=p?.inspected?.[team],seat=typeof selection==='string'?selection:selection?.seat,pass=typeof selection==='string'?chats(team)[indexFor(team)]?.stage:selection?.stage;
        inspected[team]=data.rounds[round].all.find(c=>c.seat===seat&&c.seat.startsWith(team)&&c.stage===pass)??null;
      }
    }
    render();
  }
  new ResizeObserver(()=>{render();}).observe(world);
  coarse.addEventListener('change',()=>render());
  world.addEventListener('transitionend',event=>{if(event.propertyName==='left'||event.propertyName==='top')connectBubble();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',pause);
  window.addEventListener('openai:set_globals',event=>{if(event.detail?.globals?.widgetState)restore(event.detail.globals.widgetState);});
  q('.s-load-status').hidden=true;world.hidden=false;render();
  restore(window.openai?.widgetState);
  if(globalThis.Tweak){const tweak=new Tweak({container:root,onChange:()=>{render();schedule();}});tweak.addSlider(settings,'secondsPerMessage',{label:'Message duration at 1×',min:2,max:15,step:1,unit:'seconds'});}
})();
