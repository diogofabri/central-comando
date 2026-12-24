// ---------- Indicadores do MT5 (#/forex/indicadores) ----------
// Página criada em 23/12/2026 (pedido do Diogo: "crie um novo menu no nosso dashboard com o nome Indicadores e lá
// possibilite listar quais indicadores estão ONLINE com base nos seus testes e possibilitar habilitar/desabilitar o
// trigger de operações pelo indicador" e "trackear no dashboard ao vivo e resultados essas estratégias como uma seção
// nova, com o respectivo nome e execuções reais em cada conta").
//
// Como funciona: cada indicador anexado a um gráfico do MT5 grava um retrato (regra, resultado do teste no gráfico,
// sinal da última vela fechada). O monitor (monitor_lives/indicadores_mt5.py, tarefa monitor-indicadores do VPS) lê os
// retratos, publica a situação em controle.indicadores:estado e registra cada sinal como sinal da fonte "indicadores",
// com o nome da estratégia (ex.: Supertrend-GOLD-M5). A ponte só abre ordem do indicador cujo gatilho está ligado aqui;
// desligado, o indicador segue desenhando no gráfico e contando no placar teórico. O comentário da ordem no terminal
// leva o nome da estratégia. Sem EA: quem envia a ordem é a ponte, com as mesmas travas das outras fontes.
//
// Gatilho da conta demo = controle.execucao:demo (o mesmo botão por unidade das outras fontes). Gatilho da conta real =
// lista canais:ligados do schema real, na lente Real, com confirmação; só o Diogo liga.
// Arquivo à parte do app.js, como calibragem.js; usa os utilitários globais de lá só na hora de desenhar.

const IND_FONTE = "indicadores";
const IND_LADO = { 1: "só compra", 2: "só venda" };

// modo demonstração (sem config.js): nomes genéricos, só para a auditoria visual da página
const IND_DEMO = () => {
  const agora = Date.now(), iso = (min) => new Date(agora - min * 6e4).toISOString();
  const item = (unidade, nome, simbolo, tf, extra) => ({ unidade, nome, simbolo, tf, aprovado: true, online: true, motivo: "", lado_config: 0,
    moeda: "EUR", lote: 0.01, conta: 1000001, servidor: "Corretora-Demo", vela: iso(3), sem_alvo: false, fechadas: [],
    janela: { relogio: "activtrades", dia_todo: false, inicio_min: 300, fim_min: 780, nota: "" }, ...extra });
  return { atualizado_em: iso(1), itens: [
    item("Supertrend-GOLD-M5", "Supertrend + média 200", "GOLD", "M5", { regra: "ST 10/3 + média 200 | alvo 3.0R | o dia todo", ops: 830, wins: 266, liquido: 2509.88, fator: 1.28, ops90: 135, liquido90: 459.99, fator90: 1.37 }),
    item("Supertrend-SILVER-H1", "Supertrend + média 200", "SILVER", "H1", { regra: "ST 10/3 + média 200 | alvo 3.0R | 00 às 10 h", lado_config: 1, ops: 130, wins: 41, liquido: 1913.42, fator: 1.74, ops90: 4, liquido90: -255.63, fator90: 0 }),
    item("RompCanal-UsaTec-M5", "Rompimento do canal", "UsaTec", "M5", { regra: "Canal 20 | stop 2.0 ATR | alvo 2.0R | 01 às 09 h", ops: 990, wins: 377, liquido: 1398.55, fator: 1.3, ops90: 170, liquido90: 454.54, fator90: 1.37 }),
    item("RompAbertura-GOLD-M5", "Rompimento da abertura", "GOLD", "M5", { regra: "Faixa 30 min | alvo sem (6 h) | stop outro lado | na ordem, alvo de segurança a 12R", sem_alvo: false, ops: 351, wins: 145, liquido: 797.89, fator: 1.25, ops90: 60, liquido90: 98.13, fator90: 1.26 }),
    item("Macd-LCrude-H1", "MACD + média 200", "LCrude", "H1", { online: false, motivo: "indicador fora do gráfico ou terminal fechado", regra: "MACD 12/26/9 + média 200 | alvo 3.0R | 23 às 11 h", ops: 367, wins: 114, liquido: 627.14, fator: 1.35, ops90: 11, liquido90: 23.89, fator90: 1.3 }),
  ] };
};
const IND_DEMO_ORDENS = () => {
  const agora = Date.now(), iso = (min) => new Date(agora - min * 6e4).toISOString();
  const o = (id, unidade, instrumento, direcao, status, extra) => ({ id, pagina: IND_FONTE, fonte: IND_FONTE, unidade, instrumento, direcao, status,
    modo: "demo", corretora: "ActivTrades", moeda: "EUR", criado_em: iso(600), ...extra });
  return [
    o(9001, "Supertrend-GOLD-M5", "XAUUSD", "compra", "aberta", { preco_execucao: 4412.3, stop: 4402.1, alvo: 4442.9, aberto_em: iso(18) }),
    o(9002, "RompCanal-UsaTec-M5", "NAS100", "venda", "fechada", { preco_execucao: 25210.5, stop: 25250, alvo: 25131.5, resultado: 14.2, desfecho: "tp", aberto_em: iso(400), fechado_em: iso(340) }),
    o(9003, "RompCanal-UsaTec-M5", "NAS100", "compra", "fechada", { preco_execucao: 25150, stop: 25110, alvo: 25230, resultado: -7.4, desfecho: "sl", aberto_em: iso(300), fechado_em: iso(280) }),
    o(9004, "Supertrend-GOLD-M5", "XAUUSD", "venda", "fechada", { preco_execucao: 4431, stop: 4440, alvo: 4404, resultado: 23.1, desfecho: "tp", aberto_em: iso(900), fechado_em: iso(700) }),
  ];
};

