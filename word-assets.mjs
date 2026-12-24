import { createHash } from 'node:crypto';

const inline = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/;

async function saveWordImage(source, store) {
  if (typeof source !== 'string' || source.length > 1_400_000) return null;
  const match = inline.exec(source);
  if (!match) return null;
  const id = createHash('sha256').update(source).digest('hex');
  const key = 'word-image/' + id;
  if (!(await store.read(key)) && !await store.write(key,{type:match[1],base64:match[2]}) && !(await store.read(key))) {
    throw new Error('Não foi possível armazenar a imagem.');
  }
  return '/api/word-image?id=' + id;
}

export async function storeWordImages(action, store) {
  for (const material of action.materials ?? []) {
    await storeBlockImages(material.blocks, store);
  }
}

// Tira as imagens embutidas do JSON da trilha, que é lido inteiro a cada acesso.
export async function storeBlockImages(blocks, store) {
  for (const block of blocks ?? []) {
    if (block?.type !== 'Imagem') continue;
    const path = await saveWordImage(block.body, store);
    if (path) block.body = path;
  }
}

export async function readWordImage(request, store, user, course) {
  if (request.method === 'POST') {
    if (user?.role !== 'dev') return Response.json({error:'Acesso exclusivo de professor.'},{status:403});
    const input = await request.json().catch(()=>null);
    const path = await saveWordImage(input?.source,store);
    return path ? Response.json({path}) : Response.json({error:'Imagem inválida.'},{status:400});
  }
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (request.method !== 'GET' || !user || user.student?.temporary || !/^[a-f0-9]{64}$/.test(id)) return new Response(null,{status:404});
  if (user.role !== 'dev') {
    const response = await course(new Request(new URL('/api/course',request.url)),user);
    if (!response.ok) return new Response(null,{status:404});
    const {course:lessons} = await response.json();
    const path = '/api/word-image?id=' + id;
    if (!lessons.some(lesson => lesson.materials.some(item => item.blocks.some(block => block.type==='Imagem' && block.body===path)))) {
      return new Response(null,{status:404});
    }
  }
  const asset = (await store.read('word-image/' + id))?.data;
  if (!asset) return new Response(null,{status:404});
  return new Response(Buffer.from(asset.base64,'base64'),{headers:{
    'Content-Type':asset.type,'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'
  }});
}
