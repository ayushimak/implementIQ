import cds from '@sap/cds';
const { SELECT } = cds.ql;

try { process.loadEnvFile(); } catch { /* no .env file found */ }

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REQUIRED = ['name', 'gstin', 'ifsc', 'city', 'email'];
const CITY_ALIASES = {
  baroda: 'Vadodara',
  bombay: 'Mumbai',
  bangalore: 'Bengaluru',
  madras: 'Chennai',
  calcutta: 'Kolkata'
};

function findIssues(vendors) {
  const issues = [];
  const add = (v, field, rule, severity, message, suggestion) =>
    issues.push({ vendorID: v.ID, field, rule, severity, message, suggestion });
  const seen = {};

  for (const v of vendors) {
    for (const f of REQUIRED) {
      if (!v[f] || !String(v[f]).trim()) {
        add(v, f, 'MISSING', 'Medium', `${f} is empty`, `Request ${f} from the vendor`);
      }
    }

    if (v.gstin && !GSTIN.test(v.gstin.trim())) {
      add(v, 'gstin', 'INVALID_FORMAT', 'High',
        'GSTIN does not match the 15-character official format',
        'Correct it using the vendor GST certificate');
    }
    if (v.ifsc && !IFSC.test(v.ifsc.trim())) {
      add(v, 'ifsc', 'INVALID_FORMAT', 'Medium',
        'IFSC must be 4 letters, a zero, then 6 characters',
        'Verify the code with the vendor bank details');
    }
    if (v.email && !EMAIL.test(v.email.trim())) {
      add(v, 'email', 'INVALID_FORMAT', 'Low',
        'Email address is not valid', 'Correct the email address');
    }

    if (v.gstin && v.gstin.trim()) {
      const key = v.gstin.trim().toUpperCase();
      if (seen[key]) {
        add(v, 'gstin', 'DUPLICATE', 'High',
          `Same GSTIN as vendor ${seen[key]}`, `Merge with ${seen[key]}`);
      } else {
        seen[key] = v.ID;
      }
    }

    const alias = CITY_ALIASES[(v.city || '').trim().toLowerCase()];
    if (alias) {
      add(v, 'city', 'INCONSISTENT', 'Low',
        `"${v.city}" is an old or non-standard city name`, `Standardize to ${alias}`);
    }
  }
  return issues;
}

export default class VendorService extends cds.ApplicationService {
  init() {
    const { Vendors } = this.entities;

    this.on('validate', async () => {
      const vendors = await SELECT.from(Vendors);
      const issues = findIssues(vendors);
      const affected = new Set(issues.map(i => i.vendorID));
      const total = vendors.length;
      const cleanCount = total - affected.size;
      return {
        total,
        issueCount: issues.length,
        cleanCount,
        readiness: total ? Math.round((cleanCount / total) * 100) : 0,
        issues
      };
    });

    this.on('suggestFix', async (req) => {
      const { vendorID, field } = req.data;
      const key = process.env.GEMINI_API_KEY;
      const model = process.env.GEMINI_MODEL;
      if (!key || !model) {
        return req.reject(500, 'Set GEMINI_API_KEY and GEMINI_MODEL in the .env file, then restart cds watch');
      }

      const vendors = await SELECT.from(Vendors);
      const vendor = vendors.find(v => v.ID === vendorID);
      if (!vendor) return req.reject(404, `Vendor ${vendorID} not found`);
      const issue = findIssues(vendors).find(i => i.vendorID === vendorID && i.field === field);
      if (!issue) return req.reject(404, `No issue found for ${vendorID} / ${field}`);

      const prompt =
        'You help clean SAP vendor master data before an S/4HANA migration in India.\n' +
        `Vendor record: ${JSON.stringify(vendor)}\n` +
        `Problem found by a rule: field "${field}" - ${issue.message}\n` +
        'Reply with JSON only: {"suggestion": "<corrected value, or empty string if it cannot be known>", ' +
        '"explanation": "<one short sentence>"}.\n' +
        'Never invent GSTIN numbers, bank codes or email addresses. If the correct value cannot be ' +
        'derived from the record, leave suggestion empty and say what to request from the vendor.';

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );
      if (!res.ok) {
        const t = await res.text();
        return req.reject(502, `AI service answered ${res.status}: ${t.slice(0, 200)}`);
      }
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      let parsed;
      try { parsed = JSON.parse(text); }
      catch { parsed = { suggestion: '', explanation: text.slice(0, 200) }; }

      return {
        vendorID,
        field,
        suggestion: parsed.suggestion || '',
        explanation: parsed.explanation || ''
      };
    });

    return super.init();
  }
}