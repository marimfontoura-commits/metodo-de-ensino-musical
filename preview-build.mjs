import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const result = await build({
  stdin: {
    loader:'js', resolveDir:process.cwd(), contents:`
      import { handleCourse } from './course.mjs';
      const key = 'music-course-demo-v1';
      const originalFetch = window.fetch.bind(window);
      window.fetch = (url, options) => {
        if (url !== '/api/course') return originalFetch(url, options);
        const request = new Request('https://preview.local/api/course', options);
        return handleCourse(request, {id:'demo', email:'Professor', roles:['editor']}, {
          async read() {
            try { return {data:JSON.parse(localStorage.getItem(key))}; } catch { return null; }
          },
          async write(data) {
            localStorage.setItem(key, JSON.stringify(data));
            return true;
          }
        });
      };
      document.body.dataset.auth = 'app';
      import('./app.js');
    `
  },
  plugins:[{name:'music-source', setup(builder) {
    builder.onResolve({filter:/^\.\/music\.js$/}, args => args.importer.endsWith('/app.js') ? {path:process.cwd()+'/music/integration.tsx'} : undefined);
  }}],
  jsx:'automatic', bundle:true, minify:true, format:'iife', write:false, outfile:'preview.js'
});
const script = result.outputFiles.find(file => file.path.endsWith('.js')).text;
const musicCss = result.outputFiles.find(file => file.path.endsWith('.css')).text;
const shellCss = await readFile('style.css', 'utf8');
const favicon = 'data:image/png;base64,' + (await readFile('favicon.png')).toString('base64');
const html = (await readFile('index.html', 'utf8')).replaceAll('="favicon.png"', '="' + favicon + '"').replace(
  /<link rel="stylesheet" href="music\.css">.*?<\/script>/,
  () => '<style>' + musicCss + '\n' + shellCss + '</style>'
).replace('</body>', () => '<script>' + script.replace(/<\/script/gi, '<\\/script') + '</script></body>');
await writeFile('../previa-metodo-musical.html', html);
