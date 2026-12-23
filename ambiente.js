// ---------- Ambientes do monitor: Demo · VPS | Real · PC | Comparar ----------
// Criado em 02/12/2026 (decisão do Diogo; brief em 05-monitor-lives/docs/layout-ambiente-real.md). A conta real opera
// isolada no computador dele, no schema `real` do banco; o VPS segue com tudo e só a conta demo (schema `public`).
// Este arquivo desenha o que é do ambiente: a faixa com o seletor, os canais ligados do Real (um interruptor por canal:
// ligado = o PC abre a live, analisa e opera a conta real), a promoção de regras do Demo para o Real e a comparação
// dos dois lado a lado. Arquivo à parte do app.js, como estrategias.js; usa os utilitários globais de lá ao desenhar.
// Regra da tela: nada soma nem sobrepõe os dois ambientes fora da página Comparar, e o ambiente nunca é dito só por cor.

const AMB = { demo: { nome: "Demo", maquina: "VPS", conta: "conta demo" }, real: { nome: "Real", maquina: "PC", conta: "conta real" } };
const AMB_PAGINAS = ["monitor", "analise", "termometro", "comparar", "comandos", "historico", "auditoria", "estrategias", "indicadores", "ambientes"];
const AMB_PC_VIVO_MS = 5 * 60e3;  // sem batimento do PC há mais que isto = "sem sinal"
const AMB_CONTAS = { forex: "ActivTrades e Capital.com", bovespa: "CLEAR" };
let ambBusca = "", ambSoLigados = false, ambDesfazer = null;

