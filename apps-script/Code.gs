/**
 * Propostas on-line – AVANTTI Agro & Náutica
 * Backend em Google Apps Script, ligado à planilha de propostas.
 *
 * A página pública (GitHub Pages) não guarda preço nenhum: ela chama este
 * script com o código do link (?p=TOKEN). O script confere status e validade
 * na planilha e só então devolve os itens e valores daquela proposta.
 *
 * Instalação: veja o README.md do repositório.
 */

// ===== Configuração =====
const PAGINA = 'https://cdallagassa.github.io/avantti-propostas/'; // endereço do GitHub Pages
const WHATS = '5518997020038';   // WhatsApp que recebe o aceite (só dígitos)
const CONSULTOR = 'Cris';                 // nome usado nas mensagens
const CONSULTOR_NOME = 'Cristiano Oliveira'; // nome no cabeçalho
const FUSO = 'America/Sao_Paulo';

const ABA = { P: 'Propostas', I: 'Itens', S: 'Serie', L: 'Log' };
const COL_P = ['Token', 'Número', 'Cliente', 'Telefone', 'Cidade/UF', 'Emissão', 'Validade', 'Status',
  'Modelo', 'Subtítulo', 'Imagem', 'Pagamento', 'Faturamento', 'Frete', 'Prazo de entrega', 'Emplacamento',
  'Link', 'Aberturas', 'Última abertura', 'Aceite em', 'Total aceito', 'Opcionais aceitos'];
const COL_I = ['Token', 'Tipo', 'Item', 'Descrição', 'Valor', 'Marcado', 'Grupo'];
const COL_S = ['Modelo', 'Item de série'];
const COL_L = ['Data', 'Token', 'Número', 'Evento', 'Detalhe'];

// ===== Web app =====
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.a === 'aceite') return json_(aceitar_(p.t, p.ops));
    return json_(carregar_(p.t, p.v !== '0'));
  } catch (err) {
    console.error(err);
    return json_({ erro: 'falha' });
  }
}

// O aceite chega por navigator.sendBeacon (POST text/plain).
function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return json_(aceitar_(b.t, b.ops));
  } catch (err) {
    console.error(err);
    return json_({ erro: 'falha' });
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
  const s = String(v).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  return Math.round(parseFloat(s || '0') * 100) / 100;
}

function sim_(v) { return v === true || /^(s|sim|x|true|1)$/i.test(String(v).trim()); }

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
  const fixos = [], opcionais = [];
  t.v.forEach(r => {
    if (String(r[t.idx['Token']]) !== String(token) || !r[t.idx['Item']]) return;
    const it = { n: String(r[t.idx['Item']]), d: String(r[t.idx['Descrição']] || ''), v: num_(r[t.idx['Valor']]) };
    if (/^fixo/i.test(String(r[t.idx['Tipo']]))) fixos.push(it);
    else {
      it.id = 'o' + opcionais.length;
      it.on = sim_(r[t.idx['Marcado']]);
      it.g = String(r[t.idx['Grupo']] || '');
      opcionais.push(it);
    }
  });
  return { fixos, opcionais };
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
  const { t, r, row } = f, c = n => row[t.idx[n]];
  const numero = String(c('Número')), modelo = String(c('Modelo'));
  const status = String(c('Status') || 'Ativa');
  const base = { numero, modelo, whats: WHATS, consultor: CONSULTOR, consultorNome: CONSULTOR_NOME };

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
    cliente: String(c('Cliente')),
    telefone: String(c('Telefone') || ''),
    emissao: dia_(c('Emissão')),
    validade,
    sub: String(c('Subtítulo') || ''),
    img: String(c('Imagem') || ''),
    fixos: it.fixos,
    opcionais: it.opcionais,
    serie: serie_(modelo),
    cond: ['Pagamento', 'Faturamento', 'Frete', 'Prazo de entrega', 'Emplacamento']
      .filter(k => c(k)).map(k => [k, String(c(k))]),
    aceita: aceita ? { em: c('Aceite em') ? Utilities.formatDate(new Date(c('Aceite em')), FUSO, 'dd/MM/yyyy') : '' } : null
  });
}

// ===== Aceite =====
function aceitar_(token, ops) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = carregar_(token, false);
    if (!d.ok) return d;
    const ids = (Array.isArray(ops) ? ops : String(ops || '').split(',')).map(String);
    const esc = d.opcionais.filter(o => ids.indexOf(o.id) >= 0);
    // um item por grupo (ex.: GPS 5" ou 7")
    const grupos = {};
    for (const o of esc) if (o.g) { if (grupos[o.g]) return { erro: 'grupo' }; grupos[o.g] = 1; }
    const total = Math.round((d.fixos.concat(esc).reduce((a, o) => a + o.v, 0)) * 100) / 100;
    const nomes = esc.map(o => o.n).join('; ') || '(nenhum)';

    const f = acharProposta_(token), lin = f.r + 2, col = n => f.t.idx[n] + 1;
    f.t.sh.getRange(lin, col('Status')).setValue('Aceita');
    f.t.sh.getRange(lin, col('Aceite em')).setValue(new Date());
    f.t.sh.getRange(lin, col('Total aceito')).setValue(total);
    f.t.sh.getRange(lin, col('Opcionais aceitos')).setValue(nomes);
    log_(token, d.numero, 'aceitou', 'Total ' + total + ' · ' + nomes);
    return { ok: true, total };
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
    .addItem('Configurar planilha (1ª vez)', 'configurarPlanilha')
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

function configurarPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cria = (nome, cab) => {
    let sh = ss.getSheetByName(nome);
    if (!sh) sh = ss.insertSheet(nome);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#373435').setFontColor('#ffffff');
      sh.setFrozenRows(1);
    }
    return sh;
  };
  const p = cria(ABA.P, COL_P), it = cria(ABA.I, COL_I), s = cria(ABA.S, COL_S);
  cria(ABA.L, COL_L);
  const d1 = ss.getSheets()[0];
  if (d1.getName() === 'Página1' || d1.getName() === 'Sheet1') { if (d1.getLastRow() === 0) ss.deleteSheet(d1); }

  p.getRange('B:B').setNumberFormat('@'); // número com zero à esquerda
  p.getRange('D:D').setNumberFormat('@');
  p.getRange('J:J').setNumberFormat('@'); // subtítulo começa com +
  p.getRange('F:G').setNumberFormat('dd/MM/yyyy');
  p.getRange('S:T').setNumberFormat('dd/MM/yyyy HH:mm');
  p.getRange('U:U').setNumberFormat('"R$" #,##0.00');
  it.getRange('E:E').setNumberFormat('"R$" #,##0.00');
  const regra = (vals) => SpreadsheetApp.newDataValidation().requireValueInList(vals, true).build();
  p.getRange('H2:H').setDataValidation(regra(['Ativa', 'Aceita', 'Cancelada']));
  it.getRange('B2:B').setDataValidation(regra(['Fixo', 'Opcional']));
  it.getRange('F2:F').setDataValidation(regra(['S', 'N']));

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
