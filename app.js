import {chordTypes, representations, chordQualities, chordNotes, noteNumber, evaluateChordNotes, symbolMatch, suggestTriad, answerFormats, chordItemIssue} from './chord-activities.mjs';
import {normalizeLessonSearch,searchEditorLessons} from './lesson-tags.mjs';
import { organizeWord, moveWordCut, wordMaterials } from './word-organizer.mjs';
import { showDismissibleDialog } from './dialogs.mjs';
import { isMusicType } from './music-types.mjs';
import { readTitleIcon, titleIcons } from './title-icons.mjs';
const nav = document.querySelector('#nav');
const main = document.querySelector('#main');
const mode = document.querySelector('#mode');
const status = document.querySelector('#status');
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
};
let course = [];
let liveCourse = [];
let editorCourse = [];
let lessonTags = [];
let activities = [];
let activityTags = [];
let bankOpen = false;
let activityDraft = null;
let activityBaseline = '';
let bankQuery = '';
let bankTypeFilter = '';
let bankTagFilter = '';
const bankButton = document.querySelector('#activity-bank');
const bankBlockType = 'Atividade do banco';
const activityLabels = {
  'Atividade':'Múltipla escolha','Questão musical':'Questão musical','Pauta musical':'Pauta musical',
  'Piano':'Piano','Embed':'Jogo HTML',
  'Classificação de acordes':'Classificação de acordes','Equivalência':'Equivalência'
};
let lessonSearch = '';
let lessonTagFilter = '';
let canEdit = false;
let writing = false;
let readingListeners = new AbortController();
let draftBase = 0;
let changeNote = '';
const studentAccount = document.body.dataset.role === 'student';
let completed = document.body.dataset.role ? [] : load('music-progress-v1', []);
let selected = load('music-selection-v1', 'pulso-e-compasso');
let editing = false;
let editorLessonId = null;
const createLesson = document.querySelector('#new-lesson');
let inLesson = false;
let studentLessonId = null;
const lastMaterialKey = 'music-lesson-selection-v1';

function readRoute() {
  studentLessonId = new URLSearchParams(location.hash.slice(1)).get('aula');
  if (studentLessonId && course.some(item => item.id === studentLessonId)) { inLesson = true; return; }
  studentLessonId = null;
  const id = new URLSearchParams(location.hash.slice(1)).get('material');
  if (id && course.some(lesson => lesson.materials.some(item => item.id === id && item.published))) {
    selected = id;
    inLesson = true;
  } else {
    inLesson = false;
  }
}
let draft = null;
let draftBaseline = "";
let draftCursor = 0;
let notice;
const openLessons = new Set(['aula1']);
let libraryTools = [];
let libraryLessons = [];
const types = ['Texto', 'Vídeo', 'Áudio', bankBlockType, 'Embed', 'Imagem', 'Divisor', 'Ferramenta da biblioteca', 'Piano', 'Pauta musical', 'Questão musical'];

// Notação e teclado somam mais de 500 KB. O módulo carrega na primeira página que precisa dele.
let music = null;
let musicRequest = null;
function loadMusic() {
  musicRequest ??= import('./music.js').then(module => music = module)
    .catch(error => { musicRequest = null; throw error; });
  return musicRequest;
}

function withMusic(host, draw) {
  if (music) { draw(music); return; }
  host.classList.add('music-loading');
  loadMusic().then(module => {
    host.classList.remove('music-loading');
    if (host.isConnected) draw(module);
  }).catch(() => {
    host.classList.remove('music-loading');
    host.textContent = 'Não foi possível carregar o recurso musical. Atualize a página.';
  });
}

function mountMusic(host, block, editable) {
  host.classList.add('music-block');
  withMusic(host, module => module.mountMusic(host, block, editable));
}

async function newLessonBlock(type) {
  if (!isMusicType(type)) return {type, body:''};
  try { return (await loadMusic()).newLessonBlock(type); }
  catch { announce('Não foi possível carregar o recurso musical. Tente novamente.', true); return null; }
}

const plural = (total, one, many) => total + ' ' + (total === 1 ? one : many);

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { announce('O navegador não conseguiu salvar esta alteração.'); return false; }
}

function announce(message, error = false) {
  const modalStatus = document.querySelector('dialog[open] .dialog-status');
  if (modalStatus) modalStatus.textContent = message;
  status.replaceChildren();
  status.classList.toggle('notification-error', error);
  el('span', status, message);
  const dismiss = button(status, 'Fechar', () => status.replaceChildren(), 'notification-close');
  dismiss.setAttribute('aria-label', 'Fechar notificação');
  clearTimeout(notice);
  if (!error) notice = setTimeout(() => status.replaceChildren(), 6500);
}

function el(tag, parent, label, className) {
  const item = document.createElement(tag);
  if (label) item.textContent = label;
  if (className) item.className = className;
  parent.append(item);
  return item;
}

function button(parent, label, action, className) {
  const item = el('button', parent, label, className);
  item.type = 'button';
  if (/^(Excluir|Remover)/.test(label)) {
    item.classList.add('danger-action');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5');
    icon.append(path);
    item.prepend(icon);
  }
  item.addEventListener('click', action);
  return item;
}

function navigate(id) {
  if (editing && draft && !confirmEditorExit()) return;
  selected = id;
  studentLessonId = null;
  draft = null;
  if (!editing) {
    save('music-selection-v1', id);
    const lesson = course.find(entry => entry.materials.some(item => item.id === id));
    const lastByLesson = load(lastMaterialKey, {});
    save(lastMaterialKey, {...lastByLesson, [lesson.id]: id});
    inLesson = true;
    const hash = '#material=' + encodeURIComponent(id);
    if (location.hash !== hash) history.pushState(null, '', hash);
  }
  render();
  window.scrollTo(0, 0);
  main.querySelector('h1')?.focus();
}

function safeUrl(raw) {
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:' ? url : null;
  } catch { return null; }
}

function embedUrl(raw) {
  const markup = raw.trim().match(/^<iframe\b([^>]*?)>[\s\S]*?<\/iframe>$/i);
  const src = markup?.[1].match(/\s+src\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  return safeUrl(src ? (src[1] ?? src[2]).replace(/&amp;/gi, '&') : raw);
}

function frameUrl(url) {
  const youtubeHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];
  const id = url.hostname === 'youtu.be' ? url.pathname.split('/')[1]
    : youtubeHosts.includes(url.hostname) ? url.searchParams.get('v')
      ?? url.pathname.match(/^\/(?:shorts|live)\/([^/]+)/)?.[1] : null;
  if (id && /^[\w-]{11}$/.test(id)) return 'https://www.youtube-nocookie.com/embed/' + id;
  const drive = url.hostname === 'drive.google.com' && url.pathname.match(/^\/file\/d\/([\w-]+)\/view\/?$/);
  if (drive) {
    const preview = new URL(url);
    preview.pathname = '/file/d/' + drive[1] + '/preview';
    return preview.href;
  }
  return url.href;
}

function responsiveHtml(html) {
  const doctype = html.match(/^\s*<!doctype\s+html\b[^>]*>/i);
  const markup = doctype ? html.slice(doctype[0].length) : html;
  return '<!doctype html><script>' + `
    addEventListener('DOMContentLoaded', () => {
      let lastHeight = 0;
      let lastNaturalHeight = 0;
      let lastWidth = 0;
      let overflowFloor = 0;
      let pending = false;
      function measure() {
        pending = false;
        const body = document.body;
        const bounds = body.getBoundingClientRect();
        const margin = parseFloat(getComputedStyle(body).marginBottom) || 0;
        const root = document.documentElement;
        const naturalHeight = bounds.top + scrollY + Math.max(bounds.height, body.scrollHeight) + margin;
        const width = innerWidth;
        const contentHeight = Math.ceil(naturalHeight);
        if (width !== lastWidth || contentHeight !== lastNaturalHeight) {
          overflowFloor = 0;
          lastWidth = width;
          lastNaturalHeight = contentHeight;
        }
        if (root.scrollHeight > root.clientHeight) {
          overflowFloor = Math.max(overflowFloor, root.scrollHeight);
        }
        const height = Math.max(contentHeight, overflowFloor);
        if (height !== lastHeight) {
          lastHeight = height;
          parent.postMessage({type:'course-html-height',height}, '*');
        }
      }
      function schedule() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(measure);
      }
      new ResizeObserver(schedule).observe(document.body);
      new MutationObserver(schedule).observe(document.body, {subtree:true,childList:true,attributes:true,characterData:true});
      addEventListener('resize', schedule);
      addEventListener('load', schedule, true);
      schedule();
    });
  ` + '</script>' + markup;
}

window.addEventListener('message', event => {
  const {type, height} = event.data ?? {};
  if (event.origin !== 'null' || type !== 'course-html-height' || !Number.isFinite(height)) return;
  const frame = Array.from(document.querySelectorAll('iframe[data-auto-height]'))
    .find(candidate => candidate.contentWindow === event.source);
  if (frame) frame.style.height = Math.min(30000, Math.max(80, Math.ceil(height))) + 'px';
});

const mediaSizes = [['full', 'Largura total'], ['medium', 'Médio'], ['compact', 'Compacto']];

function renderBlock(parent, block, showToolOnly = false) {
  if (chordTypes.includes(block.type)) { renderChordActivity(parent,block); return; }
  if (block.type === bankBlockType) {
    if (!block.activityBlock) return;
    const frame = el('section',parent,null,'bank-activity-content');
    el('h2',frame,block.activityTitle);
    renderBlock(frame,block.activityBlock);
    return;
  }
  if (block.type === 'Ferramenta da biblioteca') {
    const tool = libraryTools.find(entry => entry.id === block.body);
    const resource = canEdit && editing ? tool?.draft ?? tool?.published : tool?.published;
    if (!resource) { el('p', parent, 'Ferramenta indisponível.', 'muted'); return; }
    const card = el('div', parent, null, 'card library-tool-block');
    toolBadge(card,resource);
    el('strong',card,resource.name);
    button(card,'Abrir ferramenta',()=>openLibraryResource(tool,resource,canEdit && editing));
    return;
  }
  if (isMusicType(block.type)) { mountMusic(el('div', parent), block); return; }
  if (block.type === 'Divisor') { el('hr', parent, null, 'content-divider'); return; }
  if (!showToolOnly && block.type === 'Embed' && block.toolEnabled && block.toolOnly) return;
  if (block.type === 'Imagem') {
    const figure = el('figure', parent, null, 'image-block');
    const source = imageSource(block.body);
    if (!source) {
      el('p', figure, 'Selecione uma imagem ou informe um link HTTPS válido.');
      return;
    }
    const img = el('img', figure);
    img.alt = block.decorative ? '' : (block.alt ?? '');
    img.src = source;
    img.loading = 'lazy';
    img.onerror = () => {
      img.hidden = true;
      img.after(el('p', figure, 'Não foi possível carregar esta imagem.'));
    };
    if (block.caption?.trim()) el('figcaption', figure, block.caption);
    return;
  }
  if (block.type === 'Áudio') { renderAudio(parent, block); return; }
  if (block.type === 'Texto') {
    const text = el('div', parent, null, 'reading');
    if (block.bodyFormat === 'html') { text.classList.add('formatted-text'); text.append(cleanRichText(block.body)); bindGlossary(text); }
    else text.textContent = block.body;
    return;
  }
  if (block.type === 'Atividade') {
    const field = el('fieldset', parent, null, 'card');
    el('legend', field, block.body);
    const result = el('p', field);
    result.setAttribute('role', 'status');
    const group = crypto.randomUUID();
    block.options?.forEach((option, index) => {
      const label = el('label', field);
      const radio = el('input', label);
      radio.type = 'radio';
      radio.name = group;
      label.append(' ' + option);
      field.insertBefore(label, result);
      radio.onchange = () => {
        result.textContent = index === block.correct ? 'Correto! ' + (block.feedback ?? '') : 'Tente outra opção.';
      };
    });
    return;
  }
  const url = block.type === 'Embed' ? embedUrl(block.body) : safeUrl(block.body);
  if (!url && block.type === 'Embed' && /^\s*(?:<!doctype\s+html\b|<!--|<[a-z][\w:-]*(?=[\s/>]))/i.test(block.body)) {
    const media = mediaContainer();
    const frame = el('iframe', media);
    frame.title = 'Recurso HTML incorporado';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.loading = 'lazy';
    frame.dataset.autoHeight = '';
    frame.style.aspectRatio = 'auto';
    frame.style.height = '360px';
    frame.srcdoc = responsiveHtml(block.body);
    return;
  }
  if (!url) {
    el('p', parent, 'Adicione um endereço HTTPS válido para este bloco.');
    return;
  }
  const media = mediaContainer();
  if (block.type === 'Vídeo' && /\.(mp4|webm)$/i.test(url.pathname)) {
    const video = el('video', media);
    video.src = url.href;
    video.controls = true;
  } else {
    const frame = el('iframe', media);
    frame.title = block.type === 'Vídeo' ? 'Vídeo da aula' : 'Material incorporado';
    frame.loading = 'lazy';
    frame.sandbox = 'allow-scripts allow-same-origin allow-presentation';
    frame.allowFullscreen = true;
    frame.src = frameUrl(url);
  }
  const link = el('a', media, 'Abrir original ↗', 'media-source');
  link.setAttribute('aria-label', 'Abrir original em outra aba');
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  function mediaContainer() {
    const container = el('div', parent, null, showToolOnly ? 'media-block in-tool' : 'media-block');
    if (!showToolOnly && mediaSizes.some(([value]) => value === block.mediaSize)) {
      container.dataset.size = block.mediaSize;
    }
    return container;
  }
}

const audioPath = /^\/api\/audio\?id=[a-f0-9]{64}$/;
const audioPartSize = 2_000_000;
const audioLimit = 20_000_000;
const audioUploads = new Set();

function renderAudio(parent, block) {
  const figure = el('figure', parent, null, 'audio-block');
  if (!audioPath.test(block.body)) { el('p', figure, 'Nenhum áudio enviado.', 'muted'); return; }
  const title = block.title?.trim();
  if (title) el('figcaption', figure, title);
  const audio = el('audio', figure);
  audio.controls = true;
  audio.preload = 'metadata';
  audio.setAttribute('aria-label', title || 'Áudio da aula');
  audio.src = block.body;
  audio.onplay = () => document.querySelectorAll('audio').forEach(other => { if (other !== audio) other.pause(); });
  audio.onerror = () => {
    audio.hidden = true;
    el('p', figure, 'Não foi possível carregar este áudio.');
  };
}

async function sendAudio(url, options) {
  const response = await fetch(url, {method:'POST', ...options});
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Não foi possível enviar o áudio. Tente novamente.');
  return data;
}

async function uploadAudio(file, onProgress) {
  const parts = [];
  for (let start = 0; start < file.size; start += audioPartSize) {
    const body = file.slice(start, start + audioPartSize);
    parts.push((await sendAudio('/api/audio?part', {headers:{'Content-Type':'application/octet-stream'}, body})).part);
    onProgress(Math.min(1, (start + audioPartSize) / file.size));
  }
  return (await sendAudio('/api/audio', {headers:{'Content-Type':'application/json'}, body:JSON.stringify({parts})})).path;
}

function filePicker(parent, {action, hint, accept, compact = false, busy = false}) {
  const drop = el('label', parent, null, compact ? 'file-drop file-drop-compact' : 'file-drop');
  drop.classList.toggle('is-busy', busy);
  el('span', drop, action, 'file-drop-action');
  const note = el('small', drop, hint, 'file-drop-name');
  note.hidden = !hint;
  const input = el('input', drop);
  input.type = 'file';
  input.accept = accept;
  input.disabled = busy;
  input.addEventListener('change', () => {
    if (!input.files[0]) return;
    note.textContent = input.files[0].name;
    note.hidden = false;
  });
  const hasFile = event => !input.disabled && event.dataTransfer?.types.includes('Files');
  drop.ondragover = event => {
    if (!hasFile(event)) return;
    event.preventDefault();
    drop.classList.add('is-over');
  };
  drop.ondragleave = () => drop.classList.remove('is-over');
  drop.ondrop = event => {
    if (!hasFile(event)) return;
    event.preventDefault();
    drop.classList.remove('is-over');
    input.files = event.dataTransfer.files;
    input.dispatchEvent(new Event('change'));
  };
  return input;
}

// A imagem vai para o armazenamento e o bloco guarda só o endereço. Sem servidor, ela segue no próprio bloco.
async function storeImage(source) {
  try {
    const response = await fetch('/api/word-image', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({source})
    });
    return response.ok ? (await response.json()).path : source;
  } catch { return source; }
}

function audioEditor(card, block) {
  const host = el('div', card);
  const paint = message => {
    host.replaceChildren();
    const ready = audioPath.test(block.body);
    const busy = audioUploads.has(block);
    if (ready) {
      const preview = el('div', host);
      renderAudio(preview, block);
      const title = field(host, 'Título para os alunos (opcional)', block.title ?? '', value => {
        block.title = value;
        const caption = preview.querySelector('figcaption');
        if (caption && value.trim()) caption.textContent = value.trim();
        else { preview.replaceChildren(); renderAudio(preview, block); }
      });
      title.maxLength = 200;
    }
    const input = filePicker(host, {
      action:busy ? 'Enviando…' : ready ? 'Trocar MP3' : '♪ Escolher MP3',
      hint:ready || busy ? '' : 'ou arraste o arquivo até aqui · até 20 MB',
      accept:'.mp3,audio/mpeg', compact:ready, busy
    });
    input.onchange = () => send(input.files[0]);
    el('p', host, message, 'file-feedback').setAttribute('role', 'alert');
  };
  async function send(file) {
    if (!file || audioUploads.has(block)) return;
    if (!/\.mp3$/i.test(file.name) && !['audio/mpeg','audio/mp3'].includes(file.type)) return paint('Escolha um arquivo MP3.');
    if (!file.size) return paint('Este arquivo está vazio.');
    if (file.size > audioLimit) return paint('Este MP3 passa de 20 MB. Escolha um arquivo menor.');
    audioUploads.add(block);
    paint();
    const indicator = operationProgress('Enviando áudio…');
    const bar = indicator.querySelector('progress');
    let failure = '';
    try {
      block.body = await uploadAudio(file, done => { bar.value = done; });
      if (!block.title?.trim()) block.title = file.name.replace(/\.mp3$/i, '').replace(/_+/g, ' ').trim().slice(0, 200);
    } catch (error) {
      failure = error.message;
    }
    audioUploads.delete(block);
    indicator.remove();
    if (host.isConnected) paint(failure);
    else if (draft?.blocks.includes(block)) render();
    if (!failure) announce('Áudio enviado. Salve o rascunho para registrar.');
    else if (!host.isConnected) announce(failure, true);
  }
  paint();
}

function field(parent, label, value, update, multiline = false) {
  const wrapper = el('label', parent, label);
  const input = el(multiline ? 'textarea' : 'input', wrapper);
  input.value = value ?? '';
  input.addEventListener('input', () => update(input.value));
  return input;
}

