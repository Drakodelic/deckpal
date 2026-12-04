/** One atomic, process-owned checkpoint. A mounted path is required for redeploy durability. */
import { mkdirSync, openSync, writeFileSync, fsyncSync, closeSync, renameSync, readFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
const path=process.env.LAB_CHECKPOINT_PATH;
const revision=process.env.RAILWAY_GIT_COMMIT_SHA??process.env.LAB_ENGINE_REVISION??'lab-v0.5.1';
export const checkpointEnabled=!!path;
export const checkpointRevision=revision;
export function saveCheckpoint<T>(value:T):void {
  if(!path)return;
  mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const tmp=path+'.tmp';
  const fd=openSync(tmp,'w',0o600);
  try{writeFileSync(fd,JSON.stringify({version:1,revision,value}));fsyncSync(fd);}finally{closeSync(fd);}
  renameSync(tmp,path);
  const dir=openSync(dirname(path),'r');
  try{fsyncSync(dir);}finally{closeSync(dir);}
}
export function loadCheckpoint<T>():{revision:string;value:T}|undefined {
  if(!path||!existsSync(path))return undefined;
  const stored=JSON.parse(readFileSync(path,'utf8')) as {version:number;revision:string;value:T};
  if(stored.version!==1)throw new Error('Unsupported checkpoint format');
  return {revision:stored.revision,value:stored.value};
}
