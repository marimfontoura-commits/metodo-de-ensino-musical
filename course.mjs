import { readTitleIcon } from './title-icons.mjs';
import {activityTagCatalog,bankBlockType,resolveBankBlock,saveBankActivity} from './activity-bank.mjs';
import {updateLessonTags} from './lesson-tags.mjs';
const wordAssetPath = /^\/api\/word-image\?id=[a-f0-9]{64}$/;
const audioPath = /^\/api\/audio\?id=[a-f0-9]{64}$/;
import { validMusicBlock, musicPublicationError } from './music-validation.mjs';
import { isMusicType } from './music-types.mjs';
import { initialCourse } from './seed.mjs';

const json = (body, status = 200) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
const version = (content, number, description, author) =>
  ({content, number, description, author, date: new Date().toISOString()});

function initial() {
  return initialCourse.map(lesson => ({
    ...lesson,
    materials: lesson.materials.map(({id, title, blocks, published}) => ({
      id, versions: [version({title, blocks}, 1, 'Material inicial da trilha.', 'Importação inicial')],
      published: published ? 1 : null
    }))
  }));
}

// O gabarito escrito é uma anotação da professora e não vai para o navegador do aluno.
function withoutAnswerKey(block) {
  if (!block.activityBlock?.answerKey && !block.answerKey) return block;
  const {answerKey, ...rest} = block;
  return rest.activityBlock ? {...rest, activityBlock:withoutAnswerKey(rest.activityBlock)} : rest;
}

function publishedBlocks(blocks) {
  return blocks.filter(block => block.type !== 'Texto' || block.body.trim()).map(withoutAnswerKey);
}

function view(course, editor) {
  return course.map(({materials, tagIds, primaryTagId, ...lesson}) => ({
    ...lesson,
    ...(editor ? {tagIds:tagIds ?? [],primaryTagId:primaryTagId ?? null} : {}),
    materials: materials.flatMap(item => {
      const latest = item.versions.at(-1);
      const live = item.versions.find(entry => entry.number === item.published);
      if (editor) return [{id:item.id, ...(latest?.content ?? {title:item.title ?? 'Novo material',blocks:[{type:'Texto',body:''}]}), published:Boolean(live), versionCursor:item.versionCursor ?? latest?.number ?? 0, publishedVersion:item.published, publishedBy:item.publishedBy, publishedAt:item.publishedAt, versions:item.versions}];
      return live ? [{id:item.id, ...live.content, blocks:publishedBlocks(live.content.blocks), published:true}] : [];
    })
  }));
}

