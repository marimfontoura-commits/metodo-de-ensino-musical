import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMusicRequest } from './accounts.mjs';
import { memoryStore } from './local-store.mjs';

test('cadastro, primeiro acesso, progresso isolado e redefinição', async () => {
  const origin = 'https://musica.example';
  const store = memoryStore();
  const extras = {
    env:{DEV_PASSWORD:'demonstracao-professor', SESSION_SECRET:'chave-de-teste-com-mais-de-trinta-e-dois-caracteres'},
    ip:'192.0.2.9', store, course:(request, user) => Response.json({}, {status:user ? 200 : 401}),
    publishedIds:async () => new Set(['pulso','pausa'])
  };
  const call = (path, data, cookie, requestOrigin = origin) => handleMusicRequest(new Request(origin + '/api/' + path, {
    method:data ? 'POST' : 'GET',
    headers:{origin:requestOrigin, ...(cookie ? {cookie} : {})},
    body:data ? JSON.stringify(data) : undefined
  }), extras);
  function session(response) {
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const login = (username, password) => call('session',{role:'estudante',username,password});
  const teacher = session(await call('session',{role:'dev',password:extras.env.DEV_PASSWORD}));
  const create = (username, name, password = 'senha inicial de teste') => call('students',{action:'create',username,name,password},teacher);
  const anaTemporary = 'frase inicial da Ana';
  assert.equal((await create('ana.silva','Ana Silva','curta')).status,400);
  const ana = await create('Ana.Silva','Ana Silva',anaTemporary);
  assert.equal(ana.status,201);
  const anaCreated = await ana.json();
  const {student:{id:anaId}} = anaCreated;
  assert.equal(anaCreated.password,undefined);
  assert.equal((await create('ana.silva','Outra Ana')).status,409);
  const leoTemporary = 'frase inicial do Leo';
  assert.equal((await create('leo','Leo',leoTemporary)).status,201);
  const listed = await (await call('students',null,teacher)).json();
  assert.equal(listed.students.length,2);
  assert.ok(!JSON.stringify(listed).includes(anaTemporary));
  assert.notEqual((await store.read('student/ana.silva')).data.hash,anaTemporary);

  const anaInitial = session(await login('ana.silva',anaTemporary));
  const leoInitial = session(await login('leo',leoTemporary));
  assert.deepEqual(await (await call('session',null,anaInitial)).json(),{role:'student',temporary:true});
  assert.equal((await call('course',null,anaInitial)).status,403);
  assert.equal((await call('progress',null,anaInitial)).status,403);
  assert.equal((await call('students',null,anaInitial)).status,403);
  assert.equal((await call('session',{action:'change-password',password:anaTemporary},anaInitial)).status,400);

  const finish = (cookie,password) => call('session',{action:'change-password',password},cookie);
  const anaPassword = 'senha individual de Ana';
  const anaActive = session(await finish(anaInitial,anaPassword));
  const leoActive = session(await finish(leoInitial,'senha individual do Leo'));
  assert.equal((await call('session',null,anaInitial)).status,401);
  assert.equal((await call('course',null,anaActive)).status,200);
  assert.equal((await call('progress',{materialId:'inexistente',completed:true},anaActive)).status,404);
  assert.equal((await call('progress',{materialId:'pulso',completed:true},anaActive,'https://outra.example')).status,403);
  const saved = await Promise.all(['pulso','pausa'].map(materialId => call('progress',{materialId,completed:true},anaActive)));
  assert.ok(saved.every(response => response.ok));
  assert.deepEqual(await (await call('progress',null,leoActive)).json(),{completed:[]});
  const otherBrowser = session(await login('ana.silva',anaPassword));
  const anaProgress = await (await call('progress',null,otherBrowser)).json();
  assert.deepEqual(new Set(anaProgress.completed),new Set(['pulso','pausa']));

  const replacement = 'nova senha inicial de Ana';
  const reset = await call('students',{action:'reset',username:'ana.silva',id:anaId,password:replacement},teacher);
  assert.equal(reset.status,200);
  assert.equal((await call('session',null,otherBrowser)).status,401);
  assert.equal((await login('ana.silva',anaPassword)).status,401);
  const resetSession = session(await login('ana.silva',replacement));
  const renewed = session(await finish(resetSession,'minha nova senha pessoal'));
  assert.deepEqual(new Set((await (await call('progress',null,renewed)).json()).completed),new Set(['pulso','pausa']));
  const undo = await call('progress',{materialId:'pausa',completed:false},renewed);
  assert.deepEqual(await undo.json(),{completed:['pulso']});

  const deleteAna = {action:'delete',username:'ana.silva',id:anaId};
  assert.equal((await call('students',deleteAna,leoActive)).status,403);
  assert.equal((await call('students',deleteAna,teacher)).status,200);
  assert.equal((await call('session',null,renewed)).status,401);
  assert.equal((await login('ana.silva','minha nova senha pessoal')).status,401);
  assert.deepEqual((await (await call('students',null,teacher)).json()).students.map(student => student.username),['leo']);
  const recreated = await create('ana.silva','Ana Silva');
  const {student:recreatedStudent} = await recreated.json();
  assert.notEqual(recreatedStudent.id,anaId);
  assert.equal((await call('students',deleteAna,teacher)).status,404);
  const newAna = session(await login('ana.silva','senha inicial de teste'));
  const newAnaActive = session(await finish(newAna,'nova conta sem progresso'));
  assert.deepEqual(await (await call('progress',null,newAnaActive)).json(),{completed:[]});

  for (let i = 0; i < 8; i++) assert.equal((await login('inexistente','senha errada')).status,401);
  assert.equal((await login('inexistente','senha errada')).status,429);
});
