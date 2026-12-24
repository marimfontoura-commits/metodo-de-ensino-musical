import { copyFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

await Promise.all([mkdir('public',{recursive:true}),mkdir('functions',{recursive:true})]);
await Promise.all(['index.html','style.css','favicon.png'].map(file=>copyFile(file,'public/'+file)));
await Promise.all([
  build({entryPoints:['word-import.mjs'],bundle:true,format:'esm',platform:'browser',minify:true,outfile:'public/word-import.mjs'}),
  build({entryPoints:['music/integration.tsx'],bundle:true,format:'esm',platform:'browser',jsx:'automatic',minify:true,outfile:'public/music.js'}),
  build({entryPoints:['app.js'],bundle:true,format:'esm',platform:'browser',minify:true,external:['./music.js','./word-import.mjs'],outfile:'public/app.js'}),
  build({entryPoints:['auth.mjs'],bundle:true,format:'esm',platform:'browser',minify:true,external:['/app.js'],outfile:'public/auth.js'}),
  build({entryPoints:['course-function.mjs'],bundle:true,format:'esm',platform:'node',packages:'external',outfile:'functions/course.mjs'})
]);