function update(course, action, author, tags, activities) {
  const {kind, lessonId, id} = action;
  if (kind === 'save-bank-activity') return saveBankActivity(activities,action);
  const lesson = course.find(entry => entry.id === lessonId);
  if (kind === 'delete-lesson' || kind === 'delete-material') {
    if (action.confirmation !== 'deletar') return 'Digite deletar para confirmar.';
    if (kind === 'delete-lesson') {
      if (lesson) course.splice(course.indexOf(lesson), 1);
    } else if (lesson) {
      const index = lesson.materials.findIndex(entry => entry.id === id);
      if (index !== -1) lesson.materials.splice(index, 1);
    }
    return;
  }
  if (kind === 'lesson' || kind === 'rename-lesson') {
    if (typeof action.title !== 'string' || !action.title.trim() || action.title.length > 250) return 'Informe um título de até 250 caracteres.';
    if (kind === 'rename-lesson') {
      if (!lesson) return 'Aula indisponível.';
      lesson.title = action.title.trim();
      return;
    }
    if (lesson) return;
    course.push({id:lessonId,title:action.title.trim(),materials:[]});
    return;
  }
  if (!lesson) return 'Aula indisponível.';
  if (kind === 'lesson-tags') return updateLessonTags(lesson,tags,action);
  if (kind === 'import-word') {
    const {batchId, materials} = action;
    if (typeof batchId !== 'string' || !/^[0-9a-f-]{36}$/i.test(batchId) ||
        !Array.isArray(materials) || !materials.length || materials.length > 50) {
      return 'Importe entre 1 e 50 materiais por arquivo.';
    }
    const bytes = new TextEncoder().encode(JSON.stringify(materials)).byteLength;
    if (bytes > 4_000_000) return 'A importação excede 4 MB. Divida o Word em arquivos menores.';
    if (!materials.every(material => typeof material?.title === 'string' && material.title.trim() &&
        material.title.length <= 250 && Array.isArray(material.blocks) && material.blocks.length &&
        material.blocks.every(block => typeof block?.body === 'string' && block.body.trim() &&
          (block.type === 'Texto' && block.bodyFormat === 'html' || block.type === 'Imagem' &&
            (block.body.startsWith('data:image/') || wordAssetPath.test(block.body)) && imageSource(block.body) &&
            typeof block.alt === 'string' && (block.decorative === undefined || typeof block.decorative === 'boolean') && (block.caption === undefined || typeof block.caption === 'string'))))) {
      return 'Revise os materiais importados.';
    }
    const additions = materials.map(({title, blocks}, index) => ({
      id:batchId + '-' + index,
      published:null,
      versions:[version({title:title.trim(),blocks}, 1, 'Importado do Word.', author)]
    }));
    const existing = new Set(lesson.materials.map(material => material.id));
    if (additions.some(material => existing.has(material.id))) {
      if (additions.every(material => existing.has(material.id))) return;
      return 'A importação já foi registrada parcialmente. Confira os materiais da aula.';
    }
    lesson.materials.push(...additions);
    return;
  }
  const index = lesson.materials.findIndex(entry => entry.id === id);
  const item = lesson.materials[index];
  if (kind === 'material') {
    if (action.title !== undefined && (typeof action.title !== 'string' || !action.title.trim() || action.title.length > 250)) {
      return 'Informe um título de até 250 caracteres.';
    }
    if (!item) lesson.materials.push({id,title:action.title?.trim(),versions:[],published:null});
    return;
  }
  if (!item) return 'Material indisponível.';
  if (kind === 'move' && action.targetId !== undefined) {
    const target = lesson.materials.find(entry => entry.id === action.targetId);
    if (!target) return 'O material de destino não está mais disponível.';
    if (target === item) return;
    lesson.materials.splice(index, 1);
    lesson.materials.splice(lesson.materials.indexOf(target) + (action.after === true ? 1 : 0), 0, item);
    return;
  }
  if (kind === 'move') {
    const target = index + action.delta;
    if ([-1,1].includes(action.delta) && lesson.materials[target]) {
      [lesson.materials[index],lesson.materials[target]] = [lesson.materials[target],lesson.materials[index]];
    }
    return;
  }
  const latest = item.versions.at(-1);
  const cursor = item.versionCursor ?? latest?.number ?? 0;
  if (['save','publish','delete-version'].includes(kind) &&
      ((latest?.number ?? 0) !== action.base || (action.cursor ?? action.base) !== cursor)) {
    return {conflict:latest ?? null, cursor};
  }
  if (kind === 'delete-version') {
    if (action.confirmation !== 'deletar') return 'Digite deletar para confirmar.';
    if (action.version === item.published) return 'Publique outra versão antes de excluir a versão publicada.';
    const index = item.versions.findIndex(entry => entry.number === action.version);
    if (index < 0) return 'Versão indisponível.';
    item.versionCursor = cursor + 1;
    item.versions.splice(index, 1);
    return;
  }
  if (kind === 'save') {
    const {title, icon, blocks} = action.content ?? {};
    if (icon && !readTitleIcon(icon)) return 'Escolha um ícone da lista.';
    if (typeof title !== 'string' || !title.trim() || !Array.isArray(blocks) ||
        !blocks.every(block => block && (['Texto','Vídeo','Áudio','Atividade','Embed','Imagem','Divisor','Ferramenta da biblioteca',bankBlockType].includes(block.type) || (isMusicType(block.type) && validMusicBlock(block))) && typeof block.body === 'string' &&
          (block.options == null || (Array.isArray(block.options) && block.options.every(option => typeof option === 'string'))))) {
      return 'Revise o título e os blocos.';
    }
    if (blocks.some(block => block.type === 'Ferramenta da biblioteca' && block.body &&
        !/^[a-f0-9-]{36}$/i.test(block.body))) return 'Selecione uma ferramenta da biblioteca.';
    if (blocks.some(block => block.type === 'Imagem' &&
      ((!imageSource(block.body) && block.body.trim()) ||
       (block.alt !== undefined && typeof block.alt !== 'string') ||
       (block.caption !== undefined && typeof block.caption !== 'string')))) {
      return 'Revise a imagem e os textos do bloco.';
    }
    if (blocks.some(block => block.type === 'Áudio' &&
      ((block.body && !audioPath.test(block.body)) ||
       (block.title !== undefined && (typeof block.title !== 'string' || block.title.length > 200))))) {
      return 'Revise o arquivo e o título do áudio.';
    }
    if (blocks.some(block => block.type === 'Embed' && block.toolEnabled &&
      (!['module','lesson','course'].includes(block.toolScope ?? 'module') ||
       typeof block.toolName !== 'string' || !block.toolName.trim() || block.toolName.length > 200))) {
      return 'Informe o nome e o alcance da ferramenta.';
    }
    if (typeof action.description !== 'string' || !action.description.trim() || action.description.length > 500) return 'Descreva a alteração em até 500 caracteres.';
    const snapshots = blocks.map(block => block.type === bankBlockType ? resolveBankBlock(activities,block) : block);
    if (snapshots.some(block => !block)) return 'Selecione uma versão válida da atividade no banco.';
    item.versionCursor = cursor + 1;
    item.versions.push(version({title:title.trim(),...(icon ? {icon} : {}),blocks:snapshots}, item.versionCursor, action.description.trim(), author));
    return;
  }
  if (kind !== 'publish') return 'Operação inválida.';
  if (!latest) return 'Salve um rascunho antes de publicar.';
  const blocks = publishedBlocks(latest.content.blocks);
  if (!blocks.some(block => block.type !== 'Divisor')) return 'Adicione conteúdo a pelo menos um bloco antes de publicar.';
  for (const [index, block] of latest.content.blocks.entries()) {
    if (block.type === 'Texto' || block.type === 'Divisor') continue;
    const label = 'Bloco ' + (index + 1) + ' (' + block.type + ')';
    if (isMusicType(block.type)) {
      const error = musicPublicationError(block);
      if (error) return label + ': ' + error;
      continue;
    }
    if (block.type === 'Áudio') {
      if (!audioPath.test(block.body)) return label + ': envie um arquivo MP3 ou remova o bloco.';
      continue;
    }
    if (!block.body.trim()) return label + ': preencha o conteúdo ou remova o bloco.';
    if (block.type === 'Ferramenta da biblioteca' || block.type === bankBlockType) continue;
    if (block.type === 'Imagem') {
      if (!imageSource(block.body)) return label + ': selecione uma imagem válida.';
      if (block.decorative !== true && (typeof block.alt !== 'string' || !block.alt.trim())) return label + ': preencha o texto alternativo ou marque como decorativa.';
      continue;
    }
    if (block.type === 'Embed' && /^\s*(?:<!doctype\s+html\b|<!--|<[a-z][\w:-]*(?=[\s/>]))/i.test(block.body)) continue;
    if (['Vídeo','Embed'].includes(block.type)) {
      let url;
      try { url = new URL(block.body); } catch {}
      if (url?.protocol !== 'https:') return label + (block.type === 'Embed' ? ': insira HTML ou um link HTTPS válido.' : ': insira um link HTTPS válido.');
    }
    if (block.type === 'Atividade' && block.options?.length &&
        (!Number.isInteger(block.correct) || !block.options[block.correct])) {
      return label + ': selecione uma opção correta válida.';
    }
  }
  item.published = latest.number;
  item.publishedBy = author;
  item.publishedAt = new Date().toISOString();
}

