import { getPianoInteractiveResourceReadiness } from './music/components/blocks/PianoBlock/interactiveResponse.ts';
import { getStaffInteractiveResourceReadiness } from './music/components/blocks/StaffBlock/interactiveResponse.ts';

import { musicTypes } from './music-types.mjs';

function validImage(value) {
  if (typeof value !== 'string' || value.length > 1400000) return false;
  if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return true;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

export function validMusicBlock(block) {
  const nodes = block.music;
  if (!Array.isArray(nodes) || !nodes.length || nodes.length > 40 || nodes[0]?.type !== musicTypes[block.type]) return false;
  return new Set(nodes.map(node => node?.id)).size === nodes.length && nodes.every((node, index) =>
    node && typeof node.id === 'string' && node.id && node.content && typeof node.content === 'object' &&
    node.settings && typeof node.settings === 'object' &&
    (!index || (nodes[0].type === 'quiz' && ['piano','staff','image'].includes(node.type))));
}

export function musicPublicationError(block) {
  if (!validMusicBlock(block)) return 'Revise a configuração do bloco.';
  const [root, ...attachments] = block.music;
  const imageError = block.music.some(node => node.type === 'image' &&
    (node.content.sourceType !== 'url' || !validImage(node.content.url) || !node.content.alt?.trim?.()));
  if (imageError) return 'Inclua uma imagem válida e seu texto alternativo.';
  if (root.type !== 'quiz') return null;
  const question = root.content;
  if (!question.prompt?.trim?.()) return 'Escreva o enunciado.';
  const ids = new Set(attachments.map(node => node.id));
  const options = Array.isArray(question.options) ? question.options : [];
  if (options.some(option => !option || typeof option !== 'object')) return 'Revise as alternativas.';
  const links = [question.promptBlockId, question.responseBlockId, ...options.map(option => option.blockId)].filter(Boolean);
  if (new Set(links).size !== links.length || links.some(id => !ids.has(id)) || links.length !== ids.size) return 'Revise os recursos anexados.';
  if (question.questionType === 'interactive-response') {
    const answer = attachments.find(node => node.id === question.responseBlockId);
    const readiness = answer?.type === 'piano' ? getPianoInteractiveResourceReadiness(answer)
      : answer?.type === 'staff' ? getStaffInteractiveResourceReadiness(answer) : null;
    return readiness ? readiness.issues[0] ?? null : 'Configure o recurso interativo e a resposta esperada.';
  }
  if (question.questionType === 'open-response') {
    return question.openResponseConfig?.expectedAnswer?.trim?.() ? null : 'Informe a resposta esperada.';
  }
  if (options.length < 2 || options.some(option => !option.text?.trim?.() && !option.blockId) ||
      !options.some(option => option.id === question.correctOptionId)) return 'Preencha ao menos duas alternativas e selecione a correta.';
  return null;
}
