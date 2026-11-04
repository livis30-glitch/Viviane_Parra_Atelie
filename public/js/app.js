const $ = (s, r = document) => r.querySelector(s);
const app = $("#app");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const iso = (d) => d.toLocaleDateString("sv-SE");

async function api(caminho, opcoes = {}) {
  const r = await fetch(caminho, {
    method: opcoes.method || "GET",
    headers: { "Content-Type": "application/json", ...(localStorage.getItem("vp_token") ? { Authorization: "Bearer " + localStorage.getItem("vp_token") } : {}) },
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  if (r.status === 401 && !caminho.startsWith("/auth/login") && !caminho.startsWith("/auth/primeiro")) {
    // sessão expirou: volta para a tela de login
    localStorage.removeItem("vp_token");
    location.hash = "#dashboard";
    location.reload();
    await new Promise(() => {});
  }
  if (!r.ok) throw new Error(dados.message || "Algo deu errado.");
  return dados;
}

function aviso(msg, erro) {
  const t = document.createElement("div");
  t.className = "toast" + (erro ? " erro" : "");
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

// números que "sobem" até o valor final
function contar(el, alvo, formato) {
  const inicio = performance.now();
  const passo = (agora) => {
    const p = Math.min((agora - inicio) / 700, 1);
    el.textContent = formato(alvo * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

function periodo(tipo) {
  const h = new Date();
  if (tipo === "mes") return [iso(new Date(h.getFullYear(), h.getMonth(), 1)), iso(new Date(h.getFullYear(), h.getMonth() + 1, 0))];
  if (tipo === "anterior") return [iso(new Date(h.getFullYear(), h.getMonth() - 1, 1)), iso(new Date(h.getFullYear(), h.getMonth(), 0))];
  return [null, null];
}

// ---------- Início ----------
async function viewDashboard(tipo = "mes") {
  const [de, ate] = periodo(tipo);
  const d = await api("/dashboard" + (de ? `?de=${de}&ate=${ate}` : ""));
  const cartoes = [
    ["Total vendido", d.vendas.total_vendido, `${d.vendas.quantidade} venda(s)`],
    ["Lucro", d.vendas.lucro, `Custo de ${brl(d.vendas.custo_total)}`],
    ["A receber", d.a_receber.total, `${d.a_receber.vendas_em_aberto} venda(s) em aberto`],
    ["Saldo do caixa", d.caixa.saldo_atual, `Entradas ${brl(d.caixa.total_entradas)}`],
  ];
  const linhaAviso = (a, atraso) => `<div class="aviso"><span>${esc(a.cliente)} <small class="vazio">· venda #${a.venda_id}</small></span>
    <span class="tag ${atraso ? "atraso" : ""}">${atraso ? `${-a.dias_restantes} dia(s) de atraso` : a.dias_restantes === 0 ? "vence hoje" : `em ${a.dias_restantes} dia(s)`}</span></div>`;
  const e = d.encomendas;
  app.innerHTML = `
    <div class="topo"><h1>Início</h1>
      <div class="chips">${[["mes", "Este mês"], ["anterior", "Mês passado"], ["tudo", "Tudo"]]
        .map(([k, n]) => `<button class="chip ${k === tipo ? "ativo" : ""}" data-p="${k}">${n}</button>`).join("")}</div></div>
    <div class="cards">${cartoes.map((c, i) => `<div class="card"><small>${c[0]}</small><strong data-v="${c[1]}" id="n${i}">${brl(0)}</strong><span>${esc(c[2])}</span></div>`).join("")}</div>
    <div class="painel"><h2>Encomendas</h2><div class="etapas">
      <div><b>${e.a_fazer}</b><span>A fazer</span></div><div><b>${e.em_andamento}</b><span>Em andamento</span></div>
      <div><b>${e.concluido}</b><span>Aguardando pagamento</span></div><div><b>${e.finalizada}</b><span>Finalizadas</span></div></div></div>
    <div class="painel"><h2>Avisos de prazo</h2>
      ${d.avisos.atrasadas.map((a) => linhaAviso(a, true)).join("")}${d.avisos.proximas.map((a) => linhaAviso(a, false)).join("")}
      ${d.avisos.atrasadas.length + d.avisos.proximas.length ? "" : '<p class="vazio">Nenhuma encomenda com prazo próximo. Tudo em dia ✨</p>'}</div>`;
  cartoes.forEach((c, i) => contar($("#n" + i), c[1], brl));
  app.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => viewDashboard(b.dataset.p).catch(erroTela)));
}

// ---------- Produtos ----------
async function viewProdutos() {
  const produtos = await api("/produtos");
  app.innerHTML = `
    <div class="topo"><h1>Produtos</h1><button class="btn" id="novo">+ Novo produto</button></div>
    <input class="busca" id="busca" placeholder="Buscar por nome ou categoria…" style="margin-bottom:16px">
    <div id="lista"></div>
    <dialog id="dlg"><h2>Novo produto</h2><form id="form" method="dialog">
      <label>Nome</label><input name="nome" required>
      <label>Categoria</label><input name="categoria">
      <label>Tamanho</label><input name="tamanho">
      <label>Valor de venda (R$)</label><input name="valor_venda" type="number" step="0.01" min="0" required>
      <div class="acoes"><button type="button" class="btn claro" id="cancelar">Cancelar</button><button class="btn">Salvar</button></div></form></dialog>`;

  const desenhar = (filtro = "") => {
    const f = filtro.toLowerCase();
    const achados = produtos.filter((p) => (p.nome + " " + (p.categoria || "")).toLowerCase().includes(f));
    $("#lista").innerHTML = achados.length
      ? achados.map((p) => `<div class="item" data-id="${p.id}"><header><span>${esc(p.nome)}<small>${esc(p.categoria || "")} ${esc(p.tamanho || "")}</small></span><b>${brl(p.valor_venda)}</b></header><div class="detalhe"></div></div>`).join("")
      : '<p class="vazio">Nenhum produto encontrado.</p>';
  };
  desenhar();
  $("#busca").oninput = (ev) => desenhar(ev.target.value);

  let editando = null;
  $("#lista").onclick = async (ev) => {
    const ed = ev.target.closest("[data-edit]");
    const dl = ev.target.closest("[data-del]");
    const md = ev.target.closest("[data-matdel]");
    const item = ev.target.closest(".item");
    if (ed) {
      editando = produtos.find((x) => x.id == ed.dataset.edit);
      $("#dlg h2").textContent = "Editar produto";
      const f = $("#form").elements;
      f.nome.value = editando.nome; f.categoria.value = editando.categoria || ""; f.tamanho.value = editando.tamanho || ""; f.valor_venda.value = editando.valor_venda;
      return $("#dlg").showModal();
    }
    if (dl) {
      if (!confirm("Excluir este produto? Essa ação não pode ser desfeita.")) return;
      try { await api(`/produtos/${dl.dataset.del}`, { method: "DELETE" }); aviso("Produto excluído."); viewProdutos(); } catch (e) { aviso(e.message, true); }
      return;
    }
    if (md) {
      if (!confirm("Excluir este material?")) return;
      try { await api(`/materiais/${md.dataset.matdel}`, { method: "DELETE" }); aviso("Material excluído."); await detalhe(item); } catch (e) { aviso(e.message, true); }
      return;
    }
    if (!item || ev.target.closest(".detalhe")) return;
    item.classList.toggle("aberto");
    if (item.classList.contains("aberto")) await detalhe(item);
  };
  $("#novo").onclick = () => { editando = null; $("#form").reset(); $("#dlg h2").textContent = "Novo produto"; $("#dlg").showModal(); };
  $("#cancelar").onclick = () => $("#dlg").close();
  $("#form").onsubmit = async (ev) => {
    const f = Object.fromEntries(new FormData(ev.target));
    const corpo = { nome: f.nome, categoria: f.categoria || null, tamanho: f.tamanho || null, valor_venda: Number(f.valor_venda) };
    try {
      if (editando) await api(`/produtos/${editando.id}`, { method: "PUT", body: corpo });
      else await api("/produtos", { method: "POST", body: corpo });
      aviso(editando ? "Produto atualizado." : "Produto cadastrado.");
      viewProdutos();
    } catch (e) { aviso(e.message, true); }
  };
}

// ficha de custo do produto (custo, lucro, margem e materiais)
async function detalhe(item) {
  const id = item.dataset.id;
  const alvo = $(".detalhe", item);
  try {
    const c = await api(`/produtos/${id}/custo`);
    alvo.innerHTML = `
      <div class="mini"><div><small>Custo</small><b>${brl(c.custo_total)}</b></div><div><small>Lucro</small><b>${brl(c.lucro)}</b></div><div><small>Margem</small><b>${c.margem.toLocaleString("pt-BR")}%</b></div></div>
      ${c.materiais.map((m) => `<div class="mat"><span>${esc(m.material)} · ${m.quantidade} ${esc(m.unidade)}</span><span>${brl(m.quantidade * m.custo_unitario)} <button class="chip" data-matdel="${m.id}" title="Excluir material">✕</button></span></div>`).join("") || '<p class="vazio">Ainda sem materiais.</p>'}
      <form class="novo-mat"><input name="material" placeholder="Material" required><input name="quantidade" type="number" step="0.001" min="0.001" placeholder="Qtd" required>
        <input name="unidade" placeholder="Un." required><input name="custo_unitario" type="number" step="0.01" min="0" placeholder="R$ unit." required><button class="btn">Adicionar</button></form>
      <div class="etp"><button class="btn claro" data-edit="${id}">Editar produto</button><button class="btn claro" data-del="${id}">Excluir produto</button></div>`;
    $("form", alvo).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = Object.fromEntries(new FormData(ev.target));
      try {
        await api("/materiais", { method: "POST", body: { produto_id: Number(id), material: f.material, quantidade: Number(f.quantidade), unidade: f.unidade, custo_unitario: Number(f.custo_unitario) } });
        aviso("Material adicionado.");
        detalhe(item);
      } catch (e) { aviso(e.message, true); }
    };
  } catch (e) { alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`; }
}


// ---------- Estoque ----------
const rotuloSit = { EM_ESTOQUE: "Em estoque", EM_PRODUCAO: "Em produção", ESGOTADO: "Esgotado" };
const opcoes = (mapa, atual) => Object.entries(mapa).map(([k, n]) => `<option value="${k}" ${k === atual ? "selected" : ""}>${n}</option>`).join("");
const chipsDe = (mapa, ativo) => [["", "Todos"], ...Object.entries(mapa)].map(([k, n]) => `<button class="chip ${k === ativo ? "ativo" : ""}" data-f="${k}">${n}</button>`).join("");

async function viewEstoque(filtro = "") {
  const [itens, produtos] = await Promise.all([api("/estoque"), api("/produtos")]);
  const lista = itens.filter((i) => !filtro || i.situacao === filtro);
  app.innerHTML = `
    <div class="topo"><h1>Estoque</h1><button class="btn" id="novo">+ Novo item</button></div>
    <div class="chips" style="margin-bottom:16px">${chipsDe(rotuloSit, filtro)}</div>
    <div id="lista">${lista.map((i) => `<div class="item" data-id="${i.id}"><header><span>${esc(i.produto.nome)}<small>${esc(i.tamanho || "")}</small></span>
      <span><span class="tag ${i.situacao === "ESGOTADO" ? "atraso" : "ok"}">${rotuloSit[i.situacao]}</span> <b>${i.quantidade} un.</b></span></header><div class="detalhe"></div></div>`).join("") || '<p class="vazio">Nenhum item.</p>'}</div>
    <dialog id="dlg"><h2>Novo item no estoque</h2><form id="form">
      <label>Produto</label><select name="produto_id" required>${produtos.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join("")}</select>
      <label>Tamanho</label><input name="tamanho"><label>Quantidade</label><input name="quantidade" type="number" min="0" step="1" value="1" required>
      <label>Situação</label><select name="situacao">${opcoes(rotuloSit, "EM_ESTOQUE")}</select>
      <div class="acoes"><button type="button" class="btn claro" id="cancelar">Cancelar</button><button class="btn">Salvar</button></div></form></dialog>`;
  app.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => viewEstoque(b.dataset.f).catch(erroTela)));
  $("#lista").onclick = (ev) => {
    const item = ev.target.closest(".item");
    if (!item || ev.target.closest(".detalhe")) return;
    item.classList.toggle("aberto");
    if (item.classList.contains("aberto")) detalheEstoque(item, lista.find((i) => i.id == item.dataset.id));
  };
  $("#novo").onclick = () => $("#dlg").showModal();
  $("#cancelar").onclick = () => $("#dlg").close();
  $("#form").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    try {
      await api("/estoque", { method: "POST", body: { produto_id: Number(f.produto_id), tamanho: f.tamanho || null, quantidade: Number(f.quantidade), situacao: f.situacao } });
      aviso("Item adicionado ao estoque.");
      viewEstoque(filtro);
    } catch (e) { aviso(e.message, true); }
  };
}

async function detalheEstoque(item, dados) {
  const alvo = $(".detalhe", item);
  try {
    const { resultados: r } = await api(`/estoque/${dados.id}`);
    const caixa = (t, v) => `<div><small>${t}</small><b>${v}</b></div>`;
    alvo.innerHTML = `
      <div class="mini">${caixa("Custo por peça", brl(r.custo_unitario))}${caixa("Lucro por peça", brl(r.lucro_unitario))}${caixa("Margem", r.margem.toLocaleString("pt-BR") + "%")}</div>
      <div class="mini">${caixa("Custo do estoque", brl(r.custo_total))}${caixa("Valor do estoque", brl(r.valor_total))}${caixa("Lucro do estoque", brl(r.lucro_total))}</div>
      <form class="novo-mat" style="grid-template-columns:1fr 1fr 1.4fr auto"><input name="tamanho" placeholder="Tamanho" value="${esc(dados.tamanho || "")}"><input name="quantidade" type="number" min="0" step="1" value="${dados.quantidade}" required>
        <select name="situacao">${opcoes(rotuloSit, dados.situacao)}</select><button class="btn">Atualizar</button></form>
      <div class="etp"><button class="btn claro" id="excluir">Excluir item</button></div>`;
    $("form", alvo).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = Object.fromEntries(new FormData(ev.target));
      try {
        await api(`/estoque/${dados.id}`, { method: "PUT", body: { tamanho: f.tamanho || null, quantidade: Number(f.quantidade), situacao: f.situacao } });
        aviso("Estoque atualizado.");
        viewEstoque();
      } catch (e) { aviso(e.message, true); }
    };
    $("#excluir", alvo).onclick = async () => {
      if (!confirm("Excluir este item do estoque?")) return;
      try { await api(`/estoque/${dados.id}`, { method: "DELETE" }); aviso("Item excluído."); viewEstoque(); } catch (e) { aviso(e.message, true); }
    };
  } catch (e) { alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`; }
}

// ---------- Vendas ----------
const rotuloPag = { PENDENTE: "Pendente", PARCIAL: "Parcial", PAGO: "Pago" };
const rotuloForma = { DINHEIRO: "Dinheiro", BANCO_TRANSFERENCIA: "Banco/Transferência", OUTROS: "Outros" };
const rotuloEnc = { A_FAZER: "A fazer", EM_ANDAMENTO: "Em andamento", CONCLUIDO: "Concluído", FINALIZADA: "Finalizada" };

async function viewVendas(filtro = "") {
  const vendas = await api(filtro ? `/vendas/situacao/${filtro}` : "/vendas");
  app.innerHTML = `
    <div class="topo"><h1>Vendas</h1><button class="btn" id="novo">+ Nova venda</button></div>
    <div class="chips" style="margin-bottom:16px">${chipsDe(rotuloPag, filtro)}</div>
    <div id="lista">${vendas.map((v) => `<div class="item" data-id="${v.id}"><header><span>${esc(v.cliente)}<small>venda #${v.id}</small></span>
      <span><span class="tag ${v.situacao_pagamento === "PAGO" ? "ok" : ""}">${rotuloPag[v.situacao_pagamento]}</span> <b>${brl(v.valor_total)}</b></span></header><div class="detalhe"></div></div>`).join("") || '<p class="vazio">Nenhuma venda.</p>'}</div>
    <dialog id="dlg"><h2>Nova venda</h2><form id="form">
      <label>Cliente</label><input name="cliente" required><label>Entrega até</label><input name="vencimento_entrega" type="date">
      <label>Itens</label><div id="linhas"></div><button type="button" class="btn claro" id="mais" style="margin-top:10px">+ item</button>
      <div class="acoes"><button type="button" class="btn claro" id="cancelar">Cancelar</button><button class="btn">Registrar venda</button></div></form></dialog>`;
  app.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => viewVendas(b.dataset.f).catch(erroTela)));
  $("#lista").onclick = (ev) => {
    const item = ev.target.closest(".item");
    if (!item || ev.target.closest(".detalhe")) return;
    item.classList.toggle("aberto");
    if (item.classList.contains("aberto")) detalheVenda(item, filtro);
  };

  let disponiveis = [];
  const novaLinha = () => {
    const l = document.createElement("div");
    l.className = "linha-item";
    l.innerHTML = `<select>${disponiveis.map((i) => `<option value="${i.id}">${esc(i.produto.nome)} ${esc(i.tamanho || "")} (${i.quantidade} un.)</option>`).join("")}</select>
      <input type="number" min="1" step="1" value="1" aria-label="Quantidade"><input type="number" min="0" step="0.01" placeholder="Preço" aria-label="Valor unitário">`;
    $("#linhas").appendChild(l);
  };
  $("#novo").onclick = async () => {
    disponiveis = (await api("/estoque")).filter((i) => i.quantidade > 0);
    if (!disponiveis.length) return aviso("Não há itens disponíveis no estoque.", true);
    $("#linhas").innerHTML = "";
    novaLinha();
    $("#dlg").showModal();
  };
  $("#mais").onclick = novaLinha;
  $("#cancelar").onclick = () => $("#dlg").close();
  $("#form").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    const itens = [...$("#linhas").children].map((l) => {
      const [sel, qtd, preco] = l.querySelectorAll("select,input");
      return { item_estoque_id: Number(sel.value), quantidade: Number(qtd.value), ...(preco.value ? { valor_unit: Number(preco.value) } : {}) };
    });
    try {
      await api("/vendas", { method: "POST", body: { cliente: f.cliente, vencimento_entrega: f.vencimento_entrega || null, itens } });
      aviso("Venda registrada. A encomenda foi criada.");
      viewVendas(filtro);
    } catch (e) { aviso(e.message, true); }
  };
}