export async function handleCourse(request, user, store) {
  if (!user?.id || !user.email) return json({error:'Entre com sua conta para acessar a trilha.'},401);
  const editor = user.roles?.includes('editor') === true;
  const write = request.method === 'POST';
  if (write && !editor) return json({error:'A edição está disponível para editores.'},403);
  if (!write && request.method !== 'GET') return json({error:'Método inválido.'},405);
  try {
    const action = write ? await request.json() : null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const row = await store.read();
      const stored = row?.data;
      const course = Array.isArray(stored) ? stored : stored?.lessons ?? initial();
      const tags = Array.isArray(stored) ? [] : stored?.tags ?? [];
      const activities = Array.isArray(stored) ? [] : stored?.activities ?? [];
      const payload = () => {
        const allowed = Array.isArray(user.lessonIds) ? new Set(user.lessonIds) : null;
        const visible = editor || !allowed ? course : course.filter(lesson => allowed.has(lesson.id));
        const published = view(visible, false);
        return {
          editor,
          course: editor ? published : published.filter(lesson => lesson.materials.length),
          ...(editor ? {editorCourse:view(course,true),lessonTags:tags,activityTags:[...activityTagCatalog(activities).values()],activities:activities.map(({id,versions,pending})=>({id,...(versions.at(-1) ?? pending),number:versions.at(-1)?.number ?? 0,pending}))} : {})
        };
      };
      if (!write) return json(payload());
      const error = update(course,action,user.email,tags,activities);
      if (typeof error === 'string') return json({error},400);
      if (error) return json({error:'Outra versão foi salva.',...error},409);
      if (await store.write({lessons:course,tags,activities},row?.etag)) return json(payload());
    }
    return json({error:'A trilha está ocupada. Tente salvar novamente.'},503);
  } catch (error) {
    console.error(error);
    return json({error:'Não foi possível acessar o armazenamento da trilha.'},503);
  }
}

function imageSource(value) {
  if (typeof value !== 'string') return null;
  const source = value.trim();
  if (wordAssetPath.test(source)) return source;
  if (/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/.test(source)) return source.length <= 1400000 ? source : null;
  try { const url = new URL(source); return url.protocol === 'https:' ? url.href : null; } catch { return null; }
}
