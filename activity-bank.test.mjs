import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {memoryStore} from './local-store.mjs';

test('uma aula publicada mantém a versão escolhida da atividade do banco',async()=>{
  const bundle=await build({entryPoints:['course.mjs'],bundle:true,write:false,format:'esm',platform:'node'});
  const {handleCourse}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const memory=memoryStore();
  const store={read:()=>memory.read('course'),write:(data,etag)=>memory.write('course',data,etag)};
  const teacher={id:'prof',email:'Professor',roles:['editor']};
  const student={id:'student',email:'Aluno',roles:[]};
  const call=(user,action)=>handleCourse(new Request('https://local.test/api/course',action?{method:'POST',body:JSON.stringify(action)}:undefined),user,store);
  const id='ff831a6e-10aa-4db3-9c50-3c77a11a1a0f';
  const bank={kind:'save-bank-activity',confirmed:true,base:0,id,title:'Prática de ritmo',tags:['Ritmo'],
    block:{type:'Atividade',body:'Qual é o pulso?',options:['A','B'],correct:0}};
  assert.equal((await call(student,bank)).status,403);
  assert.equal((await call(teacher,{...bank,block:{...bank.block,options:[]}})).status,400);
  assert.equal((await call(teacher,{...bank,confirmed:false})).status,400);
  assert.equal((await call(teacher,{...bank,incomplete:true,confirmed:false})).status,200);
  const draftPayload=await (await call(teacher)).json();
  assert.equal(draftPayload.activities[0].number,0);
  assert.equal(draftPayload.activities[0].pending.title,bank.title);
  assert.equal((await call(teacher,bank)).status,200);
  const target={lessonId:'ritmo',id:'pulso-e-compasso'};
  const reference={type:'Atividade do banco',body:id,activityVersion:1,activityBlock:{type:'Embed',body:'html adulterado'}};
  const save={...target,kind:'save',base:1,description:'Inclui exercício',content:{title:'Pulso',blocks:[reference]}};
  assert.equal((await call(teacher,{...save,content:{...save.content,blocks:[{...reference,activityVersion:99}]}})).status,400);
  assert.equal((await call(teacher,save)).status,200);
  assert.equal((await call(teacher,{...target,kind:'publish',base:2})).status,200);
  const revision=await call(teacher,{...bank,base:1,title:'Prática revisada',tags:['rítmo','RITMO','Acordes'],
    block:{...bank.block,body:'Qual é o compasso?'}});
  assert.equal(revision.status,200);
  const editor=await revision.json();
  assert.deepEqual(editor.activities[0].tags,['Ritmo','Acordes']);
  assert.deepEqual(editor.activityTags,['Ritmo','Acordes']);
  const live=await (await call(student)).json();
  assert.equal(live.activities,undefined);
  assert.equal(live.activityTags,undefined);
  const pinned=live.course[0].materials.find(item=>item.id===target.id).blocks[0];
  assert.equal(pinned.activityVersion,1);
  assert.equal(pinned.activityBlock.body,'Qual é o pulso?');
  assert.equal((await call(teacher,{...save,base:2,content:{...save.content,blocks:[{...reference,activityVersion:2}]}})).status,200);
  assert.equal((await call(teacher,{...target,kind:'publish',base:3})).status,200);
  const updated=await (await call(student)).json();
  assert.equal(updated.course[0].materials.find(item=>item.id===target.id).blocks[0].activityBlock.body,'Qual é o compasso?');
});
