// ---------- Estratégias (#/<mercado>/estrategias) ----------
// Página criada em 29/11/2026 (pedido do Diogo). Para cada fonte do mercado (YouTube, TikTok, Sites, Telegram, Agentes,
// TradingView): a regra GERAL (o que o monitor faz para analisar e gerar os sinais) e, por canal, site ou agente, a
// estratégia PARTICULAR (em branco = segue a geral). A auditoria abastece a tabela monitor_estrategias (migração 0035)
// com propostas; aprovar e recusar ficam na página Comandos (só ela grava). Cada item mostra o resultado de 30 dias e,
// quando a estratégia entrou em vigor depois do registro inicial, o antes × depois.
// Arquivo à parte do app.js, como auditoria.js; usa os utilitários globais de lá só na hora de desenhar.

const EST_ORIGEM = { auditor: ["auditor", "warning"], claude: ["análise da sessão", "muted"], diogo: ["Diogo", "good"] };
const EST_JANELA_DIAS = 14;
let estFonte = null;

const estNorm = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9~]/g, "");
const estNome = (origem) => String(nomeDaUnidadeBase(origem)).replace(/^[^\p{L}\p{N}@]+\s*/u, "").replace(/^@/, "");
const estR = (v) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} R`);
const estData = (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—");

function estDoCtx(e, ctx) { return (e.estrategias ?? []).filter((x) => x.contexto === ctx); }

function estResumo(linhas) {
  const dec = linhas.map((r) => ({ r: rDoResultado(r), s: r.status })).filter((x) => x.r != null && (x.s === "alvo" || x.s === "stop"));
  const ganhos = dec.filter((x) => x.s === "alvo").length;
  return { n: dec.length, acerto: dec.length ? ganhos / dec.length : null, r: dec.length ? dec.reduce((a, x) => a + x.r, 0) : null };
}

// antes × depois: 14 dias de cada lado da data em que a estratégia entrou em vigor (só com resultado dos dois lados)
function estAntesDepois(est, linhas) {
  if (!est?.vigente_desde || est.motivo?.startsWith("registro inicial")) return null;
  const t0 = new Date(est.vigente_desde).getTime(), j = EST_JANELA_DIAS * 864e5;
  const quando = (r) => new Date(r.resolvido_em ?? r.desde).getTime();
  const antes = estResumo(linhas.filter((r) => quando(r) < t0 && quando(r) >= t0 - j)), depois = estResumo(linhas.filter((r) => quando(r) >= t0 && quando(r) < t0 + j));
  return antes.n && depois.n ? { antes, depois } : null;
}

// regra de leitura (30/11/2026): o campo evidencia.leitura da particular vigente vai ao prompt da leitura dos prints do canal
function htmlEstLeitura(est, onde) {
  const t = est?.item ? est?.evidencia?.leitura : null;
  if (!t) return "";
  return `<details data-chave="est-lei-${onde}-${est.id}"><summary>${htmlBadge("info", "regra de leitura")} ${onde === "vig" ? "vai junto da leitura dos prints deste canal" : "passa a valer na leitura do canal se aprovada"}</summary><p class="est-ev">${esc(t)}</p></details>`;
}

function htmlEstProposta(p, comBotoes) {
  const [rot, cls] = EST_ORIGEM[p.origem] ?? [p.origem, "muted"];
  const ev = p.evidencia ?? {};
  const medida = [ev.ocorrencias ? `${ev.ocorrencias} ocorrência${ev.ocorrencias > 1 ? "s" : ""}` : "", ev.impacto != null ? `impacto ${dinheiroSinal(ev.impacto, ctxLente === "bovespa" ? "BRL" : "USD") || esc(String(ev.impacto))}` : ""].filter(Boolean).join(" · ");  // já é HTML (o valor vem com a cor do ganho ou da perda)
  return `<li class="est-prop"><div class="est-prop-txt"><b>${esc(p.texto)}</b>
      <span class="meta">${htmlBadge(cls, rot)} ${p.item ? esc(p.item) : "regra geral da fonte"}${medida ? ` · ${medida}` : ""} · proposta em ${estData(p.criado_em)} · #${p.id}</span>
      ${p.motivo ? `<span class="meta">${esc(p.motivo)}</span>` : ""}
      ${htmlEstLeitura(p, "prop")}
      ${ev.exemplos ? `<details data-chave="est-ev-${p.id}"><summary>Exemplos da auditoria</summary><p class="est-ev">${esc(ev.exemplos)}</p></details>` : ""}</div>
    ${comBotoes ? `<div class="est-prop-acoes"><button class="btn pequeno" data-acao="estrategia" data-id="${p.id}" data-decisao="aprovar">${ico("check")} Aprovar</button>
      <button class="btn pequeno" data-acao="estrategia" data-id="${p.id}" data-decisao="recusar">${ico("x")} Recusar</button></div>` : ""}</li>`;
}

// painel da página Comandos: o único lugar que grava a decisão
function htmlEstDecisoes(ctx) {
  const props = estDoCtx(estado, ctx).filter((x) => x.situacao === "proposta");
  if (!props.length) return "";
  const gerais = props.filter((p) => !p.item), itens = props.filter((p) => p.item);
  return `<section class="painel" aria-labelledby="h-cmd-est"><h2 id="h-cmd-est">${ico("bulb")} Propostas de estratégia (${props.length})</h2>
    <p class="meta">Aprovar registra a proposta como a estratégia vigente do item (a anterior vai para o histórico). O registro não muda a execução. Na leitura, só a proposta de um canal com o selo "regra de leitura" passa a valer: o texto dela vai junto da leitura dos prints daquele canal em até 10 minutos.</p>
    ${gerais.length ? `<h3 class="est-sub">Regra geral</h3><ul class="est-props">${gerais.map((p) => htmlEstProposta(p, true)).join("")}</ul>` : ""}
    ${itens.length ? `<details data-chave="est-cmd-itens"${gerais.length ? "" : " open"}><summary>Por canal, site ou agente (${itens.length})</summary><ul class="est-props">${itens.map((p) => htmlEstProposta(p, true)).join("")}</ul></details>` : ""}
  </section>`;
}

function vistaEstrategias(ctx) {
  const e = estado, todas = estDoCtx(e, ctx);
  const fontes = fontesDoCtx().filter((f) => FONTES[f]);
  const f = fontes.includes(estFonte) ? estFonte : fontes[0];
  const daFonte = todas.filter((x) => x.fonte === f);
  const geral = daFonte.find((x) => x.escopo === "geral" && x.situacao === "vigente");
  const props = daFonte.filter((x) => x.situacao === "proposta");
  const historico = daFonte.filter((x) => x.situacao === "substituida" || x.situacao === "recusada");
  const resultados = typeof resultadosDaFonte === "function" ? resultadosDaFonte(f, e) : [];
  // itens: quem tem estratégia, quem tem proposta e quem teve sinal nos últimos 30 dias
  const itens = new Map();
  const item = (nome) => { const k = estNorm(nome); if (!k || k === "consenso") return null; if (!itens.has(k)) itens.set(k, { nome, linhas: [], props: [] }); return itens.get(k); };
  for (const x of daFonte.filter((x) => x.escopo === "item")) { const i = item(x.item); if (!i) continue; if (x.situacao === "vigente") i.est = x; else if (x.situacao === "proposta") i.props.push(x); }
  for (const r of resultados) { const i = item(estNome(r.origem)); if (i) i.linhas.push(r); }
  const lista = [...itens.values()].map((i) => ({ ...i, res: estResumo(i.linhas), ad: estAntesDepois(i.est, i.linhas) }))
    .sort((a, b) => (b.props.length > 0) - (a.props.length > 0) || !!b.est - !!a.est || (b.res.n - a.res.n) || a.nome.localeCompare(b.nome));
  const seletor = `<div class="est-fontes" role="group" aria-label="Fonte">${fontes.map((x) => {
    const n = todas.filter((y) => y.fonte === x && y.situacao === "proposta").length;
    return `<button class="btn pequeno" data-est-fonte="${x}" aria-pressed="${x === f}">${esc(FONTES[x])}${n ? ` <span class="est-conta" title="${n} proposta${n > 1 ? "s" : ""} em aberto">${n}</span>` : ""}</button>`;
  }).join("")}</div>`;
  const linha = (i) => `<tr><td class="esq"><b>${esc(i.nome)}</b></td>
      <td class="esq est-txt">${i.est ? `${esc(i.est.texto)}<div class="meta">desde ${estData(i.est.vigente_desde)}</div>${htmlEstLeitura(i.est, "vig")}` : `<span class="meta">segue a regra geral</span>`}</td>
      <td>${i.res.n || "—"}</td><td>${i.res.acerto == null ? "—" : `${Math.round(i.res.acerto * 100)}%`}</td><td>${estR(i.res.r)}</td>
      <td class="esq">${i.ad ? `${estR(i.ad.antes.r)} em ${i.ad.antes.n} → ${estR(i.ad.depois.r)} em ${i.ad.depois.n}` : `<span class="meta">—</span>`}</td>
      <td class="esq">${i.props.length ? htmlBadge("warning", `${i.props.length} proposta${i.props.length > 1 ? "s" : ""}`) : `<span class="meta">—</span>`}</td></tr>`;
  const totalProps = todas.filter((x) => x.situacao === "proposta").length;
  return `<main class="uma">
    ${avisoErro()}
    <div class="cabecalho-proj compacto" style="--cor:var(--monitor)">
      <div class="bloco">
        <h1><i class="ponto" aria-hidden="true"></i>Estratégias</h1>
        <div class="meta"><span>Como cada fonte analisa e gera os sinais: a regra geral e o que cada canal, site ou agente tem de particular. A auditoria propõe os ajustes e a página mede o antes e o depois.</span></div>
      </div>
    </div>
    ${totalProps ? `<p class="est-aviso">${ico("bulb")} ${totalProps} proposta${totalProps > 1 ? "s" : ""} da auditoria espera${totalProps > 1 ? "m" : ""} a sua decisão. <a href="${hrefCtx(ctx, "comandos")}">Decidir em Comandos</a></p>` : ""}
    ${seletor}
    <section class="painel" aria-labelledby="h-est-geral">
      <h2 id="h-est-geral">${ico("radio")} Regra geral · ${esc(FONTES[f])}</h2>
      ${geral ? `<p class="est-geral">${esc(geral.texto)}</p><p class="meta">Vigente desde ${estData(geral.vigente_desde)} · #${geral.id}</p>` : `<p class="vazio">Sem regra geral registrada para esta fonte neste mercado.</p>`}
    </section>
    <section class="painel" aria-labelledby="h-est-itens">
      <h2 id="h-est-itens">${ico("list")} Por canal, site ou agente (${lista.length})</h2>
      <p class="aud-nota">Resultado de 30 dias pelo placar teórico, em R. Antes × depois: ${EST_JANELA_DIAS} dias de cada lado da data em que a estratégia particular entrou em vigor.</p>
      ${lista.length ? `<div class="rolagem"><table class="tabela vira-lista"><thead><tr><th scope="col" class="esq">Item</th><th scope="col" class="esq">Estratégia particular</th>
        <th scope="col">Sinais</th><th scope="col">Acerto</th><th scope="col">Resultado</th><th scope="col" class="esq">Antes × depois</th><th scope="col" class="esq">Auditoria</th></tr></thead>
        <tbody>${lista.map(linha).join("")}</tbody></table></div>` : `<p class="vazio">Nenhum item com sinal ou estratégia nesta fonte.</p>`}
    </section>
    ${typeof htmlEstPromover === "function" ? htmlEstPromover(ctx, f) : ""}
    ${props.length ? `<section class="painel" aria-labelledby="h-est-props"><h2 id="h-est-props">${ico("bulb")} Propostas em aberto · ${esc(FONTES[f])} (${props.length})</h2>
      <ul class="est-props">${props.map((p) => htmlEstProposta(p, false)).join("")}</ul></section>` : ""}
    ${historico.length ? `<section class="painel"><details data-chave="est-hist-${f}"><summary>Histórico: substituídas e recusadas (${historico.length})</summary>
      <ul class="est-props">${historico.map((p) => `<li class="est-prop"><div class="est-prop-txt"><b>${esc(p.texto)}</b><span class="meta">${htmlBadge("muted", p.situacao)} ${p.item ? esc(p.item) : "regra geral"} · ${estData(p.decidido_em ?? p.criado_em)}${p.motivo ? ` · ${esc(p.motivo)}` : ""}</span></div></li>`).join("")}</ul></details></section>` : ""}
  </main>`;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-est-fonte]");
  if (!b) return;
  estFonte = b.dataset.estFonte;
  if (typeof render === "function") render();
});

// ---------- demonstração (sem config.js): nomes fictícios, o repositório do Pages é público ----------
function demoEstrategias(agora) {
  const iso = (dias) => new Date(agora - dias * 864e5).toISOString();
  const base = { evidencia: {}, origem: "claude", motivo: "registro inicial do que o monitor já faz", criado_em: iso(20), decidido_em: iso(20), vigente_desde: iso(20) };
  return { estrategias: [
    { ...base, id: 1, contexto: "forex", fonte: "youtube", escopo: "geral", item: null, situacao: "vigente", texto: "Lê só o que está marcado e legível no print; sinal sem stop ou alvo não vale; confirmação antes de avisar." },
    { ...base, id: 2, contexto: "forex", fonte: "youtube", escopo: "item", item: "Trader Demo", situacao: "vigente", texto: "Marca só com caixas; a entrada sai do painel de ordens." },
    { id: 3, contexto: "forex", fonte: "youtube", escopo: "item", item: "Trader Demo", situacao: "proposta", origem: "auditor", texto: "Não ler ordem pendente como posição aberta", motivo: "2 ocorrências na semana", evidencia: { ocorrencias: 2, impacto: -42.5 }, criado_em: iso(1) },
    { ...base, id: 4, contexto: "bovespa", fonte: "youtube", escopo: "geral", item: null, situacao: "vigente", texto: "Lê as boletas da plataforma e a etiqueta do eixo; leitura contínua de todas as lives no pregão." },
  ] };
}