const indPct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const indFator = (v) => (v ? Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—");
const indQuando = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
const indDinheiro = (v, moeda) => moedaConta(moeda || "EUR")(v);
const indTom = (v) => (v > 0 ? "good" : v < 0 ? "critical" : "muted");
const indViva = (o) => o.status === "aberta" || o.status === "pendente";
const indConta = (o) => `${o.corretora ?? "corretora"} · ${o.modo === "real" ? "real" : "demo"}`;

// Real e Demo isolados (23/12/2026, pedido do Diogo): cada conta tem os gráficos do próprio terminal. A lente Demo lista
// os indicadores do MT5 da ActivTrades e a lente Real os do MT5 da Capital.com; o símbolo do gráfico diz de quem é
// (espelho de monitor_lives/indicadores_corretoras.py: mudou lá, muda aqui).
const IND_SIMBOLOS = { activtrades: ["GOLD", "SILVER", "LCrude", "UsaInd", "UsaTec"], capitalcom: ["XAUUSD", "XAGUSD", "CRUDEOIL", "US30", "US100"] };
const indCorretoraLente = () => (ambAtual === "real" ? "capitalcom" : "activtrades");
const indCorretoraDe = (unidade) => Object.keys(IND_SIMBOLOS).find((c) => IND_SIMBOLOS[c].includes(String(unidade ?? "").split("-")[1])) ?? null;

function indDados() {
  const demo = !!fonte?.demo;
  const bruto = estado?.indicadoresEstado ?? (demo ? IND_DEMO() : null);
  const daLente = (u) => indCorretoraDe(u) === indCorretoraLente();
  // modo demonstração (sem login): os dados de exemplo valem nas duas lentes
  const v = bruto && !demo ? { ...bruto, itens: (bruto.itens ?? []).filter((i) => daLente(i.unidade)) } : bruto;
  let ordens = (estado?.monitorOrdens ?? []).filter((o) => o.pagina === IND_FONTE);
  if (demo && !ordens.length) ordens = IND_DEMO_ORDENS();
  const sinais = (estado?.monitorSinais ?? []).filter((s) => s.fonte === IND_FONTE && (demo || daLente(s.origem ?? s.item)) && (typeof sinalAberto !== "function" || sinalAberto(s)));
  return { v, ordens, sinais };
}

// gatilho ligado? Demo: a seleção da ponte demo (a unidade vale mais que a fonte). Real: a lista de canais ligados no Real.
function indGatilhoLigado(u) {
  if (ambAtual === "real") return (estado?.canaisLigados?.[IND_FONTE] ?? []).includes(u);
  return execucaoLigada("demo", IND_FONTE, u);
}

function indBotaoGatilho(i) {
  if (!i.aprovado) return `<span class="muted">fora da lista aprovada: só desenha</span>`;
  if (i.sem_alvo) return `<span class="muted">sem gatilho: a regra não tem alvo, e a ponte só abre ordem com stop e alvo</span>`;
  if (ambAtual !== "real") return botaoExecucao("demo", IND_FONTE, i.unidade, true);
  const ligado = indGatilhoLigado(i.unidade);
  const titulo = `${ligado ? "Desligar" : "Ligar"} o gatilho de ordens na conta real para ${i.unidade}`;
  return `<button class="btn pequeno exec ${ligado ? "ligado" : ""}" data-ind-real="${esc(i.unidade)}" data-ligar="${!ligado}" aria-pressed="${ligado}"
    title="${esc(titulo)}" aria-label="${esc(titulo)}">${ico("power")}Real<span class="estado-exec">${ligado ? "ligado" : "desligado"}</span></button>`;
}

function indSituacao(i, sinal, vivas) {
  const selo = i.online ? htmlBadge("good", "online", "check") : htmlBadge("critical", "offline", "x");
  const linhas = [];
  if (!i.online) linhas.push(esc(i.motivo || "sem retrato do indicador"));
  if (vivas.length) linhas.push(`${vivas.length} ${vivas.length === 1 ? "ordem viva" : "ordens vivas"}`);
  else if (sinal) linhas.push(`sinal aberto: ${esc(sinal.direcao ?? "")}`);
  else if (i.online) linhas.push("aguardando sinal");
  if (i.vela) linhas.push(`última vela ${indQuando(i.vela)}`);
  return `${selo}<div class="meta">${linhas.join(" · ")}</div>`;
}

// Horário em que a estratégia pode dar sinal (24/12/2026, pedido do Diogo). O monitor publica a janela lida do preset,
// em minutos do dia no relógio em que a regra foi medida: "activtrades" (hora da Europa Central) ou "ny" (Nova York).
// A página converte para Lisboa e Brasília pelo fuso de hoje e diz se a janela está aberta agora. A janela limita só a
// ENTRADA: a operação aberta segue até o stop, o alvo ou a saída por tempo. Mercado fechado não entra na conta.
const IND_FUSO = { activtrades: "Europe/Berlin", ny: "America/New_York" };
function indFusoMin(tz) {
  const d = new Date(Math.floor(Date.now() / 6e4) * 6e4);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - d.getTime()) / 6e4);
}
const indHM = (m) => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
function indJanela(i) {
  const j = i.janela;
  if (!j) return `<span class="muted">—</span>`;
  const nota = j.nota ? ` · ${esc(j.nota)}` : "";
  if (j.dia_todo) return `<b>O dia todo</b><div class="meta">sem limite de horário, com o mercado aberto${nota}</div>`;
  const origem = indFusoMin(IND_FUSO[j.relogio] ?? IND_FUSO.activtrades);
  const faixa = (tz) => { const d = indFusoMin(tz) - origem; return j.inicio_min === j.fim_min ? indHM(j.inicio_min + d) : `${indHM(j.inicio_min + d)} às ${indHM(j.fim_min + d)}`; };
  const agora = ((Date.now() / 6e4 + origem) % 1440 + 1440) % 1440, dur = (j.fim_min - j.inicio_min + 1440) % 1440;
  const selo = !dur ? "" : (agora - j.inicio_min + 1440) % 1440 < dur ? ` ${htmlBadge("success", "aberta agora")}` : ` <span class="muted">fechada agora</span>`;
  const origemTxt = j.relogio === "ny" ? "Nova York" : "Europa Central (relógio da medida)";
  return `<b>${faixa("Europe/Lisbon")}</b> Lisboa${selo}<div class="meta">Brasília ${faixa("America/Sao_Paulo")} · ${origemTxt} ${faixa(IND_FUSO[j.relogio] ?? IND_FUSO.activtrades)}${nota}</div>`;
}

