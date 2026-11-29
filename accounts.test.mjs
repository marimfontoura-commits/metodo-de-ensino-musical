import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMusicRequest } from './accounts.mjs';
import { build } from 'esbuild';
import { memoryStore } from './local-store.mjs';

test('cadastro, primeiro acesso, progresso isolado e redefinição', async () => {
  const origin = 'https://musica.example';
  const store = memoryStore();
  const bundle = await build({entryPoints:['course.mjs'], bundle:true, write:false, format:'esm', platform:'node'});
  const {handleCourse} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const content = memoryStore();
  const courseStore = {read:() => content.read('course'), write:(data,etag) => content.write('course',data,etag)};
  const published = id => ({id, published:1, versions:[{number:1, content:{title:id, blocks:[{type:'Texto',body:'Exemplo'}]}}]});
  await courseStore.write([
    {id:'aula-1', title:'Introdução', materials:[published('intro')]},
    {id:'aula-2', title:'Ritmo', materials:[published('pulso')]},
    {id:'rascunho', title:'Em edição', materials:[]},
    {id:'aula-3', title:'Ritmo', materials:[published('pausa')]},
    {id:'aula-4', title:'Revisão', materials:[published('revisao')]}
  ]);
  const extras = {
    env:{DEV_PASSWORD:'demonstracao-professor', SESSION_SECRET:'chave-de-teste-com-mais-de-trinta-e-dois-caracteres'},
    ip:'192.0.2.9', store, course:(request,user) => handleCourse(request,user,courseStore)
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
  const tags = (lessonId,tags,primary) => call('course',{kind:'lesson-tags',lessonId,tags,primary},teacher);
  assert.equal((await tags('aula-1',['Ritmo'],'Teoria')).status,400);
  assert.ok((await tags('aula-1',['Ritmo','Prática'],'Ritmo')).ok);
  const tagging = await tags('aula-4',['ritmo'],'ritmo');
  const catalog = (await tagging.json()).lessonTags;
  assert.deepEqual(catalog.map(item=>item.name),['Ritmo','Prática']);
  assert.ok((await tags('aula-1',[],null)).ok);
  assert.deepEqual((await (await call('course',null,teacher)).json()).lessonTags,catalog);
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
  assert.equal(listed.lessons.filter(lesson => lesson.title === 'Ritmo').length,2);
  const leoId = listed.students.find(student => student.username === 'leo').id;
  const assign = (username,id,lessonIds,cookie = teacher) => call('students',{action:'assign-lessons',username,id,lessonIds},cookie);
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
  assert.equal((await call('course',{kind:'lesson-tags',lessonId:'aula-1',tags:['Outro'],primary:'Outro'},anaActive)).status,403);
  const learnerPayload = await (await call('course',null,anaActive)).json();
  assert.equal(learnerPayload.lessonTags,undefined);
  assert.ok(learnerPayload.course.every(lesson=>!Object.hasOwn(lesson,'tagIds')));
  const visible = async cookie => (await (await call('course',null,cookie)).json()).course.map(lesson => lesson.id);
  assert.deepEqual(await visible(anaActive),['aula-1','aula-2','aula-3','aula-4']);
  assert.equal((await assign('leo',leoId,['aula-1','aula-4'],anaActive)).status,403);
  assert.equal((await assign('ana.silva',anaId,['inexistente'])).status,400);
  assert.equal((await assign('ana.silva',anaId,['aula-3','rascunho','aula-2'])).status,200);
  assert.equal((await assign('leo',leoId,['aula-1','aula-4'])).status,200);
  assert.deepEqual(await visible(anaActive),['aula-2','aula-3']);
  assert.deepEqual(await visible(leoActive),['aula-1','aula-4']);
  assert.equal((await call('progress',{materialId:'pulso',completed:true},leoActive)).status,404);
  assert.equal((await call('progress',{materialId:'inexistente',completed:true},anaActive)).status,404);
  assert.equal((await call('progress',{materialId:'pulso',completed:true},anaActive,'https://outra.example')).status,403);
  const saved = await Promise.all(['pulso','pausa'].map(materialId => call('progress',{materialId,completed:true},anaActive)));
  assert.ok(saved.every(response => response.ok));
  assert.deepEqual(await (await call('progress',null,leoActive)).json(),{completed:[]});
  const otherBrowser = session(await login('ana.silva',anaPassword));
  const anaProgress = await (await call('progress',null,otherBrowser)).json();
  assert.deepEqual(new Set(anaProgress.completed),new Set(['pulso','pausa']));

  assert.equal((await assign('ana.silva',anaId,[])).status,200);
  assert.deepEqual(await visible(anaActive),[]);
  assert.deepEqual(await (await call('progress',null,anaActive)).json(),{completed:[]});
  assert.equal((await assign('ana.silva',anaId,null)).status,200);
  assert.deepEqual(await visible(anaActive),['aula-1','aula-2','aula-3','aula-4']);
  assert.deepEqual(new Set((await (await call('progress',null,anaActive)).json()).completed),new Set(['pulso','pausa']));

  await assign('ana.silva',anaId,['aula-2']);
  await assign('leo',leoId,['aula-1']);
  const toolId = 'f8c34618-5b5d-4c75-9b78-75f7c87eec58';
  const tool = {name:'Metrônomo',description:'Prática',body:'https://example.com/metronomo',
    scope:'selected',lessonIds:['aula-2'],materialIds:[]};
  const toolChange = (action,revision,draft,cookie=teacher) => call('tools',{action,id:toolId,revision,draft},cookie);
  const studentTools = async cookie => (await (await call('tools',null,cookie)).json()).tools;
  assert.equal((await toolChange('publish',null,tool,anaActive)).status,403);
  const savedTool = (await (await toolChange('save',null,tool)).json()).tools[0];
  assert.deepEqual(await studentTools(anaActive),[]);
  const publicTool = (await (await toolChange('publish',savedTool.revision,tool)).json()).tools[0];
  assert.equal((await studentTools(anaActive))[0].published.name,'Metrônomo');
  assert.deepEqual(await studentTools(leoActive),[]);
  assert.equal((await toolChange('save',savedTool.revision,tool)).status,409);
  const revisedTool = (await (await toolChange('save',publicTool.revision,{...tool,name:'Pulso'})).json()).tools[0];
  assert.equal((await studentTools(anaActive))[0].published.name,'Metrônomo');
  const hiddenTool = (await (await toolChange('unpublish',revisedTool.revision)).json()).tools[0];
  assert.deepEqual(await studentTools(anaActive),[]);
  assert.ok((await toolChange('delete',hiddenTool.revision)).ok);
  const sample = process.env.TOOL_HTML_TEST_FILE ? await readFile(process.env.TOOL_HTML_TEST_FILE,'utf8') : '<main>Jogo</main>';
  const htmlUpload = (body,cookie=teacher) => handleMusicRequest(new Request(origin+'/api/tools?upload=html',{
    method:'POST',headers:{origin,cookie,'Content-Type':'text/plain; charset=utf-8'},body
  }),extras);
  const htmlAtLimit = '<main>' + 'x'.repeat(4_999_987) + '</main>';
  assert.equal((await htmlUpload(htmlAtLimit,anaActive)).status,403);
  assert.equal((await htmlUpload(htmlAtLimit+'x')).status,400);
  assert.equal((await htmlUpload(htmlAtLimit)).status,201);
  const gameUpload = await htmlUpload(sample);
  assert.equal(gameUpload.status,201);
  const {asset:gameAsset} = await gameUpload.json();
  const game = {...tool,name:'Jogo de notas',body:undefined,asset:gameAsset};
  const gameSaved = (await (await toolChange('publish',null,game)).json()).tools[0];
  assert.equal(gameSaved.published.body,undefined);
  assert.equal(gameSaved.published.html,true);
  const gamePath = 'tools?resource='+toolId;
  assert.equal((await call(gamePath,null,leoActive)).status,404);
  const gameResponse = await call(gamePath,null,anaActive);
  assert.equal(gameResponse.headers.get('content-type'),'text/plain; charset=utf-8');
  assert.equal(await gameResponse.text(),sample);
  assert.equal(await (await call(gamePath+'&version=draft',null,teacher)).text(),sample);
  assert.ok((await toolChange('delete',gameSaved.revision)).ok);
  const upload = await call('word-image',{source:'data:image/png;base64,iVBORw0KGgo='},teacher);
  const {path:uploadedPath} = await upload.json();
  assert.match(uploadedPath,/^\/api\/word-image\?id=/);
  assert.equal((await call('word-image',{source:'data:image/png;base64,iVBORw0KGgo='},anaActive)).status,403);
  const imageImport = await call('course',{kind:'import-word',lessonId:'aula-2',
    batchId:'f9bc6cd8-0bf5-44bd-97ac-872519dddd39',materials:[{title:'Ilustração',blocks:[
      {type:'Imagem',body:uploadedPath,alt:'Exemplo'}
    ]}]},teacher);
  const imageCourse = (await imageImport.json()).editorCourse;
  const importedImage = imageCourse.find(lesson=>lesson.id==='aula-2').materials.at(-1);
  const asset = importedImage.blocks[0].body;
  assert.match(asset,/^\/api\/word-image\?id=/);
  const imagePath = asset.slice('/api/'.length);
  assert.equal((await call(imagePath,null,teacher)).headers.get('content-type'),'image/png');
  assert.equal((await call(imagePath,null,anaActive)).status,404);
  assert.ok((await call('course',{kind:'publish',lessonId:'aula-2',id:importedImage.id,base:1},teacher)).ok);
  assert.equal((await call(imagePath,null,anaActive)).status,200);
  assert.equal((await call(imagePath,null,leoActive)).status,404);
  await assign('ana.silva',anaId,null);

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
