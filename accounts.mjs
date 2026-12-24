import { readWordImage, storeBlockImages, storeWordImages } from './word-assets.mjs';
import { handleAudio } from './audio-assets.mjs';
import { handleToolLibrary } from './tool-library.mjs';
import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const scryptOptions = {N:32768, r:8, p:3, maxmem:48 * 1024 * 1024};
const hour = 3600;
const cookieName = '__Host-music-session';
const usernameOf = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 128 && Boolean(value.trim());
const validUsername = value => /^[a-z0-9][a-z0-9._-]{2,31}$/.test(value);
const accountKey = username => 'student/' + username;
const sign = (value, secret) => createHmac('sha256', secret).update(value).digest('base64url');

function equal(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function passwordRecord(password, salt = randomBytes(16).toString('base64url')) {
  const hash = await derive(password, salt, 64, scryptOptions);
  return {salt, hash:hash.toString('base64url')};
}

function reply(body, status = 200, token, age = 8 * hour) {
  const headers = {'Cache-Control':'no-store'};
  if (token !== undefined) {
    headers['Set-Cookie'] = `${cookieName}=${token}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
  }
  return Response.json(body, {status, headers});
}

function issueSession(user, secret) {
  const age = user.temporary ? 30 * 60 : 8 * hour;
  const value = Buffer.from(JSON.stringify({
    role:user.role, username:user.username, id:user.id, revision:user.revision,
    expires:Math.floor(Date.now() / 1000) + age
  })).toString('base64url');
  return reply({ok:true}, 200, value + '.' + sign(value, secret), age);
}

async function authenticate(request, secret, store) {
  const token = request.headers.get('cookie')?.split(';').map(value => value.trim())
    .find(value => value.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  if (!token || token.length > 1024) return null;
  const [value, mac, extra] = token.split('.');
  if (!mac || extra !== undefined || !equal(mac, sign(value, secret))) return null;
  const data = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  if (!Number.isFinite(data.expires) || data.expires <= Date.now() / 1000) return null;
  if (data.role === 'dev') return {role:'dev', id:'dev', email:'Professor', roles:['editor']};
  if (data.role !== 'student' || !validUsername(data.username)) return null;
  const row = await store.read(accountKey(data.username));
  const student = row?.data;
  if (!student || student.deleted || student.id !== data.id || student.revision !== data.revision ||
      (student.temporary && student.temporaryUntil <= Date.now())) return null;
  return {role:'student', id:student.id, email:student.name, roles:[], lessonIds:student.lessonIds ?? null, student, row};
}

async function reserveAttempt(store, key, limit) {
  for (let retry = 0; retry < 8; retry++) {
    const row = await store.read(key);
    const now = Date.now();
    const bucket = row?.data;
    const next = bucket?.until > now ? {...bucket, attempts:bucket.attempts + 1}
      : {until:now + 15 * 60_000, attempts:1};
    if (next.attempts > limit) return false;
    if (await store.write(key, next, row?.etag)) return true;
  }
  return false;
}

function publicStudent(student) {
  return {id:student.id, name:student.name, username:student.username, temporary:student.temporary, lessonIds:student.lessonIds ?? null,
    temporaryExpired:student.temporary && student.temporaryUntil <= Date.now()};
}

async function readCourse(request, course, user) {
  const response = await course(new Request(new URL('/api/course', request.url)), user);
  if (!response.ok) throw new Error('Trilha indisponível');
  return response.json();
}

async function catalog(request, course, user) {
  const {editorCourse} = await readCourse(request, course, user);
  return editorCourse.map(({id, title, materials}) => ({id, title, published:materials.some(item => item.published)}));
}

async function manageStudents(request, store, user, course) {
  if (user?.role !== 'dev') return reply({error:'Acesso exclusivo de professor.'}, 403);
  if (request.method === 'GET') {
    const students = (await store.list('student/')).filter(student => !student.deleted).map(publicStudent);
    return reply({students:students.sort((a,b) => a.name.localeCompare(b.name, 'pt-BR')), lessons:await catalog(request, course, user)});
  }
  if (request.method !== 'POST') return reply({error:'Método inválido.'}, 405);
  const input = await request.json().catch(() => null);
  const username = usernameOf(input?.username);
  if (!validUsername(username)) return reply({error:'Use de 3 a 32 caracteres no usuário: letras sem acento, números, ponto, hífen ou sublinhado.'}, 400);
  const action = input.action;
  if (!['create','reset','delete','assign-lessons'].includes(action)) return reply({error:'Operação inválida.'}, 400);
  const create = action === 'create';
  const key = accountKey(username);
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (create && (!name || name.length > 100)) return reply({error:'Informe um nome de até 100 caracteres.'}, 400);
  const assigning = action === 'assign-lessons';
  if (assigning && input.lessonIds !== null) {
    if (!Array.isArray(input.lessonIds) || !input.lessonIds.every(id => typeof id === 'string')) {
      return reply({error:'Seleção de aulas inválida.'}, 400);
    }
    const lessonIds = new Set((await catalog(request, course, user)).map(lesson => lesson.id));
    if (input.lessonIds.some(id => !lessonIds.has(id))) return reply({error:'Uma das aulas foi removida. Atualize a lista.'}, 400);
  }
  if ((create || action === 'reset') && !validPassword(input.password)) return reply({error:'Informe uma senha inicial de 12 a 128 caracteres.'}, 400);
  const credential = create || action === 'reset' ? await passwordRecord(input.password) : null;
  for (let retry = 0; retry < 8; retry++) {
    const row = await store.read(key);
    const active = row?.data && !row.data.deleted ? row.data : null;
    if (create && active) return reply({error:'Esse nome de usuário já está em uso.'}, 409);
    if (!create && (!active || input.id !== active.id)) return reply({error:'Aluno não encontrado. Atualize a lista.'}, 404);
    if (action === 'delete') {
      if (await store.write(key, {deleted:true}, row.etag)) return reply({ok:true});
      continue;
    }
    if (assigning) {
      const student = {...active, lessonIds:input.lessonIds === null ? null : [...new Set(input.lessonIds)]};
      if (await store.write(key, student, row.etag)) return reply({student:publicStudent(student)});
      continue;
    }
    const student = {
      ...(active ?? {id:randomUUID(), name, username, completed:[]}),
      ...credential, revision:randomUUID(), temporary:true, temporaryUntil:Date.now() + 7 * 24 * hour * 1000
    };
    if (await store.write(key, student, row?.etag)) return reply({student:publicStudent(student)}, create ? 201 : 200);
  }
  return reply({error:'A alteração não foi salva. Tente novamente.'}, 409);
}

async function login(store, secret, teacherPassword, ip, input) {
  const {role, password} = input ?? {};
  const username = usernameOf(input?.username);
  const denied = () => reply({error:'Usuário ou senha inválidos. Se precisar, peça uma nova senha ao professor.'}, 401);
  if (typeof password !== 'string' || !password || password.length > 1024 ||
      (role !== 'dev' && (role !== 'estudante' || !validUsername(username)))) return denied();
  const base = 'attempt/';
  const bucket = sign(JSON.stringify([ip,role,role === 'dev' ? '' : username]), secret);
  const ipBucket = sign(JSON.stringify([ip,role]), secret);
  if (!await reserveAttempt(store, base + 'ip/' + ipBucket, 80) ||
      !await reserveAttempt(store, base + 'login/' + bucket, 8)) {
    return reply({error:'Muitas tentativas. Aguarde 15 minutos e tente novamente.'}, 429);
  }
  if (role === 'dev') return equal(password, teacherPassword) ? issueSession({role:'dev'}, secret) : denied();
  const student = (await store.read(accountKey(username)))?.data;
  const {hash} = await passwordRecord(password, student?.salt ?? 'sem-registro');
  if (!student || student.deleted || !equal(hash, student.hash) || (student.temporary && student.temporaryUntil <= Date.now())) return denied();
  return issueSession({...student, role:'student'}, secret);
}

async function changePassword(input, user, store, secret) {
  if (user?.role !== 'student' || !user.student.temporary) return reply({error:'Entre com a senha temporária.'}, 403);
  const password = input?.password;
  if (!validPassword(password)) {
    return reply({error:'Escolha uma senha de 12 a 128 caracteres.'}, 400);
  }
  const {hash} = await passwordRecord(password, user.student.salt);
  if (equal(hash, user.student.hash)) return reply({error:'Escolha uma senha diferente da senha temporária.'}, 400);
  const student = {...user.student, ...(await passwordRecord(password)), revision:randomUUID(), temporary:false};
  delete student.temporaryUntil;
  if (!await store.write(accountKey(student.username), student, user.row.etag)) {
    return reply({error:'O acesso foi alterado. Entre novamente.'}, 409, '', 0);
  }
  return issueSession({...student, role:'student'}, secret);
}

async function progress(request, user, store, course) {
  if (user?.role !== 'student' || user.student.temporary) return reply({error:'Entre como aluno para acessar o progresso.'}, 403);
  const accessibleIds = async student => {
    const {course:lessons} = await readCourse(request, course, {...user, lessonIds:student.lessonIds ?? null});
    return new Set(lessons.flatMap(lesson => lesson.materials.map(item => item.id)));
  };
  if (request.method === 'GET') {
    const ids = await accessibleIds(user.student);
    return reply({completed:user.student.completed.filter(id => ids.has(id))});
  }
  if (request.method !== 'POST') return reply({error:'Método inválido.'}, 405);
  const input = await request.json().catch(() => null);
  if (typeof input?.materialId !== 'string' || typeof input.completed !== 'boolean') {
    return reply({error:'Informe o material e o estado da conclusão.'}, 400);
  }
  const key = accountKey(user.student.username);
  for (let retry = 0; retry < 8; retry++) {
    const row = retry ? await store.read(key) : user.row;
    if (row?.data.revision !== user.student.revision) return reply({error:'O acesso foi alterado. Entre novamente.'}, 401);
    const ids = await accessibleIds(row.data);
    if (!ids.has(input.materialId)) return reply({error:'Material indisponível.'}, 404);
    const visibleProgress = items => [...items].filter(id => ids.has(id));
    const completed = new Set(row.data.completed);
    if (input.completed === completed.has(input.materialId)) return reply({completed:visibleProgress(completed)});
    if (input.completed) completed.add(input.materialId);
    else completed.delete(input.materialId);
    const next = {...row.data, completed:[...completed]};
    if (await store.write(key, next, row.etag)) return reply({completed:visibleProgress(next.completed)});
  }
  return reply({error:'O progresso não foi salvo. Tente novamente.'}, 409);
}

export async function handleMusicRequest(request, {env, ip, store, course}) {
  const url = new URL(request.url);
  if (request.method === 'POST' && request.headers.get('origin') !== url.origin) return reply({error:'Origem inválida.'}, 403);
  const {DEV_PASSWORD, SESSION_SECRET} = env;
  if (!DEV_PASSWORD || !SESSION_SECRET || SESSION_SECRET.length < 32) {
    return reply({error:'Configure DEV_PASSWORD e SESSION_SECRET no Netlify.'}, 503);
  }
  const secret = sign('music-v2:' + DEV_PASSWORD, SESSION_SECRET);
  try {
    if (url.pathname === '/api/session' && request.method === 'POST') {
      const input = await request.json().catch(() => null);
      if (input?.action === 'logout') return reply({ok:true}, 200, '', 0);
      if (input?.action !== 'change-password') return await login(store, secret, DEV_PASSWORD, ip, input);
      const user = await authenticate(request, secret, store);
      return await changePassword(input, user, store, secret);
    }
    const user = await authenticate(request, secret, store);
    if (url.pathname === '/api/session' && request.method === 'GET') {
      return user ? reply({role:user.role, temporary:user.student?.temporary ?? false}) : reply({error:'Entre para continuar.'}, 401);
    }
    if (url.pathname === '/api/word-image') return await readWordImage(request, store, user, course);
    if (url.pathname === '/api/audio') return await handleAudio(request, store, user, course);
    if (url.pathname === '/api/tools') return await handleToolLibrary(request, user, store, course);
    if (url.pathname === '/api/students') return await manageStudents(request, store, user, course);
    if (url.pathname === '/api/progress') return await progress(request, user, store, course);
    if (url.pathname === '/api/course') {
      if (user?.student?.temporary) return reply({error:'Troque a senha temporária para acessar a trilha.'}, 403);
      if (request.method === 'POST' && user?.role === 'dev') {
        const input = await request.clone().json().catch(()=>null);
        if (input?.kind === 'save' && Array.isArray(input.content?.blocks) &&
            input.content.blocks.some(block => block?.type === 'Imagem' && String(block.body).startsWith('data:'))) {
          await storeBlockImages(input.content.blocks, store);
          return await course(new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(input)}),user);
        }
        if (input?.kind === 'import-word' && Array.isArray(input.materials) && input.materials.length <= 50 &&
            new TextEncoder().encode(JSON.stringify(input.materials)).byteLength <= 4_000_000 &&
            input.materials.every(item => Array.isArray(item?.blocks) && item.blocks.every(block => block && typeof block === 'object'))) {
          await storeWordImages(input,store);
          return await course(new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(input)}),user);
        }
      }
      return await course(request, user);
    }
    return reply({error:'Operação indisponível.'}, 405);
  } catch (error) {
    console.error('Falha no serviço de contas', error?.name);
    return reply({error:'Não foi possível completar a operação. Tente novamente.'}, 503);
  }
}
