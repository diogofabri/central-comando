// ---------- Calibragem (#/<mercado>/calibragem) ----------
// Página criada em 11/12/2026 (pedido do Diogo: "crie um novo menu de calibracao e mostre essas tabelas atualizadas para
// forex e para bovespa"). Mostra, por canal do YouTube do mercado, o resultado (ordens da demo e placar teórico), as
// leituras e a medida do detector de etiquetas (amostras, leu certo, falhou, erro, índice), com o que calibrar em cada
// canal. Os números vêm prontos de `scripts/analise_canais.py --publicar` (chave controle.calibragem:painel:<fonte>),
// gravados pelo agendador do auditor depois da calibragem diária (Bovespa depois das 19:00 de Brasília, Forex depois
// das 23:30). Só leitura: pôr ou tirar canal de `calibrados` continua sendo decisão do Diogo.
// Arquivo à parte do app.js, como auditoria.js; usa os utilitários globais de lá só na hora de desenhar.

const CAL_FONTE = { bovespa: "youtube@bovespa", forex: "youtube" };
let calPeriodo = "dia";

const calPct = (v, casas = 0) => (v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas })}%`);
const calDiv = (a, b) => (b ? a / b : null);
const calData = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—");
const calMoeda = (ctx) => (ctx === "bovespa" ? "R$" : "US$");
const calDinheiro = (v, ctx) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${calMoeda(ctx)} ${Math.abs(Math.round(v ?? 0)).toLocaleString("pt-BR")}`;

// índice do detector: verde a partir de 90%, amarelo de 75% a 89%, vermelho abaixo (o texto sempre traz o número)
function calIndice(v) {
  if (v == null) return `<span class="muted">sem medida</span>`;
  const tom = v >= 0.9 ? "good" : v >= 0.75 ? "warning" : "critical";
  return htmlBadge(tom, calPct(v));
}

function calTendencia(t) {
  if (!t || t === "sem base") return `<span class="muted">sem base</span>`;
  const [rot, resto] = t.split(": ");
  const tom = rot === "melhorou" ? "good" : rot === "piorou" ? "critical" : "muted";
  return `${htmlBadge(tom, rot)}<div class="meta">${esc(resto ?? "")}</div>`;
}

function calLinha(l, ctx, calibrados, total = false) {
  const c = l.cal;
  const nome = total ? "<b>Total</b>" : `<b>${esc(l.canal)}</b>${calibrados.has(l.canal) ? ` ${htmlBadge("info", "calibrado")}` : ""}`;
  return `<tr${total ? ' class="cal-total"' : ""}>
    <td class="esq" data-rot="Canal">${nome}</td>
    <td data-rot="Ordens">${l.ordens}</td>
    <td data-rot="Acerto">${calPct(calDiv(l.ordens_ganhas, l.ordens), 1)}</td>
    <td data-rot="Resultado">${l.ordens ? calDinheiro(l.rs, ctx) : "—"}</td>
    <td data-rot="Sinais">${l.sinais}</td>
    <td data-rot="Acerto placar">${calPct(calDiv(l.sinais_ganhos, l.sinais), 1)}</td>
    <td data-rot="R">${l.sinais ? `${l.r > 0 ? "+" : l.r < 0 ? "−" : ""}${Math.abs(l.r).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}` : "—"}</td>
    <td data-rot="Não acionados">${l.nao_acionada}</td>
    <td data-rot="Leituras">${l.leituras}</td>
    <td data-rot="Sem stop">${calPct(calDiv(l.sem_stop, l.leituras))}</td>
    <td data-rot="Amostras">${c ? c.amostras : "—"}</td>
    <td data-rot="Leu certo">${c ? c.certo : "—"}</td>
    <td data-rot="Falhou">${c ? c.falhou : "—"}</td>
    <td data-rot="Erro">${c ? c.erro : "—"}</td>
    <td data-rot="Índice">${calIndice(l.indice)}</td>
    <td class="esq" data-rot="Contra o período anterior">${calTendencia(l.tendencia)}</td></tr>`;
}