async function requestCourse(action) {
  const response = await fetch('/api/course', action && {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(action)
  });
  const data = await response.json().catch(() => null);
  if (!data) throw new Error('O servidor não respondeu corretamente. Tente novamente.');
  if (!response.ok) throw Object.assign(new Error(data.error), data);
  canEdit = data.editor;
  liveCourse = data.course;
  editorCourse = data.editorCourse ?? [];
  lessonTags = data.lessonTags ?? [];
  activities = data.activities ?? [];
  activityTags = data.activityTags ?? [];
  course = editing ? editorCourse : liveCourse;
}

function operationProgress(message) {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  const container = dialog?.querySelector(':scope > .dialog-content') ?? dialog ?? document.body;
  const indicator = document.createElement('div');
  indicator.className = 'operation-progress';
  indicator.setAttribute('role', 'status');
  el('span', indicator, message);
  const bar = el('progress', indicator);
  bar.setAttribute('aria-label', message);
  container.prepend(indicator);
  return indicator;
}

const pendingMessages = {
  lesson: 'Criando aula…',
  material: 'Criando material…',
  save: 'Salvando rascunho…',
  publish: 'Publicando para alunos…',
  'import-word': 'Criando materiais do Word…',
  move: 'Atualizando ordem…',
  'rename-lesson': 'Salvando nome da aula…',
  'lesson-tags': 'Salvando tags da aula…',
  'delete-lesson': 'Excluindo aula…',
  'delete-material': 'Excluindo material…',
  'delete-version': 'Excluindo versão…'
};

async function commit(action, message) {
  if (writing) return false;
  writing = true;
  const indicator = operationProgress(pendingMessages[action.kind] ?? 'Salvando alteração…');
  const feedback = main.querySelector('.publication-feedback');
  if (feedback) feedback.textContent = '';
  try {
    await requestCourse(action);
    announce(message);
    return true;
  } catch (error) {
    announce(error.message, true);
    const feedback = main.querySelector('.publication-feedback');
    if (feedback) feedback.textContent = error.message;
    if (error.conflict && action.kind !== 'delete-version') showConflict(error.conflict);
    return false;
  } finally {
    indicator.remove();
    writing = false;
  }
}

async function newLesson(title) {
  const id = crypto.randomUUID();
  if (!await commit({kind:'lesson',lessonId:id,title}, 'Aula criada.')) return false;
  openEditorLesson(id);
  return true;
}

function confirmDeletion(lesson, material) {
  const noun = material ? 'material' : 'aula';
  const dialog = el('dialog', document.body, null, 'material-preview');
  dialog.setAttribute('aria-label', 'Excluir ' + noun);
  const form = el('form', dialog);
  el('h2', form, 'Excluir ' + noun + ': ' + (material ?? lesson).title);
  el('p', form, material
    ? 'O material e seu histórico de versões serão excluídos.'
    : 'Todos os materiais da aula e seus históricos serão excluídos.');
  const label = el('label', form, 'Digite deletar para confirmar');
  const input = el('input', label);
  input.autocomplete = 'off';
  input.spellcheck = false;
  const actions = el('div', form, null, 'actions');
  button(actions, 'Cancelar', () => dialog.close());
  const submit = el('button', actions, 'Excluir ' + noun, 'danger-primary');
  submit.type = 'submit';
  submit.disabled = true;
  input.oninput = () => { submit.disabled = input.value !== 'deletar'; };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    input.disabled = true;
    const removed = await commit({
      kind: material ? 'delete-material' : 'delete-lesson',
      lessonId: lesson.id, id: material?.id, confirmation: input.value
    }, material ? 'Material excluído.' : 'Aula excluída.');
    if (!removed) {
      input.disabled = false;
      submit.disabled = false;
      return;
    }
    dialog.close();
    if (material && course.some(entry => entry.id === lesson.id)) {
      openEditorLesson(lesson.id);
    } else {
      editorLessonId = null;
      draft = null;
      render();
      main.querySelector('h1')?.focus();
    }
  };
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  showDismissibleDialog(dialog);
  input.focus();
}

function renameLesson(lesson) {
  const dialog = el('dialog', document.body, null, 'material-preview');
  dialog.setAttribute('aria-label', 'Renomear aula');
  const form = el('form', dialog);
  el('h2', form, 'Renomear aula');
  const input = field(form, 'Nome da aula', lesson.title, () => {});
  input.required = true;
  input.maxLength = 250;
  const actions = el('div', form, null, 'actions');
  button(actions, 'Cancelar', () => dialog.close());
  const submit = el('button', actions, 'Salvar nome', 'primary');
  submit.type = 'submit';
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || !input.value.trim()) return;
    submit.disabled = true;
    if (await commit({kind:'rename-lesson',lessonId:lesson.id,title:input.value}, 'Nome da aula atualizado.')) {
      dialog.close();
      render();
      main.querySelector('h1')?.focus();
    } else submit.disabled = false;
  };
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  showDismissibleDialog(dialog);
  input.select();
}

function openEditorLesson(id) {
  if (draft && !confirmEditorExit()) return;
  draft = null;
  editorLessonId = id;
  openLessons.add(id);
  navigate(null);
}

function fitLessonCardTitles(grid) {
  const titles = grid.querySelectorAll('.lesson-card h2');
  if (!titles.length) return;
  let lastWidth;
  const fit = (force = false) => {
    const width = grid.clientWidth;
    if (!force && width === lastWidth) return;
    lastWidth = width;
    for (const title of titles) {
      title.style.fontSize = '';
      const styles = getComputedStyle(title);
      const height = parseFloat(styles.minBlockSize);
      const largest = parseFloat(styles.fontSize);
      const smallest = largest / 1.625;
      for (let size = largest; title.scrollHeight > Math.ceil(height) && size > smallest;) {
        size = Math.max(smallest, size - 1);
        title.style.fontSize = size + 'px';
      }
    }
  };
  fit();
  const observer = new ResizeObserver(() => fit());
  observer.observe(grid);
  const signal = readingListeners.signal;
  const release = () => {
    observer.disconnect();
    signal.removeEventListener('abort',release);
  };
  signal.addEventListener('abort', release, {once:true});
  document.fonts?.ready.then(() => { if (!signal.aborted && grid.isConnected) fit(true); });
  return release;
}

bankButton.onclick = () => {
  if (!confirmEditorExit()) return;
  if (bankOpen) activityDraft=null;
  else draft=null;
  bankOpen=!bankOpen;
  render();
  window.scrollTo(0,0);
  main.querySelector('h1')?.focus();
};

function startActivity(entry) {
  activityDraft = entry ? {...structuredClone(entry.pending ?? entry),id:entry.id,base:entry.number}
    : {id:crypto.randomUUID(),base:0,title:'',tags:[],block:{type:'Atividade',body:'',correct:0}};
  activityBaseline=JSON.stringify(activityDraft);
  if (bankOpen) {render();window.scrollTo(0,0);main.querySelector('h1')?.focus();}
}

function filterActivities(query,type,tag='') {
  const terms=normalizeLessonSearch(query).split(' ').filter(Boolean);
  return activities.filter(item=>(!type || item.block.type===type) && (!tag || item.tags.some(name=>normalizeLessonSearch(name)===normalizeLessonSearch(tag))) &&
    terms.every(term=>normalizeLessonSearch([item.title,activityLabels[item.block.type],...item.tags].join(' ')).includes(term)));
}

function renderActivityBank() {
  const header=el('div',main,null,'lesson-toolbar');
  el('h1',header,'Banco de atividades').tabIndex=-1;
  button(header,'Nova atividade',()=>startActivity(),'primary');
  const filters=el('div',main,null,'activity-filters');
  const search=field(filters,'Buscar atividade',bankQuery,value=>{bankQuery=value;draw();});
  search.type='search';
  const type=el('select',el('label',filters,'Tipo'));
  el('option',type,'Todos os tipos').value='';
  for (const [value,label] of Object.entries(activityLabels)) el('option',type,label).value=value;
  type.value=bankTypeFilter;
  type.onchange=()=>{bankTypeFilter=type.value;draw();};
  const tag=el('select',el('label',filters,'Tag'));
  el('option',tag,'Todas as tags').value='';
  for (const label of [...activityTags].sort((a,b)=>a.localeCompare(b,'pt-BR'))) el('option',tag,label).value=label;
  tag.value=bankTagFilter;
  tag.onchange=()=>{bankTagFilter=tag.value;draw();};
  const grid=el('div',main,null,'lesson-grid');
  function draw() {
    grid.replaceChildren();
    for (const item of filterActivities(bankQuery,bankTypeFilter,bankTagFilter)) {
      const card=el('article',grid,null,'lesson-card activity-card');
      el('small',card,activityLabels[(item.pending ?? item).block.type] + (item.pending ? ' · Rascunho' : ''));
      el('h2',card,(item.pending ?? item).title);
      if (item.tags.length) {
        const tags=el('ul',card,null,'lesson-tag-list');
        tags.setAttribute('aria-label','Tags da atividade');
        for (const tag of item.tags) el('li',tags,tag,'lesson-tag');
      }
      const usage=editorCourse.filter(lesson=>lesson.materials.some(material=>
        material.blocks.some(block=>block.type===bankBlockType && block.body===item.id) ||
        material.versions.find(version=>version.number===material.publishedVersion)?.content.blocks
          .some(block=>block.type===bankBlockType && block.body===item.id))).length;
      el('p',card,usage===1 ? 'Em 1 aula' : 'Em '+usage+' aulas','muted');
      button(card,'Editar atividade',()=>startActivity(item),'primary');
    }
    if (!grid.children.length) el('p',grid,activities.length?'Nenhuma atividade encontrada.':'Crie a primeira atividade para usar nas aulas.','muted');
  }
  draw();
}

function renderActivityEditor() {
  button(main,'← Banco de atividades',()=>{
    if (!confirmEditorExit()) return;
    activityDraft=null;
    render();
    window.scrollTo(0,0);
    main.querySelector('h1')?.focus();
  },'back');
  el('h1',main,activityDraft.base?'Editar atividade':'Nova atividade').tabIndex=-1;
  const editor=el('section',main,null,'card activity-editor');
  activityFields(editor,activityDraft,()=>render());
  el('p',editor,null,'publication-feedback').setAttribute('role','status');
  const actions=el('div',editor,null,'actions');
  button(actions,'Prévia',()=>previewActivity(activityDraft.title,activityDraft.block));
  const save = incomplete => async () => {
    if (!await commit({kind:'save-bank-activity',...activityDraft,incomplete},
      incomplete?'Rascunho salvo.':'Atividade disponível no banco.')) {
      if (!incomplete && chordTypes.includes(activityDraft.block.type)) {
        const {block}=activityDraft;
        const index=block.items.findIndex(item=>!item.confirmed || chordItemIssue(block,item));
        const panel=editor.querySelectorAll('.chord-author-item')[index];
        if (panel) {panel.open=true;panel.querySelector('summary').focus();}
      }
      return;
    }
    activityDraft=null;
    render();
    main.querySelector('h1')?.focus();
  };
  button(actions,'Salvar rascunho',save(true));
  button(actions,'Finalizar atividade',save(false),'primary');
}

function activityTagPicker(parent,entry) {
  const section=el('fieldset',parent,null,'activity-tag-picker');
  el('legend',section,'Tags');
  const chips=el('div',section,null,'activity-tag-chips');
  const picker=el('details',section,null,'activity-tag-options');
  el('summary',picker,'Adicionar ou remover tags');
  const search=field(picker,'Buscar ou criar tag','',draw);
  search.type='search';
  search.maxLength=48;
  const list=el('div',picker,null,'activity-tag-results');
  const create=button(picker,'Criar tag',createTag);
  create.classList.add('activity-tag-create');
  const messages=el('p',picker,null,'muted');
  messages.setAttribute('role','status');
  const known=new Map();
  for (const name of [...activityTags,...entry.tags]) {
    const id=normalizeLessonSearch(name);
    if (!known.has(id)) known.set(id,name);
  }
  picker.addEventListener('toggle',()=>{if (picker.open) search.focus();});
  search.onkeydown=event=>{
    if (event.key!=='Enter') return;
    event.preventDefault();
    const id=normalizeLessonSearch(search.value);
    if (!id) return;
    if (known.has(id)) change(id,true);
    else createTag();
  };

  function change(id,checked) {
    entry.tags=entry.tags.filter(name=>normalizeLessonSearch(name)!==id);
    if (checked) entry.tags.push(known.get(id));
    draw();
  }
  function createTag() {
    const name=search.value.trim().replace(/\s+/g,' ');
    const id=normalizeLessonSearch(name);
    if (!id || name.length>48) return;
    if (!known.has(id)) known.set(id,name);
    search.value='';
    change(id,true);
    search.focus();
    messages.textContent='Tag '+known.get(id)+' selecionada.';
  }
  function draw() {
    const focusId=list.contains(document.activeElement) ? document.activeElement.dataset.activityTagId : null;
    const selected=new Set(entry.tags.map(normalizeLessonSearch));
    chips.replaceChildren();
    for (const name of entry.tags) {
      const control=button(chips,name+' ×',()=>{
        change(normalizeLessonSearch(name),false);
        if (picker.open) search.focus();
        else picker.querySelector('summary').focus();
      },'lesson-tag activity-tag-chip');
      control.setAttribute('aria-label','Remover tag '+name);
    }
    list.replaceChildren();
    const term=normalizeLessonSearch(search.value);
    for (const [id,name] of [...known].sort(([,a],[,b])=>a.localeCompare(b,'pt-BR'))) {
      if (!id.includes(term)) continue;
      const label=el('label',list,null,'lesson-access-option');
      const check=el('input',label);
      check.type='checkbox';
      check.checked=selected.has(id);
      check.dataset.activityTagId=id;
      check.onchange=()=>change(id,check.checked);
      el('span',label,name,'lesson-tag');
      if (id===focusId) check.focus({preventScroll:true});
    }
    create.hidden=!term || known.has(term);
    if (!create.hidden) create.textContent='Criar tag “'+search.value.trim()+'”';
    messages.textContent=list.children.length?'':term?'Nenhuma tag corresponde à busca.':'Nenhuma tag cadastrada.';
  }
  draw();
}

function activityFields(parent, current, onTypeChange) {
  field(parent,'Título da atividade',current.title,value=>{current.title=value;}).maxLength=120;
  activityTagPicker(parent,current);
  const type=el('select',el('label',parent,'Tipo de atividade'));
  for (const [value,label] of Object.entries(activityLabels)) el('option',type,label).value=value;
  type.value=current.block.type;
  type.onchange=async()=>{
    if ((current.block.body || current.block.music) && !window.confirm('Trocar o tipo e limpar o conteúdo deste exercício?')) {
      type.value=current.block.type;
      return;
    }
    const next=chordTypes.includes(type.value)
      ? {type:type.value,body:'',prompt:'keyboard',responses:['symbol'],match:'pitch',criteria:{bass:false,closed:false,symbolBass:false},audio:true,items:[newChordItem()]}
      : await newLessonBlock(type.value);
    if (!next) { type.value=current.block.type; return; }
    current.block=next;
    current.confirmed=false;
    if (type.value==='Atividade') current.block.correct=0;
    onTypeChange();
  };
  const block=current.block;
  if (chordTypes.includes(block.type)) { editChordActivity(parent,block); return; }
  const confirm = el('label',parent,null,'lesson-access-option');
  const checked=el('input',confirm);
  checked.type='checkbox';
  checked.checked=current.confirmed===true;
  checked.onchange=()=>{current.confirmed=checked.checked;};
  el('span',confirm,'Revisei e confirmo o gabarito');
  parent.addEventListener('input',event=>{
    if (event.target===checked || !event.target.closest('.activity-answer-content')) return;
    checked.checked=current.confirmed=false;
  });
  parent=el('div',parent,null,'activity-answer-content');
  if (['Pauta musical','Piano','Embed'].includes(block.type)) {
    field(parent,'Gabarito ou critério de correção',block.answerKey,value=>{block.answerKey=value;},true);
  }
  if (isMusicType(block.type)) { mountMusic(el('div',parent),block,true); return; }
  if (block.type==='Embed') {
    field(parent,'Link HTTPS ou HTML do jogo',block.body,value=>{block.body=value;},true);
    return;
  }
  field(parent,'Enunciado',block.body,value=>{block.body=value;},true);
  field(parent,'Alternativas, uma por linha',block.options?.join('\n'),value=>{
    block.options=value.split('\n').map(item=>item.trim()).filter(Boolean);
  },true);
  const correct=field(parent,'Número da alternativa correta',(block.correct ?? 0)+1,value=>{block.correct=Number(value)-1;});
  correct.type='number';
  correct.min=1;
  field(parent,'Feedback do acerto',block.feedback,value=>{block.feedback=value;},true);
}

function newChordItem() {
  return {notes:'',symbol:'',quality:'',answers:{},confirmed:false};
}

function choiceField(parent,label,options,value,onChange) {
  const select=el('select',el('label',parent,label));
  for (const [id,title] of Object.entries(options)) el('option',select,title).value=id;
  select.value=value;
  select.onchange=()=>onChange(select.value);
  return select;
}

function checkField(parent,label,value,onChange) {
  const wrapper=el('label',parent,null,'lesson-access-option');
  const input=el('input',wrapper);
  input.type='checkbox';
  input.checked=Boolean(value);
  input.onchange=()=>onChange(input.checked);
  el('span',wrapper,label);
  return input;
}

