/**
 * Propostas on-line – AVANTTI Agro & Náutica
 * Backend em Google Apps Script, ligado à planilha de propostas.
 *
 * A página pública (GitHub Pages) não guarda preço nenhum: ela chama este
 * script com o código do link (?p=TOKEN). O script confere status e validade
 * na planilha e só então devolve os itens e valores daquela proposta.
 *
 * A página do vendedor (vendedor.html) usa a senha da aba Config para ler o
 * catálogo (aba Produtos) e gravar propostas novas ou novas versões.
 *
 * Instalação: veja o README.md do repositório.
 */

// ===== Configuração =====
const PAGINA = 'https://cdallagassa.github.io/avantti-propostas/'; // endereço do GitHub Pages
// Vendedor padrão: propostas sem vendedor e quem entra com a senha da aba Config.
// Os demais ficam na aba Vendedores.
const WHATS = '5518997020038';   // WhatsApp que recebe o aceite (só dígitos)
const CONSULTOR = 'Cris';                 // nome usado nas mensagens
const CONSULTOR_NOME = 'Cristiano Oliveira'; // nome no cabeçalho
const FUSO = 'America/Sao_Paulo';
const FRETE_PADRAO = 'Preço posto em Araçatuba/SP (retirada na loja)';
const FATURAMENTO_PADRAO = 'AVANTTI Agro & Náutica';

const ABA = { P: 'Propostas', I: 'Itens', S: 'Serie', L: 'Log', PR: 'Produtos', C: 'Config', V: 'Vendedores' };
const COL_P = ['Token', 'Número', 'Cliente', 'Telefone', 'Cidade/UF', 'Emissão', 'Validade', 'Status',
  'Modelo', 'Subtítulo', 'Imagem', 'Pagamento', 'Faturamento', 'Frete', 'Prazo de entrega', 'Emplacamento',
  'Link', 'Aberturas', 'Última abertura', 'Aceite em', 'Total aceito', 'Opcionais aceitos',
  'Linha', 'Versão', 'Substituída por', 'Observações', 'Vendedor'];
const COL_I = ['Token', 'Tipo', 'Item', 'Descrição', 'Valor', 'Marcado', 'Grupo'];
const COL_S = ['Modelo', 'Item de série'];
const COL_L = ['Data', 'Token', 'Número', 'Evento', 'Detalhe'];
const COL_PR = ['Linha', 'Modelo', 'Tipo', 'Item', 'Descrição', 'Valor', 'Marcado', 'Grupo', 'Imagem', 'Ativo'];
const COL_C = ['Chave', 'Valor'];
const COL_V = ['Nome', 'Nome completo', 'WhatsApp', 'Senha', 'Ativo'];
// Tipos de item: Fixo (sempre entra), Escolha (o cliente escolhe um por Grupo, ex.: motor, cor),
// Opcional (marca e desmarca; itens com o mesmo Grupo se excluem) e Desconto (valor negativo).

// ===== Web app =====
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.a === 'aceite') return json_(aceitar_(p.t, p.ops));
    if (p.a === 'simulacao') return json_(simular_(p.t, p.ops));
    if (p.a === 'catalogo') return json_(autorizado_(p.k) ? Object.assign(catalogo_(), { vendedor: vendedor_(p.k).nome }) : { erro: 'senha' });
    if (p.a === 'proposta') return json_(autorizado_(p.k) ? propostaParaVendedor_(p.t) : { erro: 'senha' });
    return json_(carregar_(p.t, p.v !== '0'));
  } catch (err) {
    console.error(err);
    return json_({ erro: 'falha' });
  }
}

