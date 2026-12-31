# Meus Cadernos

Caderno digital para escrever à mão no iPad com Apple Pencil: caneta com pressão, marca-texto, borracha, laço, páginas pautadas, quadriculadas, pontilhadas ou em branco e exportação em PDF e PNG. Funciona sem internet, sem login e sem servidor.

## O que dá para fazer

- **Rabiscar por cima apaga** a escrita. "Desfazer" traz de volta, e dá para desligar nas opções da caneta.
- **Selecionar:** toque em uma figura, palavra ou nota para mover e mudar largura e altura pelas alças. Linhas e setas são ajustadas pelas pontas. Arrastar no vazio seleciona vários objetos de uma vez.
- **Agenda** com uma folha por dia: tarefas, rotina da manhã, daily, horários e fechamento. As seções são editáveis no calendário, em "Configurar". No mesmo lugar, "Apagar dias vazios" limpa os dias sem nenhum conteúdo.
- **Links:** toque no elo ao lado de uma tarefa para criar a página dela, já com nome e caminho de volta. Também funciona com qualquer escrita selecionada pelo laço e com notas adesivas. Os links continuam no PDF.
- **Modelos de página** para engenharia de dados: tarefa, reunião, incidente, pipeline, de-para, reprocessamento, decisão, revisão da semana e arquitetura.
- **Figuras:** formas, setas, banco, tabela, fila, bucket e outras. Segurar a caneta parada no fim do traço também endireita linhas, círculos, triângulos e retângulos.
- **Notas adesivas:** com a opção "Vira texto", o Escrita à Mão do iPad converte a letra no próprio aparelho (Ajustes > Apple Pencil). Com "À mão", a escrita fica presa à nota.

## Instalar no iPad

1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar > Adicionar à Tela de Início**.
3. Use sempre pelo ícone. Os cadernos criados no Safari e os do ícone podem ficar separados.

## Seus dados

Os cadernos ficam **só no aparelho**. Nada é enviado para a internet, e apagar os dados do Safari ou remover o app pode apagar os cadernos. Use **Salvar backup** de vez em quando e guarde o arquivo no app Arquivos. **Restaurar backup** adiciona os cadernos como cópias, sem substituir nada.

## Publicar uma atualização

1. Mude a `VERSAO` em `sw.js`. Sem isso o iPad continua com a versão antiga. Arquivos novos também entram na lista `ARQUIVOS`.
2. Envie para a branch `main`. O GitHub Pages publica em cerca de um minuto.
3. O app mostra "Atualização disponível" e só troca de versão quando você toca em **Atualizar**.

## Testar no computador

HTML, CSS e JavaScript puros, sem etapa de build. O Playwright é usado só nos testes.

```
cd testes
npm install
npx playwright install webkit chromium
npm test                # testes em WebKit e Chromium
node capturas.mjs       # telas em test-results/telas
node servidor.mjs 8080  # abre em http://127.0.0.1:8080/meus-cadernos/
```