function editChordActivity(parent,block) {
  const classification=block.type===chordTypes[0];
  const configuration=el('div',parent);
  const items=el('div',parent);
  field(configuration,'Instrução compartilhada',block.body,value=>{block.body=value;},true);
  const controls=el('div',configuration);
  let openItem=0;
  function changeSetup() {
    for (const item of block.items) item.confirmed=false;
    const active=document.activeElement;
    const position=[...controls.querySelectorAll('input,select')].indexOf(active);
    drawSetup();
    drawItems();
    controls.querySelectorAll('input,select')[position]?.focus({preventScroll:true});
  }
  function drawSetup() {
    controls.replaceChildren();
    const formats=classification ? {keyboard:'Teclado',staff:'Pauta'} : representations;
    choiceField(controls,'Representação inicial',formats,block.prompt,value=>{
      block.prompt=value;
      block.responses=answerFormats(block);
      if (value==='staff') block.scratch=false;
      changeSetup();
    });
    if (classification) checkField(controls,'Pedir também a cifra do acorde',block.nameRequired,value=>{
      block.nameRequired=value;changeSetup();
    });
    else {
      const answers=el('fieldset',controls);
      el('legend',answers,'Formatos de resposta');
      for (const [id,label] of Object.entries(representations)) {
        if (id===block.prompt) continue;
        checkField(answers,label,answerFormats(block).includes(id),checked=>{
          const next=new Set(answerFormats(block));
          if (checked) next.add(id);
          else next.delete(id);
          block.responses=[...next];
          if (id==='staff' && checked) block.scratch=false;
          changeSetup();
        });
      }
      if (block.prompt!=='staff' && !answerFormats(block).includes('staff')) {
        checkField(controls,'Oferecer pauta como rascunho opcional',block.scratch,value=>{block.scratch=value;});
      }
      if (answerFormats(block).some(format=>format!=='symbol')) {
        choiceField(controls,'Critério para as notas',{
          pitch:'Mesmo som e oitava',spelling:'Grafia e oitava exatas na pauta',class:'Mesmas classes de altura, em qualquer oitava'
        },block.match,value=>{block.match=value;block.criteria??={};changeSetup();});
        checkField(controls,'Exigir a mesma nota no baixo',block.criteria?.bass,value=>{
          (block.criteria??={}).bass=value;changeSetup();
        });
        checkField(controls,'Exigir posição fechada (dentro de uma oitava)',block.criteria?.closed,value=>{
          (block.criteria??={}).closed=value;changeSetup();
        });
      }
    }
    if (block.nameRequired || (!classification && answerFormats(block).includes('symbol'))) {
      checkField(controls,'Considerar o baixo ao sugerir a cifra',block.criteria?.symbolBass,value=>{
        (block.criteria??={}).symbolBass=value;changeSetup();
      });
    }
    checkField(controls,'Permitir ouvir os acordes',block.audio,value=>{block.audio=value;});
  }
  function drawItems() {
    items.replaceChildren();
    const progress=el('p',items,null,'muted');
    progress.setAttribute('role','status');
    function updateProgress() {
      const ready=block.items.filter(item=>item.confirmed && !chordItemIssue(block,item)).length;
      progress.textContent=ready+' de '+block.items.length+' itens com gabarito confirmado';
    }
    block.items.forEach((item,index)=>{
      const panel=el('details',items,null,'chord-item chord-author-item');
      panel.open=index===openItem;
      const summary=el('summary',panel);
      function updateSummary() {
        summary.textContent='Item '+(index+1)+' · '+(item.confirmed && !chordItemIssue(block,item)?'Validado':'Gabarito pendente');
      }
      updateSummary();
      panel.addEventListener('toggle',()=>{
        if (!panel.open || !panel.isConnected) return;
        openItem=index;
        for (const other of items.querySelectorAll('.chord-author-item[open]')) if (other!==panel) other.open=false;
      });
      const card=el('div',panel);
      let confirmation, status;
      const changed=()=>{
        item.confirmed=false;
        if (confirmation) confirmation.checked=false;
        updateSummary();
        updateProgress();
        if (status) status.textContent='';
      };
      if (block.prompt==='symbol') field(card,'Cifra apresentada',item.symbol,value=>{item.symbol=value;changed();});
      else {
        if (block.prompt==='staff') chordStaffInput(card,'Notas apresentadas na pauta',value=>{
          item.notes=value;
          changed();
        },item.notes);
        else {
          chordKeyboardInput(card,'Notas apresentadas no teclado',item.notes,block.audio,value=>{item.notes=value;changed();});
        }
      }
      el('h3',card,'Gabarito');
      if (classification) {
        choiceField(card,'Classificação correta',{'':'Selecione',...chordQualities},item.quality,value=>{item.quality=value;changed();});
      }
      const expected=classification ? (block.nameRequired?['symbol']:[]) : answerFormats(block);
      for (const format of expected) {
        if (format==='staff') {
          chordStaffInput(card,'Resposta esperada na pauta',value=>{item.answers.staff=value;changed();},item.answers.staff);
          continue;
        }
        if (format==='keyboard') {
          chordKeyboardInput(card,'Resposta esperada no teclado',item.answers[format],block.audio,value=>{
            item.answers.keyboard=value;changed();
          });
        } else acceptedSymbols(card,item.answers.symbol,value=>{item.answers.symbol=value;changed();});

      }
      if (block.prompt!=='symbol' && (classification || expected.includes('symbol'))) button(card,'Sugerir gabarito',()=>{
        const suggested=suggestTriad(item.notes,block.criteria?.symbolBass);
        if (!suggested) { status.textContent='Sem uma sugestão segura para estas notas. Preencha o gabarito.';return; }
        if (classification) item.quality=suggested.quality;
        if (expected.includes('symbol')) item.answers.symbol=suggested.symbol;
        item.confirmed=false;
        openItem=index;
        drawItems();
        const itemCard=items.querySelectorAll('.chord-item')[index];
        itemCard.querySelector('.chord-item-status').textContent='Sugestão preenchida. Revise antes de confirmar.';
        itemCard.querySelector('.chord-confirm-key').focus();
      });
      confirmation=checkField(card,'Revisei e confirmo o gabarito deste item',item.confirmed,checked=>{
        const issue=checked ? chordItemIssue(block,item) : '';
        item.confirmed=checked && !issue;
        confirmation.checked=item.confirmed;
        status.textContent=issue;
        updateSummary();
        updateProgress();
      });
      confirmation.classList.add('chord-confirm-key');
      status=el('p',card,null,'chord-item-status muted');
      status.setAttribute('role','status');
      const manage=el('div',card,null,'actions');
      button(manage,'Duplicar item',()=>{
        block.items.splice(index+1,0,{...structuredClone(item),confirmed:false});
        openItem=index+1;
        drawItems();
        items.querySelectorAll('summary')[openItem]?.focus();
      });
      if (block.items.length>1) button(manage,'Remover item',()=>{
        block.items.splice(index,1);
        openItem=Math.min(index,block.items.length-1);
        drawItems();
      },'danger-action');
    });
    updateProgress();
  }
  button(parent,'Adicionar item',()=>{
    block.items.push(newChordItem());
    openItem=block.items.length-1;
    drawItems();
    items.querySelectorAll('summary')[openItem]?.focus();
  });
  drawSetup();
  drawItems();
}

function acceptedSymbols(parent,value,onChange) {
  const group=el('fieldset',parent);
  el('legend',group,'Cifras ou nomes aceitos');
  const list=el('div',group);
  const values=value?.split('|').filter(Boolean) ?? [];
  const input=field(group,'Adicionar resposta aceita','',()=>{});
  function draw() {
    list.replaceChildren();
    for (const [index,name] of values.entries()) button(list,name+' ×',()=>{
      values.splice(index,1);onChange(values.join('|'));draw();input.focus();
    },'lesson-tag activity-tag-chip').setAttribute('aria-label','Remover '+name);
  }
  function add() {
    const name=input.value.trim();
    if (!name || name.includes('|')) {input.setCustomValidity('Informe uma resposta por vez.');input.reportValidity();return;}
    if (!values.includes(name)) {values.push(name);onChange(values.join('|'));draw();}
    input.value='';
    input.focus();
  }
  button(group,'Adicionar resposta',add);
  input.oninput=()=>input.setCustomValidity('');
  input.onkeydown=event=>{if (event.key==='Enter') {event.preventDefault();add();}};
  draw();
}

function chordKeyboardInput(parent,label,initial,audio,onChange) {
  const group=el('fieldset',parent,null,'chord-staff-input');
  el('legend',group,label);
  const notes=chordNotes(initial).map(note=>{
    const number=noteNumber(note);
    return ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][(number+120)%12]+Math.floor(number/12);
  });
  const host=el('div',group,null,'piano-block chord-keyboard');
  withMusic(host,module=>module.mountChordKeyboard(host,'C'+(notes.length?notes[0].at(-1):4),[],audio,
    selected=>onChange(selected.join(' ')),[...new Set(notes)]));
}

function chordKeyboardStart(notes) {
  const minimum=notes.length?Math.min(...notes.map(noteNumber)):48;
  return 'C'+Math.max(2,Math.min(4,Math.floor(minimum/12)));
}

function chordStaffInput(parent,label,onChange,initial='') {
  const group=el('fieldset',parent,null,'chord-staff-input');
  el('legend',group,label);
  el('p',group,'Escolha um acidente e clique na pauta para inserir ou remover uma nota.','muted');
  const controls=el('div',group,null,'chord-note-controls');
  const accidental=choiceField(controls,'Acidente',{'':'Sem acidente','#':'Sustenido',b:'Bemol','##':'Dobrado sustenido',bb:'Dobrado bemol'},'',()=>{});
  const staff=el('div',group,null,'chord-staff chord-staff-editable');
  staff.setAttribute('role','img');
  const alternative=el('details',group);
  el('summary',alternative,'Adicionar pela nota e oitava');
  const noteControls=el('div',alternative,null,'chord-note-controls');
  const steps='CDEFGAB';
  const pitch=choiceField(noteControls,'Nota',{C:'Dó',D:'Ré',E:'Mi',F:'Fá',G:'Sol',A:'Lá',B:'Si'},'C',()=>{});
  const octave=choiceField(noteControls,'Oitava',{2:'2',3:'3',4:'4',5:'5',6:'6'},'4',()=>{});
  const chips=el('div',group,null,'activity-tag-chips');
  const status=el('p',group,null,'muted');
  status.setAttribute('role','status');
  let notes=chordNotes(initial);
  let placement;
  const position=note=>Number(note.at(-1))*7+steps.indexOf(note[0]);
  function update(notify=false) {
    withMusic(staff,module=>{placement=module.drawChordStaff(staff,[...notes].sort((a,b)=>position(a)-position(b)));});
    staff.setAttribute('aria-label',notes.length?'Pauta com '+notes.join(', '):'Pauta vazia');
    chips.replaceChildren();
    for (const note of notes) button(chips,note+' ×',()=>{
      notes=notes.filter(value=>value!==note);
      status.textContent='';
      update(true);
      accidental.focus();
    },'lesson-tag activity-tag-chip').setAttribute('aria-label','Remover nota '+note);
    if (notify) onChange(notes.join(' '));
  }
  function place(step,octave,toggle) {
    const note=step+accidental.value+octave;
    const index=notes.findIndex(value=>value[0]===step && value.at(-1)===String(octave));
    if (index>=0) {
      if (notes[index]===note && toggle) notes.splice(index,1);
      else if (notes[index]===note) return;
      else notes[index]=note;
    } else {
      if (notes.length>=8) {status.textContent='O acorde pode ter até 8 notas.';return;}
      notes.push(note);
    }
    status.textContent='';
    update(true);
  }
  staff.onclick=event=>{
    const svg=staff.querySelector('svg');
    if (!svg || !placement) return;
    const box=svg.getBoundingClientRect();
    if (!box.height || !box.width) return;
    const x=(event.clientX-box.left)*275/box.width;
    if (x<48 || x>265) return;
    const y=(event.clientY-box.top)*235/box.height;
    const index=4*7+2+Math.round((placement.bottomLine-y)/placement.step);
    if (index<14 || index>48) return;
    place(steps[index%7],Math.floor(index/7),true);
  };
  button(noteControls,'Adicionar nota',()=>place(pitch.value,Number(octave.value),false));
  update();
}

function renderChordActivity(parent,block) {
  const classification=block.type===chordTypes[0];
  el('p',parent,block.body,'reading');
  for (const [index,item] of block.items.entries()) {
    const section=el('section',parent,null,'chord-item');
    el('h3',section,'Item '+String.fromCharCode(97+index)+')');
    const notes=chordNotes(item.notes);
    if (block.prompt==='symbol') el('p',section,item.symbol,'chord-symbol');
    else if (block.prompt==='staff') {
      const staff=el('div',section,null,'chord-staff');
      staff.setAttribute('role','img');
      staff.setAttribute('aria-label',notes.length?'Pauta com as notas '+notes.join(', '):'Pauta do acorde');
      withMusic(staff,module=>module.drawChordStaff(staff,notes));
    } else {
      const keyboard=el('div',section,null,'piano-block chord-keyboard');
      withMusic(keyboard,module=>module.mountChordKeyboard(keyboard,chordKeyboardStart(notes),notes.map(noteNumber),block.audio));
    }
    if (block.prompt!=='symbol' && block.audio && notes.length) {
      button(section,'Ouvir acorde',()=>loadMusic().then(module=>module.playChord(notes.map(noteNumber))).catch(()=>announce('Não foi possível tocar o acorde. Tente novamente.',true)));
    }
    const answers={};
    const fields={};
    const response=el('div',section);
    const formats=classification ? (block.nameRequired?['symbol']:[]) : answerFormats(block);
    const required=classification?['quality',...formats]:formats;
    for (const format of required) {
      const group=el('div',response,null,'chord-response-field');
      const change=value=>{answers[format]=value;if (fields[format]) fields[format].textContent='';};
      if (format==='quality') choiceField(group,'Classificação',{'':'Selecione',...chordQualities},'',change);
      else if (format==='symbol') field(group,'Cifra', '',change);
      else if (format==='staff') chordStaffInput(group,'Escreva o acorde na pauta',change);
      else chordKeyboardInput(group,'Toque as notas do acorde','',block.audio,change);
      fields[format]=el('p',group,null,'chord-feedback');
      fields[format].setAttribute('role','status');
    }
    if (block.scratch && !classification) {
      const scratch=el('details',section);
      el('summary',scratch,'Pauta de rascunho (opcional)');
      chordStaffInput(scratch,'Rascunho na pauta',()=>{});
    }
    const feedback=el('p',section,null,'chord-feedback');
    feedback.setAttribute('role','status');
    button(section,'Verificar resposta',()=>{
      let allCorrect=required.length>0;
      for (const format of required) {
        const entered=answers[format];
        let error;
        if (!entered?.trim()) error='Preencha esta resposta.';
        else if (format==='quality') error=entered===item.quality?'':'Confira a qualidade da tríade.';
        else if (format==='symbol') error=symbolMatch(entered,item.answers.symbol)?'':'Confira a cifra do acorde.';
        else error=evaluateChordNotes(entered,item.answers[format],
          format==='keyboard' && block.match==='spelling'?'pitch':block.match,block.criteria);
        fields[format].textContent=error || 'Correto.';
        allCorrect &&= !error;
      }
      feedback.textContent=allCorrect?'Resposta correta!':'';
    },'primary');
  }
}

function previewActivity(title,block,onInsert) {
  const dialog=el('dialog',document.body,null,'material-preview activity-preview');
  dialog.setAttribute('aria-label','Prévia da atividade');
  el('h2',dialog,title || 'Prévia da atividade');
  const actions=el('div',dialog,null,'actions');
  const size=button(actions,'Largura de celular',()=>{
    const compact=sample.classList.toggle('activity-preview-compact');
    size.textContent=compact?'Largura da aula':'Largura de celular';
    size.setAttribute('aria-pressed',String(compact));
  });
  size.setAttribute('aria-pressed','false');
  if (onInsert) button(actions,'Inserir na aula',()=>{dialog.close();onInsert();},'primary');
  const sample=el('div',dialog,null,'activity-preview-sample');
  renderBlock(sample,block);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  showDismissibleDialog(dialog);
}

function chooseBankActivity(onSelect) {
  const dialog=el('dialog',document.body,null,'material-preview');
  dialog.setAttribute('aria-label','Inserir atividade do banco');
  el('h2',dialog,'Inserir atividade do banco');
  const search=field(dialog,'Buscar por nome, tipo ou tag','',()=>draw());
  search.type='search';
  const list=el('div',dialog,null,'lesson-module-list');
  function draw() {
    list.replaceChildren();
    for (const entry of filterActivities(search.value,'').filter(item=>item.number>0)) {
      const row=el('div',list,null,'card lesson-module-row');
      el('strong',row,entry.title);
      el('small',row,activityLabels[entry.block.type]);
      button(row,'Prévia',()=>previewActivity(entry.title,entry.block,()=>{
        dialog.close();onSelect(bankReference(entry));
      }));
      button(row,'Inserir',()=>{dialog.close();onSelect(bankReference(entry));},'primary');
    }
    if (!list.children.length) el('p',list,activities.length?'Nenhuma atividade encontrada.':'Crie uma atividade no banco antes de inseri-la.','muted');
  }
  draw();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  showDismissibleDialog(dialog);
  search.focus();
}

function bankReference(entry) {
  return {type:bankBlockType,body:entry.id,activityTitle:entry.title,activityVersion:entry.number,
    activityBlock:structuredClone(entry.block)};
}

function copyActivityToBank(block) {
  const dialog=el('dialog',document.body,null,'material-preview');
  dialog.setAttribute('aria-label','Salvar no banco');
  el('h2',dialog,'Salvar no banco');
  const entry={id:crypto.randomUUID(),base:0,title:block.type==='Atividade'?block.body.slice(0,120):'',tags:[],block:structuredClone(block)};
  if (entry.block.type==='Embed') entry.block.body=embedUrl(entry.block.body)?.href ?? entry.block.body;
  field(dialog,'Título da atividade',entry.title,value=>{entry.title=value;}).maxLength=120;
  activityTagPicker(dialog,entry);
  el('p',dialog,null,'dialog-status').setAttribute('role','status');
  button(dialog,'Salvar atividade',async()=>{
    if (await commit({kind:'save-bank-activity',...entry,incomplete:true},'Atividade copiada como rascunho para o banco.')) dialog.close();
  },'primary');
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  showDismissibleDialog(dialog);
}

function renderLessonTagBadges(parent, lesson) {
  const ids = lesson.tagIds ?? [];
  if (!ids.length) return;
  const list = el('ul',parent,null,'lesson-tag-list');
  list.setAttribute('aria-label','Tags da aula');
  const ordered = [lesson.primaryTagId,...ids.filter(id=>id!==lesson.primaryTagId)];
  for (const id of ordered) {
    const tag = lessonTags.find(item=>item.id===id);
    if (!tag) continue;
    const primary = id===lesson.primaryTagId;
    const badge = el('li',list,tag.name,primary ? 'lesson-tag lesson-tag-primary' : 'lesson-tag');
    if (primary) { badge.setAttribute('aria-label',tag.name+' (tag principal)'); badge.title='Tag principal'; }
  }
}

function openLessonTags(lesson) {
  const dialog=el('dialog',document.body,null,'material-preview lesson-tags-dialog');
  dialog.setAttribute('aria-label','Gerenciar tags da aula');
  el('h2',dialog,'Tags da aula');
  el('p',dialog,lesson.title);
  const form=el('form',dialog);
  const all=new Map(lessonTags.map(tag=>[tag.id,tag.name]));
  const selected=new Set(lesson.tagIds ?? []);
  let primary=lesson.primaryTagId;
  const addRow=el('div',form,null,'lesson-tag-add');
  const input=field(addRow,'Nova tag','',()=>{});
  input.maxLength=48;
  const add=button(addRow,'Adicionar tag',addTag);
  const choices=el('fieldset',form,null,'lesson-tag-choices');
  el('legend',choices,'Tags disponíveis');
  const list=el('div',choices);
  const primaryField=el('label',form,'Tag principal');
  const primarySelect=el('select',primaryField);
  el('p',form,'A tag principal aparece primeiro na busca. As demais também ajudam a encontrar a aula.','muted');
  const status=el('p',form,null,'dialog-status');
  status.setAttribute('role','status');
  const actions=el('div',form,null,'actions');
  button(actions,'Cancelar',()=>dialog.close());
  const save=el('button',actions,'Salvar tags','primary');
  save.type='submit';

  function renderPrimary() {
    if (!selected.has(primary)) primary=selected.values().next().value ?? null;
    primarySelect.replaceChildren();
    if (!selected.size) el('option',primarySelect,'Nenhuma tag selecionada').value='';
    for (const id of selected) el('option',primarySelect,all.get(id)).value=id;
    primarySelect.disabled = !selected.size;
    primarySelect.value=primary ?? '';
  }
  function renderChoices() {
    list.replaceChildren();
    if (!all.size) el('p',list,'As tags criadas aparecem aqui para você reutilizar.','muted');
    for (const [id,name] of [...all].sort(([,a],[,b])=>a.localeCompare(b,'pt-BR'))) {
      const label=el('label',list,null,'lesson-access-option');
      const check=el('input',label);
      check.type='checkbox';
      check.checked=selected.has(id);
      el('span',label,name);
      check.onchange=()=>{
        if (check.checked) selected.add(id);
        else selected.delete(id);
        renderPrimary();
      };
    }
    renderPrimary();
  }
  function addTag() {
    const name=input.value.trim().replace(/\s+/g,' ');
    const id=normalizeLessonSearch(name);
    if (!id || name.length>48) {
      status.textContent='Informe um nome de até 48 caracteres.';
      input.focus();
      return;
    }
    if (!all.has(id)) all.set(id,name);
    selected.add(id);
    input.value='';
    status.textContent='';
    renderChoices();
    input.focus();
  }
  input.onkeydown=event=>{
    if (event.key==='Enter') {event.preventDefault();add.click();}
  };
  primarySelect.onchange=()=>{primary=primarySelect.value;};
  form.onsubmit=async event=>{
    event.preventDefault();
    if (save.disabled) return;
    if (input.value.trim()) {
      status.textContent='Adicione a nova tag antes de salvar ou limpe o campo.';
      input.focus();
      return;
    }
    save.disabled=true;
    const saved=await commit({kind:'lesson-tags',lessonId:lesson.id,
      tags:[...selected].map(id=>all.get(id)),primary:primary ? all.get(primary) : null},'Tags da aula salvas.');
    save.disabled=false;
    if (saved) {dialog.close();render();}
  };
  renderChoices();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  showDismissibleDialog(dialog);
}