// O aceite chega por navigator.sendBeacon (POST text/plain); o vendedor grava por POST também.
function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.a === 'criar') return json_(autorizado_(b.k) ? criar_(b.dados || {}, vendedor_(b.k).nome) : { erro: 'senha' });
    return json_(aceitar_(b.t, b.ops));
  } catch (err) {
    console.error(err);
    return json_({ erro: 'falha', msg: String(err && err.message || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ===== Leitura =====
function aba_(nome) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome); }

function tabela_(nome) {
  const sh = aba_(nome);
  const v = sh.getDataRange().getValues();
  const cab = v.shift().map(String);
  const idx = {}; cab.forEach((c, i) => idx[c] = i);
  return { sh, v, idx };
}

function dia_(d) {
  if (!d) return '';
  if (Object.prototype.toString.call(d) === '[object Date]') return Utilities.formatDate(d, FUSO, 'yyyy-MM-dd');
  const m = String(d).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); // aceita DD/MM/AAAA digitado como texto
  return m ? m[3] + '-' + m[2] + '-' + m[1] : String(d);
}

function num_(v) {
  if (typeof v === 'number') return Math.round(v * 100) / 100;
  let s = String(v).replace(/[^\d,.-]/g, '');
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  return Math.round(parseFloat(s || '0') * 100) / 100;
}
const r2_ = v => Math.round(v * 100) / 100;

function sim_(v) { return v === true || /^(s|sim|x|true|1)$/i.test(String(v).trim()); }

function config_(chave) {
  const sh = aba_(ABA.C);
  if (!sh) return '';
  const v = sh.getDataRange().getValues();
  for (const l of v) if (String(l[0]).trim() === chave) return String(l[1]);
  return '';
}

// ===== Vendedores =====
const PADRAO_ = () => ({ nome: CONSULTOR, completo: CONSULTOR_NOME, whats: WHATS });

function vendedores_() {
  const sh = aba_(ABA.V);
  if (!sh || sh.getLastRow() < 2) return [];
  const t = tabela_(ABA.V), c = (r, n) => String(t.idx[n] === undefined ? '' : r[t.idx[n]]).trim();
  return t.v.map(r => {
    const w = c(r, 'WhatsApp').replace(/\D/g, '');
    return { nome: c(r, 'Nome'), completo: c(r, 'Nome completo') || c(r, 'Nome'), whats: w.length === 10 || w.length === 11 ? '55' + w : w,
      senha: c(r, 'Senha'), ativo: sim_(c(r, 'Ativo')) };
  }).filter(x => x.nome && x.ativo && /^55\d{10,11}$/.test(x.whats)); // sem WhatsApp válido não entra: o aceite iria para o vazio
}

// quem é o dono da senha (null = não autorizado)
function vendedor_(k) {
  const s = String(k || '');
  if (s.length < 6) return null;
  if (s === config_('Senha vendedor')) return PADRAO_();
  return vendedores_().find(x => x.senha === s) || null;
}
function autorizado_(k) { return !!vendedor_(k); }

// vendedor da proposta; se saiu da equipe (Ativo = N), o cliente fala com o padrão
function daProposta_(nome) {
  return vendedores_().find(x => x.nome === String(nome || '').trim()) || PADRAO_();
}

function acharProposta_(token) {
  if (!token || String(token).length < 16) return null;
  const t = tabela_(ABA.P);
  for (let r = 0; r < t.v.length; r++) {
    if (String(t.v[r][t.idx['Token']]) === String(token)) return { t, r, row: t.v[r] };
  }
  return null;
}

function itens_(token) {
  const t = tabela_(ABA.I);
  const fixos = [], opcionais = [], grupos = {}, escolhas = [];
  let n = 0;
  t.v.forEach(r => {
    if (String(r[t.idx['Token']]) !== String(token) || !r[t.idx['Item']]) return;
    const tipo = String(r[t.idx['Tipo']]);
    const it = { n: String(r[t.idx['Item']]), d: String(r[t.idx['Descrição']] || ''), v: num_(r[t.idx['Valor']]) };
    if (/^fixo/i.test(tipo)) fixos.push(it);
    else if (/^desc/i.test(tipo)) { it.v = -Math.abs(it.v); it.desc = true; fixos.push(it); }
    else if (/^escol/i.test(tipo)) {
      const g = String(r[t.idx['Grupo']] || 'Escolha');
      it.id = 'e' + (n++);
      it.on = sim_(r[t.idx['Marcado']]);
      if (!grupos[g]) { grupos[g] = { g, itens: [] }; escolhas.push(grupos[g]); }
      grupos[g].itens.push(it);
    } else {
      it.id = 'o' + opcionais.length;
      it.on = sim_(r[t.idx['Marcado']]);
      it.g = String(r[t.idx['Grupo']] || '');
      opcionais.push(it);
    }
  });
  // cada grupo de escolha tem exatamente um item marcado (o primeiro, se ninguém marcou)
  escolhas.forEach(e => {
    const on = e.itens.filter(i => i.on);
    e.itens.forEach(i => i.on = false);
    (on[0] || e.itens[0]).on = true;
  });
  return { fixos, opcionais, escolhas };
}

// Grava S/N na coluna Marcado dos itens da proposta, pelos mesmos ids que itens_ gera.
function marcarItens_(token, marcar) {
  const t = tabela_(ABA.I), cm = t.idx['Marcado'] + 1;
  let n = 0, o = 0;
  t.v.forEach((r, k) => {
    if (String(r[t.idx['Token']]) !== String(token) || !r[t.idx['Item']]) return;
    const tipo = String(r[t.idx['Tipo']]);
    let id = null;
    if (/^escol/i.test(tipo)) id = 'e' + (n++);
    else if (!/^(fixo|desc)/i.test(tipo)) id = 'o' + (o++);
    if (id && marcar[id] !== undefined) t.sh.getRange(k + 2, cm).setValue(marcar[id] ? 'S' : 'N');
  });
}

function serie_(modelo) {
  const t = tabela_(ABA.S);
  return t.v.filter(r => String(r[0]).trim() === String(modelo).trim() && r[1]).map(r => String(r[1]));
}

function log_(token, numero, evento, detalhe) {
  aba_(ABA.L).appendRow([new Date(), token, numero, evento, detalhe || '']);
}

function carregar_(token, contarVisita) {
  const f = acharProposta_(token);
  if (!f) return { erro: 'nao_encontrada', whats: WHATS };
  const { t, r, row } = f, c = n => (t.idx[n] === undefined ? '' : row[t.idx[n]]);
  const numero = String(c('Número')), modelo = String(c('Modelo'));
  const status = String(c('Status') || 'Ativa');
  const vd = daProposta_(c('Vendedor'));
  const base = { numero, modelo, whats: vd.whats, consultor: vd.nome, consultorNome: vd.completo };

  if (/substitu/i.test(status)) {
    const novo = String(c('Substituída por') || '');
    return Object.assign(base, { erro: 'substituida', novo: novo ? PAGINA + '?p=' + novo : '' });
  }
  if (/cancel/i.test(status)) return Object.assign(base, { erro: 'cancelada' });
  const hoje = Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd');
  const validade = dia_(c('Validade'));
  const aceita = /aceit/i.test(status);
  if (!aceita && validade && hoje > validade) return Object.assign(base, { erro: 'expirada', validade });

  if (contarVisita) {
    const lin = r + 2;
    t.sh.getRange(lin, t.idx['Aberturas'] + 1).setValue((Number(c('Aberturas')) || 0) + 1);
    t.sh.getRange(lin, t.idx['Última abertura'] + 1).setValue(new Date());
    log_(token, numero, 'abriu', '');
  }

  const it = itens_(token);
  return Object.assign(base, {
    ok: true,
    linha: String(c('Linha') || ''),
    versao: Number(c('Versão')) || 1,
    cliente: String(c('Cliente')),
    telefone: String(c('Telefone') || ''),
    emissao: dia_(c('Emissão')),
    validade,
    sub: String(c('Subtítulo') || ''),
    img: String(c('Imagem') || ''),
    fixos: it.fixos,
    escolhas: it.escolhas,
    opcionais: it.opcionais,
    serie: serie_(modelo),
    cond: ['Pagamento', 'Faturamento', 'Frete', 'Prazo de entrega', 'Emplacamento', 'Observações']
      .filter(k => c(k)).map(k => [k, String(c(k))]),
    aceita: aceita ? { em: c('Aceite em') ? Utilities.formatDate(new Date(c('Aceite em')), FUSO, 'dd/MM/yyyy') : '' } : null
  });
}

// ===== Escolhas do cliente (aceite e simulação em PDF) =====
function calcular_(d, ops) {
  const ids = (Array.isArray(ops) ? ops : String(ops || '').split(',')).map(String);
  const esc = d.opcionais.filter(o => ids.indexOf(o.id) >= 0);
  // um item por grupo (ex.: GPS 5" ou 7")
  const grupos = {};
  for (const o of esc) if (o.g) { if (grupos[o.g]) return { erro: 'grupo' }; grupos[o.g] = 1; }
  // escolhas: exatamente uma por grupo; sem escolha enviada vale a padrão
  const escolhidos = [];
  for (const e of d.escolhas) {
    const s = e.itens.filter(i => ids.indexOf(i.id) >= 0);
    if (s.length > 1) return { erro: 'grupo' };
    escolhidos.push({ g: e.g, it: s[0] || e.itens.find(i => i.on) });
  }
  const total = r2_(d.fixos.concat(esc, escolhidos.map(x => x.it)).reduce((a, o) => a + o.v, 0));
  const nomes = escolhidos.map(x => x.g + ': ' + x.it.n).concat(esc.length ? esc.map(o => o.n) : ['(nenhum opcional)']).join('; ');
  return { esc, escolhidos, total, nomes };
}

// Registra no Log o que o cliente simulou antes de salvar o PDF. Não muda o status da proposta.
function simular_(token, ops) {
  const d = carregar_(token, false);
  if (!d.ok) return d;
  const c = calcular_(d, ops);
  if (c.erro) return c;
  log_(token, d.numero, 'simulou (PDF)', 'Total ' + c.total + ' · ' + c.nomes);
  return { ok: true, total: c.total, em: Utilities.formatDate(new Date(), FUSO, 'dd/MM/yyyy HH:mm') };
}

// ===== Aceite =====
function aceitar_(token, ops) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = carregar_(token, false);
    if (!d.ok) return d;
    const { erro, esc, escolhidos, total, nomes } = calcular_(d, ops);
    if (erro) return { erro };

    const f = acharProposta_(token), lin = f.r + 2, col = n => f.t.idx[n] + 1;
    f.t.sh.getRange(lin, col('Status')).setValue('Aceita');
    f.t.sh.getRange(lin, col('Aceite em')).setValue(new Date());
    f.t.sh.getRange(lin, col('Total aceito')).setValue(total);
    f.t.sh.getRange(lin, col('Opcionais aceitos')).setValue(nomes);
    // a proposta passa a mostrar (e a nova versão parte de) o que o cliente aceitou
    const marcar = {};
    d.escolhas.forEach(e => e.itens.forEach(i => marcar[i.id] = escolhidos.some(x => x.it === i)));
    d.opcionais.forEach(o => marcar[o.id] = esc.indexOf(o) >= 0);
    marcarItens_(token, marcar);
    log_(token, d.numero, 'aceitou', 'Total ' + total + ' · ' + nomes);
    return { ok: true, total };
  } finally {
    lock.releaseLock();
  }
}

// ===== Vendedor =====
function catalogo_() {
  const t = tabela_(ABA.PR), modelos = [], por = {};
  t.v.forEach(r => {
    const c = n => r[t.idx[n]];
    if (!c('Modelo') || !c('Item') || (String(c('Ativo')).trim() && !sim_(c('Ativo')))) return;
    const m = String(c('Modelo')).trim();
    if (!por[m]) { por[m] = { linha: String(c('Linha') || ''), modelo: m, img: '', itens: [] }; modelos.push(por[m]); }
    if (c('Imagem') && !por[m].img) por[m].img = String(c('Imagem'));
    por[m].itens.push({ tipo: String(c('Tipo') || 'Fixo'), n: String(c('Item')), d: String(c('Descrição') || ''),
      v: num_(c('Valor')), on: sim_(c('Marcado')), g: String(c('Grupo') || '') });
  });
  modelos.forEach(m => m.serie = serie_(m.modelo));
  return { ok: true, modelos, recentes: recentes_(20) };
}

function recentes_(qtd) {
  const t = tabela_(ABA.P);
  return t.v.filter(r => r[t.idx['Token']]).slice(-qtd).reverse().map(r => {
    const c = n => (t.idx[n] === undefined ? '' : r[t.idx[n]]);
    return { token: String(c('Token')), numero: String(c('Número')), cliente: String(c('Cliente')), modelo: String(c('Modelo')), vendedor: String(c('Vendedor') || CONSULTOR),
      status: String(c('Status')), emissao: dia_(c('Emissão')), aberturas: Number(c('Aberturas')) || 0,
      link: String(c('Link') || ''), total: c('Total aceito') === '' ? null : num_(c('Total aceito')) };
  });
}

function propostaParaVendedor_(token) {
  const f = acharProposta_(token);
  if (!f) return { erro: 'nao_encontrada' };
  const c = n => (f.t.idx[n] === undefined ? '' : f.row[f.t.idx[n]]);
  const it = itens_(token);
  return { ok: true, numero: String(c('Número')), modelo: String(c('Modelo')), cliente: String(c('Cliente')),
    telefone: String(c('Telefone')), cidade: String(c('Cidade/UF')), pagamento: String(c('Pagamento')),
    prazo: String(c('Prazo de entrega')), status: String(c('Status')), obs: String(c('Observações') || ''),
    desconto: -it.fixos.filter(x => x.desc).reduce((a, x) => a + x.v, 0),
    escolhas: it.escolhas.map(e => ({ g: e.g, n: e.itens.find(i => i.on).n })),
    opcionais: it.opcionais.filter(o => o.on).map(o => o.n) };
}

// dados: { modelo, cliente, telefone, cidade, validade (AAAA-MM-DD), pagamento, prazo, desconto,
//          escolhas: {Grupo: 'Item'}, opcionais: ['Item', ...], anterior: token da versão anterior }
// Os valores vêm sempre da aba Produtos; da página só vêm as escolhas e o desconto.
// vendedor: nome de quem entrou. Nova versão continua com o vendedor da proposta original.
function criar_(dados, vendedor) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cat = catalogo_().modelos.find(m => m.modelo === String(dados.modelo || ''));
    if (!cat) return { erro: 'modelo' };
    const cliente = String(dados.cliente || '').trim();
    if (!cliente) return { erro: 'cliente' };
    const desconto = Math.abs(num_(dados.desconto || 0));
    const esc = dados.escolhas || {}, ops = (dados.opcionais || []).map(String);

    // número e versão
    let numero, versao = 1, ant = null;
    if (dados.anterior) {
      ant = acharProposta_(dados.anterior);
      if (!ant) return { erro: 'anterior' };
      const na = String(ant.row[ant.t.idx['Número']]);
      const base = na.replace(/-v\d+$/i, '');
      versao = 1 + Math.max(1, ...ant.t.v.filter(r => String(r[ant.t.idx['Número']]).replace(/-v\d+$/i, '') === base)
        .map(r => Number(r[ant.t.idx['Versão']]) || ((String(r[ant.t.idx['Número']]).match(/-v(\d+)$/i) || [0, 1])[1] * 1)));
      numero = base + '-v' + versao;
    } else {
      const hoje = Utilities.formatDate(new Date(), FUSO, 'ddMMyyyy');
      const t = tabela_(ABA.P);
      const doDia = t.v.filter(r => String(r[t.idx['Número']]).indexOf(hoje) === 0).length;
      numero = hoje + ('0' + (doDia + 1)).slice(-2);
    }

    const token = Utilities.getUuid().replace(/-/g, '');
    const link = PAGINA + '?p=' + token;
    const validade = dados.validade ? new Date(dados.validade + 'T12:00:00') : new Date(Date.now() + 7 * 864e5);
    const tel = String(dados.telefone || '').replace(/\D/g, '');
    const linhaP = {
      'Token': token, 'Número': numero, 'Cliente': cliente, 'Telefone': tel ? (tel.length <= 11 ? '55' + tel : tel) : '',
      'Cidade/UF': String(dados.cidade || ''), 'Emissão': new Date(), 'Validade': validade, 'Status': 'Ativa',
      'Modelo': cat.modelo, 'Subtítulo': '', 'Imagem': cat.img, 'Pagamento': String(dados.pagamento || ''),
      'Faturamento': FATURAMENTO_PADRAO, 'Frete': FRETE_PADRAO, 'Prazo de entrega': String(dados.prazo || ''),
      'Emplacamento': '', 'Link': link, 'Aberturas': 0, 'Linha': cat.linha, 'Versão': versao,
      'Observações': String(dados.obs || '').trim().slice(0, 1500),
      'Vendedor': (ant ? String(ant.t.idx['Vendedor'] === undefined ? '' : ant.row[ant.t.idx['Vendedor']]) : vendedor) || CONSULTOR
    };
    const shP = aba_(ABA.P);
    const cabP = shP.getDataRange().getValues()[0].map(String);
    shP.appendRow(cabP.map(h => linhaP[h] === undefined ? '' : linhaP[h]));

    const itens = [];
    const grupos = {};
    cat.itens.forEach(i => {
      const tipo = i.tipo.toLowerCase();
      if (tipo.indexOf('escol') === 0) {
        if (!grupos[i.g]) grupos[i.g] = [];
        grupos[i.g].push(i);
      }
    });
    cat.itens.forEach(i => {
      const tipo = i.tipo.toLowerCase();
      let marcado = '';
      if (tipo.indexOf('escol') === 0) {
        const pedido = esc[i.g];
        const existe = pedido && grupos[i.g].some(x => x.n === pedido);
        marcado = (existe ? pedido === i.n : i.on) ? 'S' : 'N';
      } else if (tipo.indexOf('opc') === 0) marcado = ops.indexOf(i.n) >= 0 ? 'S' : 'N';
      itens.push([token, i.tipo, i.n, i.d, i.v, marcado, i.g]);
    });
    if (desconto > 0) itens.push([token, 'Desconto', 'Desconto', '', -desconto, '', '']);
    const shI = aba_(ABA.I);
    itens.forEach(l => shI.appendRow(l));

    if (ant) {
      const lin = ant.r + 2;
      ant.t.sh.getRange(lin, ant.t.idx['Status'] + 1).setValue('Substituída');
      if (ant.t.idx['Substituída por'] !== undefined) ant.t.sh.getRange(lin, ant.t.idx['Substituída por'] + 1).setValue(token);
      log_(dados.anterior, String(ant.row[ant.t.idx['Número']]), 'substituída', numero);
    }
    log_(token, numero, 'criada', cat.modelo + (desconto ? ' · desconto ' + desconto : ''));
    return { ok: true, token, numero, link, versao, vendedor: linhaP['Vendedor'] };
  } finally {
    lock.releaseLock();
  }
}

// ===== Menu da planilha =====
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Propostas on-line')
    .addItem('Gerar link da proposta selecionada', 'gerarLink')
    .addItem('Cancelar proposta selecionada', 'cancelarProposta')
    .addSeparator()
    .addItem('Configurar planilha', 'configurarPlanilha')
    .addToUi();
}

function linhaSelecionada_() {
  const sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== ABA.P) throw new Error('Selecione uma linha na aba ' + ABA.P + '.');
  const lin = sh.getActiveRange().getRow();
  if (lin < 2) throw new Error('Selecione a linha da proposta, não o cabeçalho.');
  return { sh, lin, idx: tabela_(ABA.P).idx };
}

function gerarLink() {
  const { sh, lin, idx } = linhaSelecionada_();
  const cel = n => sh.getRange(lin, idx[n] + 1);
  let token = String(cel('Token').getValue());
  if (!token) { token = Utilities.getUuid().replace(/-/g, ''); cel('Token').setValue(token); }
  if (!cel('Status').getValue()) cel('Status').setValue('Ativa');
  const link = PAGINA + '?p=' + token;
  cel('Link').setValue(link);
  SpreadsheetApp.getUi().alert('Link da proposta ' + cel('Número').getValue() + ':\n\n' + link +
    '\n\nLembre de lançar os itens na aba ' + ABA.I + ' com este mesmo Token.');
}

function cancelarProposta() {
  const { sh, lin, idx } = linhaSelecionada_();
  sh.getRange(lin, idx['Status'] + 1).setValue('Cancelada');
  log_(sh.getRange(lin, idx['Token'] + 1).getValue(), sh.getRange(lin, idx['Número'] + 1).getValue(), 'cancelada', '');
}

// Cria as abas que faltam e acrescenta colunas novas no fim, sem mexer nos dados.
function configurarPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cria = (nome, cab) => {
    let sh = ss.getSheetByName(nome);
    if (!sh) sh = ss.insertSheet(nome);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#373435').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    } else {
      const atual = sh.getDataRange().getValues()[0].map(String).filter(String);
      const faltam = cab.filter(c => atual.indexOf(c) < 0);
      if (faltam.length) sh.getRange(1, atual.length + 1, 1, faltam.length).setValues([faltam])
        .setFontWeight('bold').setBackground('#373435').setFontColor('#ffffff');
    }
    return sh;
  };
  const p = cria(ABA.P, COL_P), it = cria(ABA.I, COL_I), s = cria(ABA.S, COL_S);
  cria(ABA.L, COL_L);
  const pr = cria(ABA.PR, COL_PR), cf = cria(ABA.C, COL_C), vd = cria(ABA.V, COL_V);
  const d1 = ss.getSheets()[0];
  if (d1.getName() === 'Página1' || d1.getName() === 'Sheet1') { if (d1.getLastRow() === 0) ss.deleteSheet(d1); }

  p.getRange('B:B').setNumberFormat('@'); // número com zero à esquerda
  p.getRange('D:D').setNumberFormat('@');
  p.getRange('J:J').setNumberFormat('@'); // subtítulo começa com +
  p.getRange('F:G').setNumberFormat('dd/MM/yyyy');
  p.getRange('S:T').setNumberFormat('dd/MM/yyyy HH:mm');
  p.getRange('U:U').setNumberFormat('"R$" #,##0.00');
  it.getRange('E:E').setNumberFormat('"R$" #,##0.00');
  pr.getRange('F:F').setNumberFormat('"R$" #,##0.00');
  vd.getRange('C:D').setNumberFormat('@');
  const regra = (vals) => SpreadsheetApp.newDataValidation().requireValueInList(vals, true).build();
  p.getRange('H2:H').setDataValidation(regra(['Ativa', 'Aceita', 'Cancelada', 'Substituída']));
  it.getRange('B2:B').setDataValidation(regra(['Fixo', 'Escolha', 'Opcional', 'Desconto']));
  it.getRange('F2:F').setDataValidation(regra(['S', 'N']));
  pr.getRange('C2:C').setDataValidation(regra(['Fixo', 'Escolha', 'Opcional']));
  pr.getRange('G2:G').setDataValidation(regra(['S', 'N']));
  pr.getRange('J2:J').setDataValidation(regra(['S', 'N']));
  if (cf.getLastRow() === 1) cf.getRange(2, 1, 1, 2).setValues([['Senha vendedor', '']]);

  if (s.getLastRow() === 1) {
    const serie = ['Escada de popa em inox 2 degraus', 'Kit painel + volante inox + manche + volante com direção',
      'Indicadores de voltagem, temperatura, pressão, trim e velocidade', 'Bomba de porão', 'Porta-varas interno',
      'Rede porta-trecos', 'Suporte guarda-sol', 'Suporte assento pesca proa e popa', 'Suporte motor elétrico',
      'Kit viveiro', 'Tanque 140 L', 'Bateria com chave geral', 'Kit tomadas 3 pinos 12 V e USB-C',
      'Luzes de navegação', 'Suporte de proa para âncora + cunhos de amarração em aço inox',
      'Assentos giratórios rebatíveis e removíveis (06)'];
    s.getRange(2, 1, serie.length, 2).setValues(serie.map(x => ['Sportman 600', x]));
  }
}
