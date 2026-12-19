# Propostas on-line – AVANTTI Agro & Náutica

Proposta interativa por cliente: o cliente abre um link exclusivo, marca e desmarca opcionais, vê o total recalcular e aceita pelo WhatsApp.

**Nenhum preço fica neste repositório.** A página (GitHub Pages) só mostra o que o Apps Script devolve para o código do link (`?p=TOKEN`), e o Apps Script lê a planilha de propostas no Google Drive. Proposta vencida ou cancelada não devolve valores.

## Como funciona

| Peça | Onde | O que faz |
| --- | --- | --- |
| `index.html`, `app.js`, `style.css`, `img/` | GitHub Pages | Página pública, sem dados |
| `apps-script/Code.gs` | Apps Script da planilha | Confere token, status e validade; conta aberturas; grava o aceite |
| Planilha `19122026_COM_Propostas-Online-Ventura_v01` | Google Drive | Abas **Propostas**, **Itens**, **Serie** e **Log** |

## Ativar (uma vez)

1. Abra a planilha › **Extensões › Apps Script**.
2. Apague o conteúdo de `Código.gs` e cole o de `apps-script/Code.gs`. Salve.
3. Em **Configurações do projeto** (engrenagem), marque "Mostrar arquivo de manifesto appsscript.json" e cole o conteúdo de `apps-script/appsscript.json`.
4. **Implantar › Nova implantação** › tipo **App da Web** › Executar como: **Eu** › Quem pode acessar: **Qualquer pessoa** › Implantar. Autorize o acesso.
5. Copie a URL que termina em `/exec` e cole em `config.js` (`window.API_URL`).
6. Recarregue a planilha: aparece o menu **Propostas on-line**. Rode **Configurar planilha (1ª vez)** para formatos e listas.

Ao alterar o `Code.gs` depois, use **Implantar › Gerenciar implantações › editar › Nova versão** para a URL continuar a mesma.

## Nova proposta

1. Aba **Propostas**: preencha uma linha (número, cliente, telefone, emissão, validade, modelo, subtítulo, imagem, condições).
2. Selecione a linha › menu **Propostas on-line › Gerar link da proposta selecionada**. O token e o link são criados.
3. Aba **Itens**: uma linha por item, com o mesmo Token. Tipo **Fixo** (barco, carreta, montagem) ou **Opcional**. Marcado = S para vir pré-selecionado. Itens com o mesmo **Grupo** se excluem (ex.: GPS 5" e 7").
4. Mande o link ao cliente.

Cancelar: selecione a linha › **Cancelar proposta selecionada**. O link para de mostrar valores na hora.

A planilha mostra **Aberturas** e **Última abertura** de cada proposta, e o aceite (data, total recalculado no servidor e opcionais) quando o cliente clica em Aceitar.

## Teste local

```
node test/e2e.js
```
Roda o `Code.gs` real sobre uma planilha simulada, com valores fictícios, e confere a página com Playwright.