function renderEditorOverview() {
  el('h1', main, 'Editar aulas').tabIndex = -1;
  const filters=el('div',main,null,'lesson-filters');
  const search=field(filters,'Buscar aulas',lessonSearch,value=>{lessonSearch=value;draw();});
  search.type='search';
  search.placeholder='Título, material ou tag';
  const filter=el('select',el('label',filters,'Filtrar por tag'));
  el('option',filter,'Todas as tags').value='';
  for (const tag of [...lessonTags].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))) el('option',filter,tag.name).value=tag.id;
  filter.value=lessonTagFilter;
  filter.onchange=()=>{lessonTagFilter=filter.value;draw();};
  const results=el('div',main);
  const count=el('p',main,null,'lesson-search-count muted');
  main.insertBefore(count,results);
  count.setAttribute('role','status');
  let resizeCleanup;
  function draw() {
    resizeCleanup?.();
    results.replaceChildren();
    const matches=searchEditorLessons(course,lessonTags,lessonSearch,lessonTagFilter);
    count.textContent=matches.length + (matches.length===1 ? ' aula' : ' aulas');
    if (!matches.length) {
      el('p',results,course.length ? 'Nenhuma aula encontrada.' : 'Crie a primeira aula pelo menu superior.','muted');
      return;
    }
    const lessons=el('div',results,null,'lesson-grid');
    for (const lesson of matches) {
      const card = el('article', lessons, null, 'lesson-card');
      const heading=el('div',card,null,'lesson-card-heading');
      el('h2', heading, lesson.title);
      const menu=el('details',heading,null,'version-menu');
      el('summary',menu,'⋯','icon-control').setAttribute('aria-label','Opções da aula: '+lesson.title);
      const options=el('div',menu,null,'version-menu-actions');
      button(options,'Gerenciar tags',()=>{menu.open=false;openLessonTags(lesson);});
      renderLessonTagBadges(card,lesson);
      const published = lesson.materials.filter(item => item.published).length;
      el('p', card, plural(published, 'publicado', 'publicados') + ' · ' + plural(lesson.materials.length - published, 'rascunho', 'rascunhos'), 'muted');
      const entry = button(card, 'Editar aula →', () => openEditorLesson(lesson.id), 'primary');
      entry.setAttribute('aria-label', 'Editar aula — ' + lesson.title);
    }
    resizeCleanup=fitLessonCardTitles(lessons);
  }
  draw();
}

function needsImageDescription(block) {
  return block.type === 'Imagem' && block.decorative !== true && !block.alt?.trim();
}

function imageDescriptionFields(parent, block, onChange) {
  const alt = field(parent, 'Texto alternativo', block.alt ?? '', value => {
    block.alt = value;
    onChange();
  });
  alt.classList.add('image-alt-input');
  alt.disabled = block.decorative === true;
  const decorative = el('label', parent, null, 'image-decorative-option');
  const checkbox = el('input', decorative);
  checkbox.type = 'checkbox';
  checkbox.checked = block.decorative === true;
  el('span', decorative, 'Imagem decorativa');
  checkbox.onchange = () => {
    block.decorative = checkbox.checked;
    alt.disabled = checkbox.checked;
    onChange();
  };
}

function openWordImport(lesson) {
  const dialog = el('dialog', document.body, null, 'material-preview');
  dialog.setAttribute('aria-label', 'Importar Word');
  el('h2', dialog, 'Importar Word');
  el('p', dialog, 'Aula: ' + lesson.title);
  el('p', dialog, 'Cada Título 1 do Word inicia um material. Se não houver Título 1, usamos Título 2. Sem esses títulos, o conteúdo vira um único material.');
  el('p', dialog, 'Imagens de até 5 MB podem ser reduzidas para salvar. GIFs animados devem ter cerca de 1 MB.', 'muted');
  el('p', dialog, 'As imagens entram como decorativas. Você pode adicionar uma legenda no editor.', 'muted');
  const fileInput = filePicker(dialog, {action:'Escolher arquivo Word', hint:'ou arraste o .docx até aqui · até 25 MB', accept:'.docx'});
  const status = el('p', dialog, null, 'dialog-status');
  status.setAttribute('role', 'status');
  const preview = el('div', dialog, null, 'word-import-preview');
  const submit = button(dialog, 'Criar materiais como rascunho', saveImport, 'primary');
  submit.disabled = true;
  const parse = html => new DOMParser().parseFromString(html, 'text/html');
  const imagePaths = new Map();
  let organization, outline, batches, planning, finished = 0, reading = 0, importing = false;
  let dragging = null;

  function renderOrganization(focusCut) {
    outline.replaceChildren();
    const {blocks,cuts} = organization;
    submit.textContent = 'Criar ' + cuts.length + (cuts.length === 1 ? ' rascunho' : ' rascunhos');
    for (const [index,block] of blocks.entries()) {
      const cut = cuts.find(item=>item.start===index);
      if (index) {
        const boundary = el('div',outline,null,'word-boundary');
        boundary.ondragover = event => {
          if (!dragging || cuts.some(item=>item.start===index)) return;
          event.preventDefault();
          boundary.classList.add('word-drop-target');
        };
        boundary.ondragleave = () => boundary.classList.remove('word-drop-target');
        boundary.ondrop = event => {
          if (!dragging) return;
          event.preventDefault();
          const active = dragging;
          dragging = null;
          if (moveWordCut(cuts,active,index,blocks.length)) renderOrganization(active);
        };
        if (!cut) button(boundary,'Dividir aqui',()=>{
          const created = {start:index,title:'Novo material'};
          cuts.push(created);
          cuts.sort((a,b)=>a.start-b.start);
          renderOrganization(created);
        },'word-divide');
        else {
          const handle=button(boundary,'⠿ Divisão',()=>boundary.querySelector('.word-cut-actions button')?.focus(),'word-cut-handle');
          handle.draggable=true;
          handle.title='Arrastar divisão';
          handle.ondragstart=event=>{
            dragging=cut;
            event.dataTransfer.setData('text/plain', 'Divisão');
            event.dataTransfer.effectAllowed='move';
          };
          handle.ondragend=()=>{
            dragging=null;
            outline.querySelectorAll('.word-drop-target').forEach(item=>item.classList.remove('word-drop-target'));
          };
          const actions = el('div',boundary,null,'word-cut-actions');
          for (const [offset,label] of [[-1,'Mover para cima'],[1,'Mover para baixo']]) {
            const next = index + offset;
            const move = button(actions,label,()=>{
              if (moveWordCut(cuts,cut,next,blocks.length)) renderOrganization(cut);
            });
            move.disabled = next <= 0 || next >= blocks.length || cuts.some(item=>item.start===next);
          }
          button(actions,'Remover divisão',()=>{
            const previous=cuts[cuts.indexOf(cut)-1];
            cuts.splice(cuts.indexOf(cut),1);
            renderOrganization(previous);
          });
        }
      }
      if (cut) {
        const header=el('div',outline,null,'word-material-title');
        const title=field(header,'Título do material',cut.title,value=>{cut.title=value;});
        title.maxLength=250;
        if (cut===focusCut) requestAnimationFrame(()=>{title.focus();title.select();});
      }
      const content = el('div',outline,null,'word-organizer-block');
      renderBlock(content,block);
      if (block.type==='Imagem') imageDescriptionFields(content,block,()=>{
        const img=content.querySelector('img');
        if (img) img.alt=block.decorative?'':block.alt;
      });
    }
  }

  fileInput.onchange = async () => {
    const sequence = ++reading;
    const [file] = fileInput.files;
    organization = batches = null;
    imagePaths.clear();
    finished = 0;
    submit.disabled = true;
    preview.replaceChildren();
    status.textContent = '';
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      status.textContent = 'Escolha um arquivo Word no formato .docx.';
      return;
    }
    if (file.size > 25_000_000) {
      status.textContent = 'Este Word passa de 25 MB. Divida o documento pelos títulos, salve como Parte A, Parte B e assim por diante, e importe cada arquivo na mesma aula.';

      return;
    }
    status.textContent = 'Lendo o documento…';
    try {
      const {convertWord, planWordBatches} = await import('./word-import.mjs');
      planning = planWordBatches;
      const converted = await convertWord(await file.arrayBuffer(), {
        filename:file.name,
        parse,
        clean:cleanRichText
      });
      if (sequence !== reading || !dialog.open) return;
      organization = organizeWord(converted.materials, parse);
      status.textContent = '';
      el('h3', preview, 'Organizar importação');
      el('p', preview, 'Arraste uma divisão ou use as setas para ajustar onde começa o próximo material.');
      for (const warning of converted.warnings) el('p', preview, warning, 'muted');
      outline = el('div', preview);
      renderOrganization();
      submit.disabled = false;
    } catch (error) {
      if (sequence !== reading || !dialog.open) return;
      status.textContent = 'Não foi possível importar o Word. ' + (error.message || 'Confira o arquivo e tente novamente.');
    }
  };

  async function saveImport() {
    if (!organization || writing || importing) return;
    const materials = wordMaterials(organization);
    if (materials.some(material=>!material.title)) {
      status.textContent = 'Preencha os títulos de todos os materiais.';
      return;
    }
    fileInput.disabled = submit.disabled = true;
    importing = true;
    const close = dialog.querySelector('.dialog-toolbar button');
    close.disabled = true;
    outline.inert = true;
    try {
      if (!batches) {
        const images = materials.flatMap(material=>material.blocks).filter(block=>block.type==='Imagem');
        for (const [index, image] of images.entries()) {
          if (!imagePaths.has(image.body)) {
            status.textContent = 'Enviando imagem ' + (index+1) + ' de ' + images.length + '…';
            const response = await fetch('/api/word-image',{
              method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source:image.body})
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Não foi possível enviar uma imagem.');
            imagePaths.set(image.body,data.path);
          }
          image.body = imagePaths.get(image.body);
        }
        batches = planning(materials).map(items=>({id:crypto.randomUUID(),materials:items}));
      }
    } catch(error) {
      importing = false;
      close.disabled = fileInput.disabled = submit.disabled = outline.inert = false;
      status.textContent = error.message;
      return;
    }
    for (; finished < batches.length; finished++) {
      const batch = batches[finished];
      status.textContent = 'Importando parte ' + (finished + 1) + ' de ' + batches.length + '…';
      if (!await commit({kind:'import-word',lessonId:lesson.id,batchId:batch.id,materials:batch.materials},
          'Parte ' + (finished + 1) + ' de ' + batches.length + ' importada.')) {
        if (dialog.open) {
          status.textContent += ' Partes concluídas: ' + finished + '. Tente novamente para retomar.';
          submit.textContent = 'Retomar importação';
          submit.disabled = false;
          close.disabled = false;
        }
        importing = false;
        render();
        return;
      }
    }
    importing = false;
    dialog.close();
    render();
    announce('Materiais do Word criados como rascunho.');
  }
  dialog.addEventListener('cancel',event => { if (importing) event.preventDefault(); });
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  showDismissibleDialog(dialog);
}

function newMaterial(lesson) {
  const dialog = el('dialog', document.body, null, 'editor-dialog');
  dialog.setAttribute('aria-label', 'Adicionar material');
  const form = el('form', dialog);
  el('h2', form, 'Adicionar material');
  const input = field(form, 'Título do material', '', () => {});
  input.required = true;
  input.maxLength = 250;
  const feedback = el('p', form, null, 'dialog-status');
  feedback.setAttribute('role', 'status');
  const actions = el('div', form, null, 'actions');
  const cancel = button(actions, 'Cancelar', () => dialog.close());
  const submit = el('button', actions, 'Criar material', 'primary');
  submit.type = 'submit';
  const id = globalThis.crypto?.randomUUID?.() ?? 'material-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  dialog.addEventListener('cancel', event => {
    if (submit.disabled) event.preventDefault();
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const title = input.value.trim();
    if (!title) {
      feedback.textContent = 'Informe o título do material.';
      input.focus();
      return;
    }
    submit.disabled = cancel.disabled = input.disabled = true;
    if (await commit({kind:'material',lessonId:lesson.id,id,title}, 'Material criado.')) {
      dialog.close();
      if (editing && editorLessonId === lesson.id) navigate(id);
    } else {
      submit.disabled = cancel.disabled = input.disabled = false;
      if (!feedback.textContent) feedback.textContent = 'Há uma alteração em andamento. Tente novamente.';
    }
  };
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  showDismissibleDialog(dialog);
  input.focus();
}

function showVersion(entry, restore, conflict = false) {
  const dialog = el('dialog', document.body);
  dialog.className = 'material-preview';
  dialog.setAttribute('aria-label', conflict ? 'Conflito de edição' : 'Versão do material');
  setTitleIcon(el('h2', dialog, 'Versão ' + entry.number + ' · ' + entry.content.title), entry.content.icon);
  el('p', dialog, entry.author + ' · ' + new Date(entry.date).toLocaleString('pt-BR'));
  el('p', dialog, entry.description);
  if (conflict) el('p', dialog, 'Seu texto continua no editor. Confira abaixo o que foi salvo antes de decidir como seguir.');
  entry.content.blocks.forEach(block => renderBlock(dialog, block));
  if (restore) button(dialog, conflict ? 'Manter minhas edições para mesclar' : 'Usar como novo rascunho', () => {
    dialog.close();
    restore();
  }, 'primary');
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  showDismissibleDialog(dialog);
}

function showConflict(entry) {
  showVersion(entry, async () => {
    try {
      await requestCourse();
      draftBase = entry.number;
      draftCursor = editorCourse.flatMap(lesson => lesson.materials).find(item => item.id === selected)?.versionCursor ?? draftBase;
      render();
      announce('Revise suas edições antes de salvar uma nova versão.');
    } catch (error) { announce(error.message); }
  }, true);
}

function move(items, index, delta) {
  const target = index + delta;
  if (target >= 0 && target < items.length) [items[index],items[target]] = [items[target],items[index]];
}