// o mesmo nome limpo de `monitor_lives/habilitados.limpar`: "▶️ Canal" e "@canal" viram "canal"
function ambLimpar(u) {
  let t = String(u ?? "").trim();
  if (t && !/^[\p{L}\p{N}]/u.test(t) && t.includes(" ")) t = t.slice(t.indexOf(" ") + 1);
  return t.replace(/^@+/, "").trim().toLowerCase();
}
const ambEstadoDe = (qual) => (ambAtual === qual ? estadoBruto : estadoOutroBruto);
const ambOutroPronto = () => !!estadoOutroBruto && !estadoOutroBruto.erroAmbiente;
// caminho da página sem o prefixo do ambiente, para o seletor trocar de ambiente sem sair da página
function ambCaminho() {
  const h = location.hash.replace(/^#\/(real|demo)(?=[/?]|$)/, "#");
  return h.startsWith("#/ambientes") || h === "#" || h === "#/" ? `/${ctxLembrado === "todos" ? "forex" : ctxLembrado}/monitor` : h.slice(1);
}

// ---------- batimento do PC e contagens do Real ----------
function ambPc(real) {
  const vistos = (real?.monitorMaquinas ?? []).filter((m) => m.maquina === "pc" && m.visto_em).map((m) => new Date(m.visto_em).getTime());
  if (real?.pcEstado?.em) vistos.push(new Date(real.pcEstado.em).getTime());  // o seguidor do PC publica a cada minuto
  if (!vistos.length) return { vivo: false, visto: null };
  const visto = Math.max(...vistos);
  return { vivo: Date.now() - visto < AMB_PC_VIVO_MS, visto };
}
const ambTotalLigados = (real) => Object.values(real?.canaisLigados ?? {}).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
const ambLivesAbertas = (real) => (real?.monitorItens ?? []).filter((i) => i.ativo && ["tiktok", "youtube"].includes(baseDe(i.fonte))).length;

// ---------- faixa de ambiente (gesto assinatura): seletor + em qual conta a tela está ----------
function htmlFaixaAmbiente(rota, e) {
  if (!AMB_PAGINAS.includes(rota.tipo)) return "";
  const comparando = rota.tipo === "ambientes", caminho = ambCaminho();
  const item = (href, atual, rotulo, sub) => `<a href="${href}" ${atual ? 'aria-current="true"' : ""}>${rotulo}${sub ? `<small>${sub}</small>` : ""}</a>`;
  const seletor = `<nav class="amb-seletor" aria-label="Ambiente">
      ${item(`#/demo${caminho}`, !comparando && ambAtual === "demo", "Demo", "VPS")}
      ${item(`#/real${caminho}`, !comparando && ambAtual === "real", "Real", "PC")}
      ${item("#/ambientes", comparando, "Comparar", "")}</nav>`;
  let texto;
  if (comparando) texto = `<b>DEMO × REAL</b><span>os dois ambientes lado a lado; fora desta página nada se soma</span>`;
  else if (ambAtual === "demo") texto = `<b>DEMO</b><span>conta demo · VPS · nenhuma ordem daqui vai à conta real</span>`;
  else {
    const real = estadoBruto, pc = ambPc(real), n = ambTotalLigados(real), lives = ambLivesAbertas(real);
    const ponte = Object.values(real?.execucao?.porCorretora?.real ?? {}).find((x) => x?.maquina === "vps") ?? null;
    const estado = real?.realIndisponivel ? `<span class="amb-alerta">${ico("alert")}ambiente ainda não instalado</span>`
      : real?.fontesDoVps ? `<span>lives lidas pelo VPS${ponte ? ` · ponte ${ponte.conectado ? "conectada" : "desconectada"}` : ""}</span>`
      : !pc.visto ? `<span class="amb-alerta">${ico("alert")}PC ainda não se apresentou</span>`
      : !pc.vivo ? `<span class="amb-alerta">${ico("alert")}PC sem sinal ${haQuanto(new Date(pc.visto).toISOString())}</span>`
      : `<span>PC no ar</span>`;
    texto = `<b>REAL</b><span>conta real · PC</span><span>${n ? `${n} ${n === 1 ? "canal ligado" : "canais ligados"}${lives ? ` · ${lives} ${lives === 1 ? "live aberta" : "lives abertas"}` : ""}` : "nenhum canal ligado"}</span>${estado}`;
  }
  return `<div class="amb-faixa" data-amb="${comparando ? "comparar" : ambAtual}">${seletor}<p class="amb-texto">${texto}</p></div>`;
}

// aviso no topo das páginas do Real quando ainda não há nada operando (estado inicial)
function ambAvisoDaPagina(rota) {
  if (ambAtual !== "real" || rota.tipo === "comandos" || estadoBruto?.realIndisponivel) return "";
  if (ambTotalLigados(estadoBruto)) return "";
  return `<p class="amb-aviso">${ico("power")}<span>Nada opera na conta real: nenhum canal está ligado neste ambiente. <a href="#/real/${ctxLente === "todos" ? "forex" : ctxLente}/comandos">Ligar canais em Comandos</a></span></p>`;
}

// ---------- Real ainda não instalado ----------
function ambEstadoIndisponivel(demo, motivo) {
  const vazios = Object.fromEntries(["monitorFontes", "monitorItens", "monitorSinais", "monitorResultados", "monitorOrdens", "monitorMaquinas",
    "auditorias", "auditoriaCanalDia", "melhorias", "canaisPerfil", "aprendizados", "estrategias", "comandosHistorico"].map((k) => [k, []]));
  return { ...demo, ...vazios, ambiente: "real", realIndisponivel: motivo, canaisLigados: {}, monitorComando: {}, agentesPainel: null, termometro: null,
    cotacoes: null, alertas: null, pcEstado: null, pcMonitores: {}, execucao: execucaoDoControle({}), execucaoBovespa: execucaoDoControle({}, "@bovespa") };
}
function vistaRealIndisponivel() {
  return `<main class="uma">
    <div class="cabecalho-proj compacto" style="--cor:var(--monitor)"><div class="bloco">
      <h1><i class="ponto" aria-hidden="true"></i>Ambiente real indisponível</h1>
      <p class="resumo">O dashboard não conseguiu ler o ambiente Real. Nada foi misturado: esta tela não mostra dados do Demo no lugar.</p>
    </div></div>
    <section class="painel" aria-labelledby="h-amb-falta"><h2 id="h-amb-falta">${ico("list")} O que falta para ele existir</h2>
      <ul class="lista compacta">
        <li>Aplicar a migração <code>0036_ambiente_real.sql</code> (cria o schema <code>real</code>, só acrescenta).</li>
        <li>No painel do Supabase: Settings → API → Exposed schemas → acrescentar <code>real</code>.</li>
        <li>No PC: <code>.maquina</code> com <code>maquina=pc</code> e <code>ambiente=real</code>, os terminais das contas reais e os logins.</li>
      </ul>
      <p class="meta">Resposta do banco: ${esc(estadoBruto?.realIndisponivel ?? "sem detalhe")}. Roteiro: <code>05-monitor-lives/docs/ambiente-real.md</code>.</p>
    </section>
  </main>`;
}

// ---------- catálogo de canais: o que o Demo conhece de cada mercado, com o resultado de 30 dias ----------
// Sai do placar do Demo (schema public): é lá que cada canal é testado antes de operar na conta real.
function ambCatalogo(demo, real, ctx) {
  const mapa = new Map(), vistos = new Set();
  const item = (pagina, nome) => {
    const chave = ambLimpar(nome);
    if (!chave || chave === "consenso" || !FONTES[pagina]) return null;
    const k = `${pagina}|${chave}`;
    if (!mapa.has(k)) mapa.set(k, { pagina, nome: String(nome), chave, n: 0, ganhos: 0, r: 0, temR: false, din: { demo: {}, real: {} } });
    return mapa.get(k);
  };
  for (const r of demo?.monitorResultados ?? []) {
    if (ctxDe(r.fonte) !== ctx) continue;
    const base = baseDe(r.fonte), nome = nomeDaUnidadeBase(r.origem).replace(base === "agentes" || base === "tradingview" ? /^[^\p{L}\p{N}]+/u : /^$/, "");
    // o mesmo sinal de canal chega pelos dois monitores (TikTok e YouTube): conta uma vez
    const dup = `${nome}|${r.instrumento}|${r.direcao}|${Math.round(new Date(r.desde ?? r.resolvido_em).getTime() / 6e5)}`;
    if (vistos.has(dup)) continue;
    vistos.add(dup);
    const pagina = ctx === "forex" && (base === "tiktok" || base === "youtube") ? (plataformaDoCanal(nome) ?? base) : base;
    const i = item(pagina, nome);
    // 14/12/2026: o sinal vencido por tempo (expirado) que tem R medido também conta; antes só alvo e stop entravam
    const v = rDoResultado(r);
    if (!i || !(r.status === "alvo" || r.status === "stop" || (r.status === "expirado" && v != null && Number.isFinite(v)))) continue;
    i.n += 1; i.ganhos += r.status === "alvo" || (r.status === "expirado" && v > 0) ? 1 : 0;
    if (v != null && Number.isFinite(v)) { i.r += v; i.temR = true; }
  }
  // dinheiro por canal (14/12/2026, pedido do Diogo): ordens fechadas na corretora do mercado nos últimos 30 dias,
  // da conta demo (schema public) e da conta real (schema real), na moeda de cada conta
  const corretoras = new Set((CORRETORAS_CTX[ctx] ?? []).map(([, n]) => n));
  for (const [qual, est] of [["demo", demo], ["real", real]]) {
    for (const o of est?.monitorOrdens ?? []) {
      // sem moeda (ordem de 0,00 sem negócio registrado) não entra: viraria "? 0,00" e misturaria moedas
      if (o.status !== "fechada" || !o.moeda || !corretoras.has(o.corretora) || !Number.isFinite(Number(o.resultado))) continue;
      const nomeO = String(o.unidade ?? "");
      const pagina = ctx === "forex" && (o.pagina === "tiktok" || o.pagina === "youtube") ? (plataformaDoCanal(nomeO) ?? o.pagina) : o.pagina;
      const i = item(pagina, nomeO);
      if (!i) continue;
      const m = o.moeda ?? "?", d = (i.din[qual][m] ??= { n: 0, v: 0 });
      d.n += 1; d.v += Number(o.resultado);
      if (qual === "demo" && o.fechado_em) (i.opsDemo ??= []).push([o.fechado_em, Number(o.resultado)]);
    }
  }
  // canal já ligado no Real que o Demo não tem no placar de 30 dias: aparece do mesmo jeito (e pode ser desligado)
  for (const [fonteCtx, lista] of Object.entries(real?.canaisLigados ?? {})) {
    if (ctxDe(fonteCtx) !== ctx || !Array.isArray(lista)) continue;
    for (const c of lista) if (![...mapa.values()].some((i) => i.pagina === baseDe(fonteCtx) && i.chave === ambLimpar(c))) item(baseDe(fonteCtx), c);
  }
  for (const i of mapa.values()) i.rec = ambRecomendacao(i.opsDemo ?? []);
  return [...mapa.values()];
}

// ---------- Recomendação para a conta real (14/12/2026, pedido do Diogo) ----------
// O mesmo critério do relatório diário dos canais (05-monitor-lives/monitor_lives/relatorio_canais.py; mudou lá, muda
// aqui), calculado na tela com as ordens fechadas da conta demo em 30 dias: APTO = 30+ ordens, lucro nas duas metades,
// fator de lucro ≥ 1,3, mais da metade dos dias no positivo, últimos 7 dias sem prejuízo e t ≥ 2 (estrela dourada
// cheia, "recomendado"); CANDIDATO = o mesmo com 8+ ordens e t ≥ 1 (estrela dourada vazada, "potencial"). Só informa:
// ligar continua sendo do Diogo, e a demo não prova resultado em dinheiro real.
const REC = { minApto: 30, minCand: 8, pf: 1.3, tApto: 2, tCand: 1 };
function ambRecomendacao(ops) {
  const lista = [...ops].sort((a, b) => String(a[0]).localeCompare(String(b[0]))), r = lista.map(([, v]) => v), n = r.length;
  if (n < REC.minCand) return { nivel: null, n };
  const soma = r.reduce((s, x) => s + x, 0), ganhos = r.filter((x) => x > 0).reduce((s, x) => s + x, 0);
  const perdas = -r.filter((x) => x < 0).reduce((s, x) => s + x, 0), pf = perdas ? ganhos / perdas : ganhos ? 99 : 0;
  const porDia = {};
  for (const [quando, v] of lista) porDia[String(quando).slice(0, 10)] = (porDia[String(quando).slice(0, 10)] ?? 0) + v;
  const dias = Object.keys(porDia).length, positivos = Object.values(porDia).filter((v) => v > 0).length;
  const meio = Math.floor(n / 2), m1 = r.slice(0, meio).reduce((s, x) => s + x, 0), m2 = r.slice(meio).reduce((s, x) => s + x, 0);
  const corte7 = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const ult7 = lista.filter(([q]) => String(q).slice(0, 10) >= corte7).reduce((s, [, v]) => s + v, 0);
  const media = soma / n, desvio = Math.sqrt(r.reduce((s, x) => s + (x - media) ** 2, 0) / n);
  const tt = n > 1 && desvio ? media / (desvio / Math.sqrt(n)) : 0;
  const m = { n, soma, pf, tt, m1, m2, dias, positivos, ult7 };
  if (soma < 0) return { nivel: null, ...m };
  const resto = m1 > 0 && m2 > 0 && pf >= REC.pf && positivos * 2 > dias && ult7 >= 0;
  return { nivel: resto && n >= REC.minApto && tt >= REC.tApto ? "apto" : resto && tt >= REC.tCand ? "candidato" : null, ...m };
}
const ambEstrela = (rec) => {
  if (!rec?.nivel) return "";
  const apto = rec.nivel === "apto", num = (x) => x.toFixed(2).replace(".", ",");
  const dica = `${apto ? "Recomendado para o Real" : "Potencial para o Real"}: ${rec.n} ordens na demo, fator de lucro ${num(rec.pf)}, t ${num(rec.tt)}, ${rec.positivos} de ${rec.dias} dias no positivo, lucro nas duas metades e últimos 7 dias sem prejuízo`;
  return ` <span class="estrela-rec ${apto ? "cheia" : "vazada"}" title="${esc(dica)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></svg>${apto ? "recomendado" : "potencial"}</span>`;
};
// "· ordens demo: +R$ 692,00 em 54": soma do resultado das ordens fechadas, por moeda da conta
const ambDinTxt = (rot, porMoeda) => Object.entries(porMoeda ?? {}).map(([m, d]) =>
  ` · ${rot}: <b class="${corV(d.v)}">${moedaConta(m)(d.v)}</b> em ${d.n}`).join("");
const ambLigado = (real, ctx, pagina, chave) => (real?.canaisLigados?.[`${pagina}${sufixoDe(ctx)}`] ?? []).some((c) => ambLimpar(c) === chave);
// estado do canal: a live aberta, esperando a live ou esperando o próprio PC.
// 23/12/2026 (pedido do Diogo): com a ponte real no VPS (`fontesDoVps`), quem lê as lives é o VPS e os itens já vêm
// do Demo; o selo "aguardando o PC" só vale quando é o PC que opera as fontes. Antes, com o PC desligado desde 10/12,
// todo canal ligado mostrava "aguardando o PC" embora o VPS estivesse lendo e a ponte executando.
const ambChaveSolta = (u) => ambLimpar(String(u ?? "").split(":").pop()).replace(/~\d+$/, "").replace(/[^\p{L}\p{N}#]/gu, "");
function ambEstadoNoPc(real, ctx, i, pc) {
  if (!pc.vivo && !real?.fontesDoVps) return ["muted", "aguardando o PC", "clock"];
  const alvo = ambChaveSolta(i.chave);
  const bate = (x) => [x.nome, x.item, String(x.nome ?? "").split(" · ")[0]].some((n) => { if (!n) return false; const k = ambChaveSolta(n); return k === alvo || k.split("#")[0] === alvo; });
  const doCanal = (real?.monitorItens ?? []).filter((x) => ctxDe(x.fonte) === ctx && baseDe(x.fonte) === i.pagina && (ambLimpar(x.nome) === i.chave || ambLimpar(x.item) === i.chave || bate(x)));
  const it = doCanal.find((x) => x.ativo && x.estado === "analisando") ?? doCanal.find((x) => x.ativo);
  if (it?.ativo) return ["good", it.estado === "analisando" ? "analisando" : "live aberta", "check"];
  return ["muted", ["agentes", "tradingview", "sites", "telegram", "indicadores"].includes(i.pagina) ? "na próxima rodada" : "aguardando a live", "clock"];
}
const ambTemRegra = (real, ctx, i) => (real?.estrategias ?? []).some((x) => x.contexto === ctx && x.fonte === i.pagina && x.escopo === "item"
  && x.situacao === "vigente" && ambLimpar(x.item) === i.chave && x.evidencia?.leitura);

// ordem da lista (14/12/2026, pedido do Diogo): do canal mais recomendado para entrar ao pior, ligado ou não.
// Critério: o R$ das ordens fechadas na conta demo em 30 dias (o que de fato entrou na conta); canal sem ordens vem
// depois de todos os que têm, pelo R teórico; empate pelo número de operações e pelo nome.
const ambDinDemo = (i) => { const v = Object.values(i.din?.demo ?? {}); return v.length ? v.reduce((s, d) => s + d.v, 0) : null; };
const ambPesoRec = (i) => (i.rec?.nivel === "apto" ? 2 : i.rec?.nivel === "candidato" ? 1 : 0);
function ambOrdemRecomendada(a, b) {
  const pr = ambPesoRec(b) - ambPesoRec(a);
  if (pr) return pr;
  const da = ambDinDemo(a), db = ambDinDemo(b);
  if ((da == null) !== (db == null)) return da == null ? 1 : -1;
  if (da != null && da !== db) return db - da;
  const ra = a.temR ? a.r : -Infinity, rb = b.temR ? b.r : -Infinity;
  return rb - ra || b.n - a.n || a.nome.localeCompare(b.nome, "pt-BR");
}
function htmlCanaisLigados(ctx) {
  const real = estadoBruto, demo = estadoOutroBruto;
  if (!ambOutroPronto()) return `<section class="painel"><h2>${ico("power")} Canais ligados na conta real</h2><p class="vazio" role="status">Carregando os canais do Demo…</p></section>`;
  const pc = ambPc(real), cat = ambCatalogo(demo, real, ctx);
  const fontes = CONTEXTOS[ctx].fontes.filter((f) => cat.some((i) => i.pagina === f));
  const total = cat.filter((i) => ambLigado(real, ctx, i.pagina, i.chave)).length;
  const linha = (i) => {
    const lig = ambLigado(real, ctx, i.pagina, i.chave), fonteCtx = `${i.pagina}${sufixoDe(ctx)}`;
    const demoTxt = (i.n ? `Demo 30 dias: <b class="${corV(i.temR ? i.r : null)}">${i.temR ? fmtR(i.r) : "—"}</b> · ${Math.round((100 * i.ganhos) / i.n)}% em ${i.n}${i.n < 10 ? " (amostra pequena)" : ""}` : "sem sinal decidido no Demo em 30 dias")
      + ambDinTxt("ordens demo", i.din.demo) + ambDinTxt("conta real", i.din.real);
    const [cls, txt, ic] = lig ? ambEstadoNoPc(real, ctx, i, pc) : ["", "", ""];
    const acao = `${lig ? "Desligar" : "Ligar"} ${i.nome} na conta real`;
    return `<li class="canal-linha" data-nome="${esc(i.chave)}" data-ligado="${lig}">
      <div class="canal-info"><b>${esc(i.nome)}${ambEstrela(i.rec)}</b><span class="meta">${demoTxt}${ambTemRegra(real, ctx, i) ? " · regra de leitura promovida" : ""}</span></div>
      ${lig ? htmlBadge(cls, txt, ic) : ""}
      <button type="button" class="interruptor" role="switch" aria-checked="${lig}" aria-label="${esc(acao)}" title="${esc(acao)}"
        data-amb-acao="canal" data-fonte="${esc(fonteCtx)}" data-canal="${esc(i.chave)}" data-nome="${esc(i.nome)}" data-ctx="${ctx}" data-ligar="${!lig}"><i aria-hidden="true"></i><span>${lig ? "ligado" : "desligado"}</span></button>
    </li>`;
  };
  const grupo = (f) => {
    const itens = cat.filter((i) => i.pagina === f).sort(ambOrdemRecomendada);
    const lig = itens.filter((i) => ambLigado(real, ctx, i.pagina, i.chave)).length;
    return `<div class="canais-fonte" data-fonte="${f}"><h3>${esc(FONTES[f])} <span class="meta">${lig} de ${itens.length} ${lig === 1 ? "ligado" : "ligados"}</span></h3>
      <ul class="canais-lista">${itens.map(linha).join("")}</ul></div>`;
  };
  const desfazer = ambDesfazer && Date.now() < ambDesfazer.ate
    ? `<p class="amb-desfazer" role="status">${ico("check")}<span>${ambDesfazer.n} ${ambDesfazer.n === 1 ? "canal desligado" : "canais desligados"}.</span><button type="button" class="btn pequeno" data-amb-acao="desfazer">Desfazer</button></p>` : "";
  return `<section class="painel canais-real" aria-labelledby="h-amb-canais">
    <h2 id="h-amb-canais">${ico("power")} Canais ligados na conta real · ${esc(CONTEXTOS[ctx].nome)}</h2>
    <p class="meta">Ordem: primeiro os recomendados (estrela cheia) e os de potencial (estrela vazada), depois do melhor resultado em R$ nas ordens da conta demo (30 dias) para o pior; sem ordens, pelo R teórico. Recomendado: 30+ ordens na demo, lucro nas duas metades, fator de lucro ≥ 1,3, mais da metade dos dias no positivo, últimos 7 dias sem prejuízo e t ≥ 2; potencial: o mesmo com 8+ ordens e t ≥ 1. A estrela só informa: ligar continua sendo escolha sua. Um interruptor por canal. Ligado, o PC abre a live, analisa e envia as ordens para a conta real (${esc(AMB_CONTAS[ctx])}). Desligado, o canal não é lido nem operado neste ambiente. A mudança vale em até 1 minuto${pc.vivo ? "" : ", ou quando o PC voltar"}.</p>
    ${desfazer}
    <div class="canais-barra">
      <label class="canais-busca"><span>Buscar canal</span><input type="search" id="amb-busca" value="${esc(ambBusca)}" autocomplete="off" spellcheck="false"></label>
      <button type="button" class="btn pequeno" data-amb-acao="so-ligados" aria-pressed="${ambSoLigados}">Só ligados</button>
      <span class="meta canais-conta"><b>${total}</b> de ${cat.length} ${total === 1 ? "ligado" : "ligados"}</span>
      ${total ? `<button type="button" class="btn pequeno" data-amb-acao="desligar-todos" data-ctx="${ctx}">${ico("power")} Desligar todos</button>` : ""}
    </div>
    ${cat.length ? fontes.map(grupo).join("") : `<p class="vazio">O Demo ainda não tem canal com sinal neste mercado. Os canais aparecem aqui depois do primeiro sinal resolvido no VPS.</p>`}
    <p class="vazio" id="amb-sem-resultado" hidden>Nenhum canal com esse filtro.</p>
  </section>`;
}

function vistaComandosReal() {
  const ctx = ctxLente;
  return `<main class="uma">
    ${avisoErro()}
    <div class="cabecalho-proj compacto" style="--cor:var(--monitor)"><div class="bloco">
      <h1><i class="ponto" aria-hidden="true"></i>Comandos · ${esc(CONTEXTOS[ctx].nome)}</h1>
      <div class="meta"><span>Ambiente Real: o que o PC lê e opera na conta real. Os comandos do VPS ficam no ambiente <a href="#/demo/${ctx}/comandos">Demo</a>.</span></div>
    </div></div>
    ${htmlMonitoresPc(ctx)}
    ${htmlCanaisLigados(ctx)}
    ${htmlLotesReal(ctx)}
    ${typeof htmlEstDecisoes === "function" ? htmlEstDecisoes(ctx) : ""}
    <section class="painel" aria-labelledby="h-amb-hist"><h2 id="h-amb-hist">${ico("clock")} Histórico de comandos do Real</h2>${htmlHistoricoComandos(40)}</section>
  </main>`;
}

// ---------- Lote por ativo da conta real (10/12/2026, pedido do Diogo) ----------
// Grava `controle.execucao:lotes` do schema real ({"forex": {"XAUUSD": 0.01, ...}}); a ponte real lê a cada ciclo
// (execucao.lotes_por_ativo). Só os 10 ativos que a demo do Forex mais operou em 10/12; o resto fica no padrão de 0,01.
// O MT5 arredonda ao passo e ao mínimo de cada ativo; acima de 5 lotes a ponte ignora e usa o padrão.
const LOTES_TOP = { forex: [["XAUUSD", "Ouro"], ["XAGUSD", "Prata"], ["NAS100", "Nasdaq 100"], ["GBPUSD", "GBP/USD"], ["BTCUSD", "Bitcoin"],
  ["EURUSD", "EUR/USD"], ["USDJPY", "USD/JPY"], ["US30", "Dow Jones 30"], ["EURJPY", "EUR/JPY"], ["AUDUSD", "AUD/USD"]] };
const LOTE_PADRAO = 0.01, LOTE_MAX = 5;
function htmlLotesReal(ctx) {
  const ativos = LOTES_TOP[ctx];
  if (!ativos) return "";
  const atual = estadoBruto?.lotesReal?.[ctx] ?? {};
  const linha = ([id, nome]) => {
    const v = Number(atual[id]) > 0 ? Number(atual[id]) : LOTE_PADRAO;
    return `<li class="canal-linha lote-linha"><label class="canal-info" for="lote-${id}"><b>${esc(nome)}</b><span class="meta">${id}${atual[id] == null ? " · padrão" : ""}</span></label>
      <input class="lote-campo" id="lote-${id}" data-lote="${id}" type="number" inputmode="decimal" min="0.01" max="${LOTE_MAX}" step="0.01" value="${v}" aria-label="Lote de ${esc(nome)} na conta real"></li>`;
  };
  return `<section class="painel" aria-labelledby="h-amb-lotes" data-lotes-ctx="${ctx}">
    <h2 id="h-amb-lotes">${ico("target")} Lote por ativo · conta real</h2>
    <p class="meta">Volume de cada ordem na conta real, por ativo (com parciais, cada parcial leva esse lote). Os ativos fora da lista usam ${String(LOTE_PADRAO).replace(".", ",")}. O MT5 arredonda para o passo e o mínimo de cada ativo; valores acima de ${LOTE_MAX} são ignorados pela ponte. Vale a partir da próxima ordem, sem reiniciar.</p>
    <ul class="canais-lista">${ativos.map(linha).join("")}</ul>
    <div class="linha-acoes"><button type="button" class="btn" data-amb-acao="lotes-salvar" data-ctx="${ctx}">Salvar lotes</button></div>
  </section>`;
}

// ---------- Monitores do PC: ligar, desligar e ver o estado de cada um, sem linha de comando ----------
// O dashboard grava o pedido (`pc:monitores`); o seguidor do PC executa em até 1 minuto e publica o que aconteceu
// (`pc:estado`). Dois níveis: aqui a fonte inteira e a ponte de cada conta; em "Canais ligados", cada canal.
const AMB_NIVEL = { ok: ["good", "check"], atencao: ["warning", "alert"], falta: ["warning", "alert"], parado: ["muted", "clock"] };
function htmlMonitoresPc(ctx) {
  const real = estadoBruto, est = real?.pcEstado, pc = ambPc(real), quer = real?.pcMonitores ?? {};
  const todos = Object.entries(est?.monitores ?? AMB_MONITORES_BASE).filter(([, m]) => m.ctx === ctx);
  const linha = ([id, m]) => {
    if (m.indisponivel) return `<li class="canal-linha"><div class="canal-info"><b>${esc(m.nome)}</b><span class="meta">Ainda não liga pelo PC (fonte do executor); segue só no Demo.</span></div></li>`;
    const ligar = quer[id] === true, ponte = m.tipo === "ponte";
    const [cls, ic] = AMB_NIVEL[m.nivel] ?? AMB_NIVEL.parado;
    const ped = real?.pcLoginPedido;
    const loginPedido = ped?.fonte === id && ped.em && est?.em && new Date(ped.em) > new Date(est.em) && Date.now() - new Date(ped.em).getTime() < 3 * 60e3;
    const selo = !est ? htmlBadge("muted", "seguidor do PC não instalado", "clock")
      : !pc.vivo ? htmlBadge("muted", "aguardando o PC", "clock")
      : loginPedido ? htmlBadge("warning", "abrindo a janela de login no PC (até 1 min)", "loader")
      : ligar !== !!m.quer ? htmlBadge("muted", ligar ? "ligando…" : "desligando…", "loader")
      : htmlBadge(cls, m.situacao ?? "—", ic);
    const detalhe = ponte ? `conta real ${esc(m.corretora ?? "")}${m.vivas ? ` · ${m.vivas} ${m.vivas === 1 ? "ordem viva" : "ordens vivas"} sob vigia` : ""}`
      : m.login === true ? "conta logada neste PC" : m.login === false ? "sem login neste PC" : "entra com as credenciais do .env";
    const acao = `${ligar ? "Desligar" : "Ligar"} ${m.nome} no PC`;
    const entrar = m.login != null ? `<button type="button" class="btn pequeno" data-amb-acao="login-pc" data-id="${esc(id)}" data-nome="${esc(m.nome)}"
        title="Abre a janela de login no PC; a senha é digitada só nela">${m.login ? "Refazer login" : "Entrar"}</button>` : "";
    return `<li class="canal-linha" data-ligado="${ligar}">
      <div class="canal-info"><b>${esc(m.nome)}</b><span class="meta">${detalhe}</span></div>
      ${selo}${entrar}
      <button type="button" class="interruptor" role="switch" aria-checked="${ligar}" aria-label="${esc(acao)}" title="${esc(acao)}"
        data-amb-acao="monitor-pc" data-id="${esc(id)}" data-nome="${esc(m.nome)}" data-ponte="${ponte}" data-vivas="${m.vivas ?? 0}"
        data-corretora="${esc(m.corretora ?? "")}" data-ligar="${!ligar}"><i aria-hidden="true"></i><span>${ligar ? "ligado" : "desligado"}</span></button>
    </li>`;
  };
  const grupo = (titulo, lista) => (lista.length ? `<div class="canais-fonte"><h3>${titulo}</h3><ul class="canais-lista pc-lista">${lista.map(linha).join("")}</ul></div>` : "");
  const visto = !est?.em ? "O seguidor do PC ainda não publicou nada." : Date.now() - new Date(est.em).getTime() < 90e3 ? "O PC respondeu agora há pouco." : `O PC respondeu ${haQuanto(est.em)}.`;
  return `<section class="painel" aria-labelledby="h-amb-pc">
    <h2 id="h-amb-pc">${ico("radio")} Monitores do PC · ${esc(CONTEXTOS[ctx].nome)}</h2>
    <p class="meta">Liga e desliga, daqui, o que roda no PC: a leitura de cada fonte e a ponte de cada conta real. O PC aplica em até 1 minuto. ${visto} Para um canal operar é preciso a fonte dele ligada, a ponte da conta ligada e o canal ligado abaixo.</p>
    ${grupo("Leitura", todos.filter(([, m]) => m.tipo !== "ponte"))}
    ${grupo("Execução na conta real", todos.filter(([, m]) => m.tipo === "ponte"))}
  </section>`;
}
// antes do 1.º estado publicado pelo PC: a lista dos monitores que existem, todos desligados
const AMB_MONITORES_BASE = Object.fromEntries([["youtube", "YouTube", "forex", "navegador", false], ["tiktok", "TikTok", "forex", "navegador", false],
  ["sites", "Sites", "forex", "navegador", null], ["youtube@bovespa", "YouTube", "bovespa", "navegador", false],
  ["execucao:activtrades", "Ponte ActivTrades", "forex", "ponte", null], ["execucao:capitalcom", "Ponte Capital.com", "forex", "ponte", null],
  ["execucao:clear", "Ponte CLEAR", "bovespa", "ponte", null]]
  .map(([id, nome, ctx, tipo, login]) => [id, { nome, ctx, tipo, login, quer: false, rodando: false, situacao: "desligado", nivel: "parado",
    corretora: tipo === "ponte" ? nome.replace("Ponte ", "") : undefined }]));

// busca e "só ligados" filtram no DOM, sem redesenhar a página (o campo não perde o foco)
function ambFiltrar(raiz = document) {
  const q = ambLimpar(ambBusca);
  let visiveis = 0;
  raiz.querySelectorAll(".canais-fonte").forEach((g) => {
    let noGrupo = 0;
    g.querySelectorAll(".canal-linha").forEach((li) => {
      const mostra = (!q || li.dataset.nome.includes(q)) && (!ambSoLigados || li.dataset.ligado === "true");
      li.hidden = !mostra;
      noGrupo += mostra ? 1 : 0;
    });
    g.hidden = !noGrupo;
    visiveis += noGrupo;
  });
  const vazio = raiz.querySelector("#amb-sem-resultado");
  if (vazio) vazio.hidden = visiveis > 0 || !raiz.querySelector(".canal-linha");
}
function ambAposRender(app) {
  if (app.querySelector(".canais-real")) ambFiltrar(app);
}
document.addEventListener("input", (ev) => {
  if (ev.target.id !== "amb-busca") return;
  ambBusca = ev.target.value;
  ambFiltrar();
});

// ---------- ações ----------
function ambListaDoCtx(ctx) {  // {fonteCtx: [canais]} só do mercado, para o "Desligar todos" e o desfazer
  return Object.fromEntries(Object.entries(estadoBruto?.canaisLigados ?? {}).filter(([f, l]) => ctxDe(f) === ctx && Array.isArray(l) && l.length));
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.("[data-amb-acao]");
  if (!b) return;
  const acao = b.dataset.ambAcao;
  if (acao === "lotes-salvar") {
    const ctx = b.dataset.ctx, sec = b.closest("[data-lotes-ctx]"), atual = estadoBruto?.lotesReal?.[ctx] ?? {};
    const mapa = {}, ruins = [], mudou = [];
    sec.querySelectorAll("[data-lote]").forEach((i) => {
      const v = Number(String(i.value).replace(",", "."));
      if (!(v > 0 && v <= LOTE_MAX)) return ruins.push(i.dataset.lote);
      mapa[i.dataset.lote] = Math.round(v * 100) / 100;
      const antes = Number(atual[i.dataset.lote]) > 0 ? Number(atual[i.dataset.lote]) : LOTE_PADRAO;
      if (mapa[i.dataset.lote] !== antes) mudou.push(`${i.dataset.lote}: ${antes} → ${mapa[i.dataset.lote]}`);
    });
    if (ruins.length) return alert(`Lote inválido em ${ruins.join(", ")}: use um número maior que 0 e até ${LOTE_MAX}.`);
    if (!mudou.length) return alert("Nenhum lote mudou.");
    // muda o dinheiro arriscado por ordem na conta real: confirma com a lista do que muda
    if (!confirm(`Mudar o lote na conta REAL?\n\n${mudou.join("\n")}\n\nVale a partir da próxima ordem.`)) return;
    b.disabled = true; b.classList.add("ocupado");
    return agir(() => fonte.definirLotesReais(ctx, mapa), { texto: `Real: lote por ativo (${mudou.join("; ")})`, ctx });
  }
  if (acao === "monitor-pc") {
    const ligar = b.dataset.ligar === "true", nome = b.dataset.nome, ponte = b.dataset.ponte === "true", vivas = Number(b.dataset.vivas) || 0;
    // a ponte é o que envia ordem à conta real: ligar confirma; desligar com ordem viva tira a vigia do stop e do alvo
    if (ponte && ligar && !confirm(`Ligar a ${nome} no PC?\n\nEla passa a enviar para a conta REAL da ${b.dataset.corretora} as ordens dos canais ligados.`)) return;
    if (ponte && !ligar && vivas && !confirm(`Desligar a ${nome} com ${vivas} ${vivas === 1 ? "ordem viva" : "ordens vivas"}?\n\nSem a ponte ninguém vigia o stop e o alvo dessas ordens: fica só a proteção que já está na corretora.`)) return;
    b.disabled = true; b.classList.add("ocupado");
    return agir(() => fonte.comandarMonitorPc(b.dataset.id, ligar), { texto: `Real: ${nome} ${ligar ? "ligado" : "desligado"} no PC`, ctx: ctxLente });
  }
  if (acao === "login-pc") {
    if (!confirm(`Abrir o login de ${b.dataset.nome} no PC?\n\nA fonte para e uma janela do Chrome do monitor abre no PC em até 1 minuto. A senha é digitada só nessa janela, por você, no PC. Feche a janela ao terminar e a fonte volta sozinha.`)) return;
    b.disabled = true; b.classList.add("ocupado");
    return agir(() => fonte.pedirLoginPc(b.dataset.id), { texto: `Real: login de ${b.dataset.nome} pedido no PC`, ctx: ctxLente });
  }
  if (acao === "so-ligados") { ambSoLigados = !ambSoLigados; b.setAttribute("aria-pressed", String(ambSoLigados)); return ambFiltrar(); }
  if (acao === "canal") {
    const ligar = b.dataset.ligar === "true", nome = b.dataset.nome, ctx = b.dataset.ctx;
    // ligar custa dinheiro de verdade: confirma com o canal e a conta; desligar é o lado seguro e vale na hora
    if (ligar && !confirm(`Ligar ${nome} na conta REAL?\n\nO PC passa a abrir a live, analisar e enviar ordens para a conta real (${AMB_CONTAS[ctx]}).`)) return;
    b.disabled = true; b.classList.add("ocupado");
    return agir(() => fonte.comandarCanalReal(b.dataset.fonte, [b.dataset.canal], ligar),
      { texto: `Real: ${nome} ${ligar ? "ligado" : "desligado"} na conta real`, ctx, fonte: baseDe(b.dataset.fonte) });
  }
  if (acao === "desligar-todos") {
    const ctx = b.dataset.ctx, antes = ambListaDoCtx(ctx), n = Object.values(antes).reduce((s, l) => s + l.length, 0);
    if (!n) return;
    const tudo = { ...(estadoBruto.canaisLigados ?? {}) };
    Object.keys(antes).forEach((f) => { tudo[f] = []; });
    ambDesfazer = { antes, n, ate: Date.now() + 10e3 };
    setTimeout(() => { if (ambDesfazer && Date.now() >= ambDesfazer.ate) { ambDesfazer = null; render(); } }, 10.2e3);
    b.disabled = true;
    return agir(() => fonte.definirCanaisReais(tudo), { texto: `Real: todos os canais desligados (${CONTEXTOS[ctx].nome})`, ctx });
  }
  if (acao === "desfazer" && ambDesfazer) {
    const volta = { ...(estadoBruto.canaisLigados ?? {}), ...ambDesfazer.antes }, n = ambDesfazer.n;
    ambDesfazer = null;
    b.disabled = true;
    return agir(() => fonte.definirCanaisReais(volta), { texto: `Real: ${n} ${n === 1 ? "canal religado" : "canais religados"} (desfeito)`, ctx: ctxLente });
  }
  if (acao === "promover") {
    const d = (ambEstadoDe("demo")?.estrategias ?? []).find((x) => String(x.id) === b.dataset.id);
    if (!d) return;
    if (!confirm(`Promover para o Real a regra de ${d.item ?? "toda a fonte"}?\n\nEla passa a valer na leitura do PC para este ${d.item ? "canal" : "mercado"}. A regra do Demo não muda.`)) return;
    b.disabled = true; b.classList.add("ocupado");
    return agir(() => fonte.promoverEstrategia(d), { texto: `Real: regra de ${d.item ?? FONTES[d.fonte]} promovida do Demo (#${d.id})`, ctx: d.contexto, fonte: d.fonte });
  }
});

// ---------- Estratégias: promover do Demo para o Real ----------
// O Demo é o laboratório: o Real só recebe a regra que o Diogo promove. A lista é a mesma nos dois ambientes.
function htmlEstPromover(ctx, f) {
  const demo = ambEstadoDe("demo"), real = ambEstadoDe("real");
  const titulo = ambAtual === "real" ? "Regras do Demo disponíveis para este ambiente" : "No ambiente Real";
  const cab = `<section class="painel" aria-labelledby="h-est-amb"><h2 id="h-est-amb">${ico("flag")} ${titulo} · ${esc(FONTES[f])}</h2>`;
  if (!demo || !real) return `${cab}<p class="vazio" role="status">Carregando o outro ambiente…</p></section>`;
  if (real.erroAmbiente || real.realIndisponivel) return `${cab}<p class="vazio">O ambiente Real ainda não está instalado; a promoção fica disponível quando ele existir.</p></section>`;
  const vigentes = (demo.estrategias ?? []).filter((x) => x.contexto === ctx && x.fonte === f && x.situacao === "vigente" && (x.escopo === "geral" || x.evidencia?.leitura));
  if (!vigentes.length) return `${cab}<p class="vazio">O Demo não tem regra vigente desta fonte para promover.</p></section>`;
  const noReal = (d) => (real.estrategias ?? []).find((x) => x.contexto === ctx && x.fonte === f && x.situacao === "vigente" && x.escopo === d.escopo
    && (x.item ?? null) === (d.item ?? null));
  const linha = (d) => {
    const r = noReal(d), igual = r && (r.texto === d.texto || r.evidencia?.promovida_do_demo === d.id);
    const estado = igual ? htmlBadge("good", `no Real desde ${estData(r.vigente_desde)}`, "check")
      : `${r ? htmlBadge("warning", "o Real tem outra versão", "alert") : ""}<button type="button" class="btn pequeno" data-amb-acao="promover" data-id="${d.id}">${ico("flag")} Promover para o Real</button>`;
    return `<li class="est-prop"><div class="est-prop-txt"><b>${esc(d.item ?? "Regra geral da fonte")}</b><span class="meta">${esc(d.texto)}</span>
      <span class="meta">vigente no Demo desde ${estData(d.vigente_desde)} · #${d.id}</span></div><div class="est-prop-acoes">${estado}</div></li>`;
  };
  return `${cab}<p class="meta">O Demo é o laboratório: uma regra só passa a valer na leitura do PC depois de promovida. Promover não muda nada no Demo.</p>
    <ul class="est-props">${vigentes.map(linha).join("")}</ul></section>`;
}

// ---------- Comparar ambientes: só os canais ligados no Real, lado a lado ----------
function ambResumoPlacar(bruto, ctx, pagina, chave) {  // placar teórico do canal num ambiente: sinais, acerto, R, atraso
  const vistos = new Set(), linhas = [];
  for (const r of bruto?.monitorResultados ?? []) {
    if (ctxDe(r.fonte) !== ctx) continue;
    const nome = nomeDaUnidadeBase(r.origem);
    if (ambLimpar(nome.replace(/^[^\p{L}\p{N}@▶]+/u, "")) !== chave && ambLimpar(nome) !== chave) continue;
    const dup = `${r.instrumento}|${r.direcao}|${Math.round(new Date(r.desde ?? r.resolvido_em).getTime() / 6e5)}`;
    if (vistos.has(dup)) continue;
    vistos.add(dup);
    linhas.push(r);
  }
  const dec = linhas.filter((r) => r.status === "alvo" || r.status === "stop");
  const rs = dec.map(rDoResultado).filter((v) => v != null && Number.isFinite(v));
  const atrasos = linhas.map((r) => Number(r.atraso_min)).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  return { linhas, sinais: linhas.length, n: dec.length, ganhos: dec.filter((r) => r.status === "alvo").length, r: rs.length ? somaL(rs) : null,
    atraso: atrasos.length ? atrasos[Math.floor(atrasos.length / 2)] : null,
    pts: dec.map((r) => [new Date(r.resolvido_em).getTime(), rDoResultado(r)]).filter(([t, v]) => Number.isFinite(t) && v != null && Number.isFinite(v)) };
}
function ambResumoOrdens(bruto, ctx, pagina, chave) {  // ordens fechadas do canal: quantidade e resultado na moeda da conta
  const fechadas = (bruto?.monitorOrdens ?? []).filter((o) => ctxDe(o.fonte) === ctx && o.status === "fechada" && o.resultado != null && ambLimpar(o.unidade) === chave);
  const porMoeda = {};
  fechadas.forEach((o) => { porMoeda[o.moeda ?? "?"] = (porMoeda[o.moeda ?? "?"] ?? 0) + Number(o.resultado); });
  return { n: fechadas.length, porMoeda };
}
const ambDinheiro = (porMoeda) => (Object.keys(porMoeda).length
  ? Object.entries(porMoeda).map(([m, v]) => `<span class="${corV(v)}">${esc(moedaConta(m)(v))}</span>`).join(" · ") : "—");

function vistaAmbientes() {
  const demo = ambEstadoDe("demo"), real = ambEstadoDe("real");
  const cab = `<div class="cabecalho-proj compacto" style="--cor:var(--monitor)"><div class="bloco">
      <h1><i class="ponto" aria-hidden="true"></i>Demo × Real</h1>
      <div class="meta"><span>Os canais ligados na conta real, com a leitura do VPS e a do PC lado a lado. O dinheiro fica na moeda de cada conta e nunca é somado; o R é a unidade comum.</span></div>
    </div></div>`;
  if (!demo || !real) return `<main class="uma">${avisoErro()}${cab}<p class="vazio" role="status">Carregando os dois ambientes…</p></main>`;
  if (real.erroAmbiente || real.realIndisponivel) return `<main class="uma">${avisoErro()}${cab}<section class="painel"><p class="vazio">O ambiente Real ainda não está instalado, então não há o que comparar. O que falta está em <a href="#/real/forex/monitor">Real · PC</a>.</p></section></main>`;
  const canais = [];
  for (const [fonteCtx, lista] of Object.entries(real.canaisLigados ?? {})) {
    if (!Array.isArray(lista)) continue;
    for (const c of lista) canais.push({ ctx: ctxDe(fonteCtx), pagina: baseDe(fonteCtx), chave: ambLimpar(c), nome: c });
  }
  if (!canais.length) return `<main class="uma">${avisoErro()}${cab}<section class="painel"><p class="vazio">Nenhum canal está ligado na conta real, então não há o que comparar. <a href="#/real/forex/comandos">Ligar canais em Comandos do Real</a></p></section></main>`;
  const linhas = canais.map((c) => ({ c, d: ambResumoPlacar(demo, c.ctx, c.pagina, c.chave), r: ambResumoPlacar(real, c.ctx, c.pagina, c.chave),
    od: ambResumoOrdens(demo, c.ctx, c.pagina, c.chave), or: ambResumoOrdens(real, c.ctx, c.pagina, c.chave) }));
  const pct = (x) => (x.n ? `${Math.round((100 * x.ganhos) / x.n)}%` : "—");
  const rTxt = (x) => (x.r == null ? "—" : `<span class="${corV(x.r)}">${fmtR(x.r)}</span>`);
  const atr = (x) => (x.atraso == null ? "—" : `${String(Math.round(x.atraso * 10) / 10).replace(".", ",")} min`);
  const par = (rot, x, o) => `<td class="esq"><b>${rot}</b></td><td class="num">${x.sinais}</td><td class="num">${o.n}</td><td class="num">${pct(x)}</td><td class="num">${rTxt(x)}</td><td class="num">${ambDinheiro(o.porMoeda)}</td><td class="num">${atr(x)}</td>`;
  const tabela = `<div class="rolagem"><table class="tabela vira-lista amb-tabela"><thead><tr><th scope="col" class="esq">Canal</th><th scope="col" class="esq">Ambiente</th>
      <th scope="col">Sinais</th><th scope="col">Ordens fechadas</th><th scope="col">Acerto</th><th scope="col">R (teórico)</th><th scope="col">Resultado da conta</th><th scope="col">Atraso mediano</th></tr></thead>
    <tbody>${linhas.map(({ c, d, r, od, or }) => `<tr><td class="esq" rowspan="2"><b>${esc(c.nome)}</b><div class="meta">${esc(CONTEXTOS[c.ctx].nome)} · ${esc(FONTES[c.pagina] ?? c.pagina)}</div></td>${par("Demo · VPS", d, od)}</tr>
      <tr class="amb-linha-real">${par("Real · PC", r, or)}</tr>`).join("")}</tbody></table></div>`;
  // curva: R acumulado dos canais ligados, uma linha por ambiente (cor + traço + nome na ponta)
  const serie = (nome, cls, k) => {
    const eventos = linhas.flatMap((l) => l[k].pts).sort((p, q) => p[0] - q[0]);
    let soma = 0;
    const pts = eventos.map(([t, v]) => [t, Math.round((soma += v) * 100) / 100]);
    return { nome, cls, pts: pts.length ? [[pts[0][0] - 60e3, 0], ...pts] : [] };
  };
  // divergências: sinal que só um dos ambientes gerou (mesmo canal, ativo e lado, a até 15 min um do outro)
  const perto = (a, lista) => lista.some((b) => b.instrumento === a.instrumento && b.direcao === a.direcao
    && Math.abs(new Date(a.desde ?? a.resolvido_em) - new Date(b.desde ?? b.resolvido_em)) < 15 * 6e4);
  const diverg = linhas.flatMap(({ c, d, r }) => [
    ...d.linhas.filter((x) => !perto(x, r.linhas)).map((x) => ({ c, x, so: "Demo · VPS" })),
    ...r.linhas.filter((x) => !perto(x, d.linhas)).map((x) => ({ c, x, so: "Real · PC" }))])
    .sort((p, q) => new Date(q.x.desde ?? q.x.resolvido_em) - new Date(p.x.desde ?? p.x.resolvido_em));
  const quando = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const htmlDiverg = diverg.length ? `<div class="rolagem"><table class="tabela vira-lista"><thead><tr><th scope="col" class="esq">Quando</th><th scope="col" class="esq">Canal</th>
      <th scope="col" class="esq">Sinal</th><th scope="col" class="esq">Só em</th><th scope="col">Desfecho</th><th scope="col">R</th></tr></thead>
      <tbody>${diverg.slice(0, 60).map(({ c, x, so }) => { const v = rDoResultado(x); return `<tr><td class="esq">${quando(x.desde ?? x.resolvido_em)}</td><td class="esq">${esc(c.nome)}</td>
        <td class="esq">${esc(x.instrumento ?? "")} · ${x.direcao === "venda" ? "venda" : "compra"}</td><td class="esq"><b>${so}</b></td><td>${esc(x.status ?? "—")}</td>
        <td class="num">${v == null ? "—" : `<span class="${corV(v)}">${fmtR(v)}</span>`}</td></tr>`; }).join("")}</tbody></table></div>
      ${diverg.length > 60 ? `<p class="meta">Mostrando as 60 mais recentes de ${diverg.length}.</p>` : ""}`
    : `<p class="vazio">Nenhuma divergência em 30 dias: todo sinal de um ambiente tem o par no outro.</p>`;
  return `<main class="uma">
    ${avisoErro()}${cab}
    <section class="painel" aria-labelledby="h-amb-cmp"><h2 id="h-amb-cmp">${ico("list")} Canal a canal (${canais.length})</h2>
      <p class="aud-nota">Últimos 30 dias. Sinais, acerto e R saem do placar teórico de cada ambiente; ordens e resultado, da conta de cada um (demo no VPS, real no PC).</p>${tabela}</section>
    <section class="painel" aria-labelledby="h-amb-curva"><h2 id="h-amb-curva">${ico("activity")} R acumulado dos canais ligados</h2>
      ${svgComparar([serie("Demo · VPS", "serie-amb-demo", "d"), serie("Real · PC", "serie-amb-real", "r")])}</section>
    <section class="painel" aria-labelledby="h-amb-div"><h2 id="h-amb-div">${ico("eye")} Onde as duas leituras divergiram (${diverg.length})</h2>
      <p class="aud-nota">Sinal que só um dos ambientes gerou para o mesmo canal: é a diferença entre a leitura do VPS e a do PC.</p>${htmlDiverg}</section>
  </main>`;
}

// ---------- demonstração (sem config.js): nomes fictícios, o repositório do Pages é público ----------
const AMB_DEMO = { ligados: { tiktok: ["canal.fx"], agentes: ["cruzamento-medias"] }, promovidas: [],
  pc: { tiktok: true, "execucao:capitalcom": true, youtube: true }, loginPedido: null };
function demoPcEstado() {  // o que o seguidor do PC publicaria: TikTok rodando, YouTube sem login, uma ponte no ar
  const m = structuredClone(AMB_MONITORES_BASE), quer = AMB_DEMO.pc;
  for (const [id, x] of Object.entries(m)) {
    x.quer = quer[id] === true;
    if (x.tipo === "navegador") x.login = id === "youtube" || id === "youtube@bovespa" ? false : id === "sites" ? null : true;
    const falta = x.quer && x.login === false ? "sem login neste PC: use Entrar" : x.quer && id === "execucao:clear" ? "falta o caminho do terminal no .env (MT5_CLEAR_REAL_PATH)" : "";
    Object.assign(x, { rodando: x.quer && !falta, situacao: falta || (x.quer ? "rodando" : x.tipo === "ponte" ? "desligada" : "desligado"), nivel: falta ? "falta" : x.quer ? "ok" : "parado" });
    if (x.tipo === "ponte") x.vivas = id === "execucao:capitalcom" && x.quer ? 2 : 0;
  }
  m.agentes = { nome: "Agentes", ctx: "forex", tipo: "executor", quer: false, rodando: false, situacao: "ainda não liga pelo PC", nivel: "parado", indisponivel: true };
  return { em: new Date(Date.now() - 25e3).toISOString(), maquina: "pc", monitores: m, feito: [] };
}
function demoMonitorPc(id, ligar) { AMB_DEMO.pc[id] = ligar; }
function demoLoginPc(fonteId) { AMB_DEMO.loginPedido = { fonte: fonteId, em: new Date().toISOString() }; }
function demoEstadoReal(s) {
  const agora = Date.now(), ligado = (fonteCtx, nome) => (AMB_DEMO.ligados[fonteCtx] ?? []).includes(ambLimpar(nome));
  const doReal = (r) => { const nome = nomeDaUnidadeBase(r.origem).replace(/^[^\p{L}\p{N}@▶]+/u, ""); return Object.keys(AMB_DEMO.ligados).some((f) => ctxDe(f) === ctxDe(r.fonte) && ligado(f, nome)); };
  // o PC lê as mesmas lives uns minutos depois e perde uma parte dos sinais: dá o que ver na comparação
  const resultados = (s.monitorResultados ?? []).filter(doReal).filter((r, k) => k % 4 !== 3)
    .map((r) => ({ ...r, atraso_min: (Number(r.atraso_min) || 1) + 1.5, desde: r.desde ? new Date(new Date(r.desde).getTime() + 3 * 6e4).toISOString() : r.desde }));
  const fontes = [...new Set(Object.entries(AMB_DEMO.ligados).filter(([, l]) => l.length).map(([f]) => f))];
  return { ...s, ambiente: "real", pcEstado: demoPcEstado(), pcMonitores: structuredClone(AMB_DEMO.pc), pcLoginPedido: AMB_DEMO.loginPedido,
    canaisLigados: structuredClone(AMB_DEMO.ligados), lotesReal: structuredClone(AMB_DEMO.lotes ?? {}), monitorResultados: resultados,
    monitorSinais: (s.monitorSinais ?? []).filter(doReal).slice(0, 2), monitorOrdens: [],
    monitorItens: (s.monitorItens ?? []).filter((i) => ligado(i.fonte, i.nome) || ligado(i.fonte, i.item)),
    monitorFontes: (s.monitorFontes ?? []).filter((f) => fontes.includes(f.fonte)),
    monitorMaquinas: fontes.map((f) => ({ fonte: f, maquina: "pc", visto_em: new Date(agora - 20e3).toISOString() })),
    monitorComando: {}, alertas: null, auditorias: [], auditoriaCanalDia: [], melhorias: [], canaisPerfil: [], aprendizados: [],
    estrategias: structuredClone(AMB_DEMO.promovidas), comandosHistorico: [], agentesPainel: null, termometro: null,
    execucao: execucaoDoControle({}), execucaoBovespa: execucaoDoControle({}, "@bovespa") };
}
function demoCanalReal(fonteCtx, canais, ligar) {
  const l = new Set(AMB_DEMO.ligados[fonteCtx] ?? []);
  canais.forEach((c) => (ligar ? l.add(c) : l.delete(c)));
  AMB_DEMO.ligados[fonteCtx] = [...l].sort();
}
function demoDefinirCanais(valor) { AMB_DEMO.ligados = structuredClone(valor); }
function demoDefinirLotes(ctx, mapa) { AMB_DEMO.lotes = { ...(AMB_DEMO.lotes ?? {}), [ctx]: { ...mapa } }; }
function demoPromover(d) {
  const agora = new Date().toISOString();
  AMB_DEMO.promovidas = AMB_DEMO.promovidas.filter((x) => !(x.contexto === d.contexto && x.fonte === d.fonte && x.escopo === d.escopo && (x.item ?? null) === (d.item ?? null)));
  AMB_DEMO.promovidas.push({ ...structuredClone(d), id: 900 + AMB_DEMO.promovidas.length, origem: "diogo", vigente_desde: agora, decidido_em: agora,
    evidencia: { ...(d.evidencia ?? {}), promovida_do_demo: d.id, promovida_em: agora } });
}
