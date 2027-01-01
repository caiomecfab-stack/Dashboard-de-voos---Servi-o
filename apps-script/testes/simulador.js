/**
 * Simulador (bem simplificado) dos serviços do Google Apps Script, para testar o servidor e o painel
 * fora do Google: planilhas, Drive, propriedades, cache, travas, relógio.
 * Uso: node apps-script/testes/rodar.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RAIZ = path.join(__dirname, '..');
const ARQUIVOS = ['00_COMUM.gs', '10_BANCO.gs', '20_PAINEL_WEBAPP.gs', '30_PAINEL_PLANILHA.gs', '40_RELA_AGENDA.gs'];

// ---------------------------------------------------------------- relógio
const T = { now: Date.UTC(2026, 11, 16, 13, 0, 0) };
const RealDate = Date;
class FDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(T.now); else super(...a); }
  static now() { return T.now; }
}

const pad2 = n => String(n).padStart(2, '0');
function fmtData(d, p) {
  d = new RealDate(d.getTime());
  const M = { yyyy: d.getFullYear(), yy: String(d.getFullYear()).slice(2), MM: pad2(d.getMonth() + 1), dd: pad2(d.getDate()), HH: pad2(d.getHours()), mm: pad2(d.getMinutes()), ss: pad2(d.getSeconds()) };
  let out = '', i = 0;
  while (i < p.length) {
    if (p[i] === "'") { const j = p.indexOf("'", i + 1); out += p.slice(i + 1, j); i = j + 1; continue; }
    const k = ['yyyy', 'yy', 'MM', 'dd', 'HH', 'mm', 'ss'].find(t => p.startsWith(t, i));
    if (k) { out += M[k]; i += k.length; } else { out += p[i]; i++; }
  }
  return out;
}
function exibir(v, fmt) {
  if (v === null || v === undefined) return '';
  // máscara numérica do tipo 000"."000"."000"-"00 (como a do CPF nas relações)
  if (typeof v === 'number' && fmt && fmt !== '@' && (fmt.replace(/"[^"]*"|\\./g, '').match(/0/g) || []).length >= 9) {
    const zeros = fmt.replace(/"[^"]*"|\\./g, '').match(/0/g).length, d = String(Math.round(v)).padStart(zeros, '0');
    let i = 0; return fmt.replace(/"([^"]*)"|\\(.)|0|./g, (m, q, e) => q !== undefined ? q : e !== undefined ? e : m === '0' ? d[i++] : m);
  }
  if (v instanceof RealDate) return fmtData(v, 'dd/MM/yyyy');
  return String(v);
}

// ---------------------------------------------------------------- planilhas
let ID_SEQ = 1;
class Planilha {   // uma aba
  constructor(ss, nome, linhas, colunas, gid) {
    this.ss = ss; this.nome = nome; this.gid = gid == null ? ID_SEQ++ : gid;
    this.maxR = linhas || 1000; this.maxC = colunas || 26;
    this.v = {}; this.f = {}; this.nota = {}; this.cor = {}; this.fundo = {}; this.oculta = {}; this.fmt = {}; this.linOculta = {};
  }
  k(r, c) { return r + ',' + c; }
  get(r, c) { const x = this.v[this.k(r, c)]; return x === undefined ? '' : x; }
  set(r, c, x) {
    if (r > this.maxR) this.maxR = r; if (c > this.maxC) this.maxC = c;
    if (x === '' || x === null || x === undefined) delete this.v[this.k(r, c)]; else this.v[this.k(r, c)] = x;
    delete this.f[this.k(r, c)];
    this.ss.mexeu();
  }
  getName() { return this.nome; } setName(n) { this.nome = n; return this; }
  getSheetId() { return this.gid; } getParent() { return this.ss; }
  getMaxRows() { return this.maxR; } getMaxColumns() { return this.maxC; }
  getLastRow() { let m = 0; Object.keys(this.v).forEach(k => { const r = +k.split(',')[0]; if (r > m) m = r; }); return m; }
  getLastColumn() { let m = 0; Object.keys(this.v).forEach(k => { const c = +k.split(',')[1]; if (c > m) m = c; }); return m; }
  getRange(a, b, c, d) {
    if (typeof a === 'string') {
      const m = a.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
      const col = s => s.split('').reduce((x, ch) => x * 26 + ch.charCodeAt(0) - 64, 0);
      const r1 = +m[2], c1 = col(m[1]), r2 = m[3] ? +m[4] : r1, c2 = m[3] ? col(m[3]) : c1;
      return new Intervalo(this, r1, c1, r2 - r1 + 1, c2 - c1 + 1);
    }
    return new Intervalo(this, a, b, c || 1, d || 1);
  }
  getDataRange() { return new Intervalo(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  deslocarLinhas(apos, n) {   // insere n linhas depois da linha "apos" (positivo) ou apaga (negativo)
    const mover = (obj) => {
      const novo = {};
      Object.keys(obj).forEach(k => {
        const [r, c] = k.split(',').map(Number);
        if (n > 0) novo[(r > apos ? r + n : r) + ',' + c] = obj[k];
        else { const ini = apos + 1, fim = apos - n; if (r >= ini && r <= fim) return; novo[(r > fim ? r + n : r) + ',' + c] = obj[k]; }
      });
      return novo;
    };
    this.v = mover(this.v); this.f = mover(this.f); this.nota = mover(this.nota); this.cor = mover(this.cor); this.fundo = mover(this.fundo);
    this.fmt = mover(this.fmt);
    const lo = {}; Object.keys(this.linOculta).forEach(k => { const r = +k;
      if (n > 0) lo[r > apos ? r + n : r] = 1; else { const fim = apos - n; if (r > apos && r <= fim) return; lo[r > fim ? r + n : r] = 1; } });
    this.linOculta = lo;
    // como o Sheets: referências de linha das fórmulas acompanham (um intervalo que contém a inserção cresce)
    if (n > 0) Object.keys(this.f).forEach(k => { this.f[k] = String(this.f[k]).replace(/([A-Z]+)(\d+)/g, (m, c, r) => c + (+r > apos ? +r + n : +r)); });
    this.maxR += n; this.ss.mexeu();
  }
  insertRowsAfter(r, n) { this.deslocarLinhas(r, n); return this; }
  deleteRows(r, n) { this.deslocarLinhas(r - 1, -n); return this; }
  insertColumnAfter() { this.maxC++; return this; }
  /** cópia da aba no mesmo arquivo (Sheet.copyTo) */
  copyTo(ss) {
    const a = new Planilha(ss, 'Cópia de ' + this.nome, this.maxR, this.maxC);
    ['v', 'f', 'nota', 'cor', 'fundo', 'oculta', 'fmt', 'linOculta', 'val'].forEach(k => { a[k] = Object.assign({}, this[k]); });
    ss.abas.push(a); ss.mexeu(); return a;
  }
  getFilter() { return null; }
  showRows(r, n) { for (let i = 0; i < (n || 1); i++) delete this.linOculta[r + i]; return this; }
  hideRows(r, n) { for (let i = 0; i < (n || 1); i++) this.linOculta[r + i] = 1; return this; }
  isRowHiddenByUser(r) { return !!this.linOculta[r]; }
  isRowHiddenByFilter() { return false; } setTabColor() { return this; } hideSheet() { return this; }
  insertColumnsAfter(c, n) { this.maxC += n; return this; }
  hideColumns(c, n) { for (let i = 0; i < (n || 1); i++) this.oculta[c + i] = 1; return this; }
  isColumnHiddenByUser(c) { return !!this.oculta[c]; }
  setColumnWidth() { return this; }
  createTextFinder(t) { return this.getRange(1, 1, this.maxR, this.maxC).createTextFinder(t); }
  /** auxiliar dos testes: move a linha a para a posição b (como arrastar na planilha) */
  moverLinha(a, b) {
    const W = this.maxC, guard = {};
    for (let c = 1; c <= W; c++) guard[c] = [this.get(a, c), this.nota[this.k(a, c)], this.cor[this.k(a, c)], this.fundo[this.k(a, c)]];
    if (a < b) { for (let r = a; r < b; r++) for (let c = 1; c <= W; c++) this.copiarCelula(r + 1, c, r, c); }
    else { for (let r = a; r > b; r--) for (let c = 1; c <= W; c++) this.copiarCelula(r - 1, c, r, c); }
    for (let c = 1; c <= W; c++) { this.set(b, c, guard[c][0]); this.nota[this.k(b, c)] = guard[c][1]; this.cor[this.k(b, c)] = guard[c][2]; this.fundo[this.k(b, c)] = guard[c][3]; }
  }
  copiarCelula(r1, c1, r2, c2) { this.set(r2, c2, this.get(r1, c1)); this.nota[this.k(r2, c2)] = this.nota[this.k(r1, c1)]; this.cor[this.k(r2, c2)] = this.cor[this.k(r1, c1)]; this.fundo[this.k(r2, c2)] = this.fundo[this.k(r1, c1)]; }
}