function renderEditor(lesson, material) {
  if (!draft) {
    draft = structuredClone(material);
    draftBase = material.versions.at(-1)?.number ?? 0;
    draftCursor = material.versionCursor ?? draftBase;
    draftBaseline = draftFingerprint();
    changeNote = '';
  }
  renderMaterialTitle();
  button(main, 'Excluir material', () => confirmDeletion(lesson, material));
  showReadingEstimate(main, draft);
  const blockToolbar = el('div', main, null, 'actions block-toolbar');
  const order = button(blockToolbar, 'Sumário de blocos', openBlockOrder);
  order.setAttribute('aria-haspopup', 'dialog');
  button(blockToolbar, 'Adicionar bloco', () => chooseBlockType(0), 'primary');
  addBlockSlot(main, 0);
  draft.blocks.forEach((block, index) => {
    const card = el('section', main, null, 'card editor-block');
    card.dataset.blockIndex = String(index);
    addBlockReorder(card, block, index);
    const label = el('label', card, 'Tipo de bloco');
    const select = el('select', label);
    [...new Set([...types, block.type])].forEach(type => { el('option',select,type===bankBlockType?'Atividade':type=== 'Atividade'?'Atividade existente':type).value=type; });
    select.value = block.type;
    select.onchange = async () => {
      if (select.value===bankBlockType) {
        select.value=block.type;
        chooseBankActivity(reference=>{draft.blocks[index]=reference;render();focusBlock(index);});
        return;
      }
      if ([block.type, select.value].some(type => type === bankBlockType || type === 'Áudio' || isMusicType(type))) {
        const next = await newLessonBlock(select.value);
        const position = draft?.blocks.indexOf(block) ?? -1;
        if (!next || position < 0) { select.value = block.type; return; }
        draft.blocks[position] = next;
      } else block.type = select.value;
      render();
    };
    if (block.type===bankBlockType) {
      el('strong',card,block.activityTitle);
      el('p',card,'Versão '+block.activityVersion,'muted');
      const entry=activities.find(item=>item.id===block.body);
      const actions=el('div',card,null,'actions');
      button(actions,'Prévia',()=>previewActivity(block.activityTitle,block.activityBlock));
      button(actions,'Trocar atividade',()=>chooseBankActivity(reference=>{draft.blocks[index]=reference;render();focusBlock(index);}));
      if (entry && entry.number>block.activityVersion) {
        button(actions,'Atualizar nesta aula para v'+entry.number,()=>{draft.blocks[index]=bankReference(entry);render();focusBlock(index);},'primary');
      }
    } else if (isMusicType(block.type)) {
      mountMusic(el('div', card), block, true);
    } else if (block.type === 'Ferramenta da biblioteca') {
      const label = el('label',card,'Ferramenta');
      const select = el('select',label);
      el('option',select,'Selecione uma ferramenta').value = '';
      for (const item of libraryTools) el('option',select,item.draft?.name ?? item.published.name).value = item.id;
      if (block.body && !libraryTools.some(item => item.id === block.body)) {
        el('option',select,'Ferramenta indisponível').value = block.body;
      }
      select.value = block.body;
      select.onchange = () => { block.body = select.value; };
      if (!libraryTools.length) el('p',card,'Cadastre um recurso em Ferramentas → Nova ferramenta.','muted');
    } else if (block.type === 'Divisor') {
      el('hr', card, null, 'content-divider');
    } else if (block.type === 'Áudio') {
      audioEditor(card, block);
    } else if (block.type === 'Texto') {
      richTextEditor(card, block);
    } else if (block.type === 'Imagem') {
      const preview = el('div', card);
      const refresh = () => { preview.replaceChildren(); renderBlock(preview, block); };
      const link = field(card, 'Link da imagem (HTTPS)', safeUrl(block.body) ? block.body : '', value => {
        block.body = value;
        refresh();
      });
      const upload = filePicker(card, {
        action:'Escolher imagem', hint:'ou arraste o arquivo até aqui · até 1 MB', accept:'image/png,image/jpeg,image/webp,image/gif'
      });
      upload.onchange = async () => {
        const file = upload.files[0];
        if (!file) return;
        if (!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type) || file.size > 1000000) {
          announce('Escolha PNG, JPEG, WebP ou GIF de até 1 MB.');
          upload.value = '';
          return;
        }
        const indicator = operationProgress('Carregando imagem…');
        upload.disabled = true;
        try {
          const source = await new Promise((resolve,reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
          await new Promise((resolve,reject) => {
            const img = new Image();
            img.onload = resolve;
            img.onerror = reject;
            img.src = source;
          });
          block.body = await storeImage(source);
          link.value = '';
          refresh();
        } catch { announce('Não foi possível ler a imagem.'); }
        finally { indicator.remove(); upload.disabled = false; upload.value = ''; }
      };
      imageDescriptionFields(card, block, refresh);
      field(card, 'Legenda (opcional)', block.caption ?? '', value => { block.caption = value; });
      refresh();
    } else {
    const input = field(card, block.type === 'Embed' ? 'HTML, código iframe ou link HTTPS'
      : block.type === 'Vídeo' ? 'Endereço HTTPS' : 'Conteúdo',
      block.body, value => { block.body = value; }, ['Texto','Embed'].includes(block.type));
    if (['Vídeo','Embed'].includes(block.type)) {
      const label = el('label', card, 'Tamanho na página');
      const size = el('select', label);
      for (const [value, name] of mediaSizes) el('option', size, name).value = value;
      size.value = mediaSizes.some(([value]) => value === block.mediaSize) ? block.mediaSize : 'full';
      size.onchange = () => { block.mediaSize = size.value; };
    }
    if (block.type === 'Embed') {
      const toolLabel = el('label', card, 'Disponibilizar em Ferramentas ');
      const enabled = el('input', toolLabel);
      enabled.type = 'checkbox';
      enabled.checked = block.toolEnabled === true;
      enabled.onchange = () => { block.toolEnabled = enabled.checked; render(); };
      if (block.toolEnabled) {
        renderToolIdentityPicker(card, block);
        field(card, 'Nome da ferramenta', block.toolName ?? '', value => { block.toolName = value; });
        const scopeLabel = el('label', card, 'Destacar em');
        const scope = el('select', scopeLabel);
        for (const [value, label] of [['module','Este módulo'],['lesson','Esta aula'],['course','Toda a trilha']]) {
          const option = el('option', scope, label);
          option.value = value;
        }
        scope.value = block.toolScope ?? 'module';
        scope.onchange = () => { block.toolScope = scope.value; };
        const onlyLabel = el('label', card, 'Exibir somente no painel de ferramentas ');
        const only = el('input', onlyLabel);
        only.type = 'checkbox';
        only.checked = block.toolOnly === true;
        only.onchange = () => { block.toolOnly = only.checked; };
      }
      input.placeholder = 'Cole o código HTML ou o link de incorporação';
      const upload = filePicker(card, {action:'Escolher arquivo HTML', hint:'ou arraste o arquivo até aqui', accept:'.html,.htm,text/html'});
      upload.onchange = async () => {
        const file = upload.files[0];
        if (!file) return;
        const indicator = operationProgress('Lendo arquivo HTML…');
        upload.disabled = true;
        try {
          const html = await file.text();
          block.body = html;
          input.value = html;
        } catch {
          announce('Não foi possível ler o arquivo HTML.');
        } finally {
          indicator.remove();
          upload.disabled = false;
          upload.value = '';
        }
      };
      el('small', card, 'Para recursos interativos, prefira um HTML com CSS e JavaScript no próprio arquivo.');
    }
    }
    if (block.type === 'Atividade') {
      field(card, 'Opções (uma por linha, deixe vazio para exercício aberto)', block.options?.join('\n'), value => { block.options = value.split('\n').filter(line => line.trim()); }, true);
      const correct = field(card, 'Número da opção correta', (block.correct ?? 0) + 1, value => { block.correct = Number(value) - 1; });
      correct.type = 'number';
      correct.min = 1;
      field(card, 'Feedback', block.feedback, value => { block.feedback = value; });
    }
    const actions = el('div', card, null, 'actions');
    if (Object.hasOwn(activityLabels,block.type)) button(actions,'Salvar no banco',()=>copyActivityToBank(block));
    button(actions, 'Remover bloco', () => { draft.blocks.splice(index, 1); render(); });
    addBlockSlot(main, index + 1);
  });
  const versionPanel = el('section', main, null, 'card');
  el('h2', versionPanel, 'Versões do material');
  const feedback = el('p', versionPanel, null, 'publication-feedback');
  feedback.setAttribute('role', 'alert');
  const latest = material.versions.at(-1);
  const publishedVersion = material.publishedVersion;
  el('p', versionPanel, publishedVersion ? 'Publicada: v' + publishedVersion +
    (material.publishedBy ? ' por ' + material.publishedBy + ' em ' + new Date(material.publishedAt).toLocaleString('pt-BR') : '')
    : 'Aguardando publicação.', 'muted');
  const description = field(versionPanel, 'O que mudou nesta versão?', changeNote, value => { changeNote = value; }, true);
  description.maxLength = 500;
  const versionActions = el('div', versionPanel, null, 'actions');
  const target = {lessonId:lesson.id,id:material.id};
  el('p', versionPanel, 'Salve o rascunho para registrar uma versão. Publique a versão salva para disponibilizá-la aos alunos.', 'muted');
  button(versionActions, 'Salvar rascunho', async () => {
    const pendingTitle = main.querySelector('.material-title-input');
    if (pendingTitle) { pendingTitle.focus(); return announce('Confirme ou cancele a edição do título antes de salvar.'); }
    if (draft.blocks.some(block => audioUploads.has(block))) return announce('Aguarde o envio do áudio terminar para salvar.');
    if (!changeNote.trim()) { description.focus(); return announce('Descreva o que mudou.'); }
    const blocks = draft.blocks.map(block => block.type === 'Embed'
      ? {...block,body:embedUrl(block.body)?.href ?? block.body} : block);
    const content = {title:draft.title,icon:draft.icon ?? '',blocks};
    if (await commit({...target,kind:'save',base:draftBase,cursor:draftCursor,content,description:changeNote}, 'Rascunho salvo. Publique a versão quando estiver pronta.')) {
      draft = null;
      render();
    }
  }, 'primary');
  if (latest && publishedVersion !== latest.number) {
    button(versionActions, 'Publicar v' + latest.number + ' para alunos', async () => {
      const missing = latest.content.blocks.findIndex(needsImageDescription);
      if (missing >= 0) {
        const message = 'A imagem do bloco ' + (missing + 1) + ' precisa de texto alternativo ou da marcação de decorativa. Salve a correção antes de publicar.';
        feedback.textContent = message;
        if (draftFingerprint() !== draftBaseline) return;
        const alt = main.querySelector('[data-block-index="' + missing + '"] .image-alt-input');
        if (alt) alt.focus();
        return;
      }
      if (await commit({...target,kind:'publish',base:latest.number,cursor:material.versionCursor ?? latest.number}, 'Versão publicada.')) render();
    });
  }
  for (const entry of [...material.versions].reverse()) {
    const row = el('div', versionPanel, null, 'version-row');
    const header = el('div', row, null, 'version-row-header');
    const info = el('div', header, null, 'version-info');
    el('p', info, 'v' + entry.number + (entry.number === publishedVersion ? ' · Publicada' : '') + ' · ' + entry.description);
    el('small', info, entry.author + ' · ' + new Date(entry.date).toLocaleString('pt-BR'));
    renderVersionMenu(header, lesson, material, entry);
    button(row, 'Ver v' + entry.number, () => showVersion(entry, () => {
      draft.title = entry.content.title;
      draft.icon = entry.content.icon ?? '';
      draft.blocks = structuredClone(entry.content.blocks);
      changeNote = 'Restauração da versão ' + entry.number + '.';
      render();
    }));
  }

}

async function reorderMaterial(lesson, id, targetId, after) {
  if (!await commit({kind:'move',lessonId:lesson.id,id,targetId,after}, 'Ordem atualizada.')) return false;
  render();
  return true;
}

function chooseMaterialPosition(lesson, item) {
  const dialog = el('dialog', document.body, null, 'material-preview');
  dialog.setAttribute('aria-label', 'Reordenar material');
  el('h2', dialog, 'Reordenar material');
  const label = el('label', dialog, 'Posição de ' + item.title);
  const select = el('select', label);
  const current = lesson.materials.indexOf(item);
  lesson.materials.forEach((material, index) => {
    const option = el('option', select, (index + 1) + ' · ' + material.title);
    option.value = String(index);
  });
  select.value = String(current);
  const feedback = el('p', dialog, null, 'dialog-status');
  feedback.setAttribute('role', 'status');
  const actions = el('div', dialog, null, 'actions');
  button(actions, 'Cancelar', () => dialog.close());
  button(actions, 'Salvar ordem', async () => {
    const index = Number(select.value);
    if (index === current || await reorderMaterial(lesson, item.id, lesson.materials[index].id, index > current)) dialog.close();
  }, 'primary');
  dialog.addEventListener('close', () => {
    dialog.remove();
    document.getElementById('reorder-' + item.id)?.focus();
  }, {once:true});
  showDismissibleDialog(dialog);
  select.focus();
}

function addMaterialDrag(row, lesson, item) {
  const handle = button(row, '⠿', () => chooseMaterialPosition(lesson, item), 'reorder-handle');
  handle.id = 'reorder-' + item.id;
  handle.title = 'Arraste ou escolha uma posição';
  handle.setAttribute('aria-label', 'Reordenar ' + item.title);
  handle.draggable = true;
  handle.ondragstart = event => {
    event.dataTransfer.setData('application/x-course-material', item.id);
    event.dataTransfer.effectAllowed = 'move';
  };
  const isMaterial = event => event.dataTransfer.types.includes('application/x-course-material');
  const after = event => {
    const bounds = row.getBoundingClientRect();
    return event.clientY > bounds.top + bounds.height / 2;
  };
  row.ondragover = event => {
    if (!isMaterial(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    row.dataset.drop = after(event) ? 'after' : 'before';
  };
  row.ondragleave = event => {
    if (!row.contains(event.relatedTarget)) delete row.dataset.drop;
  };
  row.ondrop = event => {
    delete row.dataset.drop;
    if (!isMaterial(event)) return;
    event.preventDefault();
    const id = event.dataTransfer.getData('application/x-course-material');
    if (id !== item.id && lesson.materials.some(material => material.id === id)) {
      void reorderMaterial(lesson, id, item.id, after(event));
    }
  };
}

function showOverview() {
  if (location.hash) history.pushState(null, '', location.pathname + location.search);
  inLesson = false;
  studentLessonId = null;
  render();
  window.scrollTo(0, 0);
  main.querySelector('h1')?.focus();
}

function renderOverview(published, count, percentage) {
  const heading = el('h1', main, 'Aulas');
  heading.tabIndex = -1;
  const progress = el('section', main, null, 'course-progress');
  progress.id = 'course-progress';
  progress.tabIndex = -1;
  el('strong', progress, 'Seu progresso · ' + percentage + '%');
  el('p', progress, count + ' de ' + published.length + ' materiais concluídos', 'muted');
  const meter = el('progress', progress);
  meter.max = 100;
  meter.value = percentage;
  meter.setAttribute('aria-label', 'Progresso da trilha');

  const lessons = el('div', main, null, 'lesson-grid');
  const lastByLesson = load(lastMaterialKey, {});
  course.forEach((lesson, index) => {
    const materials = lesson.materials.filter(item => item.published);
    if (!materials.length) return;
    const done = materials.filter(item => completed.includes(item.id)).length;
    const isComplete = done === materials.length;
    const started = done > 0 || Boolean(lastByLesson[lesson.id]);
    const card = el('article', lessons, null, isComplete ? 'lesson-card is-complete' : 'lesson-card');
    const meta = el('div', card, null, 'lesson-meta');
    el('div', meta, 'Aula ' + (index + 1), 'eyebrow');
    const state = el('span', meta, isComplete ? 'Aula concluída' : started ? 'Em andamento' : 'Não iniciada', 'lesson-state');
    if (isComplete) {
      const medal = document.createElement('span');
      medal.className = 'lesson-medal';
      medal.textContent = '★';
      medal.setAttribute('aria-hidden', 'true');
      state.prepend(medal);
    }
    el('h2', card, lesson.title);
    el('p', card, done + ' de ' + materials.length + ' materiais concluídos', 'muted');
    const next = materials.find(item => item.id === lastByLesson[lesson.id] && !completed.includes(item.id))
      ?? materials.find(item => !completed.includes(item.id))
      ?? materials[0];
    const label = isComplete ? 'Revisar aula' : started ? 'Continuar aula' : 'Entrar na aula';
    const entry = button(card, label + ' →', () => openStudentLesson(lesson.id), 'primary');
    entry.setAttribute('aria-label', label + ' — ' + lesson.title);
  });
  fitLessonCardTitles(lessons);
  if (!published.length) el('p', lessons, studentAccount ? 'Nenhuma aula disponível para você no momento.' : 'Nenhuma aula publicada.');
}

function openStudentLesson(id) {
  studentLessonId = id;
  inLesson = true;
  selected = null;
  history.pushState(null, '', '#aula=' + encodeURIComponent(id));
  render();
  window.scrollTo(0, 0);
}

function renderStudentLesson(lesson) {
  el('div', main, 'Aula ' + (course.indexOf(lesson) + 1), 'eyebrow');
  el('h1', main, lesson.title).tabIndex = -1;
  const materials = lesson.materials.filter(item => item.published);
  const done = materials.filter(item => completed.includes(item.id)).length;
  el('p', main, done + ' de ' + materials.length + ' módulos concluídos', 'muted');
  const list = el('ul', main, null, 'lesson-module-list');
  for (const item of materials) {
    const row = el('li', list, null, 'card lesson-module-row');
    const info = el('div', row);
    setTitleIcon(el('strong', info, item.title), item.icon);
    el('div', info, completed.includes(item.id) ? '✓ Concluído' : 'A fazer', 'muted');
    button(row, 'Abrir módulo →', () => navigate(item.id));
  }
}

function render() {
  readingListeners.abort();
  readingListeners = new AbortController();
  nav.replaceChildren();
  main.replaceChildren();
  const published = course.flatMap(lesson => lesson.materials.filter(item => item.published));
  const count = published.filter(item => completed.includes(item.id)).length;
  const percentage = published.length ? Math.round(count * 100 / published.length) : 0;
  bankButton.hidden = !canEdit;
  bankButton.textContent = bankOpen ? 'Aulas' : 'Atividades';
  main.parentElement.classList.toggle('activity-workspace',bankOpen);
  if (bankOpen) {
    nav.hidden=true;
    mode.hidden=createLesson.hidden=true;
    main.parentElement.classList.add('overview');
    if (activityDraft) renderActivityEditor();
    else renderActivityBank();
    return;
  }
  mode.hidden = !canEdit || !editing || !course.some(lesson =>
    lesson.id === editorLessonId && lesson.materials.some(item => item.id === selected));
  createLesson.hidden = !editing;
  const overview = editing ? !editorLessonId : !inLesson;
  nav.hidden = overview;
  main.parentElement.classList.toggle('overview', overview);
  main.classList.toggle('lesson-overview', !overview && (editing ? !selected : Boolean(studentLessonId)));
  if (overview) {
    if (editing) renderEditorOverview();
    else renderOverview(published, count, percentage);
    return;
  }
  const back = el('nav', nav, null, 'sidebar-navigation');
  back.setAttribute('aria-label', 'Voltar na trilha');
  button(back, '← Todas as aulas', () => {
    if (!editing) { showOverview(); return; }
    if (!confirmEditorExit()) return;
    editorLessonId = null;
    draft = null;
    render();
    window.scrollTo(0, 0);
    main.querySelector('h1')?.focus();
  }, 'back sidebar-back');
  if (!editing) {
    const progress = el('section', nav, null, 'progress');
    el('strong', progress, 'Seu progresso · ' + percentage + '%');
    el('div', progress, count + ' de ' + published.length + ' materiais concluídos', 'muted');
    const meter = el('progress', progress);
    meter.max = 100;
    meter.value = percentage;
    meter.setAttribute('aria-label', 'Progresso da trilha');
  }
  if (!editing && !studentLessonId && !published.some(item => item.id === selected)) selected = published[0]?.id;
  let activeLesson;
  let activeMaterial;
  course.forEach((lesson, index) => {
    if (editing && lesson.id !== editorLessonId) return;
    const visible = lesson.materials.filter(item => editing || item.published);
    if (!visible.length && !editing) return;
    const details = el('details', nav);
    const publishedHere = lesson.materials.filter(item => item.published);
    const doneHere = publishedHere.filter(item => completed.includes(item.id)).length;
    details.open = openLessons.has(lesson.id) || visible.some(item => item.id === selected);
    details.ontoggle = () => details.open ? openLessons.add(lesson.id) : openLessons.delete(lesson.id);
    el('summary', details, editing ? lesson.title : 'Aula ' + (index + 1) + ' · ' + lesson.title);
    if (!editing) el('small', details, doneHere + '/' + publishedHere.length + ' concluídos');
    visible.forEach(item => {
      const current = item.id === selected;
      const label = (completed.includes(item.id) ? '✓ ' : '') + item.title + (item.published ? '' : ' (rascunho)');
      const row = editing ? el('div', details, null, 'material-row') : details;
      const entry = button(row, label, () => navigate(item.id), 'entry');
      if (editing && visible.length > 1) addMaterialDrag(row, lesson, item);
      if (current) {
        entry.setAttribute('aria-current', 'true');
        activeLesson = lesson;
        activeMaterial = item;
      }
    });
  });
  if (editing) {
    const lesson = course.find(entry => entry.id === editorLessonId);
    if (activeMaterial) {
      button(back, '← Visão geral da aula', () => openEditorLesson(lesson.id), 'back sidebar-lesson-back');
      el('div', main, lesson.title, 'eyebrow');
      renderEditor(activeLesson, activeMaterial);
      return;
    }
    el('h1', main, lesson.title).tabIndex = -1;
    renderLessonTagBadges(main,lesson);
    const actions = el('div', main, null, 'actions');
    button(actions, 'Adicionar material', () => newMaterial(lesson), 'primary');
    button(actions, 'Importar Word', () => openWordImport(lesson));
    button(actions, 'Renomear aula', () => renameLesson(lesson));
    button(actions, 'Gerenciar tags', () => openLessonTags(lesson));
    button(actions, 'Excluir aula', () => confirmDeletion(lesson));
    el('h2', main, 'Módulos da aula');
    if (!lesson.materials.length) el('p', main, 'Esta aula ainda está sem materiais.', 'muted');
    const list = el('ul', main, null, 'lesson-module-list');
    lesson.materials.forEach(item => {
      const row = el('li', list, null, 'card lesson-module-row');
      const description = el('div', row);
      setTitleIcon(el('strong', description, item.title), item.icon);
      el('div', description, item.published ? 'Publicado' : 'Rascunho', 'muted');
      const open = button(row, 'Editar módulo →', () => navigate(item.id));
      open.setAttribute('aria-label', 'Editar módulo: ' + item.title);
    });
    return;
  }
  if (studentLessonId) {
    const lesson = course.find(item => item.id === studentLessonId);
    if (lesson) { renderStudentLesson(lesson); return; }
  }
  if (!activeMaterial) { el('h1', main, 'Nenhum material publicado'); return; }
  button(back, '← Visão geral da aula', () => openStudentLesson(activeLesson.id), 'back sidebar-lesson-back');
  el('div', main, 'Aula ' + (course.indexOf(activeLesson) + 1) + ' / ' + activeLesson.title, 'eyebrow');
  setTitleIcon(el('h1', main, activeMaterial.title), activeMaterial.icon).tabIndex = -1;
  showReadingEstimate(main, activeMaterial);
  activeMaterial.blocks.forEach(block => renderBlock(main, block));
  if (document.body.dataset.role !== 'dev') {
    const completion = el('div', main, null, 'material-completion');
    const done = completed.includes(selected);
    const completionButton = button(completion, done ? 'Desmarcar conclusão' : 'Marcar material como concluído', async () => {
      const id = selected;
      completionButton.disabled = true;
      try {
        if (studentAccount) {
          const response = await fetch('/api/progress', {
            method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({materialId:id, completed:!done})
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          completed = data.completed;
        } else {
          const next = done ? completed.filter(item => item !== id) : [...completed, id];
          if (!save('music-progress-v1', next)) return;
          completed = next;
        }
      } catch (error) {
        announce(error.message || 'Não foi possível salvar o progresso.', true);
        return;
      } finally {
        completionButton.disabled = false;
      }
      const keepFocus = document.activeElement === completionButton || selected === id;
      render();
      if (keepFocus) main.querySelector('.material-completion button')?.focus();
      const lessonFinished = !done && activeLesson.materials
        .filter(item => item.published)
        .every(item => completed.includes(item.id));
      announce(done ? 'Conclusão desmarcada.' : lessonFinished
        ? 'Aula concluída! Você ganhou uma insígnia na trilha.'
        : 'Material concluído.');
    }, done ? '' : 'primary');
    completionButton.setAttribute('aria-pressed', String(done));
    if (done) el('span', completion, '✓ Material concluído', 'eyebrow');
  }

  const materials = activeLesson.materials.filter(item => item.published);
  const position = materials.indexOf(activeMaterial);
  const previous = materials[position - 1];
  const next = materials[position + 1];
  const footer = el('footer', main, null, 'actions material-navigation');
  footer.setAttribute('aria-label', 'Navegação entre materiais');
  if (previous) button(footer, '← Material anterior', () => navigate(previous.id));
  el('span', footer, (position + 1) + ' de ' + materials.length, 'material-position');
  if (next) button(footer, 'Próximo material →', () => navigate(next.id), 'advance primary');
  else button(footer, 'Voltar à trilha →', showOverview, 'advance primary');
}

const lessonDialog = document.querySelector('#lesson-dialog');
const lessonForm = document.querySelector('#lesson-form');
const lessonTitle = document.querySelector('#lesson-title');
createLesson.onclick = () => {
  lessonForm.reset();
  showDismissibleDialog(lessonDialog);
  lessonTitle.focus();
};
document.querySelector('#cancel-lesson').onclick = () => lessonDialog.close();
lessonTitle.oninput = () => lessonTitle.setCustomValidity('');
lessonForm.onsubmit = async event => {
  event.preventDefault();
  if (!lessonTitle.value.trim()) {
    lessonTitle.setCustomValidity('Digite o título da aula.');
    lessonTitle.reportValidity();
    return;
  }
  if (await newLesson(lessonTitle.value)) {
    lessonDialog.close();
    main.querySelector('h1')?.focus();
  }
};
mode.onclick = () => {
  if (canEdit && editing && !writing) openPagePreview();
};
document.querySelector('.brand').addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (!confirmEditorExit()) return;
  bankOpen = false;
  activityDraft = null;
  editing = canEdit;
  course = editing ? editorCourse : liveCourse;
  editorLessonId = null;
  draft = null;
  showOverview();
});
window.addEventListener('popstate', () => {
  if (editing) return;
  readRoute();
  render();
});
document.querySelector('#tools').onclick = openTools;
el('p', main, 'Carregando aulas…');
const loadProgress = studentAccount ? fetch('/api/progress').then(async response => {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  completed = data.completed;
}) : Promise.resolve();
Promise.all([requestCourse(), loadProgress, requestToolLibrary().catch(() => {})]).then(() => {
  editing = canEdit;
  course = editing ? editorCourse : liveCourse;
  if (!editing) readRoute();
  render();
  // Com a primeira tela pronta, adianta o módulo musical para as próximas.
  (window.requestIdleCallback ?? (run => setTimeout(run, 1500)))(() => loadMusic().catch(() => {}));
  if (studentAccount) {
    const progressButton = document.querySelector('#my-progress');
    progressButton.hidden = false;
    progressButton.onclick = () => {
      showOverview();
      document.querySelector('#course-progress')?.focus();
    };
  }
}).catch(error => {
  main.replaceChildren();
  el('h1', main, 'Trilha indisponível');
  el('p', main, error.message);
  button(main, 'Tentar novamente', () => location.reload());
});

function imageSource(value) {
  if (typeof value !== 'string') return null;
  const source = value.trim();
  if (/^\/api\/word-image\?id=[a-f0-9]{64}$/.test(source)) return source;
  if (/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/.test(source)) return source.length <= 1400000 ? source : null;
  try { const url = new URL(source); return url.protocol === 'https:' ? url.href : null; } catch { return null; }
}


function cleanRichText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const allowed = new Set(['P','DIV','BR','H1','H2','H3','STRONG','B','EM','I','U','SUB','SUP','A','UL','OL','LI','SPAN','TABLE','THEAD','TBODY','TFOOT','TR','TH','TD','CAPTION']);
  function clean(node) {
    if (node.nodeType === 3) return document.createTextNode(node.textContent);
    const fragment = document.createDocumentFragment();
    if (node.nodeType !== 1 || ['SCRIPT','STYLE','IFRAME','OBJECT','SVG'].includes(node.tagName)) return fragment;
    let output = allowed.has(node.tagName) ? document.createElement(node.tagName.toLowerCase()) : fragment;
    if (node.tagName === 'SPAN' && node.hasAttribute('data-glossary')) {
      output.className = 'glossary-term';
      output.setAttribute('data-glossary', node.getAttribute('data-glossary').slice(0, 4000));
      output.tabIndex = 0;
      output.setAttribute('role', 'button');
      output.setAttribute('aria-label', node.textContent + ' — ver definição');
    }
    if (['H1','H2','H3'].includes(node.tagName) && node.hasAttribute('data-icon')) setTitleIcon(output, node.getAttribute('data-icon'));
    if (node.tagName === 'A') {
      try {
        const url = new URL(node.getAttribute('href'));
        if (['https:','http:','mailto:'].includes(url.protocol)) {
          output.href = url.href;
          output.target = '_blank';
          output.rel = 'noopener noreferrer';
        }
      } catch {}
    }
    for (const child of node.childNodes) output.append(clean(child));
    return output;
  }
  const result = document.createDocumentFragment();
  for (const child of doc.body.childNodes) result.append(clean(child));
  return result;
}

function richTextEditor(parent, block) {
  const toolbar = el('div', parent, null, 'rich-toolbar');
  toolbar.setAttribute('aria-label', 'Formatação do texto');
  const editor = el('div', parent, null, 'rich-editor');
  editor.contentEditable = 'true';
  editor.setAttribute('role', 'textbox');
  editor.setAttribute('aria-label', 'Conteúdo do texto');
  editor.setAttribute('aria-multiline', 'true');
  if (block.bodyFormat === 'html') editor.append(cleanRichText(block.body));
  else {
    for (const line of block.body.split('\n')) el('p', editor, line || '​');
  }
  const sync = () => {
    block.body = editor.innerHTML;
    block.bodyFormat = 'html';
  };
  editor.oninput = sync;
  const currentHeading = () => {
    const node = window.getSelection()?.anchorNode;
    if (!node || !editor.contains(node)) return null;
    return (node.nodeType === 1 ? node : node.parentElement).closest('h1,h2,h3');
  };
  for (const [label,command,value] of [
    ['Texto','formatBlock','p'],['H1','formatBlock','h1'],['H2','formatBlock','h2'],
    ['H3','formatBlock','h3'],['Negrito','bold'],['Itálico','italic'],
    ['Sublinhado','underline'],['Subscrito','subscript'],['Sobrescrito','superscript'],
    ['Lista','insertUnorderedList'],['Lista numerada','insertOrderedList'],
    ['Remover link','unlink']
  ]) {
    const control = button(toolbar,label,()=>{
      editor.focus();
      // Trocar H2 por H3 recria o elemento. O ícone acompanha o título.
      const icon = command === 'formatBlock' ? currentHeading()?.getAttribute('data-icon') : null;
      document.execCommand(command,false,value);
      const heading = icon && currentHeading();
      if (heading) setTitleIcon(heading, icon);
      sync();
    });
    control.dataset.command = command;
    if (value) control.dataset.value = value;
    control.onmousedown = event => event.preventDefault();
  }
  const icon = button(toolbar,'Ícone do título',()=>{
    const heading = currentHeading();
    if (!heading || !editor.contains(heading)) {
      editor.focus();
      announce('Clique em um título (H1, H2 ou H3) para colocar o ícone.');
      return;
    }
    pickTitleIcon(heading.getAttribute('data-icon'), value => { setTitleIcon(heading, value); sync(); }, () => {
      editor.focus();
      window.getSelection().selectAllChildren(heading);
      window.getSelection().collapseToEnd();
    });
  });
  icon.onmousedown = event => event.preventDefault();
  toolbar.insertBefore(icon, toolbar.children[4]);
  const link = button(toolbar,'Adicionar link',()=>{
    const selection = window.getSelection();
    if (!selection.rangeCount || !editor.contains(selection.anchorNode)) {
      editor.focus();
      announce('Selecione o trecho de texto que receberá o link.');
      return;
    }
    const range = selection.getRangeAt(0).cloneRange();
    const dialog = el('dialog',document.body,null,'material-preview');
    const form = el('form',dialog);
    el('h2',form,'Adicionar link');
    const input = field(form,'Endereço do link','',()=>{});
    input.required = true;
    input.type = 'url';
    const actions = el('div',form,null,'actions');
    button(actions,'Cancelar',()=>dialog.close());
    const submit = el('button',actions,'Inserir link','primary');
    submit.type = 'submit';
    form.onsubmit = event => {
      event.preventDefault();
      const url = safeUrl(input.value);
      if (!url) { input.setCustomValidity('Informe um endereço HTTPS válido.'); input.reportValidity(); return; }
      dialog.close();
      editor.focus();
      selection.removeAllRanges();
      selection.addRange(range);
      document.execCommand('createLink',false,url.href);
      sync();
    };
    input.oninput = ()=>input.setCustomValidity('');
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    showDismissibleDialog(dialog);
    input.focus();
  });
  link.onmousedown = event => event.preventDefault();
  const glossary = button(toolbar, 'Glossário', () => {
    const selection = window.getSelection();
    if (!selection.rangeCount || !editor.contains(selection.anchorNode)) return;
    const range = selection.getRangeAt(0).cloneRange();
    const container = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
    const existing = container.closest('[data-glossary]');
    if (range.collapsed && !existing) {
      announce('Selecione a palavra ou expressão para definir.');
      return;
    }
    const dialog = el('dialog', document.body, null, 'material-preview');
    dialog.setAttribute('aria-label', 'Definição do glossário');
    const form = el('form', dialog);
    el('h2', form, 'Glossário');
    el('p', form, existing?.textContent ?? range.toString());
    const definition = field(form, 'Definição', existing?.getAttribute('data-glossary') ?? '', () => {}, true);
    definition.required = true;
    definition.maxLength = 4000;
    const actions = el('div', form, null, 'actions');
    button(actions, 'Cancelar', () => dialog.close());
    if (existing) button(actions, 'Remover definição', () => {
      existing.replaceWith(...existing.childNodes);
      sync();
      dialog.close();
    });
    const submit = el('button', actions, 'Salvar definição', 'primary');
    submit.type = 'submit';
    form.onsubmit = event => {
      event.preventDefault();
      if (!definition.value.trim()) return;
      if (existing) existing.setAttribute('data-glossary', definition.value.trim());
      else {
        const term = document.createElement('span');
        term.className = 'glossary-term';
        term.setAttribute('data-glossary', definition.value.trim());
        term.append(range.extractContents());
        range.insertNode(term);
      }
      sync();
      dialog.close();
    };
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    showDismissibleDialog(dialog);
    definition.focus();
  });
  glossary.onmousedown = event => event.preventDefault();
  decorateTextToolbar(toolbar, editor);
  editor.onpaste = event => {
    event.preventDefault();
    const fragment = event.clipboardData.getData('text/html');
    editor.focus();
    if (fragment) {
      const box = document.createElement('div');
      box.append(cleanRichText(fragment));
      document.execCommand('insertHTML',false,box.innerHTML);
    } else document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));
    sync();
  };
}


