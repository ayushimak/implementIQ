import cds from '@sap/cds';
const { SELECT } = cds.ql;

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

export default class VendorService extends cds.ApplicationService {
  init() {
    const { Vendors } = this.entities;

    this.on('validate', async () => {
      const vendors = await SELECT.from(Vendors);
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

    return super.init();
  }
};