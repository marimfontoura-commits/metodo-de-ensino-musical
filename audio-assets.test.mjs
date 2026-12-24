import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { handleAudio, audioPartSize } from './audio-assets.mjs';
import { memoryStore } from './local-store.mjs';

const origin = 'https://musica.example';
const teacher = {role:'dev', id:'dev', email:'Professor', roles:['editor']};
const student = {role:'student', id:'ana', email:'Ana', roles:[], lessonIds:null, student:{temporary:false}};

async function setup() {
  const bundle = await build({entryPoints:['course.mjs'], bundle:true, write:false, format:'esm', platform:'node'});
  const {handleCourse} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const store = memoryStore();
  const content = memoryStore();
  const courseStore = {read:() => content.read('course'), write:(data, etag) => content.write('course', data, etag)};
  await courseStore.write([{id:'aula-1', title:'Escuta', materials:[{id:'sons', title:'Sons', versions:[], published:null}]}]);
  const course = (request, user) => handleCourse(request, user, courseStore);
  const audio = (path, user, options) => handleAudio(new Request(origin + path, options), store, user, course);
  const edit = action => course(new Request(origin + '/api/course', {method:'POST', body:JSON.stringify({lessonId:'aula-1', id:'sons', ...action})}), teacher);
  const upload = async bytes => {
    const parts = [];
    for (let at = 0; at < bytes.length; at += audioPartSize) {
      const response = await audio('/api/audio?part', teacher, {method:'POST', body:bytes.subarray(at, at + audioPartSize)});
      parts.push((await response.json()).part);
    }
    return audio('/api/audio', teacher, {method:'POST', body:JSON.stringify({parts})});
  };
  return {audio, edit, upload};
}

function mp3(size) {
  const bytes = Buffer.alloc(size);
  for (let i = 0; i < size; i++) bytes[i] = (i * 31 + (i >> 9)) & 255;
  bytes.write('ID3', 0, 'latin1');
  return bytes;
}

test('envia o MP3 em partes e devolve os mesmos bytes, inteiro ou por trechos', async () => {
  const {audio, upload} = await setup();
  const source = mp3(audioPartSize * 2 + 12345);
  const {path} = await (await upload(source)).json();
  assert.match(path, /^\/api\/audio\?id=[a-f0-9]{64}$/);
  assert.equal((await (await upload(source)).json()).path, path);

  const whole = await audio(path, teacher);
  assert.equal(whole.headers.get('content-type'), 'audio/mpeg');
  assert.ok(Buffer.from(await whole.arrayBuffer()).equals(source));

  const range = value => audio(path, teacher, {headers:{range:value}});
  const pieces = [];
  for (let at = 0; at < source.length;) {
    const response = await range('bytes=' + at + '-');
    assert.equal(response.status, 206);
    const piece = Buffer.from(await response.arrayBuffer());
    assert.equal(response.headers.get('content-range'), `bytes ${at}-${at + piece.length - 1}/${source.length}`);
    pieces.push(piece);
    at += piece.length;
  }
  assert.ok(Buffer.concat(pieces).equals(source));
  const probe = await range('bytes=0-1');
  assert.equal(probe.headers.get('content-range'), 'bytes 0-1/' + source.length);
  assert.equal((await probe.arrayBuffer()).byteLength, 2);
  const tail = await range('bytes=-100');
  assert.ok(Buffer.from(await tail.arrayBuffer()).equals(source.subarray(-100)));
  assert.equal((await range('bytes=' + source.length + '-')).status, 416);
});

test('recusa quem não é professor, arquivos que não são MP3 e envios incompletos', async () => {
  const {audio, upload} = await setup();
  for (const user of [student, null]) {
    assert.equal((await audio('/api/audio?part', user, {method:'POST', body:mp3(100)})).status, 403);
  }
  assert.equal((await upload(Buffer.from('RIFF arquivo wav'))).status, 400);
  assert.equal((await audio('/api/audio?part', teacher, {method:'POST', body:mp3(audioPartSize + 1)})).status, 400);
  assert.equal((await audio('/api/audio', teacher, {method:'POST', body:JSON.stringify({parts:['a'.repeat(64)]})})).status, 400);
  assert.equal((await audio('/api/audio', teacher, {method:'POST', body:'{}'})).status, 400);
});

test('o aluno ouve só depois da publicação e com a aula liberada', async () => {
  const {audio, edit, upload} = await setup();
  const {path} = await (await upload(mp3(5000))).json();
  const save = (body, base) => edit({kind:'save', base, cursor:base, description:'Áudio', content:{title:'Sons', blocks:[{type:'Áudio', body, title:'Flauta'}]}});
  assert.equal((await save('https://exemplo.com/som.mp3', 0)).status, 400);
  assert.equal((await save('', 0)).status, 200);
  assert.match((await (await edit({kind:'publish', base:1, cursor:1})).json()).error, /envie um arquivo MP3/);
  assert.equal((await save(path, 1)).status, 200);
  assert.equal((await audio(path, student)).status, 404);
  assert.equal((await edit({kind:'publish', base:2, cursor:2})).status, 200);
  assert.equal((await audio(path, student)).status, 200);
  assert.equal((await audio(path, {...student, lessonIds:[]})).status, 404);
  assert.equal((await audio(path, {...student, student:{temporary:true}})).status, 404);
  assert.equal((await audio(path, null)).status, 404);
});
