import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { handleMusicRequest } from './accounts.mjs';
import { memoryStore } from './local-store.mjs';

test('salvar tira a imagem do JSON da trilha e o aluno não recebe o gabarito escrito', async () => {
  const bundle = await build({entryPoints:['course.mjs'], bundle:true, write:false, format:'esm', platform:'node'});
  const {handleCourse} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const origin = 'https://musica.example';
  const content = memoryStore();
  const courseStore = {read:() => content.read('course'), write:(data, etag) => content.write('course', data, etag)};
  const lesson = {id:'aula-1', title:'Aula', materials:[{id:'m', title:'M', versions:[], published:null}]};
  const bankId = '55f6d222-64f9-4c45-b201-3e6b647adfc1';
  const activity = {id:bankId, versions:[{number:1, title:'Jogo', tags:[], block:{type:'Embed', body:'https://exemplo.com', answerKey:'resposta secreta'}}]};
  await courseStore.write({lessons:[lesson], tags:[], activities:[activity]});
  const store = memoryStore();
  const env = {DEV_PASSWORD:'demonstracao-professor', SESSION_SECRET:'chave-de-teste-com-mais-de-trinta-e-dois-caracteres'};
  const call = (path, data, cookie = '') => handleMusicRequest(new Request(origin + path, {
    method:data ? 'POST' : 'GET', headers:{origin, cookie}, body:data ? JSON.stringify(data) : undefined
  }), {env, ip:'192.0.2.1', store, course:(request, user) => handleCourse(request, user, courseStore)});
  const session = response => response.headers.get('set-cookie').split(';')[0];
  const teacher = session(await call('/api/session', {role:'dev', password:env.DEV_PASSWORD}));
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const blocks = [{type:'Imagem', body:png, alt:'Teclado'}, {type:'Atividade do banco', body:bankId, activityVersion:1}];
  const target = {lessonId:'aula-1', id:'m'};
  assert.equal((await call('/api/course', {...target, kind:'save', base:0, cursor:0, description:'x', content:{title:'M', blocks}}, teacher)).status, 200);
  assert.equal((await call('/api/course', {...target, kind:'publish', base:1, cursor:1}, teacher)).status, 200);
  const stored = JSON.stringify((await content.read('course')).data);
  assert.ok(!stored.includes('data:image'));
  assert.ok(stored.includes('resposta secreta'));

  await call('/api/students', {action:'create', username:'ana.s', name:'Ana', password:'senha inicial ana'}, teacher);
  const first = session(await call('/api/session', {role:'estudante', username:'ana.s', password:'senha inicial ana'}));
  const student = session(await call('/api/session', {action:'change-password', password:'senha definitiva ana'}, first));
  const text = await (await call('/api/course', null, student)).text();
  assert.ok(!text.includes('resposta secreta'));
  const image = JSON.parse(text).course[0].materials[0].blocks[0].body;
  assert.match(image, /^\/api\/word-image\?id=/);
  assert.equal((await call(image, null, student)).status, 200);
  assert.equal((await call(image)).status, 404);
});
