import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchEditorLessons} from './lesson-tags.mjs';

test('busca ignora acentos, prioriza a tag principal e combina com o filtro',()=>{
  const tags=[{id:'teoria',name:'Teoria'},{id:'ritmo',name:'Rítmo'}];
  const lesson=(id,title,primaryTagId,tagIds,materials=[])=>({id,title,primaryTagId,tagIds,materials});
  const lessons=[
    lesson('titulo','Ritmo',null,[]),
    lesson('secundaria','Atividade','teoria',['teoria','ritmo']),
    lesson('principal','Introdução','ritmo',['ritmo'],[{title:'Leitura guiada'}]),
    lesson('material','Estudo',null,[],[{title:'Ritmo'}])
  ];
  const find=(query,filter='')=>searchEditorLessons(lessons,tags,query,filter).map(item=>item.id);
  assert.deepEqual(find(' RÍTMO '),['principal','secundaria','titulo','material']);
  assert.deepEqual(find('ritmo','teoria'),['secundaria']);
  assert.deepEqual(find(''),['titulo','secundaria','principal','material']);
  assert.deepEqual(find('ritmo leitura'),['principal']);
  assert.deepEqual(find('','ritmo'),['secundaria','principal']);
});
