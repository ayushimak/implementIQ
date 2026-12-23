import fs from 'node:fs';

const truth = JSON.parse(fs.readFileSync('test-data/ground-truth.json', 'utf8'));

const t0 = performance.now();
const res = await fetch('http://localhost:4004/odata/v4/vendor/validate()');
if (!res.ok) {
  console.error('API answered', res.status, '- is cds watch running?');
  process.exit(1);
}
const data = await res.json();
const ms = Math.round(performance.now() - t0);

const key = (x) => `${x.vendorID}|${x.field}|${x.rule}`;
const expected = new Set(truth.map(key));
const found = new Set(data.issues.map(key));
const hits = [...found].filter((x) => expected.has(x));
const falseAlarms = [...found].filter((x) => !expected.has(x));
const missed = [...expected].filter((x) => !found.has(x));

console.log(`Vendors checked:        ${data.total}`);
console.log(`Planted errors:         ${expected.size}`);
console.log(`Issues reported:        ${found.size}`);
console.log(`Correctly found:        ${hits.length}`);
console.log(`False alarms:           ${falseAlarms.length}`);
console.log(`Missed:                 ${missed.length}`);
console.log(`Recall:                 ${((hits.length / expected.size) * 100).toFixed(1)}%`);
console.log(`Precision:              ${((hits.length / found.size) * 100).toFixed(1)}%`);
console.log(`Readiness reported:     ${data.readiness}%`);
console.log(`validate() round trip:  ${ms} ms`);

console.log('\nBy error type (found / planted):');
const kinds = [...new Set(truth.map((t) => t.kind))];
for (const kind of kinds) {
  const items = truth.filter((t) => t.kind === kind);
  const got = items.filter((t) => found.has(key(t))).length;
  console.log(`  ${kind.padEnd(15)} ${got} / ${items.length}`);
}
if (falseAlarms.length) console.log('\nFirst false alarms:', falseAlarms.slice(0, 5));
if (missed.length) console.log('\nFirst misses:', missed.slice(0, 5));