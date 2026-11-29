import {test} from 'node:test';
import assert from 'node:assert/strict';
import {answerFormats,chordActivityError,chordMatch,evaluateChordNotes,suggestTriad,symbolMatch} from './chord-activities.mjs';

test('equivalência exclui a representação inicial e exige confirmação de todas as respostas',()=>{
  const item={notes:'C4 E4 G4',answers:{staff:'C4 E4 G4',symbol:'C'},confirmed:false};
  const block={type:'Equivalência',body:'Represente o acorde',prompt:'keyboard',responses:['staff','symbol'],match:'spelling',items:[item]};
  assert.deepEqual(answerFormats(block),['staff','symbol']);
  assert.match(chordActivityError(block),/confirme/);
  assert.equal(chordActivityError({...block,items:[{...item,confirmed:true}]}),null);
  assert.match(chordActivityError({...block,items:[{...item,confirmed:true,answers:{symbol:'C'}}]}),/item 1/i);
  assert.deepEqual(answerFormats({...block,prompt:'staff'}),['symbol']);
  assert.match(chordActivityError({...block,scratch:true}),/formatos/);
  const optional={...block,responses:['symbol'],scratch:true};
  assert.equal(chordActivityError({...optional,items:[{...item,confirmed:true,answers:{symbol:'C'}}]}),null);
});

test('compara grafia, oitava e classes de altura e sugere apenas tríades inequívocas',()=>{
  assert.ok(chordMatch('Db4 F4 Ab4','C#4 F4 G#4','pitch'));
  assert.ok(!chordMatch('Db4 F4 Ab4','C#4 F4 G#4','spelling'));
  assert.ok(!chordMatch('C3 E4 G4','C4 E4 G4','pitch'));
  assert.ok(chordMatch('C3 E4 G4','C4 E4 G4','class'));
  assert.deepEqual(suggestTriad('E4 G4 C5'),{quality:'major',symbol:'C'});
  assert.equal(suggestTriad('C4 E4 G#4'),null);
  assert.ok(symbolMatch('Cmaj','C|Cmaj'));
  assert.ok(!symbolMatch('Cm','C'));
});


test('recusa díades e qualidades incompatíveis na classificação',()=>{
  const block={type:'Classificação de acordes',body:'Classifique',prompt:'staff',match:'pitch'};
  const issue=(notes,quality)=>chordActivityError({...block,items:[{notes,quality,confirmed:true}]});
  assert.match(issue('C4 G4','major'),/três notas/);
  assert.match(issue('C4 E4 G4','minor'),/não corresponde/);
  assert.equal(issue('C4 E4 G#4','augmented'),null);
  assert.equal(issue('E4 G4 C5','major'),null);
  assert.equal(suggestTriad('E4 G4 C5',true).symbol,'C/E');
  assert.equal(suggestTriad('C#4 E#4 G#4',true).symbol,'C#');
});

test('separa as regras de duplicação, baixo e posição e mantém o modo antigo',()=>{
  const expected='C4 E4 G4';
  assert.equal(evaluateChordNotes('C4 E4 G4 C5',expected,'class',{}),'');
  assert.ok(evaluateChordNotes('C4 E4 G4 C5',expected,'class'));
  assert.match(evaluateChordNotes('E4 G4 C5',expected,'class',{bass:true}),/mais grave/);
  assert.match(evaluateChordNotes('C4 G4 E5',expected,'class',{closed:true}),/oitava/);
  assert.match(evaluateChordNotes('Db4 F4 Ab4','C#4 F4 G#4','spelling',{}),/grafia/);
});