class Intervalo {
  constructor(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  mapa(fn) { const o = []; for (let i = 0; i < this.nr; i++) { const l = []; for (let j = 0; j < this.nc; j++) l.push(fn(this.r + i, this.c + j)); o.push(l); } return o; }
  getValues() { return this.mapa((r, c) => this.sh.get(r, c)); }
  getDisplayValues() { return this.mapa((r, c) => exibir(this.sh.get(r, c), this.sh.fmt[this.sh.k(r, c)])); }
  getFormulas() { return this.mapa((r, c) => this.sh.f[this.sh.k(r, c)] || ''); }
  getValue() { return this.sh.get(this.r, this.c); }
  getDisplayValue() { return exibir(this.sh.get(this.r, this.c), this.sh.fmt[this.sh.k(this.r, this.c)]); }
  getNumberFormat() { return this.sh.fmt[this.sh.k(this.r, this.c)] || '0.###############'; }
  getNumberFormats() { return this.mapa((r, c) => this.sh.fmt[this.sh.k(r, c)] || '0.###############'); }
  getFormula() { return this.sh.f[this.sh.k(this.r, this.c)] || ''; }
  setValues(m) { m.forEach((l, i) => l.forEach((x, j) => this.sh.set(this.r + i, this.c + j, x))); return this; }
  setValue(x) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh.set(this.r + i, this.c + j, x); return this; }
  setFormula(f) { this.sh.f[this.sh.k(this.r, this.c)] = f; return this; }
  setFormulas(m) { m.forEach((l, i) => l.forEach((x, j) => { this.sh.f[this.sh.k(this.r + i, this.c + j)] = x; })); return this; }
  clearContent() { return this.setValue(''); }
  getNote() { return this.sh.nota[this.sh.k(this.r, this.c)] || ''; }
  setNote(n) { this.sh.nota[this.sh.k(this.r, this.c)] = n; return this; }
  setFontColor(x) { this.sh.cor[this.sh.k(this.r, this.c)] = x; return this; }
  setFontWeight() { return this; }
  setNumberFormat(x) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh.fmt[this.sh.k(this.r + i, this.c + j)] = x; return this; } setHorizontalAlignment() { return this; }
  setBackground(x) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh.fundo[this.sh.k(this.r + i, this.c + j)] = x; this.sh.ss.mexeu(); return this; }
  setBackgrounds(m) { m.forEach((l, i) => l.forEach((x, j) => { this.sh.fundo[this.sh.k(this.r + i, this.c + j)] = x; })); return this; }
  getBackgrounds() { return this.mapa((r, c) => this.sh.fundo[this.sh.k(r, c)] || '#ffffff'); }
  getBackground() { return this.sh.fundo[this.sh.k(this.r, this.c)] || '#ffffff'; }
  getNotes() { return this.mapa((r, c) => this.sh.nota[this.sh.k(r, c)] || ''); }
  setBorder() { return this; }
  getHorizontalAlignments() { return this.mapa(() => 'center'); }
  getRow() { return this.r; } getColumn() { return this.c; } getNumRows() { return this.nr; } getNumColumns() { return this.nc; }
  getLastRow() { return this.r + this.nr - 1; } getLastColumn() { return this.c + this.nc - 1; }
  getCell(i, j) { return new Intervalo(this.sh, this.r + i - 1, this.c + j - 1, 1, 1); }
  getSheet() { return this.sh; }
  isPartOfMerge() { return false; } getMergedRanges() { return []; } merge() { return this; } breakApart() { return this; }
  getDataValidation() { const v = (this.sh.val || {})[this.sh.k(this.r, this.c)]; return v ? { getCriteriaType: () => v } : null; }
  getDataValidations() { return this.mapa(() => null); }
  insertCheckboxes() { this.sh.val = this.sh.val || {}; for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh.val[this.sh.k(this.r + i, this.c + j)] = 'CHECKBOX'; return this; }
  copyTo(dest, tipo) {   // PASTE_VALUES (3): valores; PASTE_FORMAT (1): cor de fundo
    if (!dest || !dest.sh) return this;
    for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) {
      const r1 = this.r + i, c1 = this.c + j, r2 = dest.r + i, c2 = dest.c + j;
      if (tipo === 3) dest.sh.set(r2, c2, this.sh.get(r1, c1));
      if (tipo === 1) { const f = this.sh.fundo[this.sh.k(r1, c1)]; if (f) dest.sh.fundo[dest.sh.k(r2, c2)] = f; else delete dest.sh.fundo[dest.sh.k(r2, c2)];
        const nf = this.sh.fmt[this.sh.k(r1, c1)]; if (nf) dest.sh.fmt[dest.sh.k(r2, c2)] = nf; else delete dest.sh.fmt[dest.sh.k(r2, c2)]; }
    }
    return this;
  }
  clearDataValidations() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) if (this.sh.val) delete this.sh.val[this.sh.k(this.r + i, this.c + j)]; return this; }
  setRichTextValue(rt) { this.sh.set(this.r, this.c, rt.texto); this.sh.link = this.sh.link || {}; this.sh.link[this.sh.k(this.r, this.c)] = rt.url; return this; }
  createTextFinder(t) {
    const it = this; const o = { inteira: false, re: false, caixa: false };
    const api = {
      matchEntireCell(b) { o.inteira = b; return api; }, matchCase(b) { o.caixa = b; return api; },
      useRegularExpression(b) { o.re = b; return api; },
      findNext() {
        for (let i = 0; i < it.nr; i++) for (let j = 0; j < it.nc; j++) {
          const s = exibir(it.sh.get(it.r + i, it.c + j));
          let ok;
          if (o.re) ok = new RegExp(t, o.caixa ? '' : 'i').test(s);
          else if (o.inteira) ok = o.caixa ? s === t : s.toLowerCase() === String(t).toLowerCase();
          else ok = o.caixa ? s.includes(t) : s.toLowerCase().includes(String(t).toLowerCase());
          if (ok) return new Intervalo(it.sh, it.r + i, it.c + j, 1, 1);
        }
        return null;
      }
    };
    return api;
  }
}