function bindGlossary(container) {
  container.querySelectorAll('[data-glossary]').forEach(term => {
    let popup;
    let pinned = false;
    const close = () => {
      popup?.remove();
      popup = null;
      term.removeAttribute('aria-describedby');
      pinned = false;
    };
    const show = () => {
      if (popup) return;
      popup = document.createElement('div');
      popup.className = 'glossary-popup';
      popup.id = 'definition-' + crypto.randomUUID();
      popup.setAttribute('role', 'tooltip');
      popup.onmouseleave = () => { if (!pinned) close(); };
      popup.onkeydown = event => { if (event.key === 'Escape') { close(); term.focus(); } };
      el('strong', popup, term.textContent);
      el('p', popup, term.getAttribute('data-glossary'));
      button(popup, 'Fechar', () => { close(); });
      const root = term.closest('dialog') ?? document.body;
      root.append(popup);
      term.setAttribute('aria-describedby', popup.id);
      const bounds = term.getBoundingClientRect();
      popup.style.left = Math.max(12, Math.min(bounds.left, innerWidth - popup.offsetWidth - 12)) + 'px';
      popup.style.top = Math.max(12, Math.min(bounds.bottom + 8, innerHeight - popup.offsetHeight - 12)) + 'px';
    };
    term.onmouseenter = show;
    term.onmouseleave = () => { setTimeout(() => { if (!pinned && popup && !popup.matches(':hover')) close(); }, 180); };
    term.onfocus = show;
    term.onblur = () => { if (!pinned) close(); };
    term.onclick = () => { show(); pinned = true; };
    term.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); show(); pinned = true; }
      if (event.key === 'Escape') close();
    };
  });
}

const toolIcons = {
  puzzle:['🧩','Conceitos'],palette:['🎨','Cores'],type:['🔤','Tipografia'],ruler:['📐','Composição'],
  eye:['👁️','Percepção'],light:['💡','Ideias'],book:['📖','Revisão'],target:['🎯','Prática'],
  pen:['✏️','Criação'],layers:['🗂️','Organização'],music:['🎵','Áudio'],gear:['⚙️','Utilitário']
};
const toolColors = {purple:'#ede3fb',blue:'#e1edff',green:'#e1f2e9',yellow:'#fff1cb',pink:'#fce4ee'};
const toolColorLabels = {purple:'Roxo',blue:'Azul',green:'Verde',yellow:'Amarelo',pink:'Rosa'};
function toolBadge(parent,block) {
  const badge = el('span',parent,toolIcons[block.toolIcon]?.[0] || '🧩','tool-badge');
  badge.style.background = toolColors[block.toolColor] || toolColors.green;
  badge.setAttribute('aria-hidden','true');
  return badge;
}
// Seletor de ícone e cor usado pelas ferramentas e pelos títulos.
function openIconPicker({title, icons, icon, color, allowNone = false, onApply, onClose}) {
  const dialog = el('dialog',document.body,null,'material-preview tool-icon-picker');
  dialog.setAttribute('aria-label',title);
  el('h2',dialog,title);
  const group = crypto.randomUUID();
  const iconSet = el('fieldset',dialog,null,'tool-icon-options');
  el('legend',iconSet,'Escolha um ícone');
  const addIcon = (key,symbol,label) => {
    const choice = el('label',iconSet,null,'tool-icon-choice');
    const radio = el('input',choice);
    radio.type = 'radio'; radio.name = group; radio.value = key; radio.checked = key === icon;
    radio.setAttribute('aria-label',label);
    choice.title = label;
    el('span',choice,symbol).setAttribute('aria-hidden','true');
    radio.onchange = () => { icon = key; colorSet.hidden = !icon; };
    return choice;
  };
  if (allowNone) addIcon('','Só texto','Só texto').classList.add('tool-icon-none');
  for (const [key,[symbol,label]] of Object.entries(icons)) addIcon(key,symbol,label);
  const colorSet = el('fieldset',dialog,null,'tool-color-options');
  el('legend',colorSet,'Cor do fundo');
  colorSet.hidden = !icon;
  for (const [key,value] of Object.entries(toolColors)) {
    const choice = el('label',colorSet,null,'tool-color-choice');
    const radio = el('input',choice);
    radio.type = 'radio'; radio.name = group + '-color'; radio.checked = key === color;
    radio.setAttribute('aria-label',toolColorLabels[key]);
    const swatch = el('span',choice);
    swatch.style.background = value;
    swatch.setAttribute('aria-hidden','true');
    radio.onchange = () => { color = key; };
  }
  const actions = el('div',dialog,null,'actions');
  button(actions,'Cancelar',()=>dialog.close());
  button(actions,'Aplicar ícone',()=>{ onApply(icon,color); dialog.close(); },'primary');
  dialog.addEventListener('close',()=>{ dialog.remove(); onClose?.(); },{once:true});
  showDismissibleDialog(dialog);
}

function renderToolIdentityPicker(parent,block) {
  const row = el('div',parent,null,'tool-identity-picker');
  const trigger = button(row,'',()=>openIconPicker({
    title:'Ícone da ferramenta', icons:toolIcons,
    icon:block.toolIcon || 'puzzle', color:block.toolColor || 'green',
    onApply:(icon,color)=>{
      block.toolIcon=icon;block.toolColor=color;
      trigger.replaceChildren();toolBadge(trigger,block);
    },
    onClose:()=>trigger.focus()
  }),'tool-icon-trigger');
  trigger.setAttribute('aria-label','Personalizar ícone da ferramenta');
  trigger.title='Personalizar ícone da ferramenta';
  toolBadge(trigger,block);
  el('span',row,'Ícone da ferramenta · clique para personalizar','muted');
}