async function detalheVenda(item, filtro) {
  const id = item.dataset.id;
  const alvo = $(".detalhe", item);
  try {
    const v = await api(`/vendas/${id}`);
    const caixa = (t, x) => `<div><small>${t}</small><b>${x}</b></div>`;
    alvo.innerHTML = `
      <div class="mini">${caixa("Total", brl(v.valor_total))}${caixa("Pago", brl(v.valor_pago))}${caixa("Falta pagar", brl(v.valor_restante))}</div>
      ${v.itens.map((i) => `<div class="mat"><span>${esc(i.item_estoque.produto.nome)} ${esc(i.item_estoque.tamanho || "")} × ${i.quantidade}</span><span>${brl(i.valor_unit * i.quantidade)}</span></div>`).join("")}
      <p class="vazio" style="margin-top:12px">Encomenda: <b>${v.encomenda ? rotuloEnc[v.encomenda.status] : "—"}</b>${v.encomenda && v.encomenda.prazo ? ` · prazo ${v.encomenda.prazo.split("-").reverse().join("/")}` : ""}</p>
      ${v.pagamentos.map((p) => `<div class="mat"><span>Pagamento · ${rotuloForma[p.forma]} · ${p.data.split("-").reverse().join("/")}</span><span>${brl(p.valor)} <button class="chip" data-pagdel="${p.id}" title="Excluir pagamento">✕</button></span></div>`).join("")}
      ${v.valor_restante > 0 ? `<form class="pag pgto"><input name="valor" type="number" min="0.01" step="0.01" value="${v.valor_restante}" required>
        <select name="forma">${opcoes(rotuloForma, "DINHEIRO")}</select><button class="btn">Registrar pagamento</button></form>` : ""}
      <div class="pag ed"><input data-ed="cliente" value="${esc(v.cliente)}" aria-label="Cliente"><input data-ed="venc" type="date" value="${v.vencimento_entrega || ""}" aria-label="Entrega até"><button class="btn claro" data-saveven>Salvar dados</button></div>
      <div class="etp"><button class="btn claro" data-delvenda>Excluir venda</button></div>`;
    alvo.onclick = async (ev) => {
      const salvar = ev.target.closest("[data-saveven]"), delv = ev.target.closest("[data-delvenda]"), delp = ev.target.closest("[data-pagdel]");
      try {
        if (salvar) {
          await api(`/vendas/${id}`, { method: "PUT", body: { cliente: $("[data-ed=cliente]", alvo).value, vencimento_entrega: $("[data-ed=venc]", alvo).value || null } });
          aviso("Venda atualizada."); viewVendas(filtro);
        } else if (delv && confirm("Excluir esta venda? Os itens voltam para o estoque.")) {
          await api(`/vendas/${id}`, { method: "DELETE" }); aviso("Venda excluída."); viewVendas(filtro);
        } else if (delp && confirm("Excluir este pagamento? A entrada some do caixa.")) {
          await api(`/pagamentos/${delp.dataset.pagdel}`, { method: "DELETE" }); aviso("Pagamento excluído."); viewVendas(filtro);
        }
      } catch (e) { aviso(e.message, true); }
    };
    const form = $("form.pgto", alvo);
    if (form) form.onsubmit = async (ev) => {
      ev.preventDefault();
      const f = Object.fromEntries(new FormData(ev.target));
      try {
        await api("/pagamentos", { method: "POST", body: { venda_id: Number(id), valor: Number(f.valor), forma: f.forma } });
        aviso("Pagamento registrado.");
        viewVendas(filtro);
      } catch (e) { aviso(e.message, true); }
    };
  } catch (e) { alvo.innerHTML = `<p class="vazio">${esc(e.message)}</p>`; }
}


