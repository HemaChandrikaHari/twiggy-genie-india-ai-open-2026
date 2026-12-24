// A single-process local checkpoint store, not a public or concurrent DB.
import {readFileSync,writeFileSync,renameSync,existsSync,openSync,fsyncSync,closeSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
export class SnapshotStore{
 constructor(path){this.path=path}
 load(){return existsSync(this.path)?JSON.parse(readFileSync(this.path,'utf8')):null}
 save(value){
  const tmp=this.path+'.'+randomUUID()+'.tmp';
  writeFileSync(tmp,JSON.stringify(value),{mode:0o600,flag:'wx'});
  const fd=openSync(tmp,'r');try{fsyncSync(fd)}finally{closeSync(fd)}
  renameSync(tmp,this.path)
 }
}