// O símbolo é desenhado pelo CSS (::before). Assim ele não entra no texto do título.
function setTitleIcon(node, value) {
  const choice = readTitleIcon(value);
  node.toggleAttribute('data-icon', Boolean(choice));
  for (const name of ['data-symbol','data-icon-color']) node.removeAttribute(name);
  if (!choice) return node;
  node.setAttribute('data-icon', value);
  node.setAttribute('data-symbol', titleIcons[choice.icon][0]);
  node.setAttribute('data-icon-color', choice.color);
  return node;
}

let lastTitleColor = 'green';
function pickTitleIcon(value, onApply, onClose) {
  const current = readTitleIcon(value);
  openIconPicker({
    title:'Ícone do título', icons:titleIcons, allowNone:true,
    icon:current?.icon ?? '', color:current?.color ?? lastTitleColor,
    onApply:(icon,color)=>{
      if (icon) lastTitleColor = color;
      onApply(icon ? icon + ':' + color : '');
    },
    onClose
  });
}

const toolSessions = new Map();

async function requestToolLibrary(action) {
  const response = await fetch('/api/tools', action && {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(action)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Não foi possível acessar a biblioteca de ferramentas.');
  libraryTools = data.tools;
  libraryLessons = data.lessons ?? [];
}

const toolHtmlPattern = /^\s*(?:<!doctype\s+html\b|<!--|<[a-z][\w:-]*(?=[\s/>]))/i;
const toolHtmlLimit = 5_000_000;

async function readLibraryResource(id, draftVersion) {
  const response = await fetch('/api/tools?resource=' + encodeURIComponent(id) + (draftVersion ? '&version=draft' : ''));
  if (!response.ok) throw new Error('Não foi possível carregar a ferramenta. Reabra a biblioteca e tente novamente.');
  return response.text();
}

async function openLibraryResource(entry,resource,draftVersion) {
  const key = 'library:' + entry.id;
  const identity = [resource.asset ?? resource.body ?? entry.revision ?? null, resource.name, draftVersion].join(':');
  const cached = toolSessions.get(key);
  if (cached?.identity === identity && (resource.asset || !resource.html)) {
    if (!cached.dialog.open) showDismissibleDialog(cached.dialog);
    return;
  }
  try {
    const body = resource.html ? await readLibraryResource(entry.id,draftVersion) : resource.body;
    openToolResource(key,resource.name,{...resource,body,type:'Embed'});
    toolSessions.get(key).identity = identity;
  } catch(error) { announce(error.message,true); }
}

function openLibraryToolEditor(entry) {
  const initial = entry?.draft ?? {name:'',description:'',body:'',scope:'private',lessonIds:[],materialIds:[]};
  const draftTool = {...structuredClone(initial),body:initial.body ?? ''};
  const dialog = el('dialog',document.body,null,'material-preview tool-editor');
  dialog.setAttribute('aria-label',entry ? 'Editar ferramenta' : 'Nova ferramenta');
  el('h2',dialog,entry ? 'Editar ferramenta' : 'Nova ferramenta');
  const form = el('form',dialog);
  field(form,'Nome',draftTool.name,value => { draftTool.name=value; }).maxLength=120;
  field(form,'Descrição (opcional)',draftTool.description,value => { draftTool.description=value; }).maxLength=300;
  const source = field(form,'Link HTTPS ou código HTML',draftTool.body,value => { draftTool.body=value; htmlReady=true; },true);
  source.maxLength=toolHtmlLimit;
  let loadingHtml = Boolean(initial.html);
  let htmlReady = !loadingHtml;
  const upload = el('input',el('label',form,'Ou enviar arquivo HTML de até 5 MB'));
  upload.type='file';
  upload.accept='.html,.htm,.txt,text/html,text/plain';
  const fileStatus=el('p',form,null,'muted');
  fileStatus.setAttribute('role','status');
  upload.onchange=async()=>{
    const file=upload.files[0];
    if (!file) return;
    upload.disabled=true;
    try {
      if (!/\.(?:html?|txt)$/i.test(file.name) || file.size>toolHtmlLimit) {
        throw new Error('Escolha um arquivo .html, .htm ou .txt com HTML de até 5 MB.');
      }
      const html=await file.text();
      if (!toolHtmlPattern.test(html)) {
        throw new Error('O arquivo não contém HTML válido para a ferramenta.');
      }
      source.value=draftTool.body=html;
      htmlReady=true;
      fileStatus.textContent=file.name + ' carregado. Use Testar ferramenta para conferir.';
    } catch(error) { fileStatus.textContent=error.message; }
    finally { upload.disabled=false; upload.value=''; }
  };

  renderToolIdentityPicker(form,draftTool);
  const scope = el('select',el('label',form,'Disponibilidade'));
  for (const [value,label] of [['private','Somente professor'],['course','Toda a trilha'],['selected','Aulas ou módulos selecionados']]) {
    el('option',scope,label).value = value;
  }
  scope.value = draftTool.scope;
  const targets = el('fieldset',form,null,'tool-targets');
  el('legend',targets,'Conteúdos vinculados');
  const selections = {lessonIds:new Set(draftTool.lessonIds),materialIds:new Set(draftTool.materialIds)};
  function target(parent,title,key,id) {
    const label = el('label',parent,null,'lesson-access-option');
    const check = el('input',label);
    check.type='checkbox';
    check.checked=selections[key].has(id);
    check.onchange=()=> check.checked ? selections[key].add(id) : selections[key].delete(id);
    el('span',label,title);
  }
  for (const lesson of libraryLessons) {
    target(targets,lesson.title,'lessonIds',lesson.id);
    const modules = el('div',targets,null,'tool-target-modules');
    for (const item of lesson.materials) target(modules,item.title,'materialIds',item.id);
  }
  if (!libraryLessons.length) el('p',targets,'Cadastre uma aula para vincular esta ferramenta.','muted');
  scope.onchange=()=> { draftTool.scope=scope.value; targets.hidden=scope.value!=='selected'; };
  scope.onchange();
  const status = el('p',form,null,'dialog-status');
  status.setAttribute('role','status');
  const actions = el('div',form,null,'actions');
  button(actions,'Testar ferramenta',()=>{
    if (upload.disabled || loadingHtml || !htmlReady) return;
    if (!draftTool.body.trim()) { source.focus(); return; }
    openToolResource('tool-editor-preview',draftTool.name.trim() || 'Prévia da ferramenta',{...draftTool,type:'Embed'},false);
  });
  const id = entry?.id ?? crypto.randomUUID();
  const save = button(actions,'Salvar rascunho',()=>saveTool('save'));
  const publish = button(actions,'Publicar',()=>saveTool('publish'),'primary');
  async function saveTool(action) {
    if (save.disabled || upload.disabled || loadingHtml || !htmlReady) return;
    save.disabled=publish.disabled=true;
    status.textContent='';
    try {
      for (const key of Object.keys(selections)) {
        const available = key === 'lessonIds' ? libraryLessons.map(lesson=>lesson.id)
          : libraryLessons.flatMap(lesson=>lesson.materials.map(item=>item.id));
        draftTool[key]=available.filter(value=>selections[key].has(value));
      }
      const {asset:previousAsset,html,...data} = draftTool;
      if (toolHtmlPattern.test(data.body)) {
        if (new TextEncoder().encode(data.body).byteLength > toolHtmlLimit) throw new Error('O HTML excede 5 MB.');
        const response = await fetch('/api/tools?upload=html',{
          method:'POST',headers:{'Content-Type':'text/plain; charset=utf-8'},body:data.body
        });
        const uploaded = await response.json();
        if (!response.ok) throw new Error(uploaded.error || 'Não foi possível salvar o HTML.');
        data.asset=uploaded.asset;
        delete data.body;
      }
      await requestToolLibrary({action,id,revision:entry?.revision,draft:data});
      dialog.close();
      if (!main.querySelector('.material-title-input')) render();
      announce(action==='publish'?'Ferramenta publicada.':'Rascunho da ferramenta salvo.');
      openTools();
    } catch (error) { status.textContent=error.message; }
    finally { save.disabled=publish.disabled=false; }
  }
  form.onsubmit=event=>event.preventDefault();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  showDismissibleDialog(dialog);
  if (loadingHtml) {
    source.disabled=upload.disabled=true;
    fileStatus.textContent='Carregando HTML…';
    readLibraryResource(entry.id,true).then(body=>{
      source.value=draftTool.body=body;
      htmlReady=true;
      fileStatus.textContent='';
    }).catch(error=>{fileStatus.textContent=error.message;}).finally(()=>{
      loadingHtml=source.disabled=upload.disabled=false;
    });
  }
}

function renderLibraryTool(list,entry,contextLesson) {
  const tool = canEdit ? entry.draft : entry.published;
  const row = el('div',list,null,'tool-library-row');
  const open = button(row,'',()=> {
    document.querySelector('#panel').close();
    openLibraryResource(entry,tool,canEdit);
  },'tool-library-entry');
  open.setAttribute('aria-label','Abrir ferramenta: '+tool.name);
  toolBadge(open,tool);
  const info = el('span',open,null,'tool-entry-info');
  el('strong',info,tool.name);
  if (tool.description) el('small',info,tool.description);
  if (contextLesson && (tool.lessonIds.includes(contextLesson) || tool.materialIds.includes(selected))) el('small',info,'Neste contexto','tool-context');
  if (!canEdit) return;
  const scope = {private:'Somente professor',course:'Toda a trilha',selected:'Conteúdos selecionados'};
  el('small',info,(entry.published ? 'Publicado' : 'Rascunho') + ' · ' + scope[tool.scope]);
  const actions = el('div',row,null,'tool-item-actions');
  button(actions,'Editar',()=>{
    document.querySelector('#panel').close();
    openLibraryToolEditor(entry);
  });
  const menu = el('details',actions,null,'version-menu');
  const trigger = el('summary',menu,'⋯','icon-control');
  trigger.setAttribute('aria-label','Opções de '+tool.name);
  const options = el('div',menu,null,'version-menu-actions');
  if (entry.published) button(options,'Despublicar',()=>manage('unpublish'));
  button(options,'Excluir',()=>manage('delete'),'danger-action');
  async function manage(action) {
    menu.open=false;
    const question = action==='delete' ? 'Excluir esta ferramenta? Ela ficará indisponível nos materiais vinculados.' : 'Despublicar esta ferramenta?';
    if (!window.confirm(question)) return;
    try {
      await requestToolLibrary({action,id:entry.id,revision:entry.revision});
      document.querySelector('#panel').close();
      const key = 'library:' + entry.id;
      toolSessions.get(key)?.dialog.remove();
      toolSessions.delete(key);
      if (!main.querySelector('.material-title-input')) render();
      openTools();
    } catch (error) {
      const status = document.querySelector('#panel .tool-library-status');
      if (status) status.textContent=error.message;
    }
  }
}

function openTools() {
  const panel = document.querySelector('#panel');
  panel.replaceChildren();
  const heading = el('div',panel,null,'lesson-toolbar');
  el('h2', heading, 'Ferramentas');
  if (canEdit) button(heading,'Nova ferramenta',()=>{
    panel.close();
    openLibraryToolEditor();
  },'primary');
  el('p', panel, null, 'tool-library-status dialog-status').setAttribute('role','status');
  const search = field(panel, 'Buscar ferramenta', '', () => fill());
  search.type = 'search';
  search.placeholder = 'Nome da ferramenta ou aula';
  const list = el('div', panel, null, 'tool-library-grid');
  const empty = el('p', panel, 'Nenhuma ferramenta encontrada.', 'muted');
  empty.setAttribute('role', 'status');
  const contextLesson = editing ? editorLessonId : inLesson
    ? studentLessonId ?? course.find(lesson => lesson.materials.some(item => item.id === selected))?.id : null;
  const entries = [];
  for (const lesson of editing ? editorCourse : liveCourse) {
    for (const material of lesson.materials) {
      const currentDraft = editing && lesson.id === editorLessonId && material.id === selected && draft;
      for (const [index, block] of (currentDraft ? draft.blocks : material.blocks).entries()) {
        if (block.type !== 'Embed' || !block.toolEnabled) continue;
        const scope = block.toolScope ?? 'module';
        const relevant = scope === 'course' || (lesson.id === contextLesson &&
          (scope === 'lesson' || (!studentLessonId && material.id === selected)));
        const name = block.toolName || material.title + ' · Ferramenta ' + (index + 1);
        entries.push({lesson, material, block, index, name, currentDraft, relevant});
      }
    }
  }
  entries.sort((a, b) => Number(b.relevant) - Number(a.relevant));
  const signatures = new Map(entries.map(({material, index, block, name}) =>
    [material.id + ':' + index, JSON.stringify([block, name])]));
  for (const [key, session] of toolSessions) {
    if (key.startsWith('library:') || signatures.get(key) === session.signature) continue;
    session.dialog.remove();
    toolSessions.delete(key);
  }

  function fill() {
    list.replaceChildren();
    const term = search.value.trim().toLocaleLowerCase('pt-BR');
    const favorites = entry => {
      const tool = entry.draft ?? entry.published;
      return Number(tool.lessonIds.includes(contextLesson) || (!studentLessonId && tool.materialIds.includes(selected)));
    };
    for (const entry of [...libraryTools].sort((a,b)=>favorites(b)-favorites(a))) {
      const tool = entry.draft ?? entry.published;
      if ([tool.name,tool.description].join(' ').toLocaleLowerCase('pt-BR').includes(term)) renderLibraryTool(list,entry,contextLesson);
    }
    for (const {lesson, material, block, index, name, currentDraft, relevant} of entries) {
      if (![name, lesson.title, material.title].join(' ').toLocaleLowerCase('pt-BR').includes(term)) continue;
      const row = el('div', list, null, 'tool-library-row');
      const entry = button(row, '', () => {
        panel.close();
        openToolResource(material.id + ':' + index, name, block);
      }, 'tool-library-entry');
      entry.setAttribute('aria-label', 'Abrir ferramenta: ' + name);
      toolBadge(entry, block);
      const info = el('span', entry, null, 'tool-entry-info');
      el('strong', info, name);
      el('small', info, lesson.title);
      if (contextLesson && relevant) el('small', info, 'Neste contexto', 'tool-context');
      if (editing) button(row, 'Editar', () => {
        if (!currentDraft && !confirmEditorExit()) return;
        panel.close();
        if (!currentDraft) {
          draft = null;
          editorLessonId = lesson.id;
          navigate(material.id);
        }
        requestAnimationFrame(() => focusBlock(index));
      }).setAttribute('aria-label', 'Editar ferramenta: ' + name);
    }
    empty.hidden = Boolean(list.children.length);
  }
  fill();
  showDismissibleDialog(panel);
  search.focus();
}

function openToolResource(key, name, block, retain = true) {
  const signature = JSON.stringify([block,name]);
  const saved = toolSessions.get(key);
  if (saved?.signature === signature) { if (!saved.dialog.open) showDismissibleDialog(saved.dialog); return; }
  saved?.dialog.remove();
  toolSessions.delete(key);
  const dialog = el('dialog', document.body, null, 'material-preview tool-consultation');
  dialog.setAttribute('aria-label', name);
  const body = el('div', dialog, null, 'tool-modal-body');
  renderBlock(body, block, true);
  const frame = body.querySelector('iframe');
  if (frame) { frame.loading = 'eager'; frame.title = name; }
  const footer = el('div', dialog, null, 'tool-modal-footer');
  if (retain) button(footer, 'Todas as ferramentas', () => {
    dialog.close();
    if (retain) openTools();
  });
  showDismissibleDialog(dialog);
  const toolbar = dialog.querySelector('.dialog-toolbar');
  const title = el('div', toolbar, null, 'tool-modal-title');
  toolBadge(title, block);
  el('h2', title, name);
  const expand = button(toolbar, 'Expandir', () => {
    const expanded = dialog.classList.toggle('tool-expanded');
    expand.textContent = expanded ? 'Reduzir' : 'Expandir';
    expand.setAttribute('aria-pressed', String(expanded));
  });
  expand.setAttribute('aria-pressed', 'false');
  toolbar.prepend(title, expand);
  dialog.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) document.querySelector('#tools').focus();
  });
  if (retain) toolSessions.set(key, {dialog,signature});
  else dialog.addEventListener('close',()=>dialog.remove(),{once:true});
}

let draggedBlock = null;

function focusBlock(index) {
  const card = main.querySelector('[data-block-index="' + index + '"]');
  card?.scrollIntoView({block:'nearest',behavior:'auto'});
  card?.querySelector('.block-grip')?.focus({preventScroll:true});
}

function chooseBlockType(index) {
  const dialog = el('dialog', document.body, null, 'material-preview block-type-picker');
  dialog.setAttribute('aria-label', 'Adicionar bloco');
  el('h2', dialog, 'Adicionar bloco');
  const choices = el('div', dialog, null, 'block-type-choices');
  for (const type of types) {
    button(choices, type===bankBlockType?'Atividade':type, () => {
      dialog.close();
      const insert=block=>{draft.blocks.splice(index,0,block);render();focusBlock(index);};
      if (type===bankBlockType) chooseBankActivity(insert);
      else newLessonBlock(type).then(block => { if (block && draft) insert(block); });
    });
  }
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  showDismissibleDialog(dialog);
}

function addBlockSlot(parent, index) {
  const slot = el('div', parent, null, 'block-insertion');
  const add = button(slot, '+', () => chooseBlockType(index), 'insert-block');
  add.setAttribute('aria-label', 'Adicionar bloco na posição ' + (index + 1));
  add.title = 'Adicionar bloco aqui';
}

function moveEditorBlock(block, target, after) {
  const sourceIndex = draft.blocks.indexOf(block);
  if (sourceIndex < 0 || target === block) return;
  draft.blocks.splice(sourceIndex,1);
  const destination = draft.blocks.indexOf(target) + (after ? 1 : 0);
  draft.blocks.splice(destination,0,block);
  render();
  const outline = document.querySelector('.block-order-dialog[open] .block-outline-list');
  if (outline) {
    fillBlockOrderList(outline);
    outline.children[destination]?.querySelector('.block-grip')?.focus();
  } else focusBlock(destination);
  announce('Bloco movido para a posição ' + (destination + 1) + '. Salve o rascunho para registrar a alteração.');
}

function chooseBlockPosition(block) {
  const index = draft.blocks.indexOf(block);
  const dialog = el('dialog', document.body, null, 'material-preview');
  dialog.setAttribute('aria-label', 'Reordenar bloco');
  el('h2', dialog, 'Reordenar bloco');
  const label = el('label', dialog, 'Nova posição');
  const positions = el('select', label);
  draft.blocks.forEach((item,i) => {
    const option = el('option', positions, (i + 1) + ' · ' + item.type);
    option.value = String(i);
  });
  positions.value = String(index);
  const actions = el('div', dialog, null, 'actions');
  button(actions, 'Cancelar', () => dialog.close());
  button(actions, 'Mover bloco', () => {
    const destination = Number(positions.value);
    const target = draft.blocks[destination];
    dialog.close();
    if (destination !== index) moveEditorBlock(block,target,destination > index);
  }, 'primary');
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  showDismissibleDialog(dialog);
  positions.focus();
}

