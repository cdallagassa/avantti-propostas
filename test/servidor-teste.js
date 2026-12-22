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
    return f === 'yyyy-MM-dd' ? `${p.year}-${p.month}-${p.day}` : f === 'ddMMyyyy' ? `${p.day}${p.month}${p.year}` : `${p.day}/${p.month}/${p.year}` + (f.endsWith('HH:mm') ? ' 10:30' : '');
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

// Catálogo e proposta fictícios para teste (valores fictícios, não são os preços reais)
const SENHA_TESTE = 'teste123';
function semear(ctx, ss) {
  ss.getSheetByName('Config').getRange(2, 1, 1, 2).setValues([['Senha vendedor', SENHA_TESTE]]);
  ss.getSheetByName('Vendedores').appendRow(['Bia', 'Beatriz Teste', '18911112222', 'senhabia1', 'S']);
  ss.getSheetByName('Vendedores').appendRow(['Leo', 'Leo Inativo', '18933334444', 'senhaleo1', 'N']);
  ss.getSheetByName('Vendedores').appendRow(['Sem', 'Sem Número', '', 'senhasem1', 'S']);
  const PR = (linha, modelo, tipo, item, valor, marcado, grupo, img) =>
    ss.getSheetByName('Produtos').appendRow([linha, modelo, tipo, item, '', valor, marcado || '', grupo || '', img || '', 'S']);
  const S = 'Sportman', M = 'Sportman 600';
  PR(S, M, 'Fixo', 'Casco Sportman 600', 100000, '', '', 'sportman-600.jpg');
  PR(S, M, 'Fixo', 'Montagem (barco + motor)', 3000);
  PR(S, M, 'Escolha', 'Yamaha F60', 50000, 'S', 'Motor');
  PR(S, M, 'Escolha', 'Yamaha F90', 60000, 'N', 'Motor');
  PR(S, M, 'Escolha', 'Yamaha F115', 70000, 'N', 'Motor');
  PR(S, M, 'Escolha', 'Preto', 0, 'S', 'Cor');
  PR(S, M, 'Escolha', 'Marrom', 0, 'N', 'Cor');
  PR(S, M, 'Opcional', 'Carreta rodoviária', 10000);
  PR(S, M, 'Opcional', 'Capota', 1000);
  PR(S, M, 'Opcional', 'GPS 5"', 5000, '', 'GPS');
  PR(S, M, 'Opcional', 'GPS 7"', 7000, '', 'GPS');
  PR('Kayo', 'Kayo A50', 'Fixo', 'Quadriciclo infantil Kayo A50', 5000, '', '', 'kayo-a50.jpg');
  PR('Adventure', 'Modelo inativo', 'Fixo', 'Não deve aparecer', 1, '', '', '');
  ss.getSheetByName('Produtos').d.at(-1)[9] = 'N';
  ss.getSheetByName('Serie').appendRow(['Kayo A50', 'Motor 49 cc']);
  ss.getSheetByName('Serie').appendRow(['Kayo A50', 'Limitador de velocidade']);
  // proposta do Sportman criada pelo próprio servidor: F60, preto, capota, desconto de 3.000
  const r = ctx.criar_({ modelo: M, cliente: 'Cliente Teste', telefone: '18000000000', cidade: 'Araçatuba/SP',
    validade: '2099-01-01', pagamento: 'À vista', prazo: 'Até 30 dias', desconto: 3000, opcionais: ['Capota'] });
  if (!r.ok) throw new Error('semear: ' + JSON.stringify(r));
}

function iniciar(porta) {
  const { ctx, ss } = criarGAS();
  ctx.configurarPlanilha();
  semear(ctx, ss);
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

module.exports = { iniciar, SENHA_TESTE };
if (require.main === module) iniciar(+process.argv[2] || 8765).then(({ ss }) => {
  const p = ss.getSheetByName('Propostas').d;
  console.log('Teste em http://localhost:' + (+process.argv[2] || 8765) + '/?p=' + p[1][0]);
});
