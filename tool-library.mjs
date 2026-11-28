const key = 'tool-library/v1';
const reply = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

function allowed(tool, lessons) {
  if (tool.scope === 'course') return true;
  if (tool.scope === 'private') return false;
  return lessons.some(lesson => tool.lessonIds.includes(lesson.id) ||
    lesson.materials.some(item => tool.materialIds.includes(item.id)));
}

function validate(data, lessons) {
  if (!data || typeof data.name !== 'string' || !data.name.trim() || data.name.trim().length > 120 ||
      typeof data.description !== 'string' || data.description.length > 300 ||
      typeof data.body !== 'string' || !data.body.trim() || data.body.length > 1_000_000 ||
      !['private','course','selected'].includes(data.scope)) return null;
  if (!/^\s*(?:<!doctype\s+html\b|<!--|<[a-z][\w:-]*(?=[\s/>]))/i.test(data.body)) {
    try { if (new URL(data.body).protocol !== 'https:') return null; } catch { return null; }
  }
  const lessonIds = Array.isArray(data.lessonIds) ? [...new Set(data.lessonIds)] : [];
  const materialIds = Array.isArray(data.materialIds) ? [...new Set(data.materialIds)] : [];
  if (data.scope === 'selected' && (!lessonIds.length && !materialIds.length ||
      lessonIds.some(id => !lessons.some(lesson => lesson.id === id)) ||
      materialIds.some(id => !lessons.some(lesson => lesson.materials.some(item => item.id === id))))) return null;
  return {
    name:data.name.trim(),description:data.description.trim(),body:data.body.trim(),scope:data.scope,
    toolIcon:typeof data.toolIcon === 'string' ? data.toolIcon.slice(0,32) : '',
    toolColor:typeof data.toolColor === 'string' ? data.toolColor.slice(0,32) : '',
    lessonIds:data.scope === 'selected' ? lessonIds : [], materialIds:data.scope === 'selected' ? materialIds : []
  };
}

export async function handleToolLibrary(request, user, store, course) {
  if (!user || user.student?.temporary) return reply({error:'Entre para acessar as ferramentas.'},401);
  const editor = user.role === 'dev';
  if (!['GET','POST'].includes(request.method)) return reply({error:'Método inválido.'},405);
  if (request.method === 'POST' && !editor) return reply({error:'Acesso exclusivo de professor.'},403);

  const response = await course(new Request(new URL('/api/course',request.url)),user);
  if (!response.ok) return reply({error:'Não foi possível consultar a trilha.'},503);
  const data = await response.json();
  const lessons = editor ? data.editorCourse : data.course;
  const payload = entries => editor ? {tools:entries, lessons:lessons.map(({id,title,materials}) =>
    ({id,title,materials:materials.map(({id,title}) => ({id,title}))}))}
    : {tools:entries.filter(entry => entry.published && allowed(entry.published,lessons))
      .map(({id,published}) => ({id,published}))};

  const input = request.method === 'POST' ? await request.json().catch(()=>null) : null;
  if (request.method === 'GET') return reply(payload((await store.read(key))?.data ?? []));
  if (!input || typeof input.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(input.id)) {
    return reply({error:'Ferramenta inválida.'},400);
  }
  const saving = ['save','publish'].includes(input.action);
  const draft = saving ? validate(input.draft,lessons) : null;
  if (saving && !draft) return reply({error:'Revise o nome, o link ou HTML e a disponibilidade da ferramenta.'},400);
  if (!saving && !['unpublish','delete'].includes(input.action)) return reply({error:'Operação inválida.'},400);

  for (let attempt=0; attempt<8; attempt++) {
    const row = await store.read(key);
    const entries = row?.data ?? [];
    const index = entries.findIndex(entry => entry.id === input.id);
    const previous = entries[index];
    if ((previous?.revision ?? null) !== (input.revision ?? null)) {
      return reply({error:'A ferramenta mudou. Reabra a biblioteca para atualizar os dados.'},409);
    }
    if (!previous && !saving) return reply({error:'Ferramenta indisponível.'},404);
    if (input.action === 'delete') entries.splice(index,1);
    else {
      const entry = {
        id:input.id, revision:crypto.randomUUID(), draft:draft ?? previous.draft,
        published:input.action === 'publish' ? draft : input.action === 'unpublish' ? null : previous?.published ?? null
      };
      if (index < 0) entries.push(entry);
      else entries[index] = entry;
    }
    if (new TextEncoder().encode(JSON.stringify(entries)).byteLength > 3_000_000) {
      return reply({error:'A biblioteca atingiu o limite de 3 MB. Use links HTTPS para recursos maiores.'},400);
    }
    if (await store.write(key,entries,row?.etag)) return reply(payload(entries));
  }
  return reply({error:'Não foi possível salvar. Tente novamente.'},409);
}
