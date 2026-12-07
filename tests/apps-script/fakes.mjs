// Offline fakes of the Google services used by apps-script/*.js, plus a vm loader.
// Every call is recorded in env.calls as { api, args }. Nothing here touches the network.
import vm from 'node:vm';
import { readdirSync, readFileSync } from 'node:fs';

const SCRIPT_DIR = new URL('../../apps-script/', import.meta.url);
const REAL_PRICES = readFileSync(new URL('../../data/prices.json', import.meta.url), 'utf8');
const RealDate = Date;

export const DEFAULT_PROPS = {
  GITHUB_TOKEN: 'test-token-not-real',
  GITHUB_REPO: 'owner-x/site-y',
  GITHUB_TOKEN_EXPIRES: '2099-01-01',
  DEV_EMAIL: 'dev@example.com',
  SHEET_ID: '',
  TEMP_FOLDER_ID: 'folder-temp',
};

const bytesOf = (data) => (typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data));
const signed = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));

function colNum(letters) {
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
}

export function createEnv(opts = {}) {
  const env = { calls: [], logs: [], now: new RealDate(opts.now || '2026-12-05T10:00:00Z') };
  const rec = (api, ...args) => env.calls.push({ api, args });
  env.callsOf = (api) => env.calls.filter((c) => c.api === api);
  env.advance = (ms) => { env.now = new RealDate(env.now.getTime() + ms); };

  class FakeDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(env.now.getTime()); else super(...a); }
    static now() { return env.now.getTime(); }
  }

  // ---- Script Properties ----
  env.props = { ...DEFAULT_PROPS, ...(opts.props || {}) };
  for (const k of Object.keys(env.props)) if (env.props[k] === null) delete env.props[k];
  const checkSize = (k, v) => {
    if (Buffer.byteLength(String(v), 'utf8') > 9 * 1024) throw new Error('Property value too large: ' + k);
  };
  const PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => { rec('Props.get', k); return k in env.props ? env.props[k] : null; },
      getProperties: () => { rec('Props.getAll'); return { ...env.props }; },
      setProperty: (k, v) => { rec('Props.set', k, v); checkSize(k, v); env.props[k] = String(v); },
      setProperties: (obj, deleteAll) => {
        rec('Props.setMany', Object.keys(obj));
        for (const k of Object.keys(obj)) checkSize(k, obj[k]);
        if (deleteAll) for (const k of Object.keys(env.props)) delete env.props[k];
        for (const k of Object.keys(obj)) env.props[k] = String(obj[k]);
      },
      deleteProperty: (k) => { rec('Props.delete', k); delete env.props[k]; },
    }),
  };

  // ---- Gmail ----
  env.gmail = { threads: [], sent: [], labels: new Map(), failSend: false, failLabel: 0 };
  let seq = 0;
  const attachmentFake = (spec) => {
    const st = { name: spec.name, type: spec.type, size: spec.size };
    const blob = () => ({
      getName: () => st.name,
      getContentType: () => st.type,
      setContentType(t) { st.type = t; return this; },
      setName(n) { st.name = n; return this; },
      getBytes: () => new Array(Math.min(st.size, 16)).fill(0),
      _size: st.size,
    });
    return { getName: () => st.name, getContentType: () => st.type, getSize: () => st.size, copyBlob: blob };
  };
  // Adds a message in a new thread, or to an existing thread when given as 2nd argument.
  env.addMail = ({ id, subject, from = 'Vendeg <sender@example.com>', date = '2026-12-05T08:30:00Z', body = '', attachments = [] }, existing) => {
    const message = {
      getId: () => id,
      getSubject: () => subject,
      getFrom: () => from,
      getDate: () => new RealDate(date),
      getPlainBody: () => body,
      getAttachments: () => attachments.map(attachmentFake),
    };
    if (existing) { existing._messages.push(message); return existing; }
    const labels = [];
    const thread = {
      getId: () => 'thread-' + id,
      getMessages: () => { rec('Thread.getMessages', id); return thread._messages; },
      addLabel: (l) => {
        rec('Thread.addLabel', id, l.getName());
        if (env.gmail.failLabel > 0) { env.gmail.failLabel--; throw new Error('label failed'); }
        labels.push(l.getName());
      },
      _labels: labels,
      _messages: [message],
    };
    env.gmail.threads.push(thread);
    return thread;
  };
  const GmailApp = {
    search: (q, start, max) => { rec('GmailApp.search', q, start, max); return env.gmail.threads; },
    getUserLabelByName: (n) => { rec('GmailApp.getUserLabelByName', n); return env.gmail.labels.get(n) || null; },
    createLabel: (n) => {
      rec('GmailApp.createLabel', n);
      const l = { getName: () => n };
      env.gmail.labels.set(n, l);
      return l;
    },
    sendEmail: (to, subject, body) => {
      rec('GmailApp.sendEmail', to, subject, body);
      if (env.gmail.failSend) throw new Error('gmail send failed');
      env.gmail.sent.push({ to, subject, body });
    },
  };

  // ---- Mail ----
  env.mail = { sent: [], failIf: null, quota: 100 }; // failIf(options) -> true makes that send throw
  const MailApp = {
    getRemainingDailyQuota: () => env.mail.quota,
    sendEmail: (o) => {
      rec('MailApp.sendEmail', o);
      if (env.mail.failIf && env.mail.failIf(o)) throw new Error('mail failed');
      env.mail.sent.push({ ...o });
    },
  };

  // ---- Drive ----
  env.drive = { failSharing: 0, files: new Map(), folders: new Map([['folder-temp', {}]]) };
  const fileFake = (st) => ({
    getId: () => st.id,
    getName: () => st.name,
    isTrashed: () => st.trashed,
    getDateCreated: () => new RealDate(st.created),
    setSharing: (a, p) => {
      rec('File.setSharing', st.id, a, p);
      if (env.drive.failSharing > 0) { env.drive.failSharing--; throw new Error('sharing failed'); }
      st.sharing = [a, p];
    },
    setTrashed: (t) => { rec('File.setTrashed', st.id, t); st.trashed = t; },
  });
  const folderFake = (id) => ({
    getId: () => id,
    createFile: (blob) => {
      const st = { id: 'file-' + (++seq), folder: id, name: blob.getName(), type: blob.getContentType(), created: env.now.getTime(), trashed: false, sharing: null };
      env.drive.files.set(st.id, st);
      rec('Folder.createFile', id, st.name, st.type);
      return fileFake(st);
    },
    getFiles: () => {
      const list = [...env.drive.files.values()].filter((f) => f.folder === id); // like Drive: trashed children are listed too
      let i = 0;
      return { hasNext: () => i < list.length, next: () => fileFake(list[i++]) };
    },
  });
  const DriveApp = {
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', PRIVATE: 'PRIVATE' },
    Permission: { VIEW: 'VIEW', EDIT: 'EDIT' },
    getFolderById: (id) => {
      rec('DriveApp.getFolderById', id);
      if (!env.drive.folders.has(id)) throw new Error('no folder ' + id);
      return folderFake(id);
    },
    getFileById: (id) => {
      rec('DriveApp.getFileById', id);
      if (!env.drive.files.has(id)) throw new Error('no file ' + id);
      return fileFake(env.drive.files.get(id));
    },
    createFolder: (name) => {
      const id = 'folder-' + (++seq);
      rec('DriveApp.createFolder', name);
      env.drive.folders.set(id, {});
      return folderFake(id);
    },
  };
  env.trashedFiles = () => [...env.drive.files.values()].filter((f) => f.trashed).map((f) => f.id);

  // ---- Fake GitHub behind UrlFetchApp ----
  env.github = {
    files: new Map([
      ['data/gallery.json', { text: '{\n  "items": []\n}\n', sha: 'sha-gallery' }],
      ['data/prices.json', { text: REAL_PRICES, sha: 'sha-prices' }],
    ]),
    requests: [], dispatches: [], puts: [], dispatchStatus: 204,
  };
  env.setGallery = (ids) => {
    const text = JSON.stringify({ items: ids.map((id) => ({ id, caption: '', date: id.slice(0, 10), width: 1, height: 1 })) }, null, 2) + '\n';
    env.github.files.set('data/gallery.json', { text, sha: 'sha-gallery-' + (++seq) });
  };
  const response = (code, text) => ({ getResponseCode: () => code, getContentText: () => text });
  const UrlFetchApp = {
    fetch: (url, o = {}) => {
      const method = String(o.method || 'get').toUpperCase();
      const body = o.payload ? JSON.parse(o.payload) : null;
      rec('UrlFetchApp.fetch', url, method);
      env.github.requests.push({ method, url, headers: o.headers || {}, body, muteHttpExceptions: o.muteHttpExceptions });
      const m = url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)(\/.*)$/);
      if (!m || m[1] !== env.props.GITHUB_REPO) throw new Error('unexpected url ' + url);
      const path = decodeURIComponent(m[2]);
      if (method === 'POST' && path === '/dispatches') {
        const status = env.github.dispatchStatus;
        if (status === 204) env.github.dispatches.push(body);
        return response(status, status === 204 ? '' : JSON.stringify({ message: 'server exploded', debug: 'Bearer ' + env.props.GITHUB_TOKEN }));
      }
      const file = path.match(/^\/contents\/(.+)$/);
      if (file && method === 'GET') {
        const f = env.github.files.get(file[1]);
        if (!f) return response(404, '{"message":"Not Found"}');
        const wrapped = Buffer.from(f.text, 'utf8').toString('base64').replace(/(.{60})/g, '$1\n');
        return response(200, JSON.stringify({ content: wrapped, sha: f.sha, encoding: 'base64' }));
      }
      if (file && method === 'PUT') {
        const existing = env.github.files.get(file[1]);
        if (existing && existing.sha !== body.sha) return response(409, '{"message":"sha mismatch"}');
        const text = Buffer.from(body.content, 'base64').toString('utf8');
        const sha = 'sha-put-' + (++seq);
        env.github.files.set(file[1], { text, sha });
        env.github.puts.push({ path: file[1], text, message: body.message, sha: body.sha });
        return response(200, JSON.stringify({ content: { sha } }));
      }
      return response(404, '{"message":"no route"}');
    },
  };

  // ---- Spreadsheets ----
  env.spreadsheets = new Map();
  // Sheets: a leading apostrophe forces text; unescaped text starting with - + = @ becomes a formula.
  const sheetsText = (v) => {
    if (typeof v !== 'string') return v;
    if (v.startsWith("'")) return v.slice(1);
    return /^[-+=@]/.test(v) ? '#ERROR!' : v;
  };
  const sheetFake = (st) => {
    const lastRow = () => Math.max(1, ...[...st.cells.keys()].map((k) => Number(k.split(',')[0])));
    const isCheckbox = (row, col) => st.validations.some((v) => v.rule.type === 'checkbox' && row >= v.r && row < v.r + v.nr && col >= v.c && col < v.c + v.nc);
    const blank = (row, col) => (isCheckbox(row, col) ? false : '');
    const range = (r, c, nr, nc) => {
      const self = {
        getValues: () => { rec('Range.getValues', st.name, r, c, nr, nc); return Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (st.cells.has(`${r + i},${c + j}`) ? st.cells.get(`${r + i},${c + j}`) : blank(r + i, c + j)))); },
        setValues: (rows) => { rec('Range.setValues', st.name, r, c, rows); rows.forEach((row, i) => row.forEach((v, j) => st.cells.set(`${r + i},${c + j}`, sheetsText(v)))); return self; },
        setValue: (v) => { st.cells.set(`${r},${c}`, v); },
        setDataValidation: (rule) => { rec('Range.setDataValidation', st.name, r, c, nr, nc, rule); st.validations.push({ r, c, nr, nc, rule }); },
        setFontWeight: () => self,
        setWrap: () => self,
        protect: () => {
          const p = { r, c, nr, nc, warningOnly: false, description: '' };
          st.protections.push(p);
          rec('Range.protect', st.name, r, c, nr, nc);
          const prot = { setWarningOnly: (b) => { p.warningOnly = b; return prot; }, setDescription: (d) => { p.description = d; return prot; } };
          return prot;
        },
      };
      return self;
    };
    return {
      getName: () => st.name,
      setName: (n) => { st.name = n; },
      setFrozenRows: () => {},
      setColumnWidth: () => {},
      getRange: (a, b, c, d) => {
        if (typeof a === 'number') return range(a, b, c || 1, d || 1);
        const m = a.match(/^([A-Z]+)(\d+):([A-Z]+)(\d*)$/);
        if (!m) throw new Error('unsupported A1 ' + a);
        const r1 = Number(m[2]);
        const r2 = m[4] ? Number(m[4]) : Math.max(1000, lastRow()); // open-ended: through the sheet's max rows
        return range(r1, colNum(m[1]), Math.max(1, r2 - r1 + 1), colNum(m[3]) - colNum(m[1]) + 1);
      },
      _st: st,
    };
  };
  const newSheetState = (name) => ({ name, cells: new Map(), validations: [], protections: [] });
  const ssFake = (id, st) => ({
    getId: () => id,
    getUrl: () => 'https://sheets.example/' + id,
    getSheets: () => st.sheets.map(sheetFake),
    getSheetByName: (n) => { const s = st.sheets.find((x) => x.name === n); return s ? sheetFake(s) : null; },
    insertSheet: (n) => { const s = newSheetState(n); st.sheets.push(s); return sheetFake(s); },
  });
  env.addSpreadsheet = (id, sheets) => {
    const st = { name: id, sheets: sheets.map(([n, rows]) => {
      const s = newSheetState(n);
      rows.forEach((row, i) => row.forEach((v, j) => s.cells.set(`${i + 1},${j + 1}`, v)));
      if (n === 'Árak') s.validations.push({ r: 2, c: 4, nr: 199, nc: 1, rule: { type: 'checkbox' } });
      return s;
    }) };
    env.spreadsheets.set(id, st);
    return st;
  };
  // Seeds the "Árak" sheet (header + rows) and points SHEET_ID at it.
  env.seedPriceSheet = (rows) => {
    env.addSpreadsheet('sheet-seed', [['Árak', [['Csoport', 'Tétel', 'Ár', '-tól'], ...rows]]]);
    env.props.SHEET_ID = 'sheet-seed';
  };
  const SpreadsheetApp = {
    openById: (id) => {
      rec('SpreadsheetApp.openById', id);
      if (!env.spreadsheets.has(id)) throw new Error('no spreadsheet ' + id);
      return ssFake(id, env.spreadsheets.get(id));
    },
    create: (name) => {
      rec('SpreadsheetApp.create', name);
      const id = 'sheet-' + (++seq);
      const st = { name, sheets: [newSheetState('Sheet1')] };
      env.spreadsheets.set(id, st);
      return ssFake(id, st);
    },
    newDataValidation: () => ({ requireCheckbox() { this.type = 'checkbox'; return this; }, build() { return { type: this.type }; } }),
  };

  // ---- Cache, Lock, Content, Triggers, Utilities ----
  const cache = new Map();
  const CacheService = {
    getScriptCache: () => ({
      get: (k) => { rec('Cache.get', k); const e = cache.get(k); return e && e.until > env.now.getTime() ? e.value : null; },
      put: (k, v, ttl) => { rec('Cache.put', k, ttl); cache.set(k, { value: String(v), until: env.now.getTime() + ttl * 1000 }); },
    }),
  };
  env.lock = { available: true, held: false };
  const LockService = {
    getScriptLock: () => ({
      tryLock: (ms) => { rec('Lock.tryLock', ms); if (env.lock.available) env.lock.held = true; return env.lock.available; },
      releaseLock: () => { rec('Lock.releaseLock'); env.lock.held = false; },
    }),
  };
  const ContentService = {
    MimeType: { JSON: 'JSON', TEXT: 'TEXT' },
    createTextOutput: (text) => ({ text, mime: null, setMimeType(m) { this.mime = m; return this; }, getContent() { return this.text; } }),
  };
  env.triggers = [];
  const ScriptApp = {
    getProjectTriggers: () => env.triggers.map((t) => ({ getHandlerFunction: () => t.fn, _t: t })),
    deleteTrigger: (t) => { rec('ScriptApp.deleteTrigger', t._t.fn); env.triggers.splice(env.triggers.indexOf(t._t), 1); },
    newTrigger: (fn) => {
      const t = { fn, everyMinutes: null };
      const b = { timeBased: () => b, everyMinutes: (n) => { t.everyMinutes = n; return b; }, create: () => { rec('ScriptApp.create', fn, t.everyMinutes); env.triggers.push(t); return t; } };
      return b;
    },
  };
  const Utilities = {
    Charset: { UTF_8: 'UTF_8' },
    base64Encode: (d) => bytesOf(d).toString('base64'),
    base64Decode: (s) => {
      if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('Invalid base64 (whitespace or newline)');
      return signed(Buffer.from(s, 'base64'));
    },
    newBlob: (data, type, name) => ({
      getBytes: () => signed(bytesOf(data)),
      getDataAsString: () => bytesOf(data).toString('utf8'),
      getContentType: () => type || null,
      getName: () => name || null,
    }),
    formatDate: (d, tz, fmt) => {
      if (fmt !== 'yyyy-MM-dd') throw new Error('unsupported format ' + fmt);
      return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    },
  };
  const Session = { getScriptTimeZone: () => 'Europe/Budapest' };
  const swallow = { log: (...a) => env.logs.push(a.join(' ')) };

  const sandbox = {
    Date: FakeDate, console: swallow, Logger: swallow,
    PropertiesService, GmailApp, MailApp, DriveApp, UrlFetchApp, SpreadsheetApp,
    CacheService, LockService, ContentService, ScriptApp, Utilities, Session,
  };
  env.ctx = vm.createContext(sandbox);
  for (const f of readdirSync(SCRIPT_DIR).filter((n) => n.endsWith('.js')).sort()) {
    vm.runInContext(readFileSync(new URL(f, SCRIPT_DIR), 'utf8'), env.ctx, { filename: 'apps-script/' + f });
  }
  return env;
}
