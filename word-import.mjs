import mammoth from 'mammoth/mammoth.browser.js';

const inlineImage = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;

const imageInputLimit = 5_000_000;
const imageStorageLimit = 1_400_000;

async function optimizeImage(source) {
  const img = new Image();
  img.src = source;
  await img.decode();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('O navegador não conseguiu reduzir uma imagem.');
  let scale = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
  for (let attempt = 0; attempt < 7; attempt++, scale *= .75) {
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    const reduced = canvas.toDataURL('image/webp', .9);
    if (inlineImage.test(reduced) && reduced.length <= imageStorageLimit) return reduced;
  }
  throw new Error('Não foi possível reduzir uma imagem para salvar no material.');
}

function markFootnoteTerm(doc, marker, definition) {
  const paragraph = marker.closest('p,h1,h2,h3,h4,h5,h6,li,td,th');
  if (!paragraph || marker.closest('a,[data-glossary]')) return false;
  const walker = doc.createTreeWalker(paragraph, 5); // Elements and text nodes
  let runs = [];
  let text = '';
  for (let node = walker.nextNode(); node && node !== marker; node = walker.nextNode()) {
    if (node.nodeType === 3 && node.data.length) {
      runs.push({node, start:text.length});
      text += node.data;
    } else if (node.nodeType === 1 && node.matches('br,img,sup,a,[data-glossary]')) {
      runs = [];
      text = '';
      while (walker.lastChild()) {}
    }
  }
  const match = /([\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:[-’'][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*)[\s\p{P}]*$/u.exec(text);
  if (!match) return false;

  const start = runs.findLast(run => run.start <= match.index);
  const endOffset = match.index + match[1].length - 1;
  const end = runs.findLast(run => run.start <= endOffset);
  const range = doc.createRange();
  range.setStart(start.node, match.index - start.start);
  range.setEnd(end.node, endOffset + 1 - end.start);
  const term = doc.createElement('span');
  term.dataset.glossary = definition;
  term.append(range.extractContents());
  range.insertNode(term);
  marker.remove();
  return true;
}

function importFootnotes(doc, heading, warnings) {
  const notes = new Map();
  for (const item of doc.body.querySelectorAll(':scope > ol > li[id^="footnote-"]')) {
    item.querySelectorAll('a[href^="#footnote-ref-"]').forEach(backlink => backlink.remove());
    const definition = [...item.children].map(node => node.textContent.trim()).filter(Boolean).join(' ');
    const entries = notes.get(item.id) ?? [];
    entries.push({item, definition});
    notes.set(item.id, entries);
  }

  for (const reference of doc.body.querySelectorAll('sup > a[id^="footnote-ref-"][href^="#footnote-"]')) {
    const entries = notes.get(reference.getAttribute('href').slice(1));
    const note = entries?.shift();
    const marker = reference.parentElement;
    const title = marker.closest('h1,h2');
    const discardedText = marker.closest('.word-caption') ||
      (title?.tagName === heading && title.parentElement === doc.body && !title.querySelector('img'));
    if (note?.definition && note.definition.length <= 4000 && !note.item.querySelector('img') &&
        !discardedText && markFootnoteTerm(doc, marker, note.definition)) {
      const list = note.item.parentElement;
      note.item.remove();
      if (!list.children.length) list.remove();
    } else {
      note?.item.prepend(reference.textContent + ' ');
      warnings.add('Algumas notas de rodapé precisam de revisão para virar glossário.');
    }
  }
}

export async function convertWord(arrayBuffer, {parse, clean, filename, reduceImage = optimizeImage}) {
  const warnings = new Set();
  const converted = await mammoth.convertToHtml({arrayBuffer}, {
    externalFileAccess:false,
    styleMap:["p[style-name='Caption'] => p.word-caption:fresh", "p[style-name='Legenda'] => p.word-caption:fresh"],
    convertImage:mammoth.images.imgElement(async image => {
      if (!/^image\/(png|jpeg|gif|webp)$/.test(image.contentType)) {
        warnings.add('Uma imagem em formato incompatível foi omitida.');
        return {};
      }
      const data = await image.read('base64');
      const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
      if (data.length * 3 / 4 - padding > imageInputLimit) throw new Error('Uma imagem excede 5 MB.');
      const source = 'data:' + image.contentType + ';base64,' + data;
      if (source.length <= imageStorageLimit) return {src:source};
      if (image.contentType === 'image/gif') throw new Error('Um GIF excede o tamanho de armazenamento. Reduza o GIF para cerca de 1 MB para preservar sua animação.');
      const reduced = await reduceImage(source);
      if (!inlineImage.test(reduced) || reduced.length > imageStorageLimit) throw new Error('Não foi possível reduzir uma imagem para salvar no material.');
      warnings.add('Imagens maiores foram reduzidas para caber na importação.');
      return {src:reduced};
    })
  });
  for (const message of converted.messages) {
    if (message.type === 'error') throw message.error ?? new Error(message.message);
    warnings.add('Parte da formatação do Word pode precisar de revisão.');
  }

  const doc = parse(converted.value);
  const heading = doc.body.querySelector(':scope > h1') ? 'H1' : 'H2';
  importFootnotes(doc, heading, warnings);
  const baseTitle = filename.replace(/\.docx$/i, '').trim().slice(0,250) || 'Material importado';
  const materials = [];
  let current = {title:baseTitle, blocks:[]};
  let text = [];
  let lastImage = null;
  function appendText(html) {
    const container = doc.createElement('div');
    container.append(clean(html));
    if (container.textContent.trim()) text.push(container.innerHTML);
  }
  function flushText() {
    if (text.length) current.blocks.push({type:'Texto',bodyFormat:'html',body:text.join('')});
    text = [];
  }
  function flushMaterial() {
    flushText();
    if (current.blocks.length) materials.push(current);
    lastImage = null;
  }

  for (const node of doc.body.children) {
    if (node.tagName === heading && node.textContent.trim() && !node.querySelector('img')) {
      flushMaterial();
      current = {title:node.textContent.trim().slice(0,250),blocks:[]};
      continue;
    }
    if (node.classList.contains('word-caption') && lastImage && node.textContent.trim()) {
      lastImage.caption = node.textContent.trim();
      lastImage = null;
      continue;
    }
    const images = [...node.querySelectorAll('img')];
    if (!images.length) {
      appendText(node.outerHTML);
      if (node.textContent.trim()) lastImage = null;
      continue;
    }
    const range = doc.createRange();
    range.selectNode(node);
    for (const image of images) {
      range.setEndBefore(image);
      const before = doc.createElement('div');
      before.append(range.cloneContents());
      if (before.textContent.trim()) { appendText(before.innerHTML); lastImage = null; }
      const body = image.getAttribute('src') ?? '';
      if (inlineImage.test(body)) {
        flushText();
        lastImage = {type:'Imagem',body,alt:image.getAttribute('alt')?.trim() ?? ''};
        current.blocks.push(lastImage);
      }
      range.setStartAfter(image);
    }
    range.setEndAfter(node);
    const after = doc.createElement('div');
    after.append(range.cloneContents());
    if (after.textContent.trim()) { appendText(after.innerHTML); lastImage = null; }
  }
  flushMaterial();
  if (!materials.length) throw new Error('O documento não tem texto ou imagens compatíveis para importar.');
  if (materials.some(material => material.blocks.some(block => block.type === 'Imagem' && !block.alt))) {
    warnings.add('Preencha o texto alternativo das imagens ou marque-as como decorativas antes de publicar.');
  }
  return {materials, warnings:[...warnings]};
}

export function planWordBatches(materials, limit = 3_800_000) {
  const bytes = value => new TextEncoder().encode(JSON.stringify(value)).byteLength;
  const batches = [];
  let batch = [];
  let size = 2;
  for (const material of materials) {
    const next = bytes(material) + 1;
    if (next + 2 > limit) throw new Error('O texto de um material excede o limite de envio. Divida esse material na prévia em um ponto que faça sentido.');
    if (batch.length && (size + next > limit || batch.length >= 50)) {
      batches.push(batch);
      batch = [];
      size = 2;
    }
    batch.push(material);
    size += next;
  }
  if (batch.length) batches.push(batch);
  return batches;
}