function indLinha(i, ordens, sinais) {
  const minhas = ordens.filter((o) => o.unidade === i.unidade);
  const vivas = minhas.filter(indViva), fechadas = minhas.filter((o) => o.status === "fechada" && o.resultado != null);
  const ganhas = fechadas.filter((o) => Number(o.resultado) > 0).length, soma = fechadas.reduce((t, o) => t + Number(o.resultado), 0);
  const moedaOrdens = minhas.find((o) => o.moeda)?.moeda ?? "EUR";
  const sinal = sinais.find((s) => s.origem === i.unidade || s.item === i.unidade);
  const lado = IND_LADO[i.lado_config] ? ` · ${IND_LADO[i.lado_config]}` : "";
  const teste = i.ops == null ? `<span class="muted">sem teste lido</span>`
    : `${htmlBadge(indTom(i.liquido), indDinheiro(i.liquido, i.moeda))}<div class="meta">${i.ops} operações · acerto ${indPct(i.wins, i.ops)} · fator ${indFator(i.fator)}</div>`;
  const d90 = i.ops90 == null ? "—" : i.ops90 ? `${htmlBadge(indTom(i.liquido90), indDinheiro(i.liquido90, i.moeda))}<div class="meta">${i.ops90} operações · fator ${indFator(i.fator90)}</div>` : `<span class="muted">nenhuma operação</span>`;
  const reais = fechadas.length ? `${htmlBadge(indTom(soma), indDinheiro(soma, moedaOrdens))}<div class="meta">${fechadas.length} ${fechadas.length === 1 ? "fechada" : "fechadas"} · acerto ${indPct(ganhas, fechadas.length)}</div>`
    : `<span class="muted">${vivas.length ? "nenhuma fechada ainda" : "nenhuma ordem"}</span>`;
  return `<tr>
    <td class="esq" data-rot="Indicador"><b>${esc(i.nome ?? i.indicador ?? i.unidade)}</b> · ${esc(i.simbolo)} ${esc(i.tf)}<div class="meta">nome na ordem: ${esc(i.unidade)}</div></td>
    <td class="esq" data-rot="Situação">${indSituacao(i, sinal, vivas)}</td>
    <td class="esq" data-rot="Regra">${esc(i.regra ?? "—")}${lado}</td>
    <td class="esq" data-rot="Horário dos sinais">${indJanela(i)}</td>
    <td data-rot="Teste no gráfico">${teste}</td>
    <td data-rot="Últimos 90 dias">${d90}</td>
    <td data-rot="Ordens da conta">${reais}</td>
    <td data-rot="Gatilho de ordens">${indBotaoGatilho(i)}</td></tr>`;
}

