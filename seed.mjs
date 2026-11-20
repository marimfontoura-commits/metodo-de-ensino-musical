const staffContent = {
  clef: 'treble',
  timeSignature: { numerator: 4, denominator: 4 },
  measures: [{
    id: 'compasso-1',
    events: ['C', 'D', 'E', 'G'].map((step, index) => ({
      id: 'nota-' + index, type: 'note', step, octave: 4, accidental: 'none', duration: 'quarter'
    }))
  }]
};
const piano = {
  id: 'piano-demonstracao', type: 'piano',
  content: { mode: 'display', firstNote: 'C4', octaveCount: 1, highlightedNoteIds: ['C4','D4','E4','G4'], showNoteNames: true },
  settings: { learnerRole: 'support', interactionMode: 'explore' }
};
const staff = {
  id: 'pauta-demonstracao', type: 'staff', content: staffContent,
  settings: { learnerInteraction: 'disabled', interactionMode: 'static', playbackEnabledForLearner: true, tempoBpm: 80 }
};
const answer = {
  id: 'pauta-resposta', type: 'staff', content: staffContent,
  settings: {
    learnerInteraction: 'interactive-response', interactionMode: 'mark-beats',
    expectedBeatMarkers: [{ measureId: 'compasso-1', offsetUnits: 4 }],
    requiredMarkerCount: 1, markerCountRule: 'exact', showMarkerCounter: true
  }
};
const quiz = {
  id: 'questao-compasso', type: 'quiz', settings: {},
  content: {
    questionType: 'interactive-response',
    prompt: 'Marque o início do segundo tempo do compasso.',
    responseBlockId: answer.id,
    options: [],
    successFeedback: 'Isso! O segundo tempo começa junto da segunda nota do compasso.',
    errorFeedback: 'Tente novamente. Procure a posição em que começa a segunda nota.'
  }
};

export const initialCourse = [{
  id: 'ritmo',
  title: 'Ritmo',
  materials: [{
    id: 'pulso-e-compasso',
    title: 'Pulso e compasso',
    published: true,
    blocks: [
      { type: 'Texto', body: 'O pulso é a batida regular que você pode acompanhar com palmas. Em um compasso de 4/4, conte quatro tempos antes de voltar ao 1. Experimente no piano as notas Dó, Ré, Mi e Sol.' },
      { type: 'Piano', body: '', music: [piano] },
      { type: 'Texto', body: 'Ouça as quatro notas na pauta e conte 1, 2, 3, 4. Cada nota deste exemplo dura um tempo.' },
      { type: 'Pauta musical', body: '', music: [staff] },
      { type: 'Divisor', body: '' },
      { type: 'Questão musical', body: '', music: [quiz, answer] }
    ]
  }]
}];
