/** Bounded reproducible candidate generation. Tournament legality remains external. */
import type { DeckInput } from './context.js';
import { FRAMES, scriptFor } from './cards/registry.js';
import { buildDef } from './cards/frame.js';
import { assertCompleteCoverage } from './competitive-lab.js';
import { Rng } from './rng.js';
export interface LabRange { card_id:string; min:number; max:number }
export function generateCandidates(base:DeckInput,ranges:readonly LabRange[],limit:number,seed:number):DeckInput[] {
  if(!Number.isInteger(limit)||limit<1||limit>100)throw new Error('Candidate count must be 1–100');
  const original=new Map(base.cards.map(c=>[c.frame.cardId,c.count]));
  const keys=[...new Set([...original.keys(),...ranges.map(r=>r.card_id)])].sort();
  if(new Set(ranges.map(r=>r.card_id)).size!==ranges.length)throw new Error('Duplicate range');
  const bounds=new Map(ranges.map(r=>[r.card_id,r]));
  for(const r of ranges){
    if(!Object.hasOwn(FRAMES,r.card_id)||!Number.isInteger(r.min)||!Number.isInteger(r.max)||r.min<0||r.max<r.min||r.max>60)throw new Error('Invalid range: '+r.card_id);
  }
  const min=keys.map(k=>bounds.get(k)?.min??original.get(k)??0);
  const max=keys.map(k=>bounds.get(k)?.max??original.get(k)??0);
  if(min.reduce((a,b)=>a+b,0)>60||max.reduce((a,b)=>a+b,0)<60)throw new Error('Ranges cannot make a 60-card deck');
  const defs=keys.map((k,i)=>buildDef(i,FRAMES[k]!,scriptFor(FRAMES[k]!),k));
  const rng=new Rng(seed);
  const seen=new Set([keys.map(k=>original.get(k)??0).join(',')]);
  const out:DeckInput[]=[];
  for(let attempt=0;attempt<limit*100&&out.length<limit;attempt++){
    const counts=[...min];
    let remaining=60-counts.reduce((a,b)=>a+b,0);
    while(remaining>0){
      const eligible=keys.map((_,i)=>i).filter(i=>counts[i]!<max[i]!);
      const i=eligible[rng.int(eligible.length)]!;
      counts[i]=counts[i]!+1;remaining--;
    }
    const signature=counts.join(',');
    if(seen.has(signature))continue;seen.add(signature);
    const names=new Map<string,number>();
    let basic=false,aces=0;
    for(let i=0;i<keys.length;i++){
      const n=counts[i]!,d=defs[i]!;if(!n)continue;
      if(d.kind==='pokemon'&&d.stage===0)basic=true;
      if(d.aceSpec)aces+=n;
      if(!d.basicEnergy)names.set(d.name,(names.get(d.name)??0)+n);
    }
    if(!basic||aces>1||[...names.values()].some(n=>n>4))continue;
    const ordered=[...original.keys(),...keys.filter(k=>!original.has(k))];
    const cards=ordered.flatMap(k=>{const n=counts[keys.indexOf(k)]!;return n?[{frame:FRAMES[k]!,count:n}]:[];});
    const candidate={name:'Candidate '+(out.length+1),cards};
    assertCompleteCoverage([candidate]);out.push(candidate);
  }
  return out;
}