function indLista(v, ordens, sinais) {
  if (v && !v.itens?.length) return `<p class="vazio">Nenhum indicador nos gráficos do MT5 da ${ambAtual === "real" ? "Capital.com" : "ActivTrades"}. Cada conta lista só os indicadores do próprio terminal.</p>`;
  if (!v?.itens?.length) return `<p class="vazio">Nenhum retrato de indicador publicado ainda. O monitor dos indicadores (tarefa monitor-indicadores do VPS) publica a lista a cada minuto com o MT5 aberto.</p>`;
  const peso = (i) => (i.online ? 0 : 1);
  const itens = [...v.itens].sort((a, b) => peso(a) - peso(b) || String(a.simbolo).localeCompare(String(b.simbolo)) || String(a.unidade).localeCompare(String(b.unidade)));
  const conta = ambAtual === "real" ? "real" : "demo";
  return `<div class="rolagem"><table class="tabela vira-lista">
    <thead><tr><th scope="col" class="esq">Indicador</th><th scope="col" class="esq">Situação</th><th scope="col" class="esq">Regra</th><th scope="col" class="esq">Horário dos sinais</th>
      <th scope="col">Teste no gráfico</th><th scope="col">Últimos 90 dias</th><th scope="col">Ordens da conta ${conta}</th><th scope="col">Gatilho de ordens</th></tr></thead>
    <tbody>${itens.map((i) => indLinha(i, ordens, sinais)).join("")}</tbody></table></div>`;
}

