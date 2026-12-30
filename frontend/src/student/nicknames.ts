const FIRST = ['Chaqqon', 'Tezkor', 'Botir', 'Aqlli', 'Quvnoq', 'Zukko', 'Epchil', 'Dovyurak', 'Sinchkov', 'Shijoatli', 'Kuchli', 'Sokin'];
const SECOND = ['tulki', 'lochin', 'kiyik', 'boyqush', 'delfin', 'burgut', 'olmaxon', 'yulduz', 'sayyoh', 'qoplon', 'kaptar', 'ustoz'];

const pick = (words: string[]) => words[Math.floor(Math.random() * words.length)];

/** "Chaqqon tulki": 144 xil, hammasi 20 belgidan qisqa. */
export function randomNickname(previous: string): string {
  const name = `${pick(FIRST)} ${pick(SECOND)}`;
  return name === previous ? randomNickname(previous) : name;
}