// ---------- Encomendas ----------
const dataBR = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "");
const campo = (t, x) => `<div><small>${t}</small><b>${x}</b></div>`;

async function viewEncomendas(filtro = "") {
  const lista = await api(filtro ? `/encomendas/status/${filtro}` : "/encomendas");
  app.innerHTML = `
    <div class="topo"><h1>Encomendas</h1></div>
    <div class="chips" style="margin-bottom:16px">${chipsDe(rotuloEnc, filtro)}</div>
    <div id="lista">${lista.map((e) => `<div class="item" data-id="${e.id}"><header><span>${esc(e.venda.cliente)}<small>venda #${e.venda.id}${e.prazo ? " · prazo " + dataBR(e.prazo) : ""}</small></span>
      <span><span class="tag ${e.status === "CONCLUIDO" ? "atraso" : "ok"}">${rotuloEnc[e.status]}</span>${e.status === "CONCLUIDO" ? ` <b>deve ${brl(e.venda.valor_restante)}</b>` : ""}</span></header><div class="detalhe"></div></div>`).join("") || '<p class="vazio">Nenhuma encomenda.</p>'}</div>`;
  app.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => viewEncomendas(b.dataset.f).catch(erroTela)));
  $("#lista").onclick = (ev) => {
    const item = ev.target.closest(".item");
    if (!item || ev.target.closest(".detalhe")) return;
    item.classList.toggle("aberto");
    if (item.classList.contains("aberto")) detalheEncomenda(item, filtro);
  };
}