function calTabela(p, ctx, calibrados) {
  if (!p?.canais?.length) return `<p class="vazio">Sem canais com ordens, leituras ou calibragem neste período.</p>`;
  const tot = { canal: "Total", ...p.total };
  const ant = p.anterior ?? {};
  return `<div class="rolagem"><table class="tabela vira-lista cal-tabela">
      <thead><tr><th scope="col" class="esq">Canal</th><th scope="col">Ordens</th><th scope="col">Acerto</th><th scope="col">Resultado</th>
        <th scope="col">Sinais</th><th scope="col">Acerto placar</th><th scope="col">R</th><th scope="col">Não acion.</th>
        <th scope="col">Leituras</th><th scope="col">Sem stop</th><th scope="col">Amostras</th><th scope="col">Leu certo</th>
        <th scope="col">Falhou</th><th scope="col">Erro</th><th scope="col">Índice</th><th scope="col" class="esq">Contra o período anterior</th></tr></thead>
      <tbody>${p.canais.map((l) => calLinha(l, ctx, calibrados)).join("")}${calLinha(tot, ctx, calibrados, true)}</tbody></table></div>
    <p class="aud-nota">Período anterior (${calData(p.anterior_de)}${p.anterior_de !== p.anterior_ate ? ` a ${calData(p.anterior_ate)}` : ""}): ${ant.ordens ?? 0} ordens, acerto ${calPct(calDiv(ant.ordens_ganhas, ant.ordens), 1)}, ${calDinheiro(ant.rs, ctx)}; ${ant.sinais ?? 0} sinais no placar; ${ant.leituras ?? 0} leituras, ${calPct(calDiv(ant.sem_stop, ant.leituras))} sem stop. Calibragem: ${esc(p.origem_calibragem ?? "—")}.</p>`;
}

// ---------- Auditoria × calibragem (13/12/2026, roteiro auditoria × calibragem, P1.5) ----------
// Por canal: a lista calibrados e o selo de estável de cada live (critério do Diogo: 300+ amostras no histórico inteiro,
// acerto ≥ 97%, até 2% das operações perdidas, nenhum início perdido), a medida do detector no período e o que o
// auditor viu no vídeo (entrada tardia, atraso da leitura, atraso mediano das entradas medidas, atrasos causados pelo
// filtro). O alerta "piorou"/"atenção" vale só para canal em calibrados e sempre vem escrito, nunca só pela cor.
function calSelos(l) {
  const vagas = Object.entries(l.vagas ?? {});
  if (!vagas.length) return `<span class="muted">sem detector</span>`;
  return vagas.map(([vaga, x]) => {
    const selos = [x.na_lista ? htmlBadge("info", "na lista") : "", x.estavel ? htmlBadge("good", "estável") : ""].filter(Boolean).join(" ");
    const medida = x.amostras ? `${calPct(x.acerto, 1)} · perde ${calPct(x.fn, 1)} · ${x.amostras} amostras` : "sem medida";
    return `<div><b>${esc(vaga)}</b> ${selos}<div class="meta">${medida}${x.inicio_perdido ? ` · ${x.inicio_perdido} inícios perdidos` : ""}</div></div>`;
  }).join("");
}

function calAlerta(a) {
  if (a === "piorou") return htmlBadge("critical", "piorou");
  if (a === "atencao") return htmlBadge("warning", "atenção");
  return `<span class="muted">—</span>`;
}

function calCruzamento(p, ctx) {
  const linhas = (p?.canais ?? []).filter((l) => l.auditoria || Object.keys(l.vagas ?? {}).length);
  if (!linhas.length) return `<p class="vazio">Sem auditoria nem medida do detector neste período.</p>`;
  const cob = p.cobertura;
  const nota = cob ? `Auditados ${cob.auditados} de ${cob.pregoes} pregões do período.` : "Auditoria indisponível neste período.";
  const qtd = (n, rs) => (n ? `${n}<div class="meta">${calDinheiro(rs, ctx)}</div>` : "0");
  return `<p class="aud-nota">${nota} O atraso mediano conta só as entradas medidas no vídeo (desde 13/12/2026); "pelo filtro" = atrasos que o filtro de leitura causou.</p>
    <div class="rolagem"><table class="tabela vira-lista cal-tabela">
      <thead><tr><th scope="col" class="esq">Canal</th><th scope="col" class="esq">Lives: lista e estável (histórico inteiro)</th>
        <th scope="col">Índice no período</th><th scope="col">Falhou</th><th scope="col">Operações auditadas</th>
        <th scope="col">Entrada tardia</th><th scope="col">Atraso da leitura</th><th scope="col">Atraso mediano</th>
        <th scope="col">Pelo filtro</th><th scope="col">Leitura errada</th><th scope="col">Alerta</th></tr></thead>
      <tbody>${linhas.map((l) => {
        const a = l.auditoria ?? {};
        return `<tr><td class="esq" data-rot="Canal"><b>${esc(l.canal)}</b></td>
          <td class="esq" data-rot="Lives">${calSelos(l)}</td>
          <td data-rot="Índice">${calIndice(l.indice)}</td>
          <td data-rot="Falhou">${l.cal ? `${l.cal.falhou} de ${l.cal.com}` : "—"}</td>
          <td data-rot="Auditadas">${a.ops ? `${a.ops}<div class="meta">${a.dias} ${a.dias === 1 ? "dia" : "dias"}</div>` : "—"}</td>
          <td data-rot="Entrada tardia">${a.ops ? qtd(a.entrada_tardia, a.entrada_rs) : "—"}</td>
          <td data-rot="Atraso da leitura">${a.ops ? qtd(a.atraso_leitura, a.atraso_rs) : "—"}</td>
          <td data-rot="Atraso mediano">${a.atraso_mediano_s != null ? `${a.atraso_mediano_s} s` : "—"}</td>
          <td data-rot="Pelo filtro">${a.ops ? a.pelo_filtro : "—"}</td>
          <td data-rot="Leitura errada">${a.ops ? a.leitura_errada : "—"}</td>
          <td data-rot="Alerta">${calAlerta(l.alerta)}</td></tr>`;
      }).join("")}</tbody></table></div>`;
}

