import { createHash } from 'node:crypto';

// O Netlify limita cada requisição a cerca de 4,5 MB binários. O MP3 chega e é servido em partes.
export const audioPartSize = 2_000_000;
export const audioLimit = 20_000_000;
const maxParts = audioLimit / audioPartSize;
const hashPattern = /^[a-f0-9]{64}$/;
const partKey = id => 'audio-part/' + id;
const audioKey = id => 'audio/' + id;
const hash = value => createHash('sha256').update(value).digest('hex');
const fail = (error, status = 400) => Response.json({error}, {status, headers:{'Cache-Control':'no-store'}});

function looksLikeMp3(bytes) {
  if (bytes.length < 4) return false;
  if (bytes.subarray(0, 3).toString('latin1') === 'ID3') return true;
  // Quadro MPEG: 11 bits de sincronismo e camada III.
  return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) === 0x02;
}

async function saveOnce(store, key, data) {
  if (!await store.write(key, data) && !await store.read(key)) throw new Error('Não foi possível armazenar o áudio.');
}

async function savePart(request, store) {
  const bytes = Buffer.from(await request.arrayBuffer());
  if (!bytes.length || bytes.length > audioPartSize) return fail('Parte de áudio inválida.');
  const id = hash(bytes);
  await saveOnce(store, partKey(id), {size:bytes.length, base64:bytes.toString('base64')});
  return Response.json({part:id});
}

async function finishAudio(request, store) {
  const parts = (await request.json().catch(() => null))?.parts;
  if (!Array.isArray(parts) || !parts.length || parts.length > maxParts ||
      !parts.every(part => typeof part === 'string' && hashPattern.test(part))) return fail('Envie um MP3 de até 20 MB.');
  const rows = await Promise.all(parts.map(part => store.read(partKey(part))));
  if (rows.some(row => !row)) return fail('O envio ficou incompleto. Tente novamente.');
  if (rows.slice(0, -1).some(row => row.data.size !== audioPartSize)) return fail('Parte de áudio inválida.');
  if (!looksLikeMp3(Buffer.from(rows[0].data.base64, 'base64'))) return fail('Este arquivo não é um MP3 válido.');
  const id = hash(parts.join('.'));
  await saveOnce(store, audioKey(id), {parts, size:rows.reduce((total, row) => total + row.data.size, 0)});
  return Response.json({path:'/api/audio?id=' + id});
}

async function canListen(request, user, course, path) {
  if (user.role === 'dev') return true;
  const response = await course(new Request(new URL('/api/course', request.url)), user);
  if (!response.ok) return false;
  const {course:lessons} = await response.json();
  return lessons.some(lesson => lesson.materials.some(item =>
    item.blocks.some(block => block.type === 'Áudio' && block.body === path)));
}

async function readPart(store, id) {
  const row = await store.read(partKey(id));
  if (!row) throw new Error('Parte de áudio ausente.');
  return Buffer.from(row.data.base64, 'base64');
}

function requestedRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return {start, end, valid:start <= end && start < size};
}

export async function handleAudio(request, store, user, course) {
  const url = new URL(request.url);
  if (request.method === 'POST') {
    if (user?.role !== 'dev') return fail('Acesso exclusivo de professor.', 403);
    return url.searchParams.has('part') ? savePart(request, store) : finishAudio(request, store);
  }
  const id = url.searchParams.get('id') ?? '';
  const missing = () => new Response(null, {status:404});
  if (request.method !== 'GET' || !user || user.student?.temporary || !hashPattern.test(id) ||
      !await canListen(request, user, course, '/api/audio?id=' + id)) return missing();
  const audio = (await store.read(audioKey(id)))?.data;
  if (!audio) return missing();
  const headers = {
    'Content-Type':'audio/mpeg', 'Accept-Ranges':'bytes',
    'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'
  };
  const range = requestedRange(request.headers.get('range'), audio.size);
  if (range && !range.valid) return new Response(null, {status:416, headers:{...headers, 'Content-Range':'bytes */' + audio.size}});
  if (range) {
    // Cada resposta entrega no máximo uma parte. O player pede a continuação conforme toca.
    const index = Math.floor(range.start / audioPartSize);
    const offset = index * audioPartSize;
    const body = (await readPart(store, audio.parts[index])).subarray(range.start - offset, range.end - offset + 1);
    return new Response(body, {status:206, headers:{...headers,
      'Content-Length':String(body.length),
      'Content-Range':'bytes ' + range.start + '-' + (range.start + body.length - 1) + '/' + audio.size}});
  }
  let next = 0;
  return new Response(new ReadableStream({
    async pull(controller) {
      if (next >= audio.parts.length) { controller.close(); return; }
      controller.enqueue(new Uint8Array(await readPart(store, audio.parts[next++])));
    }
  }), {headers:{...headers, 'Content-Length':String(audio.size)}});
}