async function detalheEncomenda(item, filtro) {
  const id = item.dataset.id;
  const alvo = $(".detalhe", item);
  try {
    const e = await api(`/encomendas/${id}`);
    const v = e.venda;
    alvo.innerHTML = `
      <div class="mini">${campo("Total", brl(v.valor_total))}${campo("Pago", brl(v.valor_pago))}${campo("Falta pagar", brl(v.valor_restante))}</div>
      ${v.itens.map((i) => `<div class="mat"><span>${esc(i.item_estoque.produto.nome)} ${esc(i.item_estoque.tamanho || "")} × ${i.quantidade}</span></div>`).join("")}
      <ul class="tempo">${e.historico.map((h) => `<li>${rotuloEnc[h.etapa]}<small>${dataBR(h.data)}</small></li>`).join("")}</ul>
      ${e.status === "FINALIZADA" ? '<p class="vazio">Encomenda finalizada.</p>' : `<div class="etp">${["A_FAZER", "EM_ANDAMENTO", "CONCLUIDO"].map((k) => `<button class="chip ${k === e.status ? "ativo" : ""}" data-etapa="${k}">${rotuloEnc[k]}</button>`).join("")}</div>`}
      ${e.status === "CONCLUIDO" && v.valor_restante > 0 ? `<form class="pag"><input name="valor" type="number" min="0.01" step="0.01" value="${v.valor_restante}" required>
        <select name="forma">${opcoes(rotuloForma, "DINHEIRO")}</select><button class="btn">Registrar pagamento</button></form>` : ""}`;
    alvo.querySelectorAll("[data-etapa]").forEach((b) => (b.onclick = async () => {
      if (b.classList.contains("ativo")) return;
      try {
        await api(`/encomendas/${id}/etapa`, { method: "PUT", body: { etapa: b.dataset.etapa } });
        aviso("Etapa atualizada.");
        viewEncomendas(filtro);
      } catch (er) { aviso(er.message, true); }
    }));
    const form = $("form", alvo);
    if (form) form.onsubmit = async (ev) => {
      ev.preventDefault();
      const f = Object.fromEntries(new FormData(ev.target));
      try {
        await api("/pagamentos", { method: "POST", body: { venda_id: v.id, valor: Number(f.valor), forma: f.forma } });
        aviso("Pagamento registrado.");
        viewEncomendas(filtro);
      } catch (er) { aviso(er.message, true); }
    };
  } catch (er) { alvo.innerHTML = `<p class="vazio">${esc(er.message)}</p>`; }
}

// ---------- Caixa ----------
const rotuloTipo = { ENTRADA: "Entradas", SAIDA: "Saídas" };

async function viewCaixa(filtro = "") {
  const [s, lancamentos] = await Promise.all([api("/caixa/saldo"), api("/lancamentos" + (filtro ? `?tipo=${filtro}` : ""))]);
  const cartoes = [["Saldo atual", s.saldo_atual, `Inicial ${brl(s.saldo_inicial)}`], ["Entradas", s.total_entradas, `Previsto ${brl(s.previsto_entradas)}`], ["Saídas", s.total_saidas, `Previsto ${brl(s.previsto_saidas)}`]];
  app.innerHTML = `
    <div class="topo"><h1>Caixa</h1><button class="btn" id="novo">+ Lançamento</button></div>
    <div class="cards">${cartoes.map((c, i) => `<div class="card"><small>${c[0]}</small><strong id="n${i}">${brl(0)}</strong><span>${c[2]}</span></div>`).join("")}</div>
    <form class="resumo" id="inicial"><div><label>Saldo inicial (R$)</label><input name="saldo_inicial" type="number" min="0" step="0.01" value="${s.saldo_inicial}" required></div><button class="btn claro">Salvar saldo inicial</button></form>
    <div class="chips" style="margin-bottom:16px">${chipsDe(rotuloTipo, filtro)}</div>
    <div id="lista">${lancamentos.map((l) => `<div class="item" data-id="${l.id}"><header><span>${esc(l.descricao)}<small>${esc(l.categoria || "")} ${l.forma ? "· " + rotuloForma[l.forma] : ""} · ${dataBR(l.data)}</small></span>
      <span>${l.status === "PENDENTE" ? '<span class="tag">Previsto</span> ' : ""}<b class="${l.tipo === "ENTRADA" ? "entrada" : "saida"}">${l.tipo === "ENTRADA" ? "+" : "−"} ${brl(l.valor)}</b></span></header>
      <div class="detalhe">${l.pagamento_id ? '<p class="vazio">Gerado por um pagamento de venda. Para corrigir, exclua o pagamento.</p>' : '<div class="etp"><button class="btn claro" data-edit="' + l.id + '">Editar</button><button class="btn claro" data-del="' + l.id + '">Excluir lançamento</button></div>'}</div></div>`).join("") || '<p class="vazio">Nenhum lançamento.</p>'}</div>
    <dialog id="dlg"><h2>Novo lançamento</h2><form id="form">
      <label>Tipo</label><select name="tipo">${opcoes(rotuloTipo, "SAIDA").replace("Entradas", "Entrada").replace("Saídas", "Saída")}</select>
      <label>Descrição</label><input name="descricao" required><label>Categoria</label><input name="categoria">
      <label>Forma</label><select name="forma"><option value="">—</option>${opcoes(rotuloForma, "")}</select>
      <label>Valor (R$)</label><input name="valor" type="number" min="0.01" step="0.01" required><label>Data</label><input name="data" type="date" value="${iso(new Date())}">
      <label>Situação</label><select name="status"><option value="PAGO">Pago</option><option value="PENDENTE">Previsto (ainda não pago)</option></select>
      <div class="acoes"><button type="button" class="btn claro" id="cancelar">Cancelar</button><button class="btn">Salvar</button></div></form></dialog>`;
  let editando = null;
  cartoes.forEach((c, i) => contar($("#n" + i), c[1], brl));
  app.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => viewCaixa(b.dataset.f).catch(erroTela)));
  $("#lista").onclick = async (ev) => {
    const ed = ev.target.closest("[data-edit]");
    if (ed) {
      editando = lancamentos.find((x) => x.id == ed.dataset.edit);
      $("#dlg h2").textContent = "Editar lançamento";
      const f = $("#form").elements;
      f.tipo.value = editando.tipo; f.descricao.value = editando.descricao; f.categoria.value = editando.categoria || ""; f.forma.value = editando.forma || "";
      f.valor.value = editando.valor; f.data.value = String(editando.data).slice(0, 10); f.status.value = editando.status;
      return $("#dlg").showModal();
    }
    const del = ev.target.closest("[data-del]");
    if (del) {
      if (!confirm("Excluir este lançamento?")) return;
      try { await api(`/lancamentos/${del.dataset.del}`, { method: "DELETE" }); aviso("Lançamento excluído."); viewCaixa(filtro); } catch (e) { aviso(e.message, true); }
      return;
    }
    const item = ev.target.closest(".item");
    if (item && !ev.target.closest(".detalhe")) item.classList.toggle("aberto");
  };
  $("#inicial").onsubmit = async (ev) => {
    ev.preventDefault();
    try { await api("/caixa/saldo-inicial", { method: "PUT", body: { saldo_inicial: Number(ev.target.elements.saldo_inicial.value) } }); aviso("Saldo inicial salvo."); viewCaixa(filtro); } catch (e) { aviso(e.message, true); }
  };
  $("#novo").onclick = () => { editando = null; $("#form").reset(); $("#dlg h2").textContent = "Novo lançamento"; $("#dlg").showModal(); };
  $("#cancelar").onclick = () => $("#dlg").close();
  $("#form").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    try {
      const corpo = { tipo: f.tipo, descricao: f.descricao, categoria: f.categoria || null, forma: f.forma || null, valor: Number(f.valor), data: f.data, status: f.status };
      await api(editando ? `/lancamentos/${editando.id}` : "/lancamentos", { method: editando ? "PUT" : "POST", body: corpo });
      aviso(editando ? "Lançamento atualizado." : "Lançamento registrado.");
      viewCaixa(filtro);
    } catch (e) { aviso(e.message, true); }
  };
}

