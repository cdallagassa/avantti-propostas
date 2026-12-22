// Forma de pagamento da proposta. Fica na coluna Pagamento como "pg:forma:entrada%:parcelas"
// (ex.: pg:cartao:50:12). Texto livre (propostas antigas) continua aparecendo como está.
window.PAG = (() => {
  const FORMAS = {
    avista: 'À vista (Pix, transferência ou dinheiro)',
    cartao: 'Cartão de crédito',
    cheque: 'Cheque',
    financ: 'Financiamento bancário',
    consorcio: 'Consórcio'
  };
  const COM_ENTRADA = ['cartao', 'cheque', 'financ'], COM_PARCELAS = ['cartao', 'cheque'];
  const r2 = v => Math.round(v * 100) / 100;
  const brl = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));

  function ler(s) {
    const m = /^pg:(\w+):([\d.,]*):(\d*)$/.exec(String(s || '').trim());
    if (!m || !FORMAS[m[1]]) return null;
    const f = m[1];
    return { f, e: COM_ENTRADA.includes(f) ? lim(parseFloat(m[2].replace(',', '.')) || 0, 0, 99) : 0,
      n: COM_PARCELAS.includes(f) ? lim(parseInt(m[3], 10) || 1, 1, 12) : 1 };
  }
  const gravar = p => `pg:${p.f}:${p.e || 0}:${p.n || 1}`;

  // conta a condição sobre o total do momento (parcela arredondada ao centavo)
  function conta(p, total) {
    const ent = r2(total * p.e / 100), saldo = r2(total - ent);
    return { ent, saldo, parc: r2(saldo / p.n) };
  }
  function texto(p, total) {
    if (!p) return '';
    const c = conta(p, total);
    const entrada = c.ent ? `Entrada de ${brl(c.ent)} (${String(p.e).replace('.', ',')}%) no Pix + ` : '';
    const vezes = () => `${p.n}x de ${brl(c.parc)}`;
    switch (p.f) {
      case 'avista': return `À vista: ${brl(total)} (Pix, transferência ou dinheiro)`;
      case 'cartao': return entrada + (p.n === 1 ? `${brl(c.saldo)} no cartão de crédito` : `${vezes()} no cartão de crédito`);
      case 'cheque': return entrada + (p.n === 1 ? `${brl(c.saldo)} em cheque` : `${vezes()} em cheque`);
      case 'financ': return (c.ent ? `Entrada de ${brl(c.ent)} (${String(p.e).replace('.', ',')}%) + ` : '') + `${brl(c.saldo)} financiado (taxa e prazo conforme aprovação do banco)`;
      case 'consorcio': return `Consórcio: ${brl(total)} com carta de crédito`;
    }
    return '';
  }
  // a mesma condição em blocos curtos (rótulo, valor, detalhe), para o PDF
  function blocos(p, total) {
    if (!p) return [];
    const c = conta(p, total), l = [];
    if (c.ent) l.push({ l: 'ENTRADA', v: brl(c.ent), s: String(p.e).replace('.', ',') + '%' + (p.f === 'financ' ? '' : ' no Pix') });
    if (p.f === 'avista') l.push({ l: 'À VISTA', v: brl(total), s: 'Pix, transferência ou dinheiro' });
    if (p.f === 'cartao' || p.f === 'cheque') l.push({ l: p.n > 1 ? 'PARCELAS' : c.ent ? 'SALDO' : 'PAGAMENTO', v: p.n > 1 ? `${p.n}x de ${brl(c.parc)}` : brl(c.saldo), s: p.f === 'cartao' ? 'no cartão de crédito' : 'em cheque' });
    if (p.f === 'financ') l.push({ l: 'FINANCIADO', v: brl(c.saldo), s: 'taxa e prazo conforme aprovação do banco' });
    if (p.f === 'consorcio') l.push({ l: 'CONSÓRCIO', v: brl(total), s: 'com carta de crédito' });
    return l;
  }
  return { blocos, FORMAS, COM_ENTRADA, COM_PARCELAS, ler, gravar, conta, texto, rotulo: s => { const p = ler(s); return p ? FORMAS[p.f] : String(s || ''); } };
})();
