{
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dt = s => { const [a, m, d] = String(s).split('-'); return d ? d + '/' + m + '/' + a : s; };
const r2 = v => Math.round(v * 100) / 100;
const API = window.API_URL;
const token = new URLSearchParams(location.search).get('p') || window.TOKEN_DEMO || '';
const wa = (num, t) => 'https://wa.me/' + num + '?text=' + encodeURIComponent(t);

function aviso(tit, txt, num, texto, botao) {
  $('load').hidden = true; $('app').hidden = true; $('msg').hidden = false;
  $('msgt').textContent = tit; $('msgp').textContent = txt;
  $('msgb').href = wa(num || window.WHATS_PADRAO, texto);
  if (botao) $('msgb').textContent = botao;
}

function render(P) {
  const nome = P.consultor || 'Cris';
  const barco = /sportman|marine/i.test(P.linha + ' ' + P.modelo);
  P.escolhas = P.escolhas || [];
  document.title = 'Proposta ' + P.numero + ' · ' + P.modelo;
  $('docbox').hidden = false; $('num').textContent = 'Nº ' + P.numero;
  const motor = (P.sub || '').split('·')[0].trim();
  $('mod').textContent = 'Ventura · Linha ' + (P.linha || P.modelo.split(' ')[0]);
  $('tit').innerHTML = esc(P.modelo) + (motor ? '<br>' + esc(motor) : '');
  $('val').textContent = 'Proposta válida até ' + dt(P.validade);
  const fone = String(P.telefone || '').replace(/^55/, '').replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
  $('meta').innerHTML = [['Data de emissão', dt(P.emissao)], ['Consultor', P.consultorNome || nome], ['Cliente', '<b>' + esc(P.cliente) + '</b>'], ['Telefone', esc(fone)]]
    .map((m, i) => `<div class="f"><div class="l">${m[0]}</div><div class="v">${i === 2 || i === 3 ? m[1] : esc(m[1])}</div></div>`).join('');
  if (P.img && /^[\w.-]+$/.test(P.img)) {
    const ph = $('ph'), src = 'img/' + P.img;
    ph.style.setProperty('--img', 'url("' + src + '")');
    // foto com o mesmo formato da moldura (e sem transparência) ocupa a moldura toda; as demais aparecem inteiras
    const im = new Image();
    im.onload = () => { const r = im.naturalWidth / im.naturalHeight, rb = ph.clientWidth / ph.clientHeight; ph.classList.toggle('fill', !/\.png$/i.test(src) && Math.abs(r / rb - 1) < 0.12); };
    im.src = src;
  }

  const preco = v => v ? brl(v) : 'Incluso';
  const titulo = g => /motor/i.test(g) ? 'Escolha o motor' : /cor/i.test(g) ? 'Escolha a cor' : 'Escolha: ' + g;
  $('escbox').innerHTML = P.escolhas.map((e, k) => `<div class="grp"><h2>${esc(titulo(e.g))}</h2>` + e.itens.map(i =>
    `<label class="opt" for="${esc(i.id)}"><input type="radio" name="g${k}" id="${esc(i.id)}" data-id="${esc(i.id)}"${i.on ? ' checked' : ''}><span class="n">${esc(i.n)}${i.d ? '<small>' + esc(i.d) + '</small>' : ''}</span><span class="p">${preco(i.v)}</span></label>`).join('') + '</div>').join('');
  $('optt').textContent = barco ? 'Monte o seu barco' : 'Opcionais';
  $('serit').textContent = barco ? 'Já vem no seu barco' : 'Itens de série';
  $('opts').innerHTML = P.opcionais.map(o => `<label class="opt" for="o-${esc(o.id)}"><input type="checkbox" id="o-${esc(o.id)}" data-id="${esc(o.id)}"${o.on ? ' checked' : ''}><span class="n">${esc(o.n)}${o.d ? '<small>' + esc(o.d) + '</small>' : ''}</span><span class="p">${brl(o.v)}</span></label>`).join('');
  $('optbox').hidden = !P.opcionais.length;
  $('oprow').hidden = !P.opcionais.length;
  const linhaFix = f => `<div class="fix${f.desc ? ' desc' : ''}"><span class="n">${esc(f.n)}${f.d ? '<small>' + esc(f.d) + '</small>' : ''}</span><span class="p">${f.desc ? '− ' + brl(Math.abs(f.v)) : brl(f.v)}</span></div>`;
  const fixos = P.fixos.filter(f => !f.desc), descs = P.fixos.filter(f => f.desc);
  $('fixos').innerHTML = fixos.map(linhaFix).join('');
  $('descres').innerHTML = descs.map(linhaFix).join('');
  $('serie').innerHTML = P.serie.map(s => '<li>' + esc(s) + '</li>').join('');
  $('seriebox').hidden = !P.serie.length;
  $('cond').innerHTML = P.cond.map(c => '<tr><td>' + esc(c[0]) + '</td><td' + (c[0] === 'Pagamento' ? ' id="condpag"' : '') + '>' + esc(c[0] === 'Pagamento' ? PAG.rotulo(c[1]) : c[1]) + '</td></tr>').join('');

  const base = P.fixos.reduce((a, f) => a + f.v, 0);
  const escolhidos = () => P.escolhas.map(e => ({ g: e.g, it: e.itens.find(i => $(i.id).checked) || e.itens.find(i => i.on) }));
  const sel = () => P.opcionais.filter(o => $('o-' + o.id).checked);
  const somaEsc = l => l.reduce((a, x) => a + x.it.v, 0);
  const inicial = r2(base + P.escolhas.reduce((a, e) => a + (e.itens.find(i => i.on) || { v: 0 }).v, 0) + P.opcionais.filter(o => o.on).reduce((a, o) => a + o.v, 0));
  const pagBruto = (P.cond.find(c => c[0] === 'Pagamento') || [])[1], pgc = PAG.ler(pagBruto);
  const pagTexto = t => pgc ? PAG.texto(pgc, t) : (pagBruto || '');

  // escolhas guardadas no endereço: reabrir o link em outro navegador mantém a simulação
  const ids = () => sel().map(o => o.id).concat(escolhidos().map(x => x.it.id));
  const salvas = new URLSearchParams(location.search).get('s');
  if (salvas !== null) {
    const l = salvas.split('.'), grupos = {};
    P.escolhas.forEach(e => { const i = e.itens.find(x => l.includes(x.id)); if (i) $(i.id).checked = true; });
    P.opcionais.forEach(o => { const on = l.includes(o.id) && !(o.g && grupos[o.g]); if (on && o.g) grupos[o.g] = 1; $('o-' + o.id).checked = on; });
  }
  const linkSim = () => location.origin + location.pathname + '?p=' + encodeURIComponent(token) + '&s=' + ids().join('.');
  const disclaimer = `<b>Esta é uma simulação, não um pedido fechado.</b> Valores válidos até ${esc(dt(P.validade))}, para os itens e a forma de pagamento escolhidos aqui. A compra só é fechada após a confirmação da AVANTTI, por escrito, da disponibilidade do produto, do prazo de entrega e do pagamento. Financiamento e consórcio dependem de aprovação da instituição responsável. Fotos ilustrativas. Em caso de dúvida, vale a versão registrada na AVANTTI sob o nº ${esc(P.numero)}.`;
  $('disc').innerHTML = disclaimer;

  function upd() {
    const s = sel(), es = escolhidos(), so = r2(s.reduce((a, o) => a + o.v, 0)), t = r2(base + somaEsc(es) + so);
    $('escres').innerHTML = es.map(x => `<div class="fix"><span class="n">${esc(x.g)}<small>${esc(x.it.n)}</small></span><span class="p">${preco(x.it.v)}</span></div>`).join('');
    $('qtd').textContent = s.length; $('sop').textContent = brl(so);
    for (const i of ['tot', 'tot2', 'tot3']) $(i).textContent = brl(t);
    const pag = pagTexto(t);
    $('pagres').hidden = !pag; $('pagtxt').textContent = pag;
    if ($('condpag') && pag) $('condpag').textContent = pag;
    const d = r2(t - inicial);
    $('chg').textContent = d ? (d > 0 ? '+ ' : '− ') + brl(Math.abs(d)) + ' em relação à proposta original' : '';
    const msg = ['Olá, ' + nome + '! Aceito a proposta nº ' + P.numero + '.', '',
      (barco ? '🚤 ' : '✅ ') + P.modelo + (P.sub ? ' ' + P.sub : ''),
      ...es.map(x => '• ' + x.g + ': ' + x.it.n),
      ...(P.opcionais.length ? ['', 'Opcionais escolhidos:', ...(s.length ? s.map(o => '☑ ' + o.n + ' – ' + brl(o.v)) : ['(nenhum)'])] : []),
      '', 'Total: ' + brl(t),
      ...(pag ? ['Pagamento: ' + pag] : []), '',
      'Pode seguir com o pedido?'].join('\n');
    $('ok').href = $('ok2').href = wa(P.whats, msg);
  }
  $('dq').href = wa(P.whats, 'Olá, ' + nome + '! Estou vendo a proposta nº ' + P.numero + ' do ' + P.modelo + ' e tenho uma dúvida:');

  const mudou = () => { upd(); try { history.replaceState(null, '', linkSim()); } catch (e) {} };
  $('escbox').addEventListener('change', mudou);
  $('opts').addEventListener('change', e => {
    const o = P.opcionais.find(x => x.id === e.target.dataset.id);
    if (o && o.g && e.target.checked) P.opcionais.filter(x => x.g === o.g && x !== o).forEach(x => $('o-' + x.id).checked = false);
    mudou();
  });

  // registra o aceite na planilha sem segurar a abertura do WhatsApp
  const registrar = () => {
    const body = JSON.stringify({ t: token, ops: sel().map(o => o.id).concat(escolhidos().map(x => x.it.id)) });
    let foi = false;
    try { foi = navigator.sendBeacon && navigator.sendBeacon(API, new Blob([body], { type: 'text/plain' })); } catch (e) {}
    if (!foi) fetch(API, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body }).catch(() => {});
    $('aceitou').hidden = false;
    $('aceitou').textContent = 'Recebemos seu aceite. Envie a mensagem no WhatsApp para o ' + nome + ' confirmar o pedido.';
  };
  $('ok').addEventListener('click', registrar);
  $('ok2').addEventListener('click', registrar);

  // ===== Simulação em PDF: registra na planilha e abre a impressão do navegador (Salvar como PDF) =====
  let geradaEm = '';
  function montarFolha() {
    const s = sel(), es = escolhidos(), t = r2(base + somaEsc(es) + s.reduce((a, o) => a + o.v, 0)), pag = pagTexto(t);
    const agora = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
    const tr = (n, d, v, c) => `<tr${c ? ' class="' + c + '"' : ''}><td>${esc(n)}${d ? '<small>' + esc(d) + '</small>' : ''}</td><td>${v}</td></tr>`;
    const foto = P.img && /^[\w.-]+$/.test(P.img) ? `<img class="ft" src="img/${P.img}" alt="">` : '';
    const link = linkSim();
    $('folha').innerHTML = `<div class="ftop"><img src="img/avantti.png" alt=""><div>Av. Brasília, 2736 · Jd. Nova Yorque<br>CEP 16018-000 · Araçatuba–SP<br>(18) 99702-0038 · @avanttiagro</div><img src="img/ventura.png" alt=""></div>
<div class="ftit"><b>SIMULAÇÃO</b><span>Proposta nº ${esc(P.numero)}</span></div>
<div class="fcab">${foto}<div><h1>${esc(P.modelo)}</h1><p>Cliente: <b>${esc(P.cliente)}</b></p><p>Consultor: ${esc(P.consultorNome || nome)}</p><p>Gerada em ${esc(geradaEm || agora)}</p><p class="fval">Válida até ${esc(dt(P.validade))}</p></div></div>
<table class="fit">${fixos.map(f => tr(f.n, f.d, brl(f.v))).join('')}${es.map(x => tr(x.g + ': ' + x.it.n, x.it.d, preco(x.it.v))).join('')}${s.map(o => tr(o.n, o.d, brl(o.v))).join('')}${descs.map(f => tr(f.n, f.d, '− ' + brl(Math.abs(f.v)), 'fdesc')).join('')}${tr('Total', '', brl(t), 'ftot')}</table>
${pag ? `<div class="fpag"><b>Pagamento:</b> ${esc(pag)}</div>` : ''}
<div class="fdisc">${disclaimer}</div>
${P.serie.length ? `<h2>${esc($('serit').textContent)}</h2><ul>${P.serie.map(i => '<li>' + esc(i) + '</li>').join('')}</ul>` : ''}
<h2>Entrega e condições</h2><table class="fcond">${P.cond.filter(c => c[0] !== 'Pagamento').map(c => `<tr><td>${esc(c[0])}</td><td>${esc(c[1])}</td></tr>`).join('')}</table>
<p class="flink">Confira a versão atual desta proposta em:<br><a href="${esc(link)}">${esc(link)}</a></p>`;
    return t;
  }
  window.addEventListener('beforeprint', montarFolha);
  const ua = navigator.userAgent;
  const interno = /; wv\)|FBAN|FBAV|Instagram|WhatsApp/i.test(ua) || (/iPhone|iPad/.test(ua) && !/Safari\//.test(ua));
  const semTela = 'Se a tela para salvar não abrir, copie o link abaixo e abra no Chrome ou no Safari. Suas escolhas ficam salvas nele.';
  const dica = t => { $('pdfmsg').hidden = false; $('pdfmsg').textContent = t; };
  if (interno) { dica(semTela); $('copiar').hidden = false; }
  $('copiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(linkSim()); $('copiar').textContent = 'Link copiado'; }
    catch (e) { window.prompt('Copie o link:', linkSim()); }
  });
  $('pdf').addEventListener('click', async () => {
    const bt = $('pdf'), campos = [...document.querySelectorAll('#escbox input,#opts input')];
    const travar = v => { bt.disabled = v; campos.forEach(c => c.disabled = v); };
    travar(true); bt.textContent = 'Preparando…';
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 20000);
      const r = await (await fetch(API + '?' + new URLSearchParams({ a: 'simulacao', v: '0', t: token, ops: ids().join(',') }), { redirect: 'follow', signal: ctl.signal })).json();
      clearTimeout(tm);
      if (/^(expirada|substituida|cancelada|nao_encontrada)$/.test(r.erro)) return location.reload();
      if (!r.ok) throw new Error(r.erro);
      geradaEm = r.em || '';
      const t = montarFolha();
      if (r.total !== undefined && Math.abs(r.total - t) > 0.004) return location.reload(); // valores mudaram na planilha
      await Promise.all([...document.querySelectorAll('#folha img')].map(i => i.decode().catch(() => {})));
      dica('Simulação registrada. Para fechar, toque em "Aceitar pelo WhatsApp" ou tire suas dúvidas com o ' + nome + '. ' + semTela);
      $('copiar').hidden = false;
      const tit = document.title;
      document.title = 'Simulacao_AVANTTI_' + P.numero;
      try { window.print(); } finally { setTimeout(() => { document.title = tit; }, 1500); }
    } catch (e) {
      dica('Não foi possível gerar a simulação agora. Verifique sua conexão e tente de novo.');
    } finally {
      travar(false); bt.textContent = 'Salvar minha simulação em PDF';
    }
  });

  if (P.aceita) {
    $('aceitou').hidden = false;
    $('aceitou').textContent = 'Você aceitou esta proposta' + (P.aceita.em ? ' em ' + P.aceita.em : '') + '. Se quiser mudar algo, é só falar com o ' + nome + '.';
  }
  upd();
  $('load').hidden = true; $('app').hidden = false;
}

