import { isMusicType, mountMusic, newLessonBlock } from './music.js';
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
let notice;
const openLessons = new Set(['aula1']);
const types = ['Texto', 'Vídeo', 'Atividade', 'Embed', 'Imagem', 'Divisor', 'Piano', 'Pauta musical', 'Questão musical'];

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

function renderBlock(parent, block, showToolOnly = false) {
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
      el('p', figure, 'Não foi possível carregar esta imagem.');
    };
    if (block.caption?.trim()) el('figcaption', figure, block.caption);
    return;
  }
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
    const frame = el('iframe', parent);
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
  if (block.type === 'Vídeo' && /\.(mp4|webm)$/i.test(url.pathname)) {
    const video = el('video', parent);
    video.src = url.href;
    video.controls = true;
  } else {
    const frame = el('iframe', parent);
    frame.title = block.type === 'Vídeo' ? 'Vídeo da aula' : 'Material incorporado';
    frame.loading = 'lazy';
    frame.sandbox = 'allow-scripts allow-same-origin allow-presentation';
    frame.allowFullscreen = true;
    frame.src = frameUrl(url);
  }
  const link = el('a', el('p', parent), 'Abrir em outra aba');
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (block.type === 'Embed') el('small', parent, 'Se o conteúdo não carregar, abra em outra aba. Alguns serviços restringem a incorporação.');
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
  course = editing ? editorCourse : liveCourse;
}

function operationProgress(message) {
  const dialog = document.querySelector('dialog[open]');
  const container = dialog ?? document.body;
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
  move: 'Atualizando ordem…',
  'rename-lesson': 'Salvando nome da aula…',
  'delete-lesson': 'Excluindo aula…',
  'delete-material': 'Excluindo material…'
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
    if (error.conflict) showConflict(error.conflict);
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
  dialog.showModal();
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
  dialog.showModal();
  input.select();
}

function openEditorLesson(id) {
  editorLessonId = id;
  openLessons.add(id);
  navigate(null);
}

function renderEditorOverview() {
  el('h1', main, 'Editar aulas').tabIndex = -1;
  const lessons = el('div', main, null, 'lesson-grid');
  course.forEach((lesson, index) => {
    const card = el('article', lessons, null, 'lesson-card');
    el('div', card, 'Aula ' + (index + 1), 'eyebrow');
    el('h2', card, lesson.title);
    const published = lesson.materials.filter(item => item.published).length;
    el('p', card, published + ' publicados · ' + (lesson.materials.length - published) + ' rascunhos', 'muted');
    const entry = button(card, 'Editar aula →', () => openEditorLesson(lesson.id), 'primary');
    entry.setAttribute('aria-label', 'Editar aula — ' + lesson.title);
  });
  if (!course.length) el('p', lessons, 'Crie a primeira aula pelo menu superior.');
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
  dialog.showModal();
  input.focus();
}

function showVersion(entry, restore, conflict = false) {
  const dialog = el('dialog', document.body);
  dialog.className = 'material-preview';
  dialog.setAttribute('aria-label', conflict ? 'Conflito de edição' : 'Versão do material');
  button(dialog, 'Fechar', () => dialog.close());
  el('h2', dialog, 'Versão ' + entry.number + ' · ' + entry.content.title);
  el('p', dialog, entry.author + ' · ' + new Date(entry.date).toLocaleString('pt-BR'));
  el('p', dialog, entry.description);
  if (conflict) el('p', dialog, 'Seu texto continua no editor. Confira abaixo o que foi salvo antes de decidir como seguir.');
  entry.content.blocks.forEach(block => renderBlock(dialog, block));
  if (restore) button(dialog, conflict ? 'Manter minhas edições para mesclar' : 'Usar como novo rascunho', () => {
    dialog.close();
    restore();
  }, 'primary');
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  dialog.showModal();
}