class Arquivo {   // planilha inteira (Spreadsheet + File do Drive)
  constructor(nome) { this.id = 'f' + (ID_SEQ++); this.nome = nome; this.abas = []; this.lixo = false; this.desc = ''; this.atual = T.now; }
  mexeu() { this.atual = T.now; }
  toast(m, t) { (this.toasts = this.toasts || []).push((t || '') + ': ' + m); }
  getId() { return this.id; } getName() { return this.nome; } rename(n) { this.nome = n; } setName(n) { this.nome = n; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
  getSheets() { return this.abas; }
  getSheetByName(n) { return this.abas.find(a => a.nome === n) || null; }
  deleteSheet(a) { this.abas = this.abas.filter(x => x !== a); this.mexeu(); }
  insertSheet(n) { const a = new Planilha(this, n, 1000, 26); this.abas.push(a); return a; }
  isTrashed() { return this.lixo; } setTrashed(b) { this.lixo = b; }
  getLastUpdated() { return new FDate(this.atual); }
  getDescription() { return this.desc; } setDescription(d) { this.desc = d; }
  getMimeType() { return 'application/vnd.google-apps.spreadsheet'; }
  getDateCreated() { return new FDate(0); }
}

// ---------------------------------------------------------------- ambiente
function novoAmbiente() {
  const arquivos = {};
  const props = {}, cache = {};
  const logs = [];
  const travas = { banco: 0, rela: 0 };
  const trava = nome => ({
    tryLock() { if (travas[nome]) return false; travas[nome] = 1; return true; },
    waitLock() { if (travas[nome]) throw new Error('Trava ocupada: ' + nome); travas[nome] = 1; },
    releaseLock() { travas[nome] = 0; }, hasLock() { return !!travas[nome]; }
  });
  const ctx = {
    console: { log: (...a) => logs.push(a.join(' ')), warn: (...a) => logs.push('AVISO ' + a.join(' ')), error: (...a) => logs.push('ERRO ' + a.join(' ')) },
    Date: FDate, Math, JSON, Object, Array, String, Number, Set, Map, RegExp, Error, isNaN, parseInt, parseFloat, encodeURIComponent,
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; },
      getProperties: () => Object.assign({}, props), setProperties: (o) => { Object.assign(props, o); } }) },
    CacheService: { getScriptCache: () => ({
      get: k => (k in cache && cache[k][1] > T.now ? cache[k][0] : null), put: (k, v, s) => { cache[k] = [String(v), T.now + (s || 600) * 1000]; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => trava('banco'), getUserLock: () => trava('rela') },
    Utilities: {
      formatDate: (d, tz, p) => fmtData(d, p),
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(String(s)).digest()).map(b => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'sha256' }, getUuid: () => crypto.randomUUID(),
      base64EncodeWebSafe: s => Buffer.from(String(s)).toString('base64url'), base64Decode: s => Array.from(Buffer.from(s, 'base64'))
    },
    SpreadsheetApp: {
      openById: id => { if (!arquivos[id]) throw new Error('não encontrado'); return arquivos[id]; },
      open: f => arquivos[f.getId()],
      create: n => { const a = new Arquivo(n); a.abas.push(new Planilha(a, 'Página1', 1000, 26, 0)); arquivos[a.id] = a; return a; },
      flush: () => {}, DataValidationCriteria: { CHECKBOX: 'CHECKBOX', VALUE_IN_LIST: 'LIST', VALUE_IN_RANGE: 'RANGE' },
      CopyPasteType: { PASTE_FORMAT: 1, PASTE_DATA_VALIDATION: 2, PASTE_VALUES: 3 },
      newRichTextValue: () => { const o = { texto: '', url: '', setText(t) { o.texto = t; return o; }, setLinkUrl(u) { o.url = u; return o; }, build() { return o; } }; return o; }
    },
    DriveApp: {
      getFileById: id => { if (!arquivos[id]) throw new Error('not found'); return arquivos[id]; },
      getFilesByName: n => { const L = Object.values(arquivos).filter(a => a.nome === n); let i = 0; return { hasNext: () => i < L.length, next: () => L[i++] }; },
      searchFiles: () => { const L = Object.values(arquivos).filter(a => /^RELA /.test(a.nome)); let i = 0; return { hasNext: () => i < L.length, next: () => L[i++] }; }
    },
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; }, getContent() { return this.t; } }), MimeType: { JSON: 'json' } },
    ScriptApp: { getProjectTriggers: () => [] },
    MimeType: { GOOGLE_SHEETS: 'application/vnd.google-apps.spreadsheet' },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'dono@teste' }) }
  };
  vm.createContext(ctx);
  const codigo = ARQUIVOS.map(f => fs.readFileSync(path.join(RAIZ, f), 'utf8')).join('\n;\n');
  vm.runInContext(codigo, ctx, { filename: 'projeto.gs' });
  return { ctx, arquivos, props, cache, logs, travas };
}

