// Roda o apps-script/Code.gs de verdade sobre uma planilha simulada em memória
// e serve a página localmente. Uso: node test/servidor-teste.js [porta]
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const raiz = path.join(__dirname, '..');

function criarGAS() {
  const abas = [];
  const range = (sh, r, c, nr = 1, nc = 1) => {
    const self = {
      setValue(v) { put(sh, r, c, v); return self; },
      setValues(vs) { vs.forEach((l, i) => l.forEach((v, j) => put(sh, r + i, c + j, v))); return self; },
      getValue() { return (sh.d[r - 1] || [])[c - 1] ?? ''; },
      getRow() { return r; },
      setFontWeight() { return self; }, setBackground() { return self; }, setFontColor() { return self; },
      setNumberFormat() { return self; }, setDataValidation() { return self; }
    };
    return self;
  };
  const put = (sh, r, c, v) => { while (sh.d.length < r) sh.d.push([]); sh.d[r - 1][c - 1] = v; };
  const width = sh => Math.max(0, ...sh.d.map(l => l.length));
  const mkSheet = nome => {
    const sh = { nome, d: [], sel: 2 };
    Object.assign(sh, {
      getName: () => nome,
      getLastRow: () => sh.d.length,
      getDataRange: () => ({ getValues: () => sh.d.map(l => Array.from({ length: width(sh) }, (_, i) => l[i] ?? '')) }),
      getRange: (a, b, c, d) => typeof a === 'string' ? range(sh, 1, 1) : range(sh, a, b, c, d),
      appendRow: l => { sh.d.push(l.slice()); },
      setFrozenRows() {},
      getActiveRange: () => range(sh, sh.sel, 1)
    });
    return sh;
  };
  const ss = {
    getSheetByName: n => abas.find(s => s.nome === n) || null,
    insertSheet: n => { const s = mkSheet(n); abas.push(s); return s; },
    getSheets: () => abas, deleteSheet: s => abas.splice(abas.indexOf(s), 1)
  };
  const fmt = (d, tz, f) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(d).map(x => [x.type, x.value]));
    return f === 'yyyy-MM-dd' ? `${p.year}-${p.month}-${p.day}` : `${p.day}/${p.month}/${p.year}`;
  };
  const ctx = {
    console,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss, getActiveSheet: () => ss.getSheetByName('Propostas'),
      getUi: () => ({ alert() {}, createMenu() { const m = { addItem: () => m, addSeparator: () => m, addToUi() {} }; return m; } }),
      newDataValidation: () => { const b = { requireValueInList: () => b, build: () => ({}) }; return b; }
    },
    Utilities: { formatDate: fmt, getUuid: () => require('crypto').randomUUID() },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => ({ texto: t }) }) }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(raiz, 'apps-script/Code.gs'), 'utf8'), ctx);
  return { ctx, ss };
}

// Proposta fictícia para teste (valores fictícios)
function semear(ss) {
  const token = 'teste0123456789abcdef0123456789ab';
  ss.getSheetByName('Propostas').appendRow([token, '00000000', 'Cliente Teste', '5518000000000', 'Araçatuba–SP',
    new Date(2026, 11, 19), new Date(2099, 0, 1), 'Ativa', 'Sportman 600', '+ Yamaha F115 4T · cor preta', 'sportman-600.jpg',
    'À vista', 'Direto da fábrica (Comfort/Ventura)', 'FOB Capitólio–MG', 'Até 30 dias', 'Não incluso', '', 0, '', '', '', '']);
  const L = (tipo, n, d, v, m, g) => [token, tipo, n, d, v, m || '', g || ''];
  [L('Fixo', 'Barco Sportman 600 + motor Yamaha F115 4T', 'Casco em alumínio', 100000),
   L('Fixo', 'Carreta rodoviária de metal', '', 10000), L('Fixo', 'Montagem (barco + motor)', '', 3000),
   L('Opcional', 'Capota', '', 1000, 'S'), L('Opcional', 'Lona de cobertura', '', 2000, 'S'),
   L('Opcional', 'EVA (revestimento de piso)', '', 10000, 'S'), L('Opcional', 'Marcador de combustível', '', 500, 'S'),
   L('Opcional', 'Buzina de corneta simples', '', 600, 'S', 'buzina'), L('Opcional', 'Buzina de embutir', '', 400, 'N', 'buzina'),
   L('Opcional', 'GPS 5"', '', 5000, 'N', 'gps'), L('Opcional', 'GPS 7"', '', 7000, 'N', 'gps'), L('Opcional', 'Mesa', '', 1500, 'N')
  ].forEach(l => ss.getSheetByName('Itens').appendRow(l));
}

function iniciar(porta) {
  const { ctx, ss } = criarGAS();
  ctx.configurarPlanilha();
  semear(ss);
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api') {
      let body = '';
      req.on('data', c => body += c).on('end', () => {
        const out = req.method === 'POST'
          ? ctx.doPost({ postData: { contents: body } })
          : ctx.doGet({ parameter: Object.fromEntries(u.searchParams) });
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(out.texto);
      });
      return;
    }
    if (u.pathname === '/config.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      return res.end(`window.API_URL='http://localhost:${porta}/api';window.WHATS_PADRAO='5518997020038';`);
    }
    const f = path.join(raiz, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!f.startsWith(raiz) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(porta, () => r({ srv, ctx, ss })));
}

module.exports = { iniciar };
if (require.main === module) iniciar(+process.argv[2] || 8765).then(({ ss }) => {
  const p = ss.getSheetByName('Propostas').d;
  console.log('Teste em http://localhost:' + (+process.argv[2] || 8765) + '/?p=' + p[1][0]);
});