function showConflict(entry) {
  showVersion(entry, async () => {
    try {
      await requestCourse();
      draftBase = entry.number;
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
    changeNote = '';
  }
  const heading = el('h1', main, 'Editar material');
  heading.tabIndex = -1;
  button(main, 'Excluir material', () => confirmDeletion(lesson, material));
  field(main, 'Título do material', draft.title, value => { draft.title = value; });
  showReadingEstimate(main, draft);
  const blockToolbar = el('div', main, null, 'actions');
  button(blockToolbar, 'Adicionar bloco', () => chooseBlockType(0), 'primary');
  addBlockSlot(main, 0);
  draft.blocks.forEach((block, index) => {
    const card = el('section', main, null, 'card editor-block');
    card.dataset.blockIndex = String(index);
    addBlockReorder(card, block, index);
    const label = el('label', card, 'Tipo de bloco');
    const select = el('select', label);
    [...new Set([...types, block.type])].forEach(type => el('option', select, type));
    select.value = block.type;
    select.onchange = () => {
      if (isMusicType(block.type) || isMusicType(select.value)) draft.blocks[index] = newLessonBlock(select.value);
      else block.type = select.value;
      render();
    };
    if (isMusicType(block.type)) {
      mountMusic(el('div', card), block, true);
    } else if (block.type === 'Divisor') {
      el('hr', card, null, 'content-divider');
    } else if (block.type === 'Texto') {
      richTextEditor(card, block);
    } else if (block.type === 'Imagem') {
      const preview = el('div', card);
      const refresh = () => { preview.replaceChildren(); renderBlock(preview, block); };
      const link = field(card, 'Link da imagem (HTTPS)', block.body.startsWith('data:') ? '' : block.body, value => {
        block.body = value;
        refresh();
      });
      const label = el('label', card, 'Ou carregar imagem');
      const upload = el('input', label);
      upload.type = 'file';
      upload.accept = 'image/png,image/jpeg,image/webp,image/gif';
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
          block.body = source;
          link.value = '';
          refresh();
        } catch { announce('Não foi possível ler a imagem.'); }
        finally { indicator.remove(); upload.disabled = false; upload.value = ''; }
      };
      el('small', card, 'PNG, JPEG, WebP ou GIF, até 1 MB. A imagem mantém sua proporção.');
      field(card, 'Texto alternativo', block.alt ?? '', value => { block.alt = value; });
      const decorative = el('label', card, 'Imagem decorativa ');
      const checkbox = el('input', decorative);
      checkbox.type = 'checkbox';
      checkbox.checked = block.decorative === true;
      checkbox.onchange = () => { block.decorative = checkbox.checked; };
      field(card, 'Legenda (opcional)', block.caption ?? '', value => { block.caption = value; });
      refresh();
    } else {
    const input = field(card, block.type === 'Embed' ? 'HTML, código iframe ou link HTTPS'
      : block.type === 'Vídeo' ? 'Endereço HTTPS' : 'Conteúdo',
      block.body, value => { block.body = value; }, ['Texto','Embed'].includes(block.type));
    if (block.type === 'Embed') {
      const toolLabel = el('label', card, 'Disponibilizar em Ferramentas ');
      const enabled = el('input', toolLabel);
      enabled.type = 'checkbox';
      enabled.checked = block.toolEnabled === true;
      enabled.onchange = () => { block.toolEnabled = enabled.checked; render(); };
      if (block.toolEnabled) {
        field(card, 'Nome da ferramenta', block.toolName ?? '', value => { block.toolName = value; });
        const scopeLabel = el('label', card, 'Disponível em');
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
      const uploadLabel = el('label', card, 'Ou carregar arquivo HTML');
      const upload = el('input', uploadLabel);
      upload.type = 'file';
      upload.accept = '.html,.htm,text/html';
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
    button(actions, 'Remover bloco', () => { draft.blocks.splice(index, 1); render(); });
    addBlockSlot(main, index + 1);
  });
  const actions = el('div', main, null, 'actions');
  button(actions, 'Prévia', () => {
    const preview = el('dialog', document.body);
    preview.className = 'material-preview';
    preview.setAttribute('aria-label', 'Prévia do material');
    button(preview, 'Fechar prévia', () => preview.close());
    el('h2', preview, draft.title);
    draft.blocks.forEach(block => renderBlock(preview, block));
    preview.addEventListener('close', () => preview.remove(), {once:true});
    preview.showModal();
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
    if (!changeNote.trim()) { description.focus(); return announce('Descreva o que mudou.'); }
    const blocks = draft.blocks.map(block => block.type === 'Embed'
      ? {...block,body:embedUrl(block.body)?.href ?? block.body} : block);
    const content = {title:draft.title,blocks};
    if (await commit({...target,kind:'save',base:draftBase,content,description:changeNote}, 'Rascunho salvo. Publique a versão quando estiver pronta.')) {
      draft = null;
      render();
    }
  }, 'primary');
  if (latest && publishedVersion !== latest.number) {
    button(versionActions, 'Publicar v' + latest.number + ' para alunos', async () => {
      if (await commit({...target,kind:'publish',base:latest.number}, 'Versão publicada.')) render();
    });
  }
  for (const entry of [...material.versions].reverse()) {
    const row = el('div', versionPanel, null, 'version-row');
    el('p', row, 'v' + entry.number + (entry.number === publishedVersion ? ' · Publicada' : '') + ' · ' + entry.description);
    el('small', row, entry.author + ' · ' + new Date(entry.date).toLocaleString('pt-BR'));
    button(row, 'Ver v' + entry.number, () => showVersion(entry, () => {
      draft.title = entry.content.title;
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
  dialog.showModal();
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
  if (!published.length) el('p', lessons, 'Nenhuma aula publicada.');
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
  button(main, '← Todas as aulas', showOverview, 'back');
  el('div', main, 'Aula ' + (course.indexOf(lesson) + 1), 'eyebrow');
  el('h1', main, lesson.title).tabIndex = -1;
  const materials = lesson.materials.filter(item => item.published);
  const done = materials.filter(item => completed.includes(item.id)).length;
  el('p', main, done + ' de ' + materials.length + ' módulos concluídos', 'muted');
  const list = el('ul', main, null, 'lesson-module-list');
  for (const item of materials) {
    const row = el('li', list, null, 'card lesson-module-row');
    const info = el('div', row);
    el('strong', info, item.title);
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
  mode.hidden = !canEdit;
  createLesson.hidden = !editing;
  const overview = editing ? !editorLessonId : !inLesson;
  nav.hidden = overview;
  main.parentElement.classList.toggle('overview', overview);
  if (overview) {
    if (editing) renderEditorOverview();
    else renderOverview(published, count, percentage);
    return;
  }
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
    el('summary', details, 'Aula ' + (index + 1) + ' · ' + lesson.title);
    if (editing) button(details, 'Visão geral da aula', () => openEditorLesson(lesson.id), 'entry');
    el('small', details, doneHere + '/' + publishedHere.length + ' concluídos');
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
      button(main, '← Visão geral da aula', () => openEditorLesson(lesson.id), 'back');
      el('div', main, lesson.title, 'eyebrow');
      renderEditor(activeLesson, activeMaterial);
      return;
    }
    button(main, '← Todas as aulas', () => {
      editorLessonId = null;
      draft = null;
      render();
      main.querySelector('h1')?.focus();
    }, 'back');
    el('div', main, 'Aula ' + (course.indexOf(lesson) + 1), 'eyebrow');
    el('h1', main, lesson.title).tabIndex = -1;
    const actions = el('div', main, null, 'actions');
    button(actions, 'Adicionar material', () => newMaterial(lesson), 'primary');
    button(actions, 'Renomear aula', () => renameLesson(lesson));
    button(actions, 'Excluir aula', () => confirmDeletion(lesson));
    el('h2', main, 'Módulos da aula');
    if (!lesson.materials.length) el('p', main, 'Esta aula ainda está sem materiais.', 'muted');
    const list = el('ul', main, null, 'lesson-module-list');
    lesson.materials.forEach(item => {
      const row = el('li', list, null, 'card lesson-module-row');
      const description = el('div', row);
      el('strong', description, item.title);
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
  button(main, '← Visão geral da aula', () => openStudentLesson(activeLesson.id), 'back');
  el('div', main, 'Aula ' + (course.indexOf(activeLesson) + 1) + ' / ' + activeLesson.title, 'eyebrow');
  el('h1', main, activeMaterial.title).tabIndex = -1;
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
  lessonDialog.showModal();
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
mode.onclick = async () => {
  if (!canEdit || writing) return;
  editing = !editing;
  course = editing ? editorCourse : liveCourse;
  editorLessonId = null;
  if (!editing) readRoute();
  draft = null;
  mode.textContent = editing ? 'Ver como estudante' : 'Editar trilha';
  render();
};
document.querySelector('.brand').addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  editing = false;
  course = liveCourse;
  draft = null;
  mode.textContent = 'Editar trilha';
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
Promise.all([requestCourse(), loadProgress]).then(() => {
  readRoute();
  render();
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
  if (/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/.test(source)) return source.length <= 1400000 ? source : null;
  try { const url = new URL(source); return url.protocol === 'https:' ? url.href : null; } catch { return null; }
}


function cleanRichText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const allowed = new Set(['P','DIV','BR','H1','H2','H3','STRONG','B','EM','I','U','SUB','SUP','A','UL','OL','LI','SPAN']);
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
  for (const [label,command,value] of [
    ['Texto','formatBlock','p'],['H1','formatBlock','h1'],['H2','formatBlock','h2'],
    ['H3','formatBlock','h3'],['Negrito','bold'],['Itálico','italic'],
    ['Sublinhado','underline'],['Subscrito','subscript'],['Sobrescrito','superscript'],
    ['Lista','insertUnorderedList'],['Lista numerada','insertOrderedList'],
    ['Remover link','unlink']
  ]) {
    const control = button(toolbar,label,()=>{
      editor.focus();
      document.execCommand(command,false,value);
      sync();
    });
    control.onmousedown = event => event.preventDefault();
  }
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
    dialog.showModal();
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
    dialog.showModal();
    definition.focus();
  });
  glossary.onmousedown = event => event.preventDefault();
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

function openTools() {
  const panel = document.querySelector('#panel');
  panel.replaceChildren();
  button(panel, 'Fechar', () => panel.close());
  el('h2', panel, 'Ferramentas');
  const lessonId = editing ? editorLessonId : studentLessonId ?? course.find(lesson => lesson.materials.some(item => item.id === selected))?.id;
  let count = 0;
  const toolCourse = editing ? course : liveCourse;
  for (const lesson of toolCourse) for (const material of lesson.materials) {
    for (const [index, block] of material.blocks.entries()) {
      if (block.type !== 'Embed' || !block.toolEnabled) continue;
      const scope = block.toolScope ?? 'module';
      if (scope === 'lesson' && lesson.id !== lessonId) continue;
      if (scope === 'module' && material.id !== selected) continue;
      count++;
      button(panel, block.toolName || material.title + ' · Ferramenta ' + (index + 1), () => {
        const dialog = el('dialog', document.body, null, 'material-preview tool-preview');
        dialog.setAttribute('aria-label', block.toolName || 'Ferramenta');
        button(dialog, 'Fechar ferramenta', () => dialog.close());
        el('h2', dialog, block.toolName || 'Ferramenta');
        renderBlock(dialog, block, true);
        dialog.addEventListener('close', () => dialog.remove(), {once:true});
        dialog.showModal();
      }, 'tool-entry');
    }
  }
  if (!count) el('p', panel, 'Nenhuma ferramenta disponível neste contexto.');
  panel.showModal();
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
  button(dialog, 'Cancelar', () => dialog.close());
  const choices = el('div', dialog, null, 'block-type-choices');
  for (const type of types) {
    button(choices, type, () => {
      draft.blocks.splice(index, 0, newLessonBlock(type));
      dialog.close();
      render();
      focusBlock(index);
    });
  }
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  dialog.showModal();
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
  focusBlock(destination);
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
  dialog.showModal();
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
    main.querySelectorAll('.editor-block').forEach(item => {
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
    main.querySelectorAll('[data-block-drop]').forEach(item => delete item.dataset.blockDrop);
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
