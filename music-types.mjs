export const musicTypes = {
  Piano: 'piano',
  'Pauta musical': 'staff',
  'Questão musical': 'quiz',
  'Imagem da questão': 'image',
};

export function isMusicType(type) {
  return Object.hasOwn(musicTypes, type);
}
