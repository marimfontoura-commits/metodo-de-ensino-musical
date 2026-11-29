export function normalizeLessonSearch(value) {
  return value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim().replace(/\s+/g,' ');
}

export function updateLessonTags(lesson, catalog, action) {
  const {tags, primary} = action;
  if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string' || !tag.trim() || tag.trim().length > 48)) {
    return 'Use nomes de tag com até 48 caracteres.';
  }
  const proposed = new Map(catalog.map(tag=>[tag.id,tag]));
  const ids = new Set();
  for (const raw of tags) {
    const name = raw.trim().replace(/\s+/g,' ');
    const id = normalizeLessonSearch(name);
    if (!id) return 'Informe um nome válido para a tag.';
    ids.add(id);
    if (!proposed.has(id)) proposed.set(id,{id,name});
  }
  const primaryId = typeof primary === 'string' ? normalizeLessonSearch(primary) : '';
  if ((ids.size && !ids.has(primaryId)) || (!ids.size && primaryId)) return 'Escolha uma tag principal entre as selecionadas.';
  lesson.tagIds = [...ids];
  lesson.primaryTagId = primaryId || null;
  catalog.splice(0,catalog.length,...proposed.values());
}

export function searchEditorLessons(lessons, catalog, query, filter) {
  const words = normalizeLessonSearch(query).split(' ').filter(Boolean);
  const labels = new Map(catalog.map(tag=>[tag.id,normalizeLessonSearch(tag.name)]));
  return lessons.flatMap(lesson=>{
    const ids = lesson.tagIds ?? [];
    if (filter && !ids.includes(filter)) return [];
    const primary = labels.get(lesson.primaryTagId) ?? '';
    const secondary = ids.filter(id=>id!==lesson.primaryTagId).map(id=>labels.get(id) ?? '');
    const title = normalizeLessonSearch(lesson.title);
    const materials = lesson.materials.map(item=>normalizeLessonSearch(item.title));
    let score = 0;
    for (const word of words) {
      if (primary.includes(word)) score += 4 * words.length + 1;
      else if (secondary.some(label=>label.includes(word))) score += 4;
      else if (title.includes(word)) score += 2;
      else if (materials.some(label=>label.includes(word))) score += 1;
      else return [];
    }
    return [{lesson,score}];
  }).sort((a,b)=>b.score-a.score).map(item=>item.lesson);
}
