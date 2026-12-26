// Verifica senza dipendenze il calendario della sfida quotidiana.
// Uso: node scripts/verify-daily-calendar.cjs [AAAA-MM-GG]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bankMatch = html.match(/^const questions=(\[.*\]);\r?$/m);
const calendarMatch = html.match(/const dailyCalendar='([^']+)'/);
assert(bankMatch && calendarMatch, 'Banca domande o calendario non trovati');
const bank = JSON.parse(bankMatch[1]);
const calendar = calendarMatch[1].split(';').map(row => row.split(','));
const start = Date.UTC(2026, 10, 17);
const dateAt = i => new Date(start + i * 864e5).toISOString().slice(0, 10);
const today = process.argv[2] || new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Rome'
}).format(new Date());
assert(/^\d{4}-\d{2}-\d{2}$/.test(today) &&
  Number.isFinite(Date.parse(today + 'T00:00:00Z')) &&
  new Date(today + 'T00:00:00Z').toISOString().slice(0, 10) === today,
  'Data non valida (AAAA-MM-GG)');
const sports = ['calcio', 'tennis', 'basket', 'ciclismo', 'formula1', 'olimpiadi'];
const levels = ['medio', 'medio', 'difficile', 'difficile', 'esperto'];
const byId = new Map(bank.map(q => [q.id, q]));
assert.equal(byId.size, bank.length, 'ID duplicati nella banca');
const dates = [];
const expected = [];
for (const [i, row] of calendar.entries()) {
  const date = dateAt(i);
  if (date < today) continue; // Le sfide storiche restano intatte.
  const qs = row.map(id => byId.get(id));
  assert.equal(row.length, 5, date + ': servono cinque domande');
  assert.equal(new Set(row).size, 5, date + ': ID duplicati');
  assert(qs.every(Boolean), date + ': ID non presente in banca');
  assert(qs.every(q => (q.format || 'classica') === 'classica' &&
    !q.photo && Array.isArray(q.a) && sports.includes(q.cat)),
  date + ': domanda non adatta');
  assert.equal(new Set(qs.map(q => q.cat)).size, 5, date + ': sport duplicati');
  assert.deepEqual(qs.map(q => q.level), levels, date + ': difficoltà errate');
  dates.push(date);
  expected.push(row);
}
assert(dates.length > 0, 'Non ci sono più date congelate da verificare');

// Esegue la funzione di selezione effettiva del sito, non una seconda implementazione.
const from = html.indexOf('const dailyStart=');
const to = html.indexOf('function dailyNumber(', from);
assert(from >= 0 && to > from, 'Selettore delle sfide non trovato');
const selector = new vm.Script(html.slice(from, to) +
  '\nJSON.stringify(dates.map(date => dailyQuestions(date).map(q => q.id)));');
const select = questions => JSON.parse(selector.runInNewContext({questions, dates}, {timeout: 30000}));
assert.deepEqual(select(bank), expected, 'La selezione non corrisponde al calendario');
const additions = sports.flatMap(cat => [...new Set(levels)].map(level => ({
  id: '__test_daily_' + cat + '_' + level, cat, level,
  format: 'classica', q: 'Test', a: ['A', 'B', 'C', 'D'], ok: 0
})));
assert(additions.every(q => !byId.has(q.id)), 'ID dei test già presente');
assert.deepEqual(select([...bank, ...additions]), expected,
  'Aggiungere domande non deve cambiare le sfide congelate');
console.log('OK: ' + dates.length + ' sfide congelate, cinque domande ciascuna; aggiunte alla banca senza variazioni.');
