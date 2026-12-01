import supabase from "../config/supabase.js";

type ItemParaVenda = {
    item_estoque_id: number;
    quantidade: number;
    valor_unit: number;
    custo_unit: number;
    estoque_atual: number;
    situacao: string;
};

async function findAll(situacao?: string) {
    let query = supabase
        .from("vendas")
        .select("*, itens:itens_venda(quantidade, valor_unit, custo_unit), pagamentos(valor)")
        .order("id", {ascending: false});

    if (situacao) {
        query = query.eq("situacao_pagamento", situacao);
    }

    const {data, error} = await query;

    if (error) {
        throw error;
    }
    return data;
}

async function findById(id: string) {
    const {data, error} = await supabase
        .from("vendas")
        .select(`*,
            itens:itens_venda(id, quantidade, valor_unit, custo_unit, item_estoque_id,
                item_estoque:itens_estoque(id, tamanho, produto:produtos(id, nome))),
            encomenda:encomendas(id, prazo, status),
            pagamentos(*)`)
        .eq("id", id)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

// Itens do estoque com o produto e os materiais (para calcular o custo na venda)
async function findItensEstoque(ids: number[]) {
    const {data, error} = await supabase
        .from("itens_estoque")
        .select("id, quantidade, situacao, produto:produtos(id, nome, valor_venda, materiais:produto_materiais(quantidade, custo_unitario))")
        .in("id", ids);

    if (error) {
        throw error;
    }
    return data;
}

// RN01 + RN09: cria a venda, os itens, a encomenda (A fazer) e baixa o estoque.
// Se algum passo falhar, desfaz o que já foi feito.
async function create(
    venda: {
        cliente: string;
        vencimento_entrega: string | null;
        valor_total: number;
    },
    itens: ItemParaVenda[]
) {
    const {data: novaVenda, error: erroVenda} = await supabase
        .from("vendas")
        .insert(venda)
        .select()
        .single();

    if (erroVenda) {
        throw erroVenda;
    }

    const baixados: ItemParaVenda[] = [];

    try {
        const {error: erroItens} = await supabase
            .from("itens_venda")
            .insert(itens.map((item) => ({
                venda_id: novaVenda.id,
                item_estoque_id: item.item_estoque_id,
                quantidade: item.quantidade,
                valor_unit: item.valor_unit,
                custo_unit: item.custo_unit,
            })));

        if (erroItens) {
            throw erroItens;
        }

        const {data: encomenda, error: erroEncomenda} = await supabase
            .from("encomendas")
            .insert({
                venda_id: novaVenda.id,
                prazo: venda.vencimento_entrega,
                status: "A_FAZER",
            })
            .select()
            .single();

        if (erroEncomenda) {
            throw erroEncomenda;
        }

        const {error: erroHistorico} = await supabase
            .from("historico_etapas")
            .insert({
                encomenda_id: encomenda.id,
                etapa: "A_FAZER",
            });

        if (erroHistorico) {
            throw erroHistorico;
        }

        for (const item of itens) {
            const novaQuantidade = item.estoque_atual - item.quantidade;
            const esgotou = novaQuantidade === 0 && item.situacao === "EM_ESTOQUE";

            const {error: erroEstoque} = await supabase
                .from("itens_estoque")
                .update(esgotou
                    ? {quantidade: novaQuantidade, situacao: "ESGOTADO"}
                    : {quantidade: novaQuantidade})
                .eq("id", item.item_estoque_id);

            if (erroEstoque) {
                throw erroEstoque;
            }
            baixados.push(item);
        }

        return novaVenda;
    } catch (error) {
        // desfaz a baixa do estoque e apaga a venda (itens e encomenda saem junto)
        for (const item of baixados) {
            await supabase
                .from("itens_estoque")
                .update({quantidade: item.estoque_atual, situacao: item.situacao})
                .eq("id", item.item_estoque_id);
        }
        await supabase.from("vendas").delete().eq("id", novaVenda.id);

        throw error;
    }
}

async function update(
    id: string,
    venda: {
        cliente: string;
        vencimento_entrega: string | null;
    }
) {
    const {data, error} = await supabase
        .from("vendas")
        .update(venda)
        .eq("id", id)
        .select()
        .single();

    if (error) {
        throw error;
    }

    // RN14: o prazo da encomenda acompanha o vencimento da entrega
    const {error: erroEncomenda} = await supabase
        .from("encomendas")
        .update({prazo: venda.vencimento_entrega})
        .eq("venda_id", id);

    if (erroEncomenda) {
        throw erroEncomenda;
    }
    return data;
}

// Devolve ao estoque a quantidade de cada item (usado ao excluir uma venda)
async function devolverEstoque(itens: {item_estoque_id: number; quantidade: number}[]) {
    for (const item of itens) {
        const {data: atual, error} = await supabase
            .from("itens_estoque")
            .select("quantidade, situacao")
            .eq("id", item.item_estoque_id)
            .single();

        if (error) {
            throw error;
        }

        const novaQuantidade = atual.quantidade + item.quantidade;
        const voltou = atual.situacao === "ESGOTADO" && novaQuantidade > 0;

        const {error: erroUpdate} = await supabase
            .from("itens_estoque")
            .update(voltou
                ? {quantidade: novaQuantidade, situacao: "EM_ESTOQUE"}
                : {quantidade: novaQuantidade})
            .eq("id", item.item_estoque_id);

        if (erroUpdate) {
            throw erroUpdate;
        }
    }
}

async function remove(id: string) {
    const {data, error} = await supabase
        .from("vendas")
        .delete()
        .eq("id", id)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

export default {
    findAll,
    findById,
    findItensEstoque,
    create,
    update,
    devolverEstoque,
    remove
};