/**
 * Workaround for mongodb driver metadata issue in some Node/Jest environments:
 * "Missing required sub-document 'driver' in the client metadata document"
 *
 * Idempotent: safe to run multiple times.
 */
const fs = require('fs');
const path = require('path');

const target = path.join(__dirname, '..', '..', 'node_modules', 'mongodb', 'lib', 'cmap', 'handshake', 'client_metadata.js');
if (!fs.existsSync(target)) {
  console.log('[patch-mongodb-client-metadata] skipped (file not found)');
  process.exit(0);
}

const src = fs.readFileSync(target, 'utf8');
const marker = "return { driver: { name: 'nodejs', version: NODE_DRIVER_VERSION || '7.0.0' }, os: { type: process.platform || 'linux' }, platform: 'Node.js' };";
if (src.includes(marker)) {
  console.log('[patch-mongodb-client-metadata] already applied');
  process.exit(0);
}

const needle = "async function makeClientMetadata(driverInfoList, { appName = '', runtime }) {";
if (!src.includes(needle)) {
  console.error('[patch-mongodb-client-metadata] expected function signature not found; skipping safely');
  process.exit(0);
}

const patched = src.replace(needle, `${needle}\n    ${marker}`);
if (patched === src) {
  console.error('[patch-mongodb-client-metadata] patch failed; skipping safely');
  process.exit(0);
}

fs.writeFileSync(target, patched);
console.log('[patch-mongodb-client-metadata] patched');