/** Uma relação de teste no formato do modelo: cabeçalho até a linha 10, passageiros 11..(11+n-1), rodapé. */
function novaRelacao(amb, nome, nLinhas) {
  const a = new Arquivo(nome);
  const sh = new Planilha(a, 'RELAÇÃO', 60, 18, 1990625847);
  a.abas.push(sh);
  const put = (r, c, x) => sh.set(r, c, x);
  put(3, 1, 'MODELO:'); put(3, 3, 'C - 97');
  put(4, 1, 'ROTA:'); put(4, 3, 'SBBR - SBGL');
  put(5, 1, 'DATA DO VOO:'); put(5, 3, new RealDate(2026, 11, 16));
  put(6, 1, 'CHAMADA:'); put(6, 3, '10:30');
  put(7, 1, 'DECOLAGEM:'); put(7, 3, '12:00');
  ['Nº', 'NOME DO PASSAGEIRO', '', '', 'CPF', 'DEST', 'PRIORIDADE', 'PAX', 'BAG', 'Nº BAGAGENS', 'RESPONSÁVEL PELA INSCRIÇÃO', 'MOTIVO', 'CHECK-IN']
    .forEach((t, i) => { if (t) put(10, i + 2, t); });
  const rod = 11 + nLinhas;
  put(rod, 2, 'CHEFE DO PCAN:');
  put(rod + 1, 2, 'DESPACHANTE:');
  amb.arquivos[a.id] = a;
  return { arq: a, sh, rod };
}

module.exports = { novoAmbiente, novaRelacao, T, FDate, RealDate };
