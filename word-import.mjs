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
  const maximum = limit - 512;
  const output = [];
  for (const material of materials) {
    if (bytes(material) <= maximum) { output.push(material); continue; }
    const sections = [];
    let blocks = [];
    function flush() { if (blocks.length) sections.push(blocks); blocks = []; }
    for (const block of material.blocks) {
      if (bytes({title:material.title,blocks:[block]}) > maximum) {
        throw new Error('Um bloco está grande demais. Separe esse trecho em materiais menores usando os títulos do Word.');
      }
      if (bytes({title:material.title,blocks:[...blocks,block]}) > maximum) flush();
      blocks.push(block);
    }
    flush();
    sections.forEach((blocks,index) => {
      const suffix = ' · Parte ' + (index + 1);
      output.push({title:material.title.slice(0,250-suffix.length) + suffix,blocks});
    });
  }
  const batches = [];
  let batch = [];
  let size = 2;
  for (const material of output) {
    const next = bytes(material) + 1;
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
