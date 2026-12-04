/** Opt-in diagnostic telemetry, sampled on actual main decisions only (never on lookahead clones).
 * First regulation game only: a tiebreaker resets the board/turns and cannot inflate these milestones.
 */
import { def } from './context.js';
import type { Game } from './game.js';
import type { Pilot } from './pilot/types.js';
import { canPayAttack, energyUnits, statics } from './query.js';
import { allSlots, topCard } from './state.js';
import type { Player } from './types.js';
import type { SimulationResult } from './runner.js';

export interface LabMilestones {
  evolved: number | null;
  meganium: number | null;
  grassInHand: number | null;
  firstAttack: number | null;
  rareCandyPlayed: number;
  grassAttachments: number;
  powered: number | null;
  legalAttack: number | null;
  firstBullet: number | null;
  firstTwoTargets: number | null;
  firstBenchHit: number | null;
  bullets: number;
  dualHits: number;
  benchHits: number;
  benchDamage: number;
  reachedTurn: number;
  prizesByTurn: number[];
}
const fresh = (): LabMilestones => ({
  evolved:null,meganium:null,grassInHand:null,firstAttack:null,rareCandyPlayed:0,grassAttachments:0,powered:null,legalAttack:null,firstBullet:null,firstTwoTargets:null,firstBenchHit:null,
  bullets:0,dualHits:0,benchHits:0,benchDamage:0,reachedTurn:0,prizesByTurn:[0,0,0,0,0,0],
});
const own = (turn:number,p:Player,first:Player) => p===first?Math.ceil(turn/2):Math.floor(turn/2);
const target = (g:Game,card:number) => {const d=def(g.ctx,card);return d.name==='Meowscarada ex' && d.attacks.some(a=>a.name==='Magical Bullet');};

export function labObserver(seat: Player) {
  const m=fresh();
  function observe(g:Game) {
    const s=g.state,d=g.decision;
    if(s.phase!=='main'||s.tiebreaker||d?.kind!=='main'||d.player!==seat||s.current!==seat)return;
    const t=own(s.turn,seat,s.first);
    m.reachedTurn=Math.max(m.reachedTurn,t);
    const ps=s.p[seat];
    if(allSlots(ps).some(sl=>def(g.ctx,topCard(sl)).name==='Meganium'))m.meganium??=t;
    if(ps.hand.some(card=>{const d=def(g.ctx,card);return d.basicEnergy&&d.provides.includes('Grass');}))m.grassInHand??=t;
    const targets=allSlots(ps).filter(sl=>target(g,topCard(sl)));
    if(!targets.length)return;
    m.evolved??=t;
    const all=statics(g.env,s);
    for(const sl of targets){
      const idx=def(g.ctx,topCard(sl)).attacks.findIndex(a=>a.name==='Magical Bullet');
      if(canPayAttack(g.env,s,sl,idx,energyUnits(g.env,sl,s,all),all))m.powered??=t;
    }
    if(ps.active&&target(g,topCard(ps.active))&&d.actions?.some(a=>a.t==='attack'&&a.card===undefined&&def(g.ctx,topCard(ps.active!)).attacks[a.idx]?.name==='Magical Bullet'))m.legalAttack??=t;
  }
  function wrap(pilot:Pilot):Pilot {
    return {name:pilot.name,choose(g,d){observe(g);return pilot.choose(g,d);}};
  }
  function finish(g:Game):LabMilestones {
    let t=0,prizes=0;
    const tops=new Map<number,number>();
    const active:[number|null,number|null]=[null,null];
    let hit:{slot:number;active:number|null;turn:number;targets:Set<number>;bench:number}|null=null;
    function flush(){
      if(!hit)return;
      if(hit.bench>0){m.benchHits++;m.benchDamage+=hit.bench;m.firstBenchHit??=hit.turn;}
      if(hit.targets.size>=2&&hit.active!==null&&hit.targets.has(hit.active)&&hit.bench>0){m.dualHits++;m.firstTwoTargets??=hit.turn;}
      hit=null;
    }
    const start=g.events.find(e=>e.type==='go_first');
    const first=start?.type==='go_first'?start.player:g.state.first;
    for(const e of g.events){
      if(e.type==='tiebreaker_game')break;
      if(e.type==='turn_start'){flush();t=e.turn;if(e.player===seat)m.reachedTurn=Math.max(m.reachedTurn,own(t,seat,first));}
      else if(e.type==='end_turn'){flush();}
      else if(e.type==='play_to_active'||e.type==='play_to_bench'||e.type==='evolve'){
        tops.set(e.slot,e.card);if(e.type==='play_to_active')active[e.player]=e.slot;
        if(e.type==='evolve'&&e.player===seat&&def(g.ctx,e.card).name==='Meganium')m.meganium??=own(t,seat,first);
        if(e.type==='evolve'&&e.player===seat&&target(g,e.card)){
          const turn=own(t,seat,first);m.evolved=m.evolved===null?turn:Math.min(turn,m.evolved);
        }
      }
      else if(e.type==='promote')active[e.player]=e.slot;
      else if(e.type==='retreat'||e.type==='switch')active[e.player]=e.to;
      else if(e.type==='knockout'){if(active[e.player]===e.slot)active[e.player]=null;tops.delete(e.slot);}
      else if(e.type==='play_trainer'&&e.player===seat&&def(g.ctx,e.card).name==='Rare Candy'){m.rareCandyPlayed++;}
      else if(e.type==='attach'&&e.player===seat){const card=def(g.ctx,e.card);if(card.basicEnergy&&card.provides.includes('Grass'))m.grassAttachments++;}
      else if(e.type==='attack'){
        if(e.player===seat)m.firstAttack??=own(t,seat,first);
        flush();const card=tops.get(e.slot);
        if(e.player===seat&&e.name==='Magical Bullet'&&card!==undefined&&target(g,card)){
          const turn=own(t,seat,first);m.firstBullet??=turn;m.bullets++;
          hit={slot:e.slot,active:active[(1-seat) as Player],turn,targets:new Set(),bench:0};
        }
      }else if(e.type==='use_ability'){flush();}
      else if(e.type==='damage'&&hit&&e.player!==seat&&e.bySlot===hit.slot&&e.amount>0){
        hit.targets.add(e.slot);if(e.slot!==hit.active)hit.bench+=e.amount;
      }else if(e.type==='prize_take'&&e.player===seat){
        prizes+=e.n;
        // Cumulative through own turn k and the following opponent turn, before own turn k+1.
        const k=Math.max(1,own(t,seat,first));
        for(let i=k-1;i<m.prizesByTurn.length;i++)m.prizesByTurn[i]=prizes;
      }
    }
    flush();
    return m;
  }
  return {observe,wrap,finish};
}

