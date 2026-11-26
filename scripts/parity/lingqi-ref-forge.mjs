// Minimal node-forge shim for the read-only Lingqi reference import.
// The reference core only uses forge.md.sha256.create().update(str,'utf8').digest().toHex().
// Kept local so scripts/parity never installs packages or touches the reference checkout.
import { createHash } from 'node:crypto';

export const md = {
  sha256: {
    create() {
      const chunks = [];
      return {
        update(input, _encoding) {
          chunks.push(String(input));
          return this;
        },
        digest() {
          const hex = createHash('sha256').update(chunks.join(''), 'utf8').digest('hex');
          return { toHex: () => hex };
        },
      };
    },
  },
};
