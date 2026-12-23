import fs from 'node:fs';

const N = 500;
const PLAN = {
  duplicate: 20,
  gstin_invalid: 25,
  ifsc_missing: 15,
  ifsc_invalid: 10,
  email_invalid: 15,
  city_alias: 25,
  name_missing: 10
};

let seed = 42;
function rand() {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const digits = (n) => Array.from({ length: n }, () => Math.floor(rand() * 10)).join('');
const letters = (n) => Array.from({ length: n }, () => String.fromCharCode(65 + Math.floor(rand() * 26))).join('');
const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const ALNUM = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
const FIRST = ['Shree', 'Patel', 'Mehta', 'Desai', 'Joshi', 'Shah', 'Trivedi', 'Modi', 'Gandhi', 'Parekh', 'Bhatt', 'Amin'];
const SECOND = ['Traders', 'Foods', 'Steel', 'Pack', 'Textiles', 'Chemicals', 'Logistics', 'Plastics', 'Dyes', 'Engineering'];
const BANKS = ['HDFC', 'SBIN', 'ICIC', 'AXIS', 'KKBK', 'UTIB'];
const CITIES = ['Vadodara', 'Surat', 'Ahmedabad', 'Rajkot', 'Mumbai', 'Pune', 'Bengaluru', 'Chennai', 'Kolkata', 'Delhi'];
const OLD_CITY_NAMES = ['Baroda', 'Bombay', 'Bangalore', 'Madras', 'Calcutta'];

// 1. Build clean vendors
const used = new Set();
const vendors = [];
for (let i = 0; i < N; i++) {
  let gstin;
  do {
    gstin = '24' + letters(5) + digits(4) + letters(1) + pick([...'123456789']) + 'Z' + pick(ALNUM);
  } while (used.has(gstin.slice(0, 14)));
  used.add(gstin.slice(0, 14));
  const name = pick(FIRST) + ' ' + pick(SECOND);
  vendors.push({
    ID: 'V-' + (10001 + i),
    name,
    gstin,
    ifsc: pick(BANKS) + '0' + digits(6),
    city: pick(CITIES),
    email: name.toLowerCase().replace(' ', '.') + (i + 1) + '@example.com'
  });
}

// 2. Decide which rows get which error (each row gets at most one)
const all = [...Array(N).keys()];
const dupTargets = shuffled(all.filter((i) => i >= 100)).slice(0, PLAN.duplicate);
const rest = shuffled(all.filter((i) => !dupTargets.includes(i)));
const assigned = { duplicate: dupTargets };
let cursor = 0;
for (const [type, count] of Object.entries(PLAN)) {
  if (type === 'duplicate') continue;
  assigned[type] = rest.slice(cursor, cursor + count);
  cursor += count;
}
const errorRows = new Set(Object.values(assigned).flat());
const pool = all.filter((i) => !errorRows.has(i));

// 3. Inject the errors and record the answer key
const truth = [];
const flag = (i, field, rule, kind) => truth.push({ vendorID: vendors[i].ID, field, rule, kind });

for (const i of assigned.gstin_invalid) {
  vendors[i].gstin = vendors[i].gstin.slice(0, 14);
  flag(i, 'gstin', 'INVALID_FORMAT', 'gstin_invalid');
}
for (const i of assigned.ifsc_missing) {
  vendors[i].ifsc = '';
  flag(i, 'ifsc', 'MISSING', 'ifsc_missing');
}
for (const i of assigned.ifsc_invalid) {
  vendors[i].ifsc = vendors[i].ifsc.slice(0, 4) + '1' + vendors[i].ifsc.slice(5);
  flag(i, 'ifsc', 'INVALID_FORMAT', 'ifsc_invalid');
}
for (const i of assigned.email_invalid) {
  vendors[i].email = vendors[i].email.replace('@', '');
  flag(i, 'email', 'INVALID_FORMAT', 'email_invalid');
}
for (const i of assigned.city_alias) {
  vendors[i].city = pick(OLD_CITY_NAMES);
  flag(i, 'city', 'INCONSISTENT', 'city_alias');
}
for (const i of assigned.name_missing) {
  vendors[i].name = '';
  flag(i, 'name', 'MISSING', 'name_missing');
}
for (const t of assigned.duplicate) {
  const candidates = pool.filter((s) => s < t);
  if (!candidates.length) throw new Error('No clean source row before ' + t);
  const source = vendors[pick(candidates)];
  vendors[t] = { ...source, ID: vendors[t].ID };
  flag(t, 'gstin', 'DUPLICATE', 'duplicate');
}

// 4. Write the files
const head = 'ID,name,gstin,ifsc,city,email';
const rows = vendors.map((v) => [v.ID, v.name, v.gstin, v.ifsc, v.city, v.email].join(','));
fs.writeFileSync('db/data/implementiq-Vendors.csv', [head, ...rows].join('\n') + '\n');
fs.writeFileSync('test-data/ground-truth.json', JSON.stringify(truth, null, 2));
console.log(`Wrote ${N} vendors and ${truth.length} planted errors`);