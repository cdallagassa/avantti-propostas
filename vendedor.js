{
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = s => { const [a, m, d] = String(s).split('-'); return d ? d + '/' + m + '/' + a : s; };
const r2 = v => Math.round(v * 100) / 100;
const num = v => { let s = String(v || '').replace(/[^\d,.-]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return r2(parseFloat(s) || 0); };
const API = window.API_URL;
const PAGINA = location.href.replace(/vendedor\.html.*$/, '');
let senha = localStorage.getItem('av_vend') || '';
let CAT = null, anterior = '';

const get = async q => (await fetch(API + '?' + new URLSearchParams(Object.assign({ k: senha }, q)), { redirect: 'follow' })).json();
const post = async b => (await fetch(API, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(Object.assign({ k: senha }, b)) })).json();

function mostrar(id) { for (const x of ['login', 'load', 'app']) $(x).hidden = x !== id; }

async function entrar() {
  if (!senha) return mostrar('login');
  mostrar('load');
  let r;
  try { r = await get({ a: 'catalogo' }); } catch (e) { r = { erro: 'rede' }; }
  if (r.erro) {
    mostrar('login');
    $('loginerro').hidden = false;
    $('loginerro').textContent = r.erro === 'senha' ? 'Senha incorreta.' : 'Não foi possível carregar. Tente de novo.';
    if (r.erro === 'senha') { senha = ''; localStorage.removeItem('av_vend'); }
    return;
  }
  CAT = r;
  $('quem').textContent = r.vendedor ? 'Você entrou como ' + r.vendedor : '';
  const linhas = [...new Set(r.modelos.map(m => m.linha))];
  $('modelo').innerHTML = linhas.map(l => `<optgroup label="${esc(l)}">` + r.modelos.filter(m => m.linha === l)
    .map(m => `<option>${esc(m.modelo)}</option>`).join('') + '</optgroup>').join('');
  if (!$('validade').value) $('validade').value = new Date(Date.now() + 7 * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  montar();
  recentes(r.recentes);
  mostrar('app');
}

// forma de pagamento
$('pgforma').innerHTML = Object.entries(PAG.FORMAS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
$('pgparc').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i ? (i + 1) + 'x' : '1x (à vista)'}</option>`).join('');
const pagSel = () => ({ f: $('pgforma').value, e: Math.min(99, Math.max(0, num($('pgent').value))), n: +$('pgparc').value || 1 });
function pagCampos() {
  const f = $('pgforma').value;
  $('pgentc').hidden = !PAG.COM_ENTRADA.includes(f);
  $('pgparcc').hidden = !PAG.COM_PARCELAS.includes(f);
}
function pagPreencher(s) {
  const p = PAG.ler(s) || { f: 'avista', e: 0, n: 1 };
  $('pgforma').value = p.f; $('pgent').value = p.e ? String(p.e).replace('.', ',') : ''; $('pgparc').value = String(p.n);
  pagCampos();
}

// sugestões rápidas para "Entrega e condições" (clique adiciona uma linha)
const SUGESTOES = ['Entrega técnica na loja, com orientação de uso e manutenção', 'Garantia de fábrica Ventura',
  'Revisões conforme o manual do fabricante', 'Sujeito à disponibilidade de estoque no fechamento',
  'Valores válidos para a forma de pagamento acima'];
$('chips').innerHTML = SUGESTOES.map(t => `<button type="button" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('');
$('chips').addEventListener('click', e => {
  const t = e.target.dataset.t; if (!t) return;
  const linhas = $('obs').value.split('\n').map(x => x.trim()).filter(Boolean);
  if (!linhas.includes(t)) $('obs').value = linhas.concat(t).join('\n');
});

const modeloAtual = () => CAT.modelos.find(m => m.modelo === $('modelo').value);
const tipo = i => i.tipo.toLowerCase();

function montar(pre) {
  const m = modeloAtual(); if (!m) return;
  pre = pre || {};
  $('prev').innerHTML = `<div class="ft" style="background-image:url('img/${/^[\w.-]+$/.test(m.img) ? m.img : ''}')"></div><div><b>${esc(m.modelo)}</b><br><small>Linha ${esc(m.linha)} · ${m.serie.length} itens de série</small></div>`;
  const fixos = m.itens.filter(i => tipo(i).startsWith('fixo'));
  $('vfixos').innerHTML = fixos.length ? '<h3>Itens base</h3>' + fixos.map(i => `<div class="fix"><span class="n">${esc(i.n)}${i.d ? '<small>' + esc(i.d) + '</small>' : ''}</span><span class="p">${brl(i.v)}</span></div>`).join('') : '';
  const grupos = [...new Set(m.itens.filter(i => tipo(i).startsWith('escol')).map(i => i.g))];
  const escPre = Object.fromEntries((pre.escolhas || []).map(e => [e.g, e.n]));
  $('vescs').innerHTML = grupos.map((g, k) => {
    const its = m.itens.filter(i => tipo(i).startsWith('escol') && i.g === g);
    const padrao = escPre[g] || (its.find(i => i.on) || its[0]).n;
    return `<label class="campo">${esc(g)} <small>(padrão do link; o cliente pode trocar)</small><select data-g="${esc(g)}">` +
      its.map(i => `<option value="${esc(i.n)}"${i.n === padrao ? ' selected' : ''}>${esc(i.n)} · ${i.v ? brl(i.v) : 'incluso'}</option>`).join('') + '</select></label>';
  }).join('');
  const ops = m.itens.filter(i => tipo(i).startsWith('opc'));
  $('vopsbox').hidden = !ops.length;
  $('vops').innerHTML = ops.map((i, k) => `<label class="opt" for="vo${k}"><input type="checkbox" id="vo${k}" data-n="${esc(i.n)}" data-g="${esc(i.g)}"${(pre.opcionais ? pre.opcionais.includes(i.n) : i.on) ? ' checked' : ''}><span class="n">${esc(i.n)}${i.g ? '<small>Um por grupo: ' + esc(i.g) + '</small>' : ''}</span><span class="p">${brl(i.v)}</span></label>`).join('');
  calc();
}

function selecao() {
  const m = modeloAtual();
  const escolhas = {};
  $('vescs').querySelectorAll('select').forEach(s => escolhas[s.dataset.g] = s.value);
  const opcionais = [...$('vops').querySelectorAll('input:checked')].map(i => i.dataset.n);
  return { m, escolhas, opcionais };
}

function calc() {
  const { m, escolhas, opcionais } = selecao();
  const fixos = m.itens.filter(i => tipo(i).startsWith('fixo'));
  const escs = Object.entries(escolhas).map(([g, n]) => m.itens.find(i => tipo(i).startsWith('escol') && i.g === g && i.n === n)).filter(Boolean);
  const ops = m.itens.filter(i => tipo(i).startsWith('opc') && opcionais.includes(i.n));
  const cheio = r2([...fixos, ...escs, ...ops].reduce((a, i) => a + i.v, 0));
  const d = Math.abs(num($('desconto').value));
  const linhas = [['Itens base', fixos.reduce((a, i) => a + i.v, 0)], ...escs.map(i => [i.g + ': ' + i.n, i.v])];
  if (ops.length) linhas.push(['Opcionais (' + ops.length + ')', ops.reduce((a, i) => a + i.v, 0)]);
  if (d) linhas.push(['Desconto', -d]);
  $('vres').innerHTML = linhas.filter(l => l[0] !== 'Itens base' || fixos.length).map(l => `<div class="row"><span>${esc(l[0])}</span><span>${l[1] < 0 ? '− ' + brl(-l[1]) : l[1] ? brl(l[1]) : 'incluso'}</span></div>`).join('') +
    (d ? `<div class="row"><span>Preço cheio</span><span>${brl(cheio)}</span></div><div class="row"><span>Desconto %</span><span>${(d / cheio * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span></div>` : '');
  $('vtot').textContent = brl(cheio - d);
  const pg = PAG.ler(PAG.gravar(pagSel()));
  $('pgtxt').textContent = PAG.texto(pg, r2(cheio - d));
  return { cheio, d };
}

function recentes(lista) {
  $('rec').innerHTML = '<tr><th>Nº</th><th>Cliente</th><th>Modelo</th><th>Vendedor</th><th>Emissão</th><th>Status</th><th>Aberturas</th><th></th></tr>' +
    lista.map(p => `<tr><td>${esc(p.numero)}</td><td>${esc(p.cliente)}</td><td>${esc(p.modelo)}</td><td>${esc(p.vendedor || '')}</td><td>${dt(p.emissao)}</td><td class="st">${esc(p.status)}</td><td>${p.aberturas}</td>` +
      `<td>${[p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">Abrir</a>` : '', /substitu|cancel/i.test(p.status) ? '' : `<button type="button" class="lnk" data-v="${esc(p.token)}">Nova versão</button>`].filter(Boolean).join(' · ')}</td></tr>`).join('');
}

async function novaVersao(token) {
  const r = await get({ a: 'proposta', t: token });
  if (!r.ok) return alert('Não encontrei essa proposta.');
  if (!CAT.modelos.some(m => m.modelo === r.modelo)) return alert('O modelo ' + r.modelo + ' não está no catálogo (aba Produtos).');
  anterior = token;
  $('modelo').value = r.modelo;
  for (const [id, v] of [['cliente', r.cliente], ['telefone', r.telefone.replace(/^55/, '')], ['cidade', r.cidade], ['prazo', r.prazo]]) $(id).value = v;
  $('desconto').value = r.desconto ? String(r.desconto).replace('.', ',') : '';
  pagPreencher(r.pagamento);
  $('obs').value = r.obs || '';
  montar(r);
  $('versaobox').hidden = false; $('versaonum').textContent = r.numero;
  $('pronto').hidden = true;
  scrollTo({ top: 0, behavior: 'smooth' });
}

async function gerar() {
  const { m, escolhas, opcionais } = selecao();
  const { cheio, d } = calc();
  $('gerarerro').hidden = true;
  if (!$('cliente').value.trim()) { $('gerarerro').hidden = false; $('gerarerro').textContent = 'Preencha o nome do cliente.'; return $('cliente').focus(); }
  if (d >= cheio) { $('gerarerro').hidden = false; $('gerarerro').textContent = 'O desconto é maior que o preço.'; return; }
  $('gerar').disabled = true; $('gerar').textContent = 'Gerando…';
  let r;
  try {
    r = await post({ a: 'criar', dados: { modelo: m.modelo, cliente: $('cliente').value.trim(), telefone: $('telefone').value, cidade: $('cidade').value,
      validade: $('validade').value, pagamento: PAG.gravar(pagSel()), obs: $('obs').value, prazo: $('prazo').value, desconto: d, escolhas, opcionais, anterior } });
  } catch (e) { r = { erro: 'rede' }; }
  $('gerar').disabled = false; $('gerar').textContent = 'Gerar link da proposta';
  if (!r.ok) { $('gerarerro').hidden = false; $('gerarerro').textContent = 'Não foi possível gerar (' + (r.erro || 'erro') + ').'; return; }
  const link = PAGINA + '?p=' + r.token;
  $('pronto').hidden = false; $('pnum').textContent = r.numero; $('plink').value = link; $('pabrir').href = link;
  const nome = $('cliente').value.trim().split(' ')[0];
  const txt = `Oi, ${nome}! Segue a sua proposta do ${m.modelo}` + (r.versao > 1 ? ' atualizada' : '') + `. É só abrir o link, conferir os itens${opcionais.length || Object.keys(escolhas).length ? ' e escolher as opções' : ''} 👇\n\n${link}\n\n${r.vendedor || CAT.vendedor || 'Cris'} | AVANTTI Agro & Náutica`;
  const tel = $('telefone').value.replace(/\D/g, '');
  $('pwa').href = 'https://wa.me/' + (tel ? (tel.length <= 11 ? '55' + tel : tel) : '') + '?text=' + encodeURIComponent(txt);
  anterior = ''; $('versaobox').hidden = true;
  try { const c = await get({ a: 'catalogo' }); if (c.ok) recentes(c.recentes); } catch (e) {}
}

$('login').addEventListener('submit', e => { e.preventDefault(); senha = $('senha').value; localStorage.setItem('av_vend', senha); $('loginerro').hidden = true; entrar(); });
$('modelo').addEventListener('change', () => montar());
$('vescs').addEventListener('change', calc);
$('vops').addEventListener('change', e => {
  const g = e.target.dataset.g;
  if (g && e.target.checked) $('vops').querySelectorAll(`input[data-g="${CSS.escape(g)}"]`).forEach(x => { if (x !== e.target) x.checked = false; });
  calc();
});
$('desconto').addEventListener('input', calc);
$('pgforma').addEventListener('change', () => { pagCampos(); calc(); });
$('pgent').addEventListener('input', calc);
$('pgparc').addEventListener('change', calc);
pagCampos();
$('gerar').addEventListener('click', gerar);
$('copiar').addEventListener('click', () => { $('plink').select(); navigator.clipboard ? navigator.clipboard.writeText($('plink').value) : document.execCommand('copy'); $('copiar').textContent = 'Copiado!'; setTimeout(() => $('copiar').textContent = 'Copiar link', 1500); });
$('rec').addEventListener('click', e => { if (e.target.dataset.v) novaVersao(e.target.dataset.v); });
$('versaox').addEventListener('click', () => { anterior = ''; $('versaobox').hidden = true; });
$('sair').addEventListener('click', () => { localStorage.removeItem('av_vend'); senha = ''; location.reload(); });
entrar();
}
