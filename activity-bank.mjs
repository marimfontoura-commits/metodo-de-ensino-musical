import {chordTypes,chordActivityError} from './chord-activities.mjs';
import {normalizeLessonSearch} from './lesson-tags.mjs';
import {validMusicBlock,musicPublicationError} from './music-validation.mjs';

export const activityTypes = ['Atividade','Questão musical','Pauta musical','Piano','Embed',...chordTypes];
export const bankBlockType = 'Atividade do banco';

export function activityTagCatalog(bank) {
  const labels=new Map();
  for (const activity of bank) for (const version of [...activity.versions,...(activity.pending?[activity.pending]:[])]) {
    for (const name of version.tags) {
      const id=normalizeLessonSearch(name);
      if (id && !labels.has(id)) labels.set(id,name);
    }
  }
  return labels;
}

export function saveBankActivity(bank, action) {
  const {id,base,title,tags,block} = action;
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) ||
      typeof title !== 'string' || !title.trim() || title.trim().length > 120 ||
      !Array.isArray(tags) || tags.some(tag=>typeof tag!=='string' || !tag.trim() || tag.length>48) ||
      !block || !activityTypes.includes(block.type) || typeof block.body!=='string') {
    return 'Revise o título, as tags e o tipo da atividade.';
  }
  if (!action.incomplete) {
    const error = validateBankBlock(block,action.confirmed);
    if (error) return error;
  }
  const existing=bank.find(item=>item.id===id);
  const latest=existing?.versions.at(-1)?.number ?? 0;
  if (base!==latest) return 'A atividade mudou. Reabra o editor para conferir a versão mais recente.';
  const catalog=activityTagCatalog(bank);
  const selected=new Map();
  for (const tag of tags) {
    const name=tag.trim().replace(/\s+/g,' ');
    const id=normalizeLessonSearch(name);
    if (!id) return 'Informe um nome válido para a tag.';
    if (!selected.has(id)) selected.set(id,catalog.get(id) ?? name);
  }
  const content={title:title.trim(),tags:[...selected.values()],block:{...block,toolEnabled:false,toolOnly:false}};
  const target=existing ?? {id,versions:[]};
  if (action.incomplete) target.pending=content;
  else {
    target.versions.push({number:latest+1,...content});
    delete target.pending;
  }
  if (!existing) bank.push(target);
}

function validateBankBlock(block,confirmed) {
  if (chordTypes.includes(block.type)) return chordActivityError(block);
  if (confirmed!==true) return 'Confirme o gabarito antes de finalizar.';
  if (['Pauta musical','Piano','Embed'].includes(block.type) &&
      (typeof block.answerKey!=='string' || !block.answerKey.trim())) return 'Informe o gabarito ou o critério de correção.';
  if (block.type==='Atividade' && (!block.body.trim() || !Array.isArray(block.options) ||
      block.options.length<2 || !block.options.every(option=>typeof option==='string' && option.trim()) ||
      !Number.isInteger(block.correct) || !block.options[block.correct])) {
    return 'Preencha o enunciado, duas ou mais alternativas e indique a correta.';
  }
  if (['Questão musical','Pauta musical','Piano'].includes(block.type)) {
    if (!validMusicBlock(block)) return 'Revise a configuração musical da atividade.';
    const error = musicPublicationError(block);
    if (error) return error;
  }
  if (block.type==='Embed') {
    if (block.body.length>1_000_000) return 'Use HTML de até 1 MB ou um link HTTPS.';
    if (!/^\s*(?:<!doctype\s+html\b|<!--|<[a-z][\w:-]*(?=[\s/>]))/i.test(block.body)) {
      try { if (new URL(block.body).protocol!=='https:') return 'Informe um link HTTPS ou HTML.'; }
      catch { return 'Informe um link HTTPS ou HTML.'; }
    }
  }
  return null;
}

export function resolveBankBlock(bank, block) {
  const activity=bank.find(item=>item.id===block.body);
  const version=activity?.versions.find(item=>item.number===block.activityVersion);
  return version && {type:bankBlockType,body:activity.id,activityVersion:version.number,
    activityTitle:version.title,activityBlock:structuredClone(version.block)};
}