function indAoVivo(ordens, sinais, itens) {
  const nomes = Object.fromEntries((itens ?? []).map((i) => [i.unidade, `${i.nome} · ${i.simbolo} ${i.tf}`]));
  const vivas = ordens.filter(indViva);
  const comOrdem = new Set(vivas.map((o) => o.unidade));
  const soSinal = sinais.filter((s) => !comOrdem.has(s.origem));
  if (!vivas.length && !soSinal.length) return `<p class="vazio">Nenhum sinal aberto e nenhuma ordem viva dos indicadores agora.</p>`;
  const lucro = (o) => {
    const f = o.status === "aberta" && typeof estadoDaCorretora === "function" ? estadoDaCorretora(o.modo, o.corretora)?.flutuante?.[String(o.id)]?.lucro : null;
    return f == null ? "—" : htmlBadge(indTom(f), indDinheiro(f, o.moeda));
  };
  const linhaOrdem = (o) => `<tr><td class="esq" data-rot="Estratégia"><b>${esc(o.unidade)}</b><div class="meta">${esc(nomes[o.unidade] ?? "")}</div></td>
    <td data-rot="Ativo">${esc(o.instrumento ?? "—")}</td><td data-rot="Lado">${esc(o.direcao ?? "—")}</td>
    <td data-rot="Entrada">${precoCurto(o.preco_execucao ?? o.preco_pedido)}</td><td data-rot="Stop">${precoCurto(o.stop)}</td><td data-rot="Alvo">${precoCurto(o.alvo)}</td>
    <td class="esq" data-rot="Conta">${esc(indConta(o))}</td>
    <td data-rot="Situação">${htmlBadge(o.status === "aberta" ? "info" : "muted", o.status === "aberta" ? "ordem aberta" : "ordem pendente", o.status === "aberta" ? "activity" : "clock")}<div class="meta">desde ${indQuando(o.aberto_em ?? o.criado_em)}</div></td>
    <td data-rot="Lucro agora">${lucro(o)}</td></tr>`;
  const linhaSinal = (s) => `<tr><td class="esq" data-rot="Estratégia"><b>${esc(s.origem)}</b><div class="meta">${esc(nomes[s.origem] ?? "")}</div></td>
    <td data-rot="Ativo">${esc(s.instrumento ?? "—")}</td><td data-rot="Lado">${esc(s.direcao ?? "—")}</td>
    <td data-rot="Entrada">${precoCurto(s.entrada)}</td><td data-rot="Stop">${precoCurto(s.stop)}</td><td data-rot="Alvo">${precoCurto(s.alvos)}</td>
    <td class="esq" data-rot="Conta"><span class="muted">sem ordem</span></td>
    <td data-rot="Situação">${htmlBadge("muted", "só no placar teórico", "eye")}<div class="meta">desde ${indQuando(s.desde)}</div></td>
    <td data-rot="Lucro agora">—</td></tr>`;
  return `<div class="rolagem"><table class="tabela vira-lista">
    <thead><tr><th scope="col" class="esq">Estratégia</th><th scope="col">Ativo</th><th scope="col">Lado</th><th scope="col">Entrada</th><th scope="col">Stop</th>
      <th scope="col">Alvo</th><th scope="col" class="esq">Conta</th><th scope="col">Situação</th><th scope="col">Lucro agora</th></tr></thead>
    <tbody>${vivas.map(linhaOrdem).join("")}${soSinal.map(linhaSinal).join("")}</tbody></table></div>`;
}

function indPorConta(ordens, ctx) {
  const contas = [...new Set(ordens.map(indConta))].sort();
  if (!contas.length) return `<p class="vazio">Nenhuma ordem dos indicadores nesta conta nos últimos 30 dias. Com o gatilho ligado, cada sinal novo vira ordem e aparece aqui com o nome da estratégia.</p>`;
  const idCorretora = (nome) => (CORRETORAS_CTX[ctx] ?? []).find(([, n]) => n === nome)?.[0];
  return contas.map((conta) => {
    const lista = ordens.filter((o) => indConta(o) === conta), moeda = lista.find((o) => o.moeda)?.moeda ?? "EUR";
    const linha = (nome, os, total = false) => {
      const fe = os.filter((o) => o.status === "fechada" && o.resultado != null), soma = fe.reduce((t, o) => t + Number(o.resultado), 0);
      const ganhas = fe.filter((o) => Number(o.resultado) > 0).length, recusadas = os.filter((o) => o.status === "recusada" || o.status === "erro").length;
      const ultima = fe.map((o) => o.fechado_em).filter(Boolean).sort().pop();
      return `<tr${total ? ' class="cal-total"' : ""}><td class="esq" data-rot="Estratégia">${total ? "<b>Total</b>" : `<b>${esc(nome)}</b>`}</td>
        <td data-rot="Ordens">${os.length}</td><td data-rot="Vivas">${os.filter(indViva).length}</td><td data-rot="Fechadas">${fe.length}</td>
        <td data-rot="Acerto">${indPct(ganhas, fe.length)}</td><td data-rot="Resultado">${fe.length ? htmlBadge(indTom(soma), indDinheiro(soma, moeda)) : "—"}</td>
        <td data-rot="Recusadas">${recusadas}</td><td data-rot="Última saída">${indQuando(ultima)}</td></tr>`;
    };
    const unidades = [...new Set(lista.map((o) => o.unidade))].sort();
    const id = idCorretora(lista[0].corretora), real = lista[0].modo === "real";
    const link = id ? `<a class="btn pequeno" href="${hrefCtx(ctx, IND_FONTE)}?m=${id}${real ? "&c=real" : ""}&a=ops">${ico("list")}Ver cada operação</a>` : "";
    return `<h3>${esc(conta)}</h3>
      <div class="rolagem"><table class="tabela vira-lista cal-tabela">
        <thead><tr><th scope="col" class="esq">Estratégia</th><th scope="col">Ordens</th><th scope="col">Vivas</th><th scope="col">Fechadas</th><th scope="col">Acerto</th>
          <th scope="col">Resultado</th><th scope="col">Recusadas</th><th scope="col">Última saída</th></tr></thead>
        <tbody>${unidades.map((u) => linha(u, lista.filter((o) => o.unidade === u))).join("")}${linha("Total", lista, true)}</tbody></table></div>
      <p class="aud-nota">Resultado real das ordens, com spread, swap e comissão, em ${esc(moeda)}, nos últimos 30 dias. ${link}</p>`;
  }).join("");
}