function addBlockReorder(card, block, index) {
  const header = el('div', card, null, 'block-heading');
  el('span', header, 'Bloco ' + (index + 1), 'muted');
  const handle = button(header, '⠿', () => chooseBlockPosition(block), 'block-grip');
  handle.setAttribute('aria-label', 'Reordenar bloco ' + (index + 1));
  handle.title = 'Arrastar ou escolher posição';
  handle.draggable = true;
  handle.ondragstart = event => {
    draggedBlock = block;
    event.dataTransfer.setData('application/x-editor-block',String(index));
    event.dataTransfer.effectAllowed = 'move';
    card.classList.add('block-dragging');
  };
  handle.ondragend = () => {
    draggedBlock = null;
    document.querySelectorAll('.editor-block,.outline-row').forEach(item => {
      item.classList.remove('block-dragging');
      delete item.dataset.blockDrop;
    });
  };
  const accepts = event => draggedBlock && event.dataTransfer.types.includes('application/x-editor-block');
  const after = event => {
    const bounds = card.getBoundingClientRect();
    return event.clientY > bounds.top + bounds.height / 2;
  };
  card.ondragover = event => {
    if (!accepts(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('[data-block-drop]').forEach(item => delete item.dataset.blockDrop);
    card.dataset.blockDrop = after(event) ? 'after' : 'before';
  };
  card.ondragleave = event => {
    if (!card.contains(event.relatedTarget)) delete card.dataset.blockDrop;
  };
  card.ondrop = event => {
    if (!accepts(event)) return;
    event.preventDefault();
    const source = draggedBlock;
    draggedBlock = null;
    const insertAfter = after(event);
    delete card.dataset.blockDrop;
    moveEditorBlock(source,block,insertAfter);
  };
}


function readingEstimate(material) {
  let words = 0;
  for (const block of material.blocks) {
    let text = '';
    if (block.type === 'Texto') {
      if (block.bodyFormat === 'html') {
        const container = document.createElement('div');
        container.append(cleanRichText(block.body));
        text = container.textContent;
      } else text = block.body;
    } else if (block.type === 'Atividade') {
      text = [block.body, ...(block.options ?? [])].join(' ');
    } else if (block.type === 'Questão musical') {
      const question = block.music?.[0]?.content;
      text = [question?.prompt, ...(question?.options ?? []).map(option => option.text)].filter(Boolean).join(' ');
    } else if (block.type === 'Imagem') {
      text = block.caption ?? '';
    } else if (block.type === 'Áudio') {
      text = block.title ?? '';
    }
    words += (text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) ?? []).length;
  }
  return {words,minutes:Math.max(1, Math.ceil(words / 200))};
}
function showReadingEstimate(parent, material) {
  const label = el('p', parent, null, 'reading-estimate');
  const update = () => {
    const estimate = readingEstimate(material);
    label.textContent = estimate.words ? 'Leitura estimada · ' + estimate.minutes + ' min' : 'Sem texto para estimar leitura';
    label.title = estimate.words + ' palavras, com referência de 200 palavras por minuto. Não inclui assistir a vídeos nem realizar atividades.';
  };
  update();
  if (editing) parent.addEventListener('input', update, {signal:readingListeners.signal});
}

function blockSummary(block) {
  const node = document.createElement('div');
  if (block.type === 'Texto' && block.bodyFormat === 'html') node.append(cleanRichText(block.body || ''));
  if (block.type === 'Pauta musical') {
    const count = block.music?.[0]?.content?.measures?.length ?? 0;
    return count + (count === 1 ? ' compasso' : ' compassos');
  }
  const prompt = block.music?.[0]?.content?.prompt;
  if (typeof prompt === 'string' && prompt.trim()) return prompt.trim().slice(0,80);
  if (block.type===bankBlockType) return block.activityTitle || 'Atividade';
  const text = node.textContent || (block.type === 'Imagem' ? block.alt || block.caption : block.type === 'Áudio' ? block.title : block.type === 'Embed' ? block.toolName : (['Texto','Atividade','Vídeo'].includes(block.type) ? block.body : ''));
  return (text || block.type).replace(/\s+/g,' ').trim().slice(0,80);
}

function fillBlockOrderList(list) {
  list.replaceChildren();
  draft.blocks.forEach((block,index) => {
    const row = el('li', list, null, 'outline-row');
    addBlockReorder(row,block,index);
    const jump = button(row, (index + 1) + '. ' + block.type + ' · ' + blockSummary(block), () => {
      list.closest('dialog').close();
      requestAnimationFrame(() => focusBlock(index));
    }, 'outline-jump');
    jump.title = blockSummary(block);
    jump.setAttribute('aria-label', 'Ir ao bloco ' + (index + 1) + ': ' + blockSummary(block));
  });
  if (!draft.blocks.length) el('li', list, 'Adicione o primeiro bloco no editor.', 'muted');
}

function openBlockOrder() {
  const dialog = el('dialog', document.body, null, 'material-preview block-order-dialog');
  dialog.setAttribute('aria-labelledby','block-order-title');
  el('h2',dialog,'Sumário de blocos').id = 'block-order-title';
  el('p',dialog,'Arraste pela alça para mudar a ordem. Você também pode clicar na alça e escolher uma posição. Clique no resumo para ir ao bloco.','muted');
  const list = el('ol',dialog,null,'block-outline-list');
  fillBlockOrderList(list);
  el('p',dialog,'A nova ordem entra no rascunho. Salve o material para registrar a alteração.','muted');
  button(dialog,'Concluir organização',() => dialog.close(),'primary');
  dialog.addEventListener('close',() => dialog.remove(),{once:true});
  showDismissibleDialog(dialog);
}

function renderMaterialTitle() {
  const row = el('div',main,null,'material-title-row');
  const trigger = button(row,'',()=>pickTitleIcon(draft.icon, value => { draft.icon = value; paintTrigger(); }, () => trigger.focus()),'title-icon-trigger');
  const paintTrigger = () => {
    const choice = readTitleIcon(draft.icon);
    trigger.textContent = choice ? titleIcons[choice.icon][0] : '+ Ícone';
    trigger.classList.toggle('is-empty', !choice);
    if (choice) trigger.dataset.iconColor = choice.color;
    else delete trigger.dataset.iconColor;
    trigger.title = choice ? 'Trocar ou remover o ícone do título' : 'Colocar um ícone antes do título';
    trigger.setAttribute('aria-label', trigger.title);
  };
  paintTrigger();
  const heading = el('h1',row,draft.title || 'Material sem título');
  heading.tabIndex = -1;
  const pencil = button(row,'',startEditing,'icon-control edit-material-title');
  pencil.setAttribute('aria-label','Editar título do material');
  pencil.title = 'Editar título do material';
  pencil.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/></svg>';
  function startEditing() {
    heading.hidden = true;
    pencil.hidden = true;
    const form = el('form',row,null,'material-title-form');
    const input = el('input',form,null,'material-title-input');
    input.value = draft.title;
    input.required = true;
    input.setAttribute('aria-label','Título do material');
    const actions = el('div',form,null,'title-edit-actions');
    const confirm = button(actions,'Confirmar',()=>form.requestSubmit(),'primary');
    confirm.title = 'Aplicar título ao rascunho';
    button(actions,'Cancelar',finish);
    function finish() {
      form.remove();
      heading.hidden = false;
      pencil.hidden = false;
      pencil.focus({preventScroll:true});
    }
    form.onsubmit = event => {
      event.preventDefault();
      const title = input.value.trim();
      if (!title) { input.setCustomValidity('Informe um título para o material.'); input.reportValidity(); return; }
      draft.title = title;
      heading.textContent = title;
      finish();
    };
    input.oninput = () => input.setCustomValidity('');
    input.onkeydown = event => {
      if (event.key === 'Escape') { event.preventDefault(); finish(); }
    };
    input.focus();
    input.select();
  }
}



function openPagePreview() {
  const lessons = structuredClone(editorCourse);
  if (draft) {
    const material = lessons.flatMap(lesson => lesson.materials).find(item => item.id === selected);
    if (material) {
      material.title = main.querySelector('.material-title-input')?.value || draft.title;
      material.icon = draft.icon;
      material.blocks = structuredClone(draft.blocks);
    }
  }
  let lesson = lessons.find(item => item.id === editorLessonId);
  let material = lesson?.materials.find(item => item.id === selected);
  const dialog = el('dialog',document.body,null,'material-preview page-preview');
  dialog.setAttribute('aria-label','Prévia da página');
  const content = el('div',dialog,null,'page-preview-content');
  function showPage() {
    content.replaceChildren();
    el('p',content,'Prévia do rascunho · não registra progresso nem publica alterações.','muted');
    if (material) {
      el('div',content,lesson.title,'eyebrow');
      setTitleIcon(el('h1',content,material.title), material.icon);
      showReadingEstimate(content,material);
      material.blocks.forEach(block => renderBlock(content,block));
      const footer = el('div',content,null,'actions preview-page-navigation');
      const index = lesson.materials.indexOf(material);
      if (index > 0) button(footer,'Material anterior',() => { material=lesson.materials[index-1]; showPage(); });
      button(footer,'Visão geral da aula',() => { material=null; showPage(); });
      if (index < lesson.materials.length-1) button(footer,'Próximo material',() => { material=lesson.materials[index+1]; showPage(); },'primary');
    } else if (lesson) {
      el('h1',content,lesson.title);
      if (!lesson.materials.length) el('p',content,'Esta aula ainda não tem materiais.');
      for (const item of lesson.materials) {
        button(content,item.title,() => { material=item; showPage(); },'entry card');
      }
    } else {
      el('h1',content,'Aulas');
      for (const item of lessons) button(content,item.title,() => {lesson=item;showPage();},'entry card');
    }
    const scroller = dialog.querySelector('.dialog-content');
    if (scroller) scroller.scrollTop = 0;
  }
  showPage();
  dialog.addEventListener('close',() => dialog.remove(),{once:true});
  showDismissibleDialog(dialog);
}

function renderVersionMenu(parent,lesson,material,entry) {
  const menu=el('details',parent,null,'version-menu');
  const summary=el('summary',menu,'⋯','icon-control');
  summary.title = 'Opções da versão ' + entry.number;
  summary.setAttribute('aria-label','Opções da versão '+entry.number);
  const actions=el('div',menu,null,'version-menu-actions');
  const remove=button(actions,'Excluir versão',()=>{
    menu.open=false;
    confirmVersionDeletion(lesson,material,entry);
  });
  if(entry.number===material.publishedVersion) {
    remove.disabled=true;
    el('small',actions,'Publique outra versão para poder excluir esta.');
  }
  menu.ontoggle=()=>{
    if(menu.open) document.querySelectorAll('.version-menu').forEach(other=>{if(other!==menu)other.open=false;});
  };
}
document.addEventListener('click', event => {
  const menu = document.querySelector('.version-menu[open]');
  if (menu && !menu.contains(event.target)) menu.open = false;
});
document.addEventListener('keydown', event => {
  const menu = event.target.closest?.('.version-menu[open]');
  if (event.key === 'Escape' && menu) {
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});

function confirmVersionDeletion(lesson,material,entry) {
  const dialog=el('dialog',document.body,null,'material-preview version-delete-dialog');
  dialog.setAttribute('aria-labelledby','delete-version-title');
  const form=el('form',dialog);
  el('h2',form,'Excluir versão '+entry.number+'?').id='delete-version-title';
  el('p',form,entry.description);
  el('p',form,'Esta versão será removida permanentemente do histórico. A versão publicada e suas alterações não salvas serão mantidas.');
  const label=el('label',form,'Digite deletar para confirmar');
  const input=el('input',label);input.autocomplete='off';input.spellcheck=false;
  const feedback=el('p',form,null,'dialog-status');feedback.setAttribute('role','alert');
  const actions=el('div',form,null,'actions');
  const cancel=button(actions,'Cancelar',()=>dialog.close());
  const submit=el('button',actions,'Excluir versão','danger-primary');submit.type='submit';submit.disabled=true;
  input.oninput=()=>{submit.disabled=input.value!=='deletar';};
  dialog.addEventListener('cancel',event=>{if(writing)event.preventDefault();});
  form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled || writing) return;
    const dirty=hasUnsavedChanges();
    const pendingTitle=main.querySelector('.material-title-input')?.value;
    submit.disabled=input.disabled=cancel.disabled=true;
    const removed=await commit({kind:'delete-version',lessonId:lesson.id,id:material.id,version:entry.number,base:material.versions.at(-1)?.number ?? 0,cursor:material.versionCursor ?? material.versions.at(-1)?.number ?? 0,confirmation:input.value},'Versão '+entry.number+' excluída do histórico.');
    if(!removed){input.disabled=cancel.disabled=false;submit.disabled=input.value!=='deletar';return;}
    if(!dirty) draft=null;
    else {
      if(pendingTitle?.trim()) draft.title=pendingTitle.trim();
      const updated = course.find(item => item.id === lesson.id)?.materials.find(item => item.id === material.id);
      draftBase = updated?.versions.at(-1)?.number ?? 0;
      draftCursor = updated?.versionCursor ?? draftBase;
    }
    dialog.close();render();
  };
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  showDismissibleDialog(dialog);input.focus();
}



function draftFingerprint() {
  return draft ? JSON.stringify({title:draft.title, icon:draft.icon ?? '', blocks:draft.blocks}) : '';
}

function hasUnsavedChanges() {
  const titleInput = main.querySelector('.material-title-input');
  if (bankOpen && activityDraft) return JSON.stringify(activityDraft)!==activityBaseline;
  return Boolean(editing && draft && (draftFingerprint() !== draftBaseline || changeNote.trim() ||
    (titleInput && titleInput.value !== draft.title)));
}

function confirmEditorExit() {
  return !writing && (!hasUnsavedChanges() || window.confirm('Sair sem salvar as alterações deste material?'));
}

window.addEventListener('beforeunload', event => {
  if (!writing && !hasUnsavedChanges()) return;
  event.preventDefault();
  event.returnValue = '';
});
document.querySelector('#logout').addEventListener('click', event => {
  if (!confirmEditorExit()) event.stopImmediatePropagation();
}, {capture:true});

const pageHeader = document.querySelector('body > header');
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--header-height', pageHeader.offsetHeight + 'px');
}).observe(pageHeader);
const topButton = button(document.body, '↑', () => {
  window.scrollTo({top:0, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}, 'back-to-top');
topButton.setAttribute('aria-label', 'Voltar ao topo da página');
topButton.hidden = true;
window.addEventListener('scroll', () => {
  topButton.hidden = window.scrollY < 400 || document.body.dataset.auth !== 'app';
}, {passive:true});

function decorateTextToolbar(toolbar,editor) {
  toolbar.setAttribute('role','group');
  const svg = paths => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  const icons = {
    'Ícone do título':svg('<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 2.500 3 4 3s3-1 4-3M9 9.500v.01M15 9.500v.01"/>')+'<span>Ícone</span>',
    'Negrito':'<b aria-hidden="true">B</b>',
    'Itálico':'<i aria-hidden="true">I</i>',
    'Sublinhado':'<u aria-hidden="true">U</u>',
    'Subscrito':'<span aria-hidden="true">x<sub>2</sub></span>',
    'Sobrescrito':'<span aria-hidden="true">x<sup>2</sup></span>',
    'Lista':svg('<circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/><path d="M9 6h12M9 12h12M9 18h12"/>'),
    'Lista numerada':svg('<path d="M10 6h11M10 12h11M10 18h11M3 3h1v6M3 12c3-2 4 1 1 3l-1 2h3"/>'),
    'Adicionar link':svg('<path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 1) scale(.9)"/>'),
    'Remover link':svg('<path d="m3 3 18 18M9 5l2-2a4 4 0 0 1 6 6l-1 1M15 19l-2 2a4 4 0 0 1-6-6l1-1M10 14l4-4"/>'),
    'Glossário':svg('<path d="M12 5v15M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Z"/>')+'<span>Glossário</span>'
  };
  const controls = Array.from(toolbar.children);
  const groups = ['Estilo do parágrafo','Ênfase e posição','Listas','Links e glossário'].map(name => {
    const group = el('div',toolbar,null,'format-group');
    group.setAttribute('role','group'); group.setAttribute('aria-label',name); return group;
  });
  controls.forEach((control,index) => {
    const label = control.textContent;
    control.title = label === 'Texto' ? 'Parágrafo' : label;
    control.setAttribute('aria-label',control.title);
    control.classList.remove('danger-action');
    control.classList.add('format-control');
    if (icons[label]) control.innerHTML = icons[label];
    if (label === 'Texto') control.textContent = '¶';
    if (label === 'Glossário' || label === 'Ícone do título') control.classList.add('format-glossary');
    groups[index<5?0:index<10?1:index<12?2:3].append(control);
  });
  const stateLabel=el('div',toolbar,null,'format-state');
  stateLabel.setAttribute('role','status');
  stateLabel.textContent='Selecione o texto para conferir a formatação.';
  const update = () => {
    const selection = getSelection();
    if (!selection?.anchorNode || !editor.contains(selection.anchorNode)) return;
    if (!selection.rangeCount) return;
    const range=selection.getRangeAt(0);
    const blockTags=new Set();
    const candidates=Array.from(editor.querySelectorAll('p,h1,h2,h3,li,div')).filter(node=>!node.querySelector('p,h1,h2,h3,li,div'));
    if(range.collapsed) {
      const node=selection.anchorNode.nodeType===1?selection.anchorNode:selection.anchorNode.parentElement;
      blockTags.add(node.closest('h1,h2,h3,p,li,div')?.tagName.toLowerCase() || 'p');
    } else for(const node of candidates) {
      const start=document.createRange();start.selectNodeContents(node);
      if(range.compareBoundaryPoints(Range.END_TO_START,start)<0 && range.compareBoundaryPoints(Range.START_TO_END,start)>0) blockTags.add(node.tagName.toLowerCase());
    }
    const tags=Array.from(blockTags).map(tag=>['h1','h2','h3'].includes(tag)?tag:'p');
    const selectedStyle=new Set(tags);
    if(!selectedStyle.size) selectedStyle.add('p');
    controls.forEach(control => {
      const command=control.dataset.command;
      if(command==='formatBlock') control.setAttribute('aria-pressed',selectedStyle.size>1?'mixed':String(selectedStyle.has(control.dataset.value)));
      if (['bold','italic','underline','subscript','superscript','insertUnorderedList','insertOrderedList'].includes(command)) {
        control.setAttribute('aria-pressed',document.queryCommandIndeterm?.(command)?'mixed':String(Boolean(document.queryCommandState?.(command))));
      }
    });
    const names={p:'Texto corrido',h1:'Título 1 (H1)',h2:'Título 2 (H2)',h3:'Título 3 (H3)'};
    stateLabel.textContent=selectedStyle.size>1?'Seleção com estilos diferentes':names[[...selectedStyle][0]];
    if(document.queryCommandState?.('bold')) stateLabel.textContent+=' · Negrito';
    if(document.queryCommandState?.('italic')) stateLabel.textContent+=' · Itálico';
  };
  document.addEventListener('selectionchange',update,{signal:readingListeners.signal});
  toolbar.addEventListener('click',update);
  editor.addEventListener('input',update);
  editor.addEventListener('keyup',update);
  editor.addEventListener('focus',update);
  update();
}
