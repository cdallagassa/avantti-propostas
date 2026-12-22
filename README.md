# Propostas on-line – AVANTTI Agro & Náutica

Proposta interativa por cliente para toda a linha Ventura (Kayo, ATV/UTV e Sportman 600). O vendedor monta a proposta em `vendedor.html` (produto, opções, desconto) e gera um link exclusivo; o cliente abre, escolhe motor/cor/opcionais quando o produto tem, vê o total recalcular e aceita pelo WhatsApp.

**Nenhum preço fica neste repositório.** A página (GitHub Pages) só mostra o que o Apps Script devolve para o código do link (`?p=TOKEN`), e o Apps Script lê a planilha de propostas no Google Drive. Proposta vencida ou cancelada não devolve valores.

## Como funciona

| Peça | Onde | O que faz |
| --- | --- | --- |
| `index.html`, `app.js`, `style.css`, `img/` | GitHub Pages | Página do cliente, sem dados |
| `vendedor.html`, `vendedor.js`, `vendedor.css` | GitHub Pages | Área do vendedor (pede a senha da aba Config) |
| `pdf.js`, `vendor/` | GitHub Pages | Desenha a simulação em PDF (1 página) com jsPDF e QR code, ambos licença MIT |
| `apps-script/Code.gs` | Apps Script da planilha | Confere token, status e validade; conta aberturas; grava o aceite |
| Planilha `19122026_COM_Propostas-Online-Ventura_v01` | Google Drive | Abas **Propostas**, **Itens**, **Serie**, **Log**, **Produtos** (catálogo com preços) e **Config** (senha do vendedor) |

## Ativar (uma vez)

1. Abra a planilha › **Extensões › Apps Script**.
2. Apague o conteúdo de `Código.gs` e cole o de `apps-script/Code.gs`. Salve.
3. Em **Configurações do projeto** (engrenagem), marque "Mostrar arquivo de manifesto appsscript.json" e cole o conteúdo de `apps-script/appsscript.json`.
4. **Implantar › Nova implantação** › tipo **App da Web** › Executar como: **Eu** › Quem pode acessar: **Qualquer pessoa** › Implantar. Autorize o acesso.
5. Copie a URL que termina em `/exec` e cole em `config.js` (`window.API_URL`).
6. Recarregue a planilha: aparece o menu **Propostas on-line**. Rode **Configurar planilha (1ª vez)** para formatos e listas.

Ao alterar o `Code.gs` depois, use **Implantar › Gerenciar implantações › editar › Nova versão** para a URL continuar a mesma.

## Nova proposta (área do vendedor)

1. Abra `…/avantti-propostas/vendedor.html` e entre com a **Senha vendedor** da aba **Config** (mínimo 6 caracteres).
2. Escolha o modelo, o motor/cor padrão e os opcionais já marcados (só Sportman tem), preencha o cliente e, se for o caso, o **desconto em R$**. O desconto aparece para o cliente como linha "Desconto".
3. **Gerar link da proposta**: grava a linha em Propostas e os itens em Itens, com preços sempre lidos da aba **Produtos**. Número = data + sequência do dia (ex.: 2112202601).
4. Copie o link ou use **Enviar no WhatsApp**.

**Nova versão**: na tabela de propostas recentes, **Nova versão** abre a proposta no formulário (já com o que o cliente aceitou, se aceitou). Ao gerar, o número vira `…-v2`, a anterior fica **Substituída** e o link antigo leva para a versão nova.

### Aba Vendedores

Uma linha por vendedor: Nome | Nome completo | WhatsApp | Senha (mínimo 6, diferente das outras) | Ativo. A proposta sai com o nome e o WhatsApp de quem a criou, e o aceite vai para esse número. A senha da aba **Config** entra como o vendedor padrão (constantes no topo do `Code.gs`). **Ativo** = N bloqueia o acesso, e as propostas dessa pessoa passam a apontar para o vendedor padrão. Nova versão mantém o vendedor da proposta original.

### Aba Produtos

Uma linha por item: Linha | Modelo | Tipo | Item | Descrição | Valor | Marcado | Grupo | Imagem | Ativo.
- **Fixo**: sempre entra (produto, casco, montagem).
- **Escolha**: o cliente escolhe um por **Grupo** (ex.: Motor, Cor). Marcado = S é o padrão.
- **Opcional**: marca e desmarca; itens com o mesmo Grupo se excluem (GPS 5"/7", buzinas).
- **Imagem**: nome do arquivo em `img/` (na primeira linha do modelo). **Ativo** = N tira o modelo da lista.

Proposta manual (sem a área do vendedor) continua valendo: linha em Propostas, menu **Gerar link**, itens em Itens (tipos Fixo, Escolha, Opcional, Desconto).

Cancelar: selecione a linha › **Cancelar proposta selecionada**. O link para de mostrar valores na hora.

A planilha mostra **Aberturas** e **Última abertura** de cada proposta, as simulações salvas em PDF pelo cliente (aba **Log**, evento `simulou (PDF)`) e o aceite (data, total recalculado no servidor e opcionais) quando o cliente clica em Aceitar.

## Teste local

```
node test/e2e.js
```
Roda o `Code.gs` real sobre uma planilha simulada, com valores fictícios, e confere a página com Playwright.
