import {validMusicBlock,musicPublicationError} from './music-validation.mjs';

export const activityTypes = ['Atividade','Questão musical','Pauta musical','Piano','Embed'];
export const bankBlockType = 'Atividade do banco';

export function saveBankActivity(bank, action) {
  const {id,base,title,tags,block} = action;
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) ||
      typeof title !== 'string' || !title.trim() || title.trim().length > 120 ||
      !Array.isArray(tags) || tags.some(tag=>typeof tag!=='string' || !tag.trim() || tag.length>48) ||
      !block || !activityTypes.includes(block.type) || typeof block.body!=='string') {
    return 'Revise o título, as tags e o tipo da atividade.';
  }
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
  const existing=bank.find(item=>item.id===id);
  const latest=existing?.versions.at(-1)?.number ?? 0;
  if (base!==latest) return 'A atividade mudou. Reabra o editor para conferir a versão mais recente.';
  const version={number:latest+1,title:title.trim(),tags:[...new Set(tags.map(tag=>tag.trim()))],
    block:{...block,toolEnabled:false,toolOnly:false}};
  if (existing) existing.versions.push(version);
  else bank.push({id,versions:[version]});
}

export function resolveBankBlock(bank, block) {
  const activity=bank.find(item=>item.id===block.body);
  const version=activity?.versions.find(item=>item.number===block.activityVersion);
  return version && {type:bankBlockType,body:activity.id,activityVersion:version.number,
    activityTitle:version.title,activityBlock:structuredClone(version.block)};
}