// ---------- Login ----------
async function viewLogin() {
  const { precisa_primeiro_acesso: primeiro } = await api("/auth/status");
  app.innerHTML = `<div class="login">${$(".selo svg").outerHTML}
    <h1>${primeiro ? "Primeiro acesso" : "Entrar"}</h1>
    <p class="vazio">${primeiro ? "Crie o usuário que vai administrar o sistema." : "Acesse o sistema do ateliê."}</p>
    <form id="entrar">${primeiro ? "<label>Seu nome</label><input name=\"nome\" required>" : ""}
      <label>E-mail</label><input name="email" type="email" autocomplete="username" required>
      <label>Senha</label><input name="senha" type="password" minlength="${primeiro ? 8 : 1}" autocomplete="${primeiro ? "new-password" : "current-password"}" required>
      ${primeiro ? '<p class="vazio">Mínimo de 8 caracteres.</p>' : ""}
      <button class="btn" style="width:100%;margin-top:20px">${primeiro ? "Criar e entrar" : "Entrar"}</button></form></div>`;
  $("#entrar").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    try {
      const r = await api(primeiro ? "/auth/primeiro-acesso" : "/auth/login", { method: "POST", body: f });
      localStorage.setItem("vp_token", r.token);
      location.hash = "#dashboard";
      navegar();
    } catch (e) { aviso(e.message, true); }
  };
}

