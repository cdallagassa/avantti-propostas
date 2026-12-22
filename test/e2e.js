// Teste ponta a ponta: node test/e2e.js
// Valores fictícios (o catálogo de teste fica em servidor-teste.js; os preços reais só existem na planilha).
const { chromium } = require('playwright');
const { iniciar, SENHA_TESTE } = require('./servidor-teste');
const assert = (c, m) => { if (!c) { console.error('FALHOU:', m); process.exitCode = 1; } else console.log('ok -', m); };

(async () => {
  const porta = 8766;
  const { srv, ss } = await iniciar(porta);
  const P = ss.getSheetByName('Propostas'), L = ss.getSheetByName('Log'), I = ss.getSheetByName('Itens');
  const cab = P.d[0], col = n => cab.indexOf(n);
  const linha = P.d[1], token = linha[col('Token')];
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 390, height: 844 } });
  const erros = []; pg.on('pageerror', e => erros.push(e.message));
  const url = `http://localhost:${porta}/?p=`;

  // ===== Proposta criada pelo servidor =====
  assert(/^\d{10}$/.test(linha[col('Número')]), 'número = data + sequência: ' + linha[col('Número')]);
  assert(linha[col('Linha')] === 'Sportman' && linha[col('Versão')] === 1, 'linha e versão gravadas');
  assert(I.d.some(l => l[0] === token && l[1] === 'Desconto' && l[4] === -3000), 'desconto gravado como item negativo');

  // ===== Cliente: Sportman com motor, cor, opcionais e desconto =====
  await pg.goto(url + token); await pg.waitForSelector('#app:not([hidden])');
  assert(await pg.textContent('#tot2') === 'R$ 151.000,00', 'total inicial com F60, capota e desconto');
  assert(linha[col('Aberturas')] === 1, 'abertura registrada na planilha');
  assert((await pg.textContent('#descres')).includes('Desconto'), 'linha de desconto visível para o cliente');
  assert((await pg.textContent('#escbox')).includes('Escolha o motor') && (await pg.textContent('#escbox')).includes('Escolha a cor'), 'grupos de escolha (motor e cor)');

  await pg.click('label[for=e2]'); // F115
  assert(await pg.textContent('#tot2') === 'R$ 171.000,00', 'trocar para F115 soma a diferença');
  await pg.click('label[for=e4]'); // Marrom
  assert(await pg.textContent('#tot2') === 'R$ 171.000,00', 'cor não muda o preço');
  await pg.click('label[for=o-o2]'); // GPS 5"
  await pg.click('label[for=o-o3]'); // GPS 7" desmarca o 5"
  assert(!(await pg.isChecked('#o-o2')) && await pg.isChecked('#o-o3'), 'GPS 5" e 7" se excluem');
  await pg.click('label[for=o-o1]'); // tira capota
  await pg.click('label[for=o-o0]'); // põe carreta
  assert(await pg.textContent('#tot2') === 'R$ 187.000,00', 'total com GPS 7", carreta e sem capota');
  const href = await pg.getAttribute('#ok', 'href');
  const msg = decodeURIComponent(href);
  assert(href.startsWith('https://wa.me/5518997020038?text=') && msg.includes('Total: R$ 187.000,00') && msg.includes('F115') && msg.includes('Marrom'), 'link do WhatsApp com total, motor e cor');

  // ===== Simulação em PDF =====
  const disc = await pg.textContent('#disc');
  assert(disc.includes('não um pedido fechado') && disc.includes('01/01/2099') && disc.includes(linha[col('Número')]), 'aviso com validade e número perto do total');
  await pg.evaluate(() => { window.print = () => { window.imprimiu = document.title; }; });
  await pg.click('#pdf'); await pg.waitForFunction(() => window.imprimiu);
  assert(await pg.evaluate(() => window.imprimiu) === 'Simulacao_AVANTTI_' + linha[col('Número')], 'nome do arquivo com o número');
  const sim = L.d.filter(l => l[3] === 'simulou (PDF)');
  assert(sim.length === 1 && sim[0][4].includes('Total 187000') && sim[0][4].includes('Yamaha F115') && sim[0][4].includes('Marrom'), 'simulação no Log: ' + (sim[0] || [])[4]);
  assert(linha[col('Status')] === 'Ativa', 'simular não aceita a proposta');
  const folha = await pg.textContent('#folha');
  assert(['SIMULAÇÃO', 'Cliente Teste', '10:30', 'Motor: Yamaha F115', 'Cor: Marrom', 'GPS 7"', 'Carreta', 'Desconto', 'R$ 187.000,00', 'não um pedido fechado'].every(x => folha.includes(x)), 'folha com as escolhas do cliente');
  assert(!/F60|Preto|Capota|GPS 5"/.test(folha), 'folha sem o que não foi escolhido');
  if (process.env.SHOT_DIR) { await pg.pdf({ path: process.env.SHOT_DIR + '/simulacao.pdf', preferCSSPageSize: true, printBackground: true }); await pg.screenshot({ path: process.env.SHOT_DIR + '/cel.png', fullPage: true }); }
  const outra = await b.newPage({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' });
  await outra.goto(pg.url()); await outra.waitForSelector('#app:not([hidden])');
  assert(await outra.textContent('#tot2') === 'R$ 187.000,00', 'link com as escolhas reabre a mesma simulação');
  assert(await outra.isVisible('#copiar') && (await outra.textContent('#pdfmsg')).includes('Chrome'), 'navegador interno recebe orientação');
  await outra.evaluate(() => { window.print = () => { window.imprimiu = 1; }; });
  linha[col('Status')] = 'Cancelada';
  await outra.click('#pdf'); await outra.waitForSelector('#msg:not([hidden])');
  assert(await outra.textContent('#msgt') === 'Proposta indisponível' && !(await outra.evaluate(() => window.imprimiu)), 'proposta que saiu do ar com a tela aberta não gera PDF');
  assert(L.d.filter(l => l[3] === 'simulou (PDF)').length === 1, 'e não registra simulação');
  linha[col('Status')] = 'Ativa'; await outra.close();

  await pg.route('https://wa.me/**', r => r.fulfill({ body: 'wa' }));
  await pg.click('#ok2');
  await pg.waitForTimeout(500);
  assert(linha[col('Status')] === 'Aceita', 'status vira Aceita');
  assert(linha[col('Total aceito')] === 187000, 'total aceito recalculado no servidor: ' + linha[col('Total aceito')]);
  const aceitos = String(linha[col('Opcionais aceitos')]);
  assert(aceitos.includes('Motor: Yamaha F115') && aceitos.includes('Cor: Marrom') && aceitos.includes('GPS 7"') && !aceitos.includes('Capota'), 'escolhas e opcionais aceitos gravados: ' + aceitos);
  assert(L.d.some(l => l[3] === 'aceitou'), 'aceite no Log');

  await pg.goto(url + token); await pg.waitForSelector('#app:not([hidden])');
  assert(await pg.isVisible('#aceitou'), 'reabrir mostra que já aceitou');

  // ===== Vendedor =====
  const v = await b.newPage({ viewport: { width: 1280, height: 900 } });
  v.on('pageerror', e => erros.push('vendedor: ' + e.message));
  await v.route('https://wa.me/**', r => r.fulfill({ body: 'wa' }));
  const vurl = `http://localhost:${porta}/vendedor.html`;
  await v.goto(vurl); await v.waitForSelector('#login:not([hidden])');
  await v.fill('#senha', 'errada'); await v.click('#login button');
  await v.waitForSelector('#loginerro:not([hidden])');
  assert(await v.textContent('#loginerro') === 'Senha incorreta.', 'senha errada recusada');
  await v.fill('#senha', SENHA_TESTE); await v.click('#login button');
  await v.waitForSelector('#app:not([hidden])');
  const modelos = await v.$$eval('#modelo option', os => os.map(o => o.value));
  assert(modelos.includes('Kayo A50') && modelos.includes('Sportman 600') && !modelos.includes('Modelo inativo'), 'catálogo sem produto inativo: ' + modelos);
  assert(!(await v.content()).includes('Não deve aparecer'), 'produto inativo fora da página');

  // Kayo: sem opcionais
  await v.selectOption('#modelo', 'Kayo A50');
  assert(await v.isHidden('#vopsbox'), 'Kayo sem bloco de opcionais');
  assert(await v.textContent('#vtot') === 'R$ 5.000,00', 'total do Kayo');
  await v.click('#gerar');
  assert(await v.textContent('#gerarerro') === 'Preencha o nome do cliente.', 'exige nome do cliente');
  await v.fill('#cliente', 'Ana Teste'); await v.fill('#telefone', '18 90000-0000'); await v.fill('#desconto', '200');
  assert(await v.textContent('#vtot') === 'R$ 4.800,00', 'desconto no resumo do vendedor');
  assert(await v.isHidden('#pgentc') && await v.isHidden('#pgparcc'), 'à vista esconde entrada e parcelas');
  await v.selectOption('#pgforma', 'cartao'); await v.fill('#pgent', '50'); await v.selectOption('#pgparc', '12');
  assert(await v.textContent('#pgtxt') === 'Entrada de R$ 2.400,00 (50%) no Pix + 12x de R$ 200,00 no cartão de crédito', 'cálculo de entrada e parcelas no vendedor');
  await v.click('#chips button'); await v.click('#chips button');
  assert(await v.inputValue('#obs') === 'Entrega técnica na loja, com orientação de uso e manutenção', 'sugestão entra uma vez só');
  await v.click('#gerar'); await v.waitForSelector('#pronto:not([hidden])');
  const kayo = P.d.at(-1);
  assert(kayo[col('Modelo')] === 'Kayo A50' && kayo[col('Linha')] === 'Kayo' && kayo[col('Telefone')] === '5518900000000', 'proposta Kayo gravada');
  assert(kayo[col('Frete')].includes('Araçatuba'), 'frete posto em Araçatuba');
  const linkKayo = await v.inputValue('#plink');
  assert(linkKayo === url + kayo[col('Token')], 'link do cliente gerado');
  assert((await v.getAttribute('#pwa', 'href')).startsWith('https://wa.me/5518900000000?text='), 'botão WhatsApp para o cliente');

  await pg.goto(linkKayo); await pg.waitForSelector('#app:not([hidden])');
  assert(await pg.textContent('#tot2') === 'R$ 4.800,00', 'cliente vê total do Kayo com desconto');
  assert(await pg.isHidden('#optbox') && (await pg.textContent('#escbox')) === '', 'Kayo sem opcionais nem escolhas para o cliente');
  assert((await pg.textContent('#serie')).includes('Limitador de velocidade'), 'itens de série do Kayo');
  assert(kayo[col('Pagamento')] === 'pg:cartao:50:12', 'pagamento gravado estruturado');
  assert((await pg.textContent('#cond')).includes('Entrega técnica na loja'), 'observações aparecem para o cliente');
  assert(await pg.textContent('#pagtxt') === 'Entrada de R$ 2.400,00 (50%) no Pix + 12x de R$ 200,00 no cartão de crédito', 'cliente vê a condição calculada');
  assert(decodeURIComponent(await pg.getAttribute('#ok', 'href')).includes('Pagamento: Entrada de R$ 2.400,00'), 'condição vai na mensagem de aceite');
  assert((await pg.textContent('#cond')).includes('12x de R$ 200,00 no cartão de crédito'), 'condições mostram a forma de pagamento calculada');
  assert(await pg.isVisible('#cond') && (await pg.textContent('#cond')).includes('Araçatuba'), 'entrega e condições aberta e preenchida');

  // Nova versão do Sportman
  await v.click(`#rec button[data-v="${token}"]`);
  await v.waitForSelector('#versaobox:not([hidden])');
  assert(await v.inputValue('#cliente') === 'Cliente Teste' && await v.inputValue('#desconto') === '3000', 'nova versão preenche cliente e desconto');
  assert(await v.$eval('#vescs select[data-g="Motor"]', s => s.value) === 'Yamaha F115', 'nova versão mantém o motor aceito');
  await v.fill('#desconto', '5000');
  await v.click('#gerar'); await v.waitForSelector('#pronto:not([hidden])');
  const v2 = P.d.at(-1);
  assert(v2[col('Número')] === linha[col('Número')] + '-v2' && v2[col('Versão')] === 2, 'número da versão 2: ' + v2[col('Número')]);
  assert(linha[col('Status')] === 'Substituída' && linha[col('Substituída por')] === v2[col('Token')], 'anterior marcada como substituída');

  await pg.goto(url + token); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Sua proposta foi atualizada', 'link antigo avisa que foi atualizada');
  assert((await pg.getAttribute('#msgb', 'href')).endsWith('?p=' + v2[col('Token')]), 'link antigo aponta para a versão nova');
  await pg.goto(url + v2[col('Token')]); await pg.waitForSelector('#app:not([hidden])');
  assert(await pg.textContent('#tot2') === 'R$ 185.000,00', 'versão 2 com desconto maior');

  // senha nas rotas do vendedor
  const api = `http://localhost:${porta}/api`;
  const semSenha = await (await fetch(api + '?a=catalogo&k=x')).json();
  assert(semSenha.erro === 'senha', 'catálogo exige senha');
  const criarSem = await (await fetch(api, { method: 'POST', body: JSON.stringify({ a: 'criar', k: 'x', dados: { modelo: 'Kayo A50', cliente: 'X' } }) })).json();
  assert(criarSem.erro === 'senha', 'criar exige senha');

  // ===== Bloqueios =====
  const kt = kayo[col('Token')];
  kayo[col('Validade')] = new Date(2020, 0, 1);
  await pg.goto(url + kt); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Esta proposta expirou', 'proposta vencida bloqueada');
  assert(!(await pg.content()).includes('4.800'), 'vencida não mostra preço');

  kayo[col('Validade')] = new Date(2099, 0, 1); kayo[col('Status')] = 'Cancelada';
  await pg.goto(url + kt); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Proposta indisponível', 'cancelada bloqueada');

  await pg.goto(url + 'abc'); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Proposta não encontrada', 'token inválido');
  await pg.goto(url.replace('?p=', '')); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Link incompleto', 'sem token');

  await v.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/vendedor.png' : '/dev/null', fullPage: true }).catch(() => {});
  assert(!erros.length, 'sem erros de script ' + erros.join(';'));
  await b.close(); srv.close();
})();