function calPontos(p) {
  const com = (p?.canais ?? []).filter((l) => l.pontos?.length);
  if (!com.length) return `<p class="vazio">Nenhum canal passou dos limiares neste período.</p>`;
  return `<ul class="cal-pontos">${com.map((l) => `<li><b>${esc(l.canal)}</b><ul>${l.pontos.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></li>`).join("")}</ul>`;
}

function vistaCalibragem(ctx) {
  const fonte = CAL_FONTE[ctx] ?? "youtube";
  const v = estado?.calibragemPainel?.[fonte] ?? null;
  const p = v?.periodos?.[calPeriodo] ?? v?.periodos?.dia ?? null;
  const calibrados = new Set((v?.calibrados ?? []).map((c) => String(c).replace(/~\d+$/, "")));
  const atual = v?.periodos?.[calPeriodo] ? calPeriodo : "dia";
  const abas = v ? `<div class="cal-periodos" role="group" aria-label="Período">${[["dia", `Último pregão (${calData(v.periodos?.dia?.de)})`], ["7d", "Últimos 7 dias"]].map(([k, rot]) =>
    `<button type="button" class="btn pequeno" data-cal-periodo="${k}" aria-pressed="${atual === k}">${rot}</button>`).join("")}</div>` : "";
  const lista = v?.calibrados?.length ? v.calibrados.map((c) => esc(c)).join(", ") : "nenhum (o detector só mede, não pula leitura)";
  return `<main class="uma">
    ${avisoErro()}
    <div class="cabecalho-proj compacto" style="--cor:var(--monitor)">
      <div class="bloco">
        <h1><i class="ponto" aria-hidden="true"></i>Calibragem dos canais</h1>
        <div class="meta"><span>Resultado, leituras e a medida do detector de etiquetas por canal do YouTube. Atualizada todo dia de mercado depois da calibragem (Bovespa depois das 19:00 de Brasília, Forex depois das 23:30).</span></div>
      </div>
    </div>
    ${!v ? `<section class="painel"><p class="vazio">Ainda não há calibragem publicada para este mercado.</p></section>` : `
    <section class="painel" aria-labelledby="h-cal-tab">
      <h2 id="h-cal-tab">${ico("list")} Canais</h2>
      ${abas}
      <p class="aud-nota">Filtro de leitura: <b>${esc(v.modo ?? "—")}</b>. Calibrados (o detector pode pular a leitura): ${lista}. Índice = amostras em que o detector acertou; "falhou" = operação na tela sem etiqueta achada; "erro" = etiqueta achada sem operação. Menos de ${v.limiares?.n_min ?? 20} ordens num canal não conclui nada. Publicado em ${new Date(v.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.</p>
      ${calTabela(p, ctx, calibrados)}
    </section>
    <section class="painel" aria-labelledby="h-cal-cruz">
      <h2 id="h-cal-cruz">${ico("list")} Auditoria e detector</h2>
      ${calCruzamento(p, ctx)}
    </section>
    <section class="painel" aria-labelledby="h-cal-pontos">
      <h2 id="h-cal-pontos">${ico("alert")} O que calibrar, por canal</h2>
      ${calPontos(p)}
    </section>`}
  </main>`;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-cal-periodo]");
  if (!b) return;
  calPeriodo = b.dataset.calPeriodo;
  if (typeof render === "function") render();
});