export function labDiagnostics(result:SimulationResult) {
  const all=result.games.filter(g=>g.lab!==undefined);
  const games=all.filter(g=>!['engine error','time limit','decision limit'].includes(g.reason));
  const rows=games.map(g=>g.lab!);
  const n=rows.length;
  const keys=['evolved','powered','legalAttack','firstBullet','firstBenchHit','firstTwoTargets','meganium','grassInHand','firstAttack'] as const;
  const milestones=Object.fromEntries(keys.map(key=>{
    const turns=rows.map(r=>r[key]).filter((t):t is number=>t!==null).sort((a,b)=>a-b);
    return [key,{byT2:turns.filter(t=>t<=2).length,byT3:turns.filter(t=>t<=3).length,ever:turns.length,medianAmongReached:turns.length?(turns[Math.floor((turns.length-1)/2)]!+turns[Math.floor(turns.length/2)]!)/2:null}];
  }));
  const sum=(key:'bullets'|'dualHits'|'benchHits'|'benchDamage'|'rareCandyPlayed'|'grassAttachments')=>rows.reduce((s,r)=>s+r[key],0);
  return {games:n,excludedAborted:all.length-n,reachedT2:rows.filter(r=>r.reachedTurn>=2).length,reachedT3:rows.filter(r=>r.reachedTurn>=3).length,
    milestones,bullets:sum('bullets'),dualHits:sum('dualHits'),benchHits:sum('benchHits'),benchDamage:sum('benchDamage'),rareCandyPlayed:sum('rareCandyPlayed'),grassAttachments:sum('grassAttachments'),
    meanCumulativePrizes:Array.from({length:6},(_,i)=>n?rows.reduce((s,r)=>s+r.prizesByTurn[i]!,0)/n:null)};
}

export function renderLabDiagnostics(result:SimulationResult):string {
  const d=labDiagnostics(result);
  if(!result.games.some(g=>g.lab))return '';
  return '\n\nMEOWSCARADA TELEMETRY — '+result.a+' (first regulation game; counts over all '+d.games+' non-aborted games, not just successful setups; '+d.excludedAborted+' aborted excluded).\n'+
    'Milestones: evolved = in play, powered = energy cost payable on a real own main decision (even on Bench), legalAttack = active Magical Bullet on legal action list, firstBullet = declared, firstBenchHit / firstTwoTargets = positive actual damage. Early game losses count as not reached.\n'+
    'Prizes: cumulative through own turn and subsequent opponent turn; completed games carry final totals forward.\n'+JSON.stringify(d);
}
