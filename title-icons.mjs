// O ícone de um título é guardado como "nome:cor", por exemplo "piano:green".
export const titleIcons = {
  music:['🎵','Nota'],score:['🎼','Partitura'],piano:['🎹','Piano'],drum:['🥁','Ritmo'],
  guitar:['🎸','Violão'],violin:['🎻','Violino'],trumpet:['🎺','Sopro'],mic:['🎤','Canto'],
  headphones:['🎧','Escuta'],ear:['👂','Percepção'],timer:['⏱️','Tempo'],clap:['👏','Palmas'],
  book:['📖','Leitura'],pen:['✏️','Escrita'],target:['🎯','Prática'],puzzle:['🧩','Desafio'],
  light:['💡','Dica'],eye:['👁️','Atenção'],star:['⭐','Destaque'],trophy:['🏆','Conquista']
};
export const titleColors = ['purple','blue','green','yellow','pink'];

export function readTitleIcon(value) {
  if (typeof value !== 'string') return null;
  const [icon, color, extra] = value.split(':');
  return extra === undefined && Object.hasOwn(titleIcons, icon) && titleColors.includes(color) ? {icon, color} : null;
}
