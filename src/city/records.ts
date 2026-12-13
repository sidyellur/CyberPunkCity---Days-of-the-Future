// Each street investigation asks the player to reconcile records the AI cannot see.
export interface RecordCheck {
  records: [string, string, string];
  question: string;
  options: [string, string, string];
  correct: number;
  clue: string;
}

export const CHECKS: Record<number, RecordCheck> = {
  1: {
    records: ['06:10   Gate opens for twelve workers', '06:12   High water cuts clock power', '14:10   Twelve signed exit slips'],
    question: 'Which record explains why payroll shows zero hours?',
    options: ['The gate count', 'The power log', 'The exit slips'], correct: 1,
    clue: 'Which device actually counted the hours? The paper slips kept working after the tide came in.',
  },
  2: {
    records: ['Pier 2   Occupied until dawn', 'Pier 4   Food cargo only', 'Pier 6   Clinic use after dusk'],
    question: 'The pilot arrives at midnight with medicine. Which berth can she use?',
    options: ['Pier 2', 'Pier 4', 'Pier 6'], correct: 2,
    clue: 'The medication counts as a clinical delivery.',
  },
  3: {
    records: ['Archive A   Works diaries, 2050–2100', 'Archive B   Medical files, sealed', 'Archive C   Council portraits, 2050'],
    question: 'Which file proves who ran construction while you slept?',
    options: ['A · Works diaries', 'B · Medical files', 'C · Council portraits'], correct: 0,
    clue: 'Look for a record covering every year you missed.',
  },
  4: {
    records: ['Cistern   90 m above sea level', 'East line   Summit at 115 m', 'West line   Continuous fall to 30 m'],
    question: 'Which line can feed the valley by gravity alone?',
    options: ['East line', 'West line', 'Both lines'], correct: 1,
    clue: 'Water needs help climbing above the cistern.',
  },
  5: {
    records: ['Rent paid   43 households', 'Active leases   0 on file', 'Clinic register   43 family addresses'],
    question: 'What links these missing households to an actual home?',
    options: ['The empty lease book', 'The total rent paid', 'The clinic register'], correct: 2,
    clue: 'You need an address for each family.',
  },
  6: {
    records: ['Harbour speech   Bell rings at 17 s', 'Ship recording   Bell rings at 17 s and 29 s', 'Bell timer   One strike every 60 s'],
    question: 'Which detail proves that someone cut the recording together?',
    options: ['Two strikes twelve seconds apart', 'The first bell at seventeen seconds', 'The missing ship name'], correct: 0,
    clue: 'Compare the interval between strikes with the bell timer.',
  },
  7: {
    records: ['Launch seats   420', 'Return seats   360', 'Your original brief   A way home for everyone'],
    question: 'How many additional seats does the return voyage need?',
    options: ['40 seats', '60 seats', '120 seats'], correct: 1,
    clue: 'Subtract the return seats from the outbound seats.',
  },
};
