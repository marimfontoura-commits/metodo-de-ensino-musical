import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readTitleIcon } from './title-icons.mjs';
import { memoryStore } from './local-store.mjs';

test('só aceita ícones e cores da lista', () => {
  assert.deepEqual(readTitleIcon('piano:green'), {icon:'piano', color:'green'});
  for (const value of ['', undefined, 'piano', 'piano:red', 'toString:green', 'piano:green:x', '<b>:green']) assert.equal(readTitleIcon(value), null);
});

test('o ícone do material é salvo na versão e chega ao aluno', async () => {
  const bundle = await build({entryPoints:['course.mjs'], bundle:true, write:false, format:'esm', platform:'node'});
  const {handleCourse} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const content = memoryStore();
  const store = {read:() => content.read('course'), write:(data, etag) => content.write('course', data, etag)};
  await store.write([{id:'a', title:'Aula', materials:[{id:'m', title:'M', versions:[], published:null}]}]);
  const teacher = {role:'dev', id:'dev', email:'Professor', roles:['editor']};
  const url = 'https://musica.example/api/course';
  const send = action => handleCourse(new Request(url, {method:'POST', body:JSON.stringify({lessonId:'a', id:'m', ...action})}), teacher, store);
  const save = (icon, base) => send({kind:'save', base, cursor:base, description:'x', content:{title:'M', icon, blocks:[{type:'Texto', body:'oi'}]}});
  assert.equal((await save('piano:xadrez', 0)).status, 400);
  assert.equal((await save('piano:green', 0)).status, 200);
  assert.equal((await send({kind:'publish', base:1, cursor:1})).status, 200);
  const student = {role:'student', id:'ana', email:'Ana', roles:[], lessonIds:null, student:{temporary:false}};
  const {course} = await (await handleCourse(new Request(url), student, store)).json();
  assert.equal(course[0].materials[0].icon, 'piano:green');
});
