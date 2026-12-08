#!/usr/bin/env node
// Használat:
//   node scripts/process-upload.mjs --payload <file.json>
//   node scripts/process-upload.mjs --local <file> --id <id> --date <YYYY-MM-DD> [--caption <text>]
// Stdout: pontosan egy sor: JSON.stringify({ added, failed }). A naplók stderr-re mennek.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';
import { processUploads } from './lib/images.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.heic': 'image/heic', '.heif': 'image/heif' };

function usage(msg) {
  console.error(msg);
  console.error('Usage: process-upload.mjs --payload <file.json> | --local <file> --id <id> --date <YYYY-MM-DD> [--caption <text>]');
  process.exit(2);
}

let values;
try {
  ({ values } = parseArgs({
    options: { payload: { type: 'string' }, local: { type: 'string' }, id: { type: 'string' }, date: { type: 'string' }, caption: { type: 'string' } },
    strict: true,
  }));
} catch (e) {
  usage(e.message);
}

try {
  let result;
  if (values.payload) {
    if (values.local) usage('--payload and --local are exclusive');
    const payload = JSON.parse(await readFile(values.payload, 'utf8'));
    if (!payload || !Array.isArray(payload.uploads)) usage('payload needs an "uploads" array');
    result = await processUploads(payload.uploads, { root });
  } else if (values.local) {
    if (!values.id || !values.date) usage('--local needs --id and --date');
    const data = await readFile(values.local);
    const mime = MIME[extname(values.local).toLowerCase()] || 'application/octet-stream';
    const fetchImpl = async () => new Response(data, { status: 200, headers: { 'content-type': mime } });
    result = await processUploads(
      [{ id: values.id, url: 'https://local.invalid/file', mime, caption: values.caption ?? '', date: values.date, time: new Date().toISOString() }],
      { root, fetchImpl }
    );
  } else {
    usage('missing --payload or --local');
  }
  console.log(JSON.stringify(result));
} catch (e) {
  console.error(e);
  process.exit(1);
}
