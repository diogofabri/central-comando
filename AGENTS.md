# AGENTS.md — central-comando (dashboard)

Dashboard estático do painel global, publicado em `https://diogofabri.github.io/central-comando/`. Não há build, Makefile nem linter: são arquivos HTML/CSS/JS servidos direto pelo GitHub Pages, com Supabase/Postgres como fonte de verdade.

## Contexto canônico (fora deste repo)

As regras, decisões e lições do workspace vivem no monorepo irmão `../diogo-projects/.claude/`:
- `CLAUDE.md` — instruções completas; `rules/*.md` — regras;
- `licoes-aprendidas.md`, `memoria/decisoes.md`, `memoria.md`, `todo.md` — aprendizados e estado;
- `rules/numeros-e-fontes.md`, `rules/aprovacao-dados-e-segredos.md`, `rules/autonomia-dos-agentes.md` — valem também aqui.

Antes de mudar comportamento visível, leia o que for relevante nesses arquivos. Este `AGENTS.md` não é fonte de decisão.

## Estrutura e ordem de carregamento

`index.html` carrega, **nesta ordem exata** (não reordene):

1. `config.js?v=N` — `window.CENTRAL_CONFIG` (URL + chave **publishable** do Supabase; a chave é pública por natureza, quem protege é RLS + login);
2. Supabase UMD via jsDelivr (versão fixada);
3. `saude.js?v=N` — saúde das integrações, folga do VPS, agente de reparo;
4. `auditoria.js?v=N` — página do auditor das lives (categorias, melhorias por escopo, trava da assinatura); somente leitura;
5. `app.js?v=N` — núcleo: projetos, monitor, contexto Forex/Bovespa, comandos, integração Supabase.

Utilitários globais (`ico`, `esc`, `htmlBadge`, `quando`, `duracao`, `haQuanto`, `dinheiroSinal`, `estado`, `fonte`, `render`) são definidos em `app.js` e usados por `saude.js`/`auditoria.js` só na hora de desenhar. Ao editar qualquer JS, **incremente o `?v=N`** no `index.html` para forçar atualização no Pages/cache.

## Convenções

- Interface e comentários em **pt-BR**. Números formatados com `toLocaleString("pt-BR")`; datas/horas do monitor em `America/Sao_Paulo`.
- Nunca colocar segredo neste repo: só a chave publishable em `config.js`. Qualquer escrita no banco depende de RLS/login — não tente burlar.
- Páginas de Saúde e Auditoria são **leitura**. Ligar/desligar fontes e agentes fica na página Comandos, e ações sensíveis (login, ordens reais, apagar dado) exigem pedido explícito do Diogo (N0/N1).
- Regra vigente no painel: o cartão **Atenção** mostra só reparo em andamento, pendente ou que falhou; reparo resolvido aparece em **Saúde** (commit `de84f04` no monorepo, v153 do dashboard).

## Publicação

Só publicar quando o Diogo pedir. No monorepo: `00-central-comando/dashboard/publicar.sh`; local: `00-central-comando/dashboard/abrir.sh` abre `http://127.0.0.1:8787`. Não faça `git push` deste repo sem pedido.

## Validação

Depois de mexer em JS: abrir o dashboard local, conferir console do navegador (sem erro), verificar as três áreas (projetos, monitor, auditoria/saúde) e confirmar que o `?v` mudou. Testes automáticos não existem aqui; a prova é o carregamento no navegador (use a skill `playwright-cli` do monorepo, se disponível).
