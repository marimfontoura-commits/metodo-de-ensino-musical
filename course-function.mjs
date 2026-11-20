import { createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { handleCourse } from './course.mjs';

export const config = {path:['/api/course','/api/session']};
const duration = 8 * 60 * 60;
const cookieName = '__Host-music-session';

function equal(a,b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left,right);
}

function signature(value,secret) {
  return createHmac('sha256',secret).update(value).digest('base64url');
}

function session(request,secret) {
  const token = request.headers.get('cookie')?.split(';').map(value=>value.trim())
    .find(value=>value.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  const [role, expiry, digest, extra] = (token ?? '').split('.');
  if (extra !== undefined || !['dev','estudante'].includes(role) || !/^\d+$/.test(expiry) ||
      Number(expiry) <= Math.floor(Date.now()/1000) || !digest ||
      !equal(digest,signature(role+'.'+expiry,secret))) return null;
  return {id:role,email:role==='dev'?'Professor':'Estudante',roles:role==='dev'?['editor']:[]};
}

function reply(body,status=200,token,age=duration) {
  const headers = {'Cache-Control':'no-store'};
  if (token !== undefined) headers['Set-Cookie'] =
    cookieName+'='+token+'; Path=/; Max-Age='+age+'; HttpOnly; Secure; SameSite=Strict';
  return Response.json(body,{status,headers});
}

export default async function course(request) {
  const url = new URL(request.url);
  if (request.method === 'POST' && request.headers.get('origin') !== url.origin) {
    return reply({error:'Origem inválida.'},403);
  }
  const {DEV_PASSWORD, STUDENT_PASSWORD, SESSION_SECRET} = process.env;
  if (!DEV_PASSWORD || !STUDENT_PASSWORD || DEV_PASSWORD === STUDENT_PASSWORD || !SESSION_SECRET || SESSION_SECRET.length < 32) {
    return reply({error:'Configure duas senhas diferentes e a chave de sessão no Netlify.'},503);
  }
  const secret = signature(JSON.stringify([DEV_PASSWORD,STUDENT_PASSWORD]),SESSION_SECRET);
  if (url.pathname === '/api/session') {
    if (request.method !== 'POST') return reply({error:'Método inválido.'},405);
    const input = await request.json().catch(()=>null);
    if (input?.logout === true) return reply({ok:true},200,'',0);
    const expected = input?.role === 'dev' ? DEV_PASSWORD : input?.role === 'estudante' ? STUDENT_PASSWORD : null;
    if (!expected || typeof input.password !== 'string' || !equal(input.password,expected)) {
      return reply({error:'Perfil ou senha incorretos.'},401);
    }
    const value = input.role+'.'+(Math.floor(Date.now()/1000)+duration);
    return reply({ok:true},200,value+'.'+signature(value,secret));
  }
  return handleCourse(request,session(request,secret),{
    async read() {
      return getStore({name:'music-course',consistency:'strong'}).getWithMetadata('course',{type:'json'});
    },
    async write(data,etag) {
      const result = await getStore({name:'music-course',consistency:'strong'})
        .setJSON('course',data,etag ? {onlyIfMatch:etag} : {onlyIfNew:true});
      return result.modified;
    }
  });
}
