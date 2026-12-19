// Teste ponta a ponta: node test/e2e.js
const { chromium } = require('playwright');
const { iniciar } = require('./servidor-teste');
const assert = (c, m) => { if (!c) { console.error('FALHOU:', m); process.exitCode = 1; } else console.log('ok -', m); };

(async () => {
  const porta = 8766;
  const { srv, ss } = await iniciar(porta);
  const P = ss.getSheetByName('Propostas'), L = ss.getSheetByName('Log');
  const cab = P.d[0], col = n => cab.indexOf(n);
  const linha = P.d[1], token = linha[col('Token')];
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 390, height: 844 } });
  const erros = []; pg.on('pageerror', e => erros.push(e.message));
  const url = `http://localhost:${porta}/?p=`;

  await pg.goto(url + token); await pg.waitForSelector('#app:not([hidden])');
  assert(await pg.textContent('#tot2') === 'R$ 127.100,00', 'total inicial');
  assert(linha[col('Aberturas')] === 1, 'abertura registrada na planilha');

  await pg.click('label[for=o-o6]'); // GPS 5"
  await pg.click('label[for=o-o7]'); // GPS 7" desmarca o 5"
  assert(!(await pg.isChecked('#o-o6')) && await pg.isChecked('#o-o7'), 'GPS 5" e 7" se excluem');
  assert(await pg.textContent('#tot2') === 'R$ 134.100,00', 'total soma GPS 7"');
  await pg.click('label[for=o-o2]'); // tira EVA
  assert(await pg.textContent('#tot2') === 'R$ 124.100,00', 'total desconta EVA');
  const href = await pg.getAttribute('#ok', 'href');
  assert(href.startsWith('https://wa.me/5518997020038?text=') && decodeURIComponent(href).includes('Total: R$ 124.100,00'), 'link do WhatsApp com total');

  await pg.route('https://wa.me/**', r => r.fulfill({ body: 'wa' }));
  await pg.click('#ok2');
  await pg.waitForTimeout(500);
  assert(linha[col('Status')] === 'Aceita', 'status vira Aceita');
  assert(linha[col('Total aceito')] === 124100, 'total aceito recalculado no servidor: ' + linha[col('Total aceito')]);
  assert(String(linha[col('Opcionais aceitos')]).includes('GPS 7"') && !String(linha[col('Opcionais aceitos')]).includes('EVA'), 'opcionais aceitos gravados');
  assert(L.d.some(l => l[3] === 'aceitou'), 'aceite no Log');

  await pg.goto(url + token); await pg.waitForSelector('#app:not([hidden])');
  assert(await pg.isVisible('#aceitou'), 'reabrir mostra que já aceitou');

  linha[col('Status')] = 'Ativa'; linha[col('Validade')] = new Date(2020, 0, 1);
  await pg.goto(url + token); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Esta proposta expirou', 'proposta vencida bloqueada');
  assert(!(await pg.content()).includes('100.000'), 'vencida não mostra preço');

  linha[col('Validade')] = new Date(2099, 0, 1); linha[col('Status')] = 'Cancelada';
  await pg.goto(url + token); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Proposta indisponível', 'cancelada bloqueada');

  await pg.goto(url + 'abc'); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Proposta não encontrada', 'token inválido');
  await pg.goto(url.replace('?p=', '')); await pg.waitForSelector('#msg:not([hidden])');
  assert(await pg.textContent('#msgt') === 'Link incompleto', 'sem token');

  assert(!erros.length, 'sem erros de script ' + erros.join(';'));
  await b.close(); srv.close();
})();