function vistaIndicadores(ctx) {
  if (!(CONTEXTOS[ctx]?.fontes ?? []).includes(IND_FONTE)) {
    return `<main class="uma">${avisoErro()}<section class="painel"><p class="vazio">Os indicadores do MT5 rodam só no Forex. <a href="${hrefCtx("forex", IND_FONTE)}">Abrir no Forex</a>.</p></section></main>`;
  }
  const { v, ordens, sinais } = indDados();
  const itens = v?.itens ?? [], aprovados = itens.filter((i) => i.aprovado);
  const online = aprovados.filter((i) => i.online).length, ligados = aprovados.filter((i) => !i.sem_alvo && indGatilhoLigado(i.unidade)).length;
  const real = ambAtual === "real";
  const velho = v?.atualizado_em && Date.now() - new Date(v.atualizado_em) > 15 * 6e4 && !fonte?.demo;
  const resumo = v ? `${online} de ${aprovados.length} online · gatilho ligado em ${ligados} na conta ${real ? "real" : "demo"}` : "sem retrato publicado";
  return `<main class="uma">
    ${avisoErro()}
    <div class="cabecalho-proj compacto" style="--cor:var(--monitor)">
      <div class="bloco">
        <h1><i class="ponto" aria-hidden="true"></i>Indicadores do MT5</h1>
        <div class="meta"><span>${resumo}</span><span>Indicadores anexados aos gráficos do MT5 da ${real ? "Capital.com (conta real)" : "ActivTrades (conta demo)"}, com o teste que cada um mostra no próprio gráfico. Cada conta só executa os indicadores do próprio terminal.</span></div>
      </div>
    </div>
    ${velho ? `<section class="painel"><p class="aud-nota">${htmlBadge("warning", "lista parada", "alert")} A última publicação foi em ${indQuando(v.atualizado_em)}. Conferir a tarefa monitor-indicadores e o MT5 no VPS.</p></section>` : ""}
    <section class="painel" aria-labelledby="h-ind-lista">
      <h2 id="h-ind-lista">${ico("list")} Indicadores e gatilho</h2>
      <p class="aud-nota">Gatilho ligado: cada sinal novo do indicador vira ordem na conta ${real ? "real" : "demo"}, com o stop e o alvo do indicador e o nome da estratégia no comentário da ordem. Gatilho desligado: o indicador continua desenhando no gráfico e o sinal fica só no placar teórico. ${real ? "Na conta real a ordem sai pelo preço da Capital.com, que difere do gráfico da ActivTrades onde o indicador foi medido." : "Para a conta real, troque para Real no seletor de ambiente."} O teste no gráfico é o histórico simulado pelo próprio indicador (lote mínimo, com spread e swap); não é resultado de ordens.</p>
      ${indLista(v, ordens, sinais)}
    </section>
    <section class="painel" aria-labelledby="h-ind-vivo">
      <h2 id="h-ind-vivo">${ico("activity")} Ao vivo</h2>
      ${indAoVivo(ordens, sinais, itens)}
    </section>
    <section class="painel" aria-labelledby="h-ind-contas">
      <h2 id="h-ind-contas">${ico("target")} Execuções por conta</h2>
      ${indPorConta(ordens, ctx)}
      <p class="aud-nota"><a href="${hrefCtx(ctx, IND_FONTE)}?m=todos">Placar teórico de todos os sinais dos indicadores</a>, com ou sem ordem.</p>
    </section>
  </main>`;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-ind-real]");
  if (!b) return;
  const u = b.dataset.indReal, ligar = b.dataset.ligar === "true";
  // ligar custa dinheiro de verdade: confirma com a estratégia e a conta; desligar é o lado seguro e vale na hora
  if (ligar && !confirm(`Ligar o gatilho de ${u} na conta REAL?\n\nCada sinal novo deste indicador passa a abrir ordem com dinheiro real na Capital.com, pelo preço dela, com o stop e o alvo do indicador.`)) return;
  b.disabled = true; b.classList.add("ocupado");
  agir(() => fonte.comandarCanalReal(IND_FONTE, [u], ligar), { texto: `Real: gatilho do indicador ${u} ${ligar ? "ligado" : "desligado"}`, ctx: "forex", fonte: IND_FONTE });
});
