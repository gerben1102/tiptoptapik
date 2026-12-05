import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { serve } from '../scripts/serve.mjs';

// Sends raw bytes and resolves with everything the server sends back before it closes the connection.
function rawRequest(url, text) {
  const { hostname, port } = new URL(url);
  return new Promise((resolve, reject) => {
    let data = '';
    const socket = net.connect(Number(port), hostname, () => socket.write(text));
    socket.setEncoding('latin1');
    socket.setTimeout(5000, () => socket.destroy(new Error('no response within 5 s')));
    socket.on('data', (chunk) => { data += chunk; });
    socket.on('end', () => resolve(data));
    socket.on('error', reject);
  });
}

test('an unparsable request target gets 400 and the server keeps serving', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttt-serve-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!DOCTYPE html><title>ok</title>');
  const server = await serve(dir);
  try {
    // A Host header is included so Node's own missing-Host check (also a 400) does not answer instead.
    const response = await rawRequest(server.url, 'GET http://[ HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n');
    assert.match(response, /^HTTP\/1\.1 400 /);
    const res = await fetch(server.url);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /<title>ok<\/title>/);
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
