export const chordTypes=['Classificação de acordes','Equivalência'];
export const representations={keyboard:'Teclado',staff:'Pauta',symbol:'Cifra'};
export const chordQualities={major:'Maior (M)',minor:'Menor (m)',diminished:'Diminuta (°)',augmented:'Aumentada (+)'};
const pitches={C:0,D:2,E:4,F:5,G:7,A:9,B:11};

export function chordNotes(text) {
  const tokens=typeof text==='string' ? text.trim().replaceAll('♯','#').replaceAll('♭','b').split(/[\s,]+/).filter(Boolean) : [];
  const notes=tokens.map(token=>{
    const match=/^([A-Ga-g])(#{1,2}|b{1,2})?([2-6])$/.exec(token);
    if (!match) return null;
    const [,step,accidental='',octave]=match;
    return step.toUpperCase()+accidental+octave;
  });
  return notes.every(Boolean) && new Set(notes).size===notes.length ? notes : [];
}

export function noteNumber(note) {
  const accidentals=note.slice(1,-1);
  return Number(note.at(-1))*12+pitches[note[0]]+(accidentals.startsWith('b')?-1:1)*accidentals.length;
}

export function chordMatch(answer,expected,mode='pitch') {
  const a=chordNotes(answer);
  const b=chordNotes(expected);
  if (!a.length || a.length!==b.length) return false;
  const values=notes=>notes.map(note=>mode==='spelling'?note:mode==='class'?(noteNumber(note)+120)%12:noteNumber(note)).sort();
  return JSON.stringify(values(a))===JSON.stringify(values(b));
}

export function evaluateChordNotes(answer,expected,mode,criteria) {
  if (!criteria) return chordMatch(answer,expected,mode) ? '' : 'Confira as notas.';
  const a=chordNotes(answer);
  const b=chordNotes(expected);
  const classes=notes=>[...new Set(notes.map(note=>(noteNumber(note)+120)%12))].sort((x,y)=>x-y).join(',');
  if (!a.length || !b.length || classes(a)!==classes(b)) return 'Confira as notas do acorde.';
  const bass=notes=>Math.min(...notes.map(noteNumber));
  if (criteria.bass && (bass(a)+120)%12!==(bass(b)+120)%12) return 'Confira a nota mais grave do acorde.';
  if (criteria.closed && Math.max(...a.map(noteNumber))-bass(a)>=12) return 'Coloque as notas do acorde dentro de uma oitava.';
  if (mode==='pitch' && !chordMatch(answer,expected,'pitch')) return 'Confira as oitavas e a disposição das notas.';
  if (mode==='spelling' && !chordMatch(answer,expected,'spelling')) {
    return chordMatch(answer,expected,'pitch') ? 'Confira a grafia e os acidentes.' : 'Confira as oitavas e a disposição das notas.';
  }
  return '';
}

export function symbolMatch(answer,expected) {
  const normalized=value=>value.trim().replace(/\s+/g,'').replaceAll('♯','#').replaceAll('♭','b')
    .replaceAll('º','°').replace(/^([a-g])/,root=>root.toUpperCase());
  return expected.split('|').some(symbol=>normalized(symbol)===normalized(answer) && normalized(symbol)!=='');
}

export function suggestTriad(text, includeBass = false) {
  const notes=chordNotes(text);
  const pitchClasses=new Set(notes.map(note=>(noteNumber(note)+120)%12));
  if (notes.length!==3 || pitchClasses.size!==3) return null;
  const patterns={major:[0,4,7],minor:[0,3,7],diminished:[0,3,6],augmented:[0,4,8]};
  const matches=[];
  for (const note of notes) {
    const root=(noteNumber(note)+120)%12;
    for (const [quality,intervals] of Object.entries(patterns)) {
      if (intervals.every(interval=>pitchClasses.has((root+interval)%12))) matches.push({
        quality,symbol:note.slice(0,-1)+({major:'',minor:'m',diminished:'°',augmented:'+'})[quality]
      });
    }
  }
  if (matches.length!==1) return null;
  const suggestion=matches[0];
  const bass=[...notes].sort((a,b)=>noteNumber(a)-noteNumber(b))[0];
  const bassName=bass.slice(0,-1);
  if (includeBass && suggestion.symbol.match(/^[A-G](?:#{1,2}|b{1,2})?/)?.[0]!==bassName) suggestion.symbol+='/'+bassName;
  return suggestion;
}

export function answerFormats(block) {
  if (!Array.isArray(block.responses)) return [];
  return [...new Set(block.responses)].filter(format=>Object.hasOwn(representations,format) && format!==block.prompt);
}

function playableChord(text,format) {
  const notes=chordNotes(text);
  if (notes.length<2 || notes.length>8) return false;
  if (format!=='keyboard') return true;
  const values=notes.map(noteNumber);
  const floor=Math.max(2,Math.min(4,Math.floor(Math.min(...values)/12)))*12;
  return values.every(note=>note>=floor && note<floor+36);
}

export function triadQuality(text) {
  const notes=chordNotes(text);
  if (notes.length!==3 || new Set(notes.map(note=>(noteNumber(note)+120)%12)).size!==3) return null;
  const suggestion=suggestTriad(text);
  if (suggestion) return suggestion.quality;
  const pitches=notes.map(note=>noteNumber(note)).sort((a,b)=>a-b);
  return pitches.every(pitch=>(pitch-pitches[0])%4===0) ? 'augmented' : null;
}

export function chordItemIssue(block,item) {
  if (block.type===chordTypes[0]) {
    const quality=triadQuality(item?.notes);
    if (!quality) return 'Monte uma tríade maior, menor, diminuta ou aumentada com três notas distintas.';
    if (item.quality && item.quality!==quality) return 'A classificação cadastrada não corresponde às notas da tríade.';
  }
  if (!chordItemReady(block,item)) return 'Preencha a representação inicial e o gabarito de todas as respostas.';
  if (block.criteria?.closed && answerFormats(block).some(format=>{
    if (format==='symbol') return false;
    const pitches=chordNotes(item.answers[format]).map(noteNumber);
    return Math.max(...pitches)-Math.min(...pitches)>=12;
  })) return 'O gabarito em posição fechada deve caber dentro de uma oitava.';
  return '';
}

export function chordItemReady(block,item) {
  if (!item || !(block.prompt==='symbol' ? typeof item.symbol==='string' && item.symbol.trim() : playableChord(item.notes,block.prompt))) return false;
  if (block.type===chordTypes[0]) {
    return block.prompt!=='symbol' && Boolean(item.quality) && item.quality===triadQuality(item.notes) &&
      (!block.nameRequired || typeof item.answers?.symbol==='string' && /[^|\s]/.test(item.answers.symbol));
  }
  const formats=answerFormats(block);
  return formats.length>0 && formats.every(format=>format==='symbol' ?
    typeof item.answers?.symbol==='string' && /[^|\s]/.test(item.answers.symbol) :
    playableChord(item.answers?.[format],format));
}

export function chordActivityError(block) {
  if (!block.body.trim() || !Object.hasOwn(representations,block.prompt) ||
      !['pitch','class','spelling'].includes(block.match) || !Array.isArray(block.items) || !block.items.length ||
      (block.type===chordTypes[1] && (!Array.isArray(block.responses) || answerFormats(block).length!==block.responses.length)) ||
      (block.scratch && (block.prompt==='staff' || answerFormats(block).includes('staff')))) {
    return 'Revise a instrução e os formatos da atividade.';
  }
  for (const [index,item] of block.items.entries()) {
    const issue=chordItemIssue(block,item);
    if (issue) return 'Item '+(index+1)+': '+issue;
    if (item.confirmed!==true) return 'Revise e confirme o gabarito do item '+(index+1)+'.';
  }
  return null;
}
