import { createHash } from 'node:crypto';

const inline = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/;

export async function storeWordImages(action, store) {
  for (const material of action.materials ?? []) {
    for (const block of material.blocks ?? []) {
      if (block.type !== 'Imagem' || typeof block.body !== 'string' || block.body.length > 1_400_000) continue;
      const match = inline.exec(block.body);
      if (!match) continue;
      const id = createHash('sha256').update(block.body).digest('hex');
      const key = 'word-image/' + id;
      if (!(await store.read(key))) await store.write(key,{type:match[1],base64:match[2]});
      block.body = '/api/word-image?id=' + id;
    }
  }
}

export async function readWordImage(request, store, user, course) {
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
    'Content-Type':asset.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
  }});
}