async function iniciar() {
  if (!token) return aviso('Link incompleto', 'Este endereço não tem o código da proposta. Peça o link de novo ao seu consultor.', null, 'Olá! Recebi um link de proposta que não abriu. Pode me mandar de novo?');
  let P;
  try {
    const r = await fetch(API + '?t=' + encodeURIComponent(token), { redirect: 'follow' });
    P = await r.json();
  } catch (e) {
    return aviso('Não foi possível carregar', 'Verifique sua conexão e tente de novo em instantes.', null, 'Olá! Não consegui abrir o link da minha proposta.', 'Avisar o consultor');
  }
  const nome = P.consultor || 'Cris';
  if (P.ok) return render(P);
  if (P.erro === 'expirada') return aviso('Esta proposta expirou', 'A proposta nº ' + P.numero + ' valia até ' + dt(P.validade) + '. Fale com o ' + nome + ' para receber valores atualizados.', P.whats, 'Olá, ' + nome + '! A proposta nº ' + P.numero + ' do ' + P.modelo + ' venceu. Pode me mandar uma atualizada?', 'Pedir proposta atualizada');
  if (P.erro === 'substituida') {
    aviso('Sua proposta foi atualizada', 'Existe uma versão mais nova da proposta nº ' + P.numero + '. Abra a versão atual para ver os valores.', P.whats, '', 'Abrir a versão atual');
    if (P.novo && /^https:\/\//.test(P.novo)) $('msgb').href = P.novo; else { $('msgb').href = wa(P.whats, 'Olá, ' + nome + '! Pode me mandar a versão atual da minha proposta?'); $('msgb').textContent = 'Pedir a versão atual'; }
    return;
  }
  if (P.erro === 'cancelada') return aviso('Proposta indisponível', 'A proposta nº ' + P.numero + ' não está mais disponível. Fale com o ' + nome + ' para receber uma nova.', P.whats, 'Olá, ' + nome + '! Tentei abrir a proposta nº ' + P.numero + ' e ela está indisponível.', 'Pedir nova proposta');
  return aviso('Proposta não encontrada', 'Confira se o link está completo ou peça um novo ao seu consultor.', P.whats, 'Olá! Recebi um link de proposta que não abriu. Pode me mandar de novo?');
}
iniciar();
}