// ---------- Conta ----------
async function viewConta() {
  const u = await api("/auth/me");
  app.innerHTML = `
    <div class="topo"><h1>Minha conta</h1></div>
    <div class="painel"><h2>Dados de acesso</h2><p class="vazio">${esc(u.nome)} · ${esc(u.email)}</p></div>
    <div class="painel"><h2>Trocar senha</h2><form id="senha" class="conta">
      <label>Senha atual</label><input name="senha_atual" type="password" autocomplete="current-password" required>
      <label>Nova senha (mínimo 8 caracteres)</label><input name="senha_nova" type="password" minlength="8" autocomplete="new-password" required>
      <label>Repita a nova senha</label><input name="repetir" type="password" minlength="8" autocomplete="new-password" required>
      <button class="btn">Salvar nova senha</button></form></div>
    <div class="painel"><h2>Cadastrar outro usuário</h2><p class="vazio">Quem for cadastrado aqui poderá entrar no sistema com o próprio e-mail e senha.</p>
      <form id="novo-usuario" class="conta"><label>Nome</label><input name="nome" required><label>E-mail</label><input name="email" type="email" required>
      <label>Senha inicial (mínimo 8 caracteres)</label><input name="senha" type="password" minlength="8" required><button class="btn">Cadastrar usuário</button></form></div>`;
  $("#senha").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    if (f.senha_nova !== f.repetir) return aviso("As senhas novas não são iguais.", true);
    try {
      await api("/auth/senha", { method: "PUT", body: { senha_atual: f.senha_atual, senha_nova: f.senha_nova } });
      aviso("Senha alterada com sucesso.");
      ev.target.reset();
    } catch (e) { aviso(e.message, true); }
  };
  $("#novo-usuario").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    try {
      await api("/auth/usuarios", { method: "POST", body: f });
      aviso(`Usuário ${f.nome} cadastrado.`);
      ev.target.reset();
    } catch (e) { aviso(e.message, true); }
  };
}

// ---------- Navegação ----------
const erroTela = (e) => (app.innerHTML = `<h1>Ops</h1><p class="vazio">${esc(e.message)}. A API está rodando (npm run dev)?</p>`);
const rotas = { dashboard: viewDashboard, produtos: viewProdutos, estoque: viewEstoque, vendas: viewVendas, encomendas: viewEncomendas, caixa: viewCaixa, conta: viewConta };

function navegar() {
  if (location.hash === "#sair") { localStorage.removeItem("vp_token"); location.hash = "#dashboard"; return; }
  const logado = !!localStorage.getItem("vp_token");
  document.body.classList.toggle("deslogado", !logado);
  if (!logado) return viewLogin().catch(erroTela);
  const rota = location.hash.slice(1) in rotas ? location.hash.slice(1) : "dashboard";
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("ativo", a.dataset.rota === rota));
  rotas[rota]().catch(erroTela);
}
window.addEventListener("hashchange", navegar);
navegar();
