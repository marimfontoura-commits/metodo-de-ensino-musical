import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { memoryStore } from './local-store.mjs';
import { handleMusicRequest } from './accounts.mjs';

const bundle = await build({entryPoints:['course.mjs'], bundle:true, write:false, format:'esm', platform:'node'});
const {handleCourse} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const store = memoryStore();
const content = memoryStore();
const courseStore = {read:() => content.read('course'), write:(data,etag) => content.write('course',data,etag)};
const port = Number(process.env.PORT ?? 8080);
const origin = 'http://localhost:' + port;
const env = {DEV_PASSWORD:randomBytes(12).toString('base64url'), SESSION_SECRET:randomBytes(32).toString('base64url')};
const files = { '/':'text/html', '/auth.js':'text/javascript', '/app.js':'text/javascript', '/music.js':'text/javascript',
  '/style.css':'text/css', '/music.css':'text/css' };

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 6_000_000) { res.writeHead(413).end(); return; }
        chunks.push(chunk);
      }
      const response = await handleMusicRequest(new Request(url, {
        method:req.method, headers:req.headers, body:chunks.length ? Buffer.concat(chunks) : undefined
      }), {
        env, ip:'localhost', store, course:(request, actor) => handleCourse(request, actor, courseStore),
        async publishedIds() {
          const response = await handleCourse(new Request(origin + '/api/course'), {id:'preview', email:'Aluno', roles:[]}, courseStore);
          const {course} = await response.json();
          return new Set(course.flatMap(lesson => lesson.materials.map(item => item.id)));
        }
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    if (!Object.hasOwn(files, url.pathname)) { res.writeHead(404).end(); return; }
    const file = url.pathname === '/' ? '/index.html' : url.pathname;
    res.writeHead(200, {'Content-Type':files[url.pathname] + '; charset=utf-8'});
    res.end(await readFile('public' + file));
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log('Prévia local: ' + origin);
  console.log('Senha de professor da prévia: ' + env.DEV_PASSWORD);
});
