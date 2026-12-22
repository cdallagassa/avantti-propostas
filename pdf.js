// Desenha a simulação em PDF (A4, sempre 1 página). Carregado pelo app.js só quando o cliente pede o PDF.
// d: {numero,modelo,linha,cliente,consultor,whats,gerada,validade,itens:[{n,d,v,desc}],total,pag:{blocos:[{l,v,s}],texto},serieTit,serie,cond,link,aviso:[negrito,resto]}
window.gerarPDF = function (jsPDF, qrcode, d, im) {
  const G = [55, 52, 53], O = [193, 82, 39], O2 = [169, 68, 29], MUT = [107, 102, 103], B = [222, 217, 215], L = [246, 243, 241], W = [255, 255, 255], VD = [31, 122, 69], ZAP = [31, 157, 85];
  const limpa = s => String(s == null ? '' : s).replace(/\u2212/g, '–').replace(/[^\n\u0020-\u007e\u00a0-\u00ff–—‘’“”•…]/g, '').replace(/ {2,}/g, ' ').trim();
  const brl = v => (v < 0 ? '– ' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const zap = 'https://wa.me/' + d.whats + '?text=' + encodeURIComponent('Olá, ' + d.consultorCurto + '! Salvei a simulação da proposta nº ' + d.numero + ' (' + d.modelo + ') e quero conversar.');
  const fone = String(d.whats).replace(/^55(\d\d)(\d{4,5})(\d{4})$/, '($1) $2-$3');
  let doc;
  const LH = 0.3528 * 1.26;
  const fonte = (s, b) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(s); };
  const larg = (t, s, b) => { fonte(s, b); return doc.getTextWidth(limpa(t)); };
  // escreve a partir do topo y e devolve o y seguinte
  const T = (t, x, y, o = {}) => {
    const s = o.s || 9; fonte(s, o.b); doc.setTextColor(...(o.c || G));
    const ls = o.w ? doc.splitTextToSize(limpa(t), o.w) : [limpa(t)];
    fonte(s, o.b);
    ls.forEach((l, i) => doc.text(l, x, y + s * 0.3528 * 0.86 + i * s * LH, { align: o.al || 'left' }));
    return y + ls.length * s * LH;
  };
  const cabe = (t, w, max, min, b) => { let s = max; while (s > min && larg(t, s, b) > w) s -= 0.5; return s; };
  const caixa = (x, y, w, h, c, r = 2) => { doc.setFillColor(...c); doc.roundedRect(x, y, w, h, r, r, 'F'); };
  const linha = (x1, y, x2, c = B, e = 0.2) => { doc.setDrawColor(...c); doc.setLineWidth(e); doc.line(x1, y, x2, y); };
  const check = (x, y, s) => { doc.setDrawColor(...O); doc.setLineWidth(0.45); const u = s * 0.12; doc.line(x, y + u * 1.3, x + u, y + u * 2.3); doc.line(x + u, y + u * 2.3, x + u * 2.7, y); };
  const img = (i, x, y, h) => { const w = h * i.w / i.h; doc.addImage(i.data, i.t, x, y, w, h, i.k, 'FAST'); return w; };
  const qr = (x, y, t) => {
    const q = qrcode(0, 'M'); q.addData(d.link); q.make(); const n = q.getModuleCount(), m = t / (n + 4);
    doc.setFillColor(...W); doc.rect(x, y, t, t, 'F'); doc.setFillColor(...G);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) doc.rect(x + (c + 2) * m, y + (r + 2) * m, m + 0.02, m + 0.02, 'F');
    doc.link(x, y, t, t, { url: d.link });
  };
  const botao = (x, y, w, h, s) => { caixa(x, y, w, h, ZAP, 1.8); T('Falar no WhatsApp', x + w / 2, y + h / 2 - s * 0.18, { s, b: 1, c: W, al: 'center' }); doc.link(x, y, w, h, { url: zap }); };
  const titulo = (t, x, y, k) => { doc.setFillColor(...O); doc.rect(x, y + 0.3, 1.1, 3.9 * k, 'F'); return T(t, x + 2.8, y, { s: 11 * k, b: 1 }) + 1.2 * k; };

  function itens(x, y, w, k, comDesc) {
    const s = 9.2 * k;
    d.itens.forEach(i => {
      const vt = i.v ? brl(i.v) : 'Incluso', c = i.desc ? VD : G, vw = larg(vt, s, 1) + 4;
      y += 1.05 * k; T(vt, x + w, y, { s, b: 1, c, al: 'right' });
      y = T(i.n, x, y, { s, b: i.desc, c, w: w - vw });
      if (comDesc && i.d) y = T(i.d, x, y - 0.3, { s: 7.6 * k, c: MUT, w: w - vw });
      y += 0.9 * k; linha(x, y, x + w);
    });
    linha(x, y, x + w, G, 0.5); y += 1.6 * k;
    T('Total', x, y, { s: 12.5 * k, b: 1 }); return T(brl(d.total), x + w, y, { s: 12.5 * k, b: 1, al: 'right' });
  }
  function serie(x, y, w, k, cols) {
    if (!d.serie.length) return y;
    const s = 8.4 * k, gap = 5, cw = (w - gap * (cols - 1)) / cols; let cy = y, c = 0, mx = y;
    fonte(s); const alt = d.serie.map(t => { fonte(s); return doc.splitTextToSize(limpa(t), cw - 4.2).length * s * LH + 0.75 * k; });
    const alvo = alt.reduce((a, b) => a + b, 0) / cols + Math.max(...alt) / 2;
    d.serie.forEach((t, i) => {
      if (cols > 1 && c < cols - 1 && cy - y + alt[i] > alvo) { c++; cy = y; }
      const cx = x + c * (cw + gap); check(cx, cy + 0.7 * k, s); T(t, cx + 4.2, cy, { s, w: cw - 4.2 }); cy += alt[i]; mx = Math.max(mx, cy);
    });
    return mx;
  }
  function cond(x, y, w, k, obs) {
    const s = 8.4 * k;
    d.cond.forEach(([n, v]) => {
      if (n === 'Observações') v = obs; const lw = 27 * k;
      T(n, x, y, { s, c: MUT }); y = T(v, x + lw, y, { s, w: w - lw }) + 0.7 * k;
    });
    return y;
  }
  const aviso = (x, y, w, s, c, cb) => { y = T(d.aviso[0], x, y, { s: s + 0.5, b: 1, c: cb, w }) + 0.4; return T(d.aviso[1], x, y, { s, c, w }); };

  // k = escala do texto, ph = altura da foto, comDesc = mostra a descrição dos itens. Devolve se coube na página.
  function vitrine(k, ph, comDesc, obs) {
    const M = 12, I = 186; let y = 7.5;
    img(im.av, M, y, 14); const vw = 14 * im.vt.w / im.vt.h; img(im.vt, M + I - vw, y, 14);
    ['Av. Brasília, 2736 · Jd. Nova Yorque · Araçatuba–SP', fone + ' · @avanttiagro'].forEach((t, i) => T(t, 105, y + 3.4 + i * 3.8, { s: 8, c: MUT, al: 'center' }));
    y = 24; linha(M, y, M + I, O, 0.7); y += 2.6;
    T('SIMULAÇÃO', M, y, { s: 11, b: 1, c: O2 }); T('Proposta nº ' + d.numero + '  ·  Gerada em ' + d.gerada, M + I, y + 0.5, { s: 8.6, c: MUT, al: 'right' }); y += 6.6;
    const pw = im.foto ? ph * 1.5 : 0, px = M + pw, dw = I - pw;
    caixa(M, y, I, ph, G, 3); if (im.foto) { // foto inteira dentro da moldura, sem cortar
      const e = Math.min(pw / im.foto.w, ph / im.foto.h), fw = im.foto.w * e, fh = im.foto.h * e;
      if (pw - fw > 0.5 || ph - fh > 0.5 || im.foto.t === 'PNG') { doc.setFillColor(...L); doc.rect(M, y, pw, ph, 'F'); }
      doc.addImage(im.foto.data, im.foto.t, M + (pw - fw) / 2, y + (ph - fh) / 2, fw, fh, 'foto', 'FAST');
    }
    const tx = px + 6, tw = dw - 11;
    let z = T('VENTURA · ' + (d.linha || '').toUpperCase(), tx, y + 5.5, { s: 7.6, c: [240, 161, 132] });
    z = T(d.modelo, tx, z + 0.8, { s: cabe(d.modelo, tw, 21, 13, 1), b: 1, c: W, w: tw });
    z = T('Preparada para', tx, z + 1.6, { s: 7.6, c: [205, 200, 199] }); T(d.cliente, tx, z, { s: d.cliente.length > 44 ? 8 : 10, b: 1, c: W, w: tw });
    let b = y + ph - 6; caixa(tx, b - 7.2, tw, 7.2, O, 1.6); T('Válida até ' + d.validade, tx + tw / 2, b - 5.4, { s: cabe('Válida até ' + d.validade, tw - 4, 9.6, 7, 1), b: 1, c: W, al: 'center' });
    const ts = cabe(brl(d.total), tw, 24, 13, 1); T(brl(d.total), tx, b - 9.6 - ts * 0.36, { s: ts, b: 1, c: W }); T('SEU INVESTIMENTO', tx, b - 13.6 - ts * 0.36, { s: 7.6, c: [205, 200, 199] });
    y += ph + 3.2;
    const bl = d.pag.blocos;
    if (bl.length) {
      const g = 3, cw = (I - g * (bl.length - 1)) / bl.length, h = 15.5 * Math.max(k, 0.88);
      bl.forEach((c, i) => { const x = M + i * (cw + g); caixa(x, y, cw, h, [251, 241, 236]); doc.setFillColor(...O); doc.rect(x, y, 1.2, h, 'F');
        let q = T(c.l, x + 4.5, y + 1.8, { s: 7.8, b: 1, c: O2 }); q = T(c.v, x + 4.5, q + 0.2, { s: cabe(c.v, cw - 7, 13, 8, 1), b: 1 }); T(c.s, x + 4.5, q - 0.2, { s: 7.4, c: MUT }); });
      y += h + 3.6 * k;
    } else if (d.pag.texto) { // propostas antigas: pagamento em texto livre
      fonte(10, 1); const h = doc.splitTextToSize(limpa(d.pag.texto), I - 9).length * 10 * LH + 8.4;
      caixa(M, y, I, h, [251, 241, 236]); doc.setFillColor(...O); doc.rect(M, y, 1.2, h, 'F');
      T('PAGAMENTO', M + 4.5, y + 1.8, { s: 7.8, b: 1, c: O2 }); T(d.pag.texto, M + 4.5, y + 5.6, { s: 10, b: 1, w: I - 9 });
      y += h + 3.6 * k;
    }
    const lw = d.serie.length ? 103 : I, sx = M + lw + 8, sw = I - lw - 8;
    let a = itens(M, titulo('Sua configuração', M, y, k), lw, k, comDesc), e = d.serie.length ? serie(sx, titulo(d.serieTit, sx, y, k), sw, k, 1) : y;
    y = Math.max(a, e) + 2.6 * k;
    fonte(7.8); const hA = doc.splitTextToSize(limpa(d.aviso[1]), I - 8).length * 7.8 * LH + 8.3 * LH + 5;
    doc.setDrawColor(...MUT); doc.setLineWidth(0.25); doc.roundedRect(M, y, I, hA, 1.6, 1.6, 'S'); aviso(M + 4, y + 2, I - 8, 7.8, G, G); y += hA + 3 * k;
    if (d.cond.length) y = cond(M, titulo('Entrega e condições', M, y, k), I, k, obs);
    const fy = 264; caixa(M, fy, I, 24, L, 3); qr(M + 2, fy + 2, 20);
    T('Veja a versão atual', M + 25, fy + 5, { s: 10, b: 1 }); T('Aponte a câmera ou toque no código para abrir a proposta com as suas escolhas.', M + 25, fy + 9.8, { s: 8, c: MUT, w: 62 });
    T(d.consultor, M + 102, fy + 5, { s: 10, b: 1 }); T('Consultor AVANTTI', M + 102, fy + 9.8, { s: 8, c: MUT }); T(fone, M + 102, fy + 13.6, { s: 8, c: MUT });
    botao(M + I - 47, fy + 7, 43, 10, 9.6);
    return y <= fy - 2;
  }

  const fn = vitrine;
  // sempre 1 página: diminui a foto, depois o texto (até 88%) e, só no extremo, corta as observações com aviso
  const passos = [];
  for (const h of [80, 76, 72, 68, 64]) passos.push([1, h, true]);
  for (const k of [1, 0.96, 0.92, 0.9]) passos.push([k, 60, false]);
  passos.push([0.88, 52, false]);
  let obs = limpa((d.cond.find(c => c[0] === 'Observações') || [])[1]);
  const novo = () => { doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true }); doc.setProperties({ title: 'Simulação ' + d.numero + ' · ' + d.modelo, author: 'AVANTTI Agro & Náutica' }); };
  for (const p of passos) { novo(); if (fn(...p, obs)) { doc.passo = p; return doc; } }
  const orig = obs;
  for (let n = obs.length - 60; n > 0; n -= 60) { obs = orig.slice(0, n).replace(/\s+\S*$/, '') + '… (texto completo na proposta on-line)'; novo(); if (fn(...passos.at(-1), obs)) { doc.passo = [...passos.at(-1), 'obs ' + n]; return doc; } }
  throw new Error('não coube em uma página');
};
