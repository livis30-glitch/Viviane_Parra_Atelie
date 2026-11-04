import supabase from "../config/supabase.js";

async function findByVenda(vendaId: string) {
    const {data, error} = await supabase
        .from("pagamentos")
        .select("*")
        .eq("venda_id", vendaId)
        .order("data", {ascending: true});

    if (error) {
        throw error;
    }
    return data;
}

async function findById(id: string) {
    const {data, error} = await supabase
        .from("pagamentos")
        .select("*")
        .eq("id", id)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

// Venda com os pagamentos já feitos e a encomenda (para calcular o restante)
async function findVenda(vendaId: string) {
    const {data, error} = await supabase
        .from("vendas")
        .select("id, cliente, valor_total, situacao_pagamento, pagamentos(id, valor), encomenda:encomendas(id, status)")
        .eq("id", vendaId)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

// RN06 + RN04 + RN07: grava o pagamento, a entrada no caixa, a nova situação
// da venda e, se quitou uma encomenda concluída, finaliza a encomenda.
// Se algum passo falhar, desfaz o que já foi feito.
async function create(
    pagamento: {
        venda_id: number;
        valor: number;
        forma: string;
        data: string;
    },
    lancamento: {
        descricao: string;
    },
    venda: {
        situacao_anterior: string;
        situacao_nova: string;
        encomenda_para_finalizar: number | null;
    }
) {
    let pagamentoId: number | null = null;
    let lancamentoId: number | null = null;
    let historicoId: number | null = null;
    let vendaAtualizada = false;
    let encomendaAtualizada = false;

    try {
        const {data: novoPagamento, error: erroPagamento} = await supabase
            .from("pagamentos")
            .insert(pagamento)
            .select()
            .single();

        if (erroPagamento) {
            throw erroPagamento;
        }
        pagamentoId = novoPagamento.id;

        const {data: novoLancamento, error: erroLancamento} = await supabase
            .from("lancamentos_caixa")
            .insert({
                pagamento_id: novoPagamento.id,
                tipo: "ENTRADA",
                descricao: lancamento.descricao,
                categoria: "Venda",
                forma: pagamento.forma,
                valor: pagamento.valor,
                data: pagamento.data,
                status: "PAGO",
            })
            .select()
            .single();

        if (erroLancamento) {
            throw erroLancamento;
        }
        lancamentoId = novoLancamento.id;

        const {error: erroVenda} = await supabase
            .from("vendas")
            .update({situacao_pagamento: venda.situacao_nova})
            .eq("id", pagamento.venda_id);

        if (erroVenda) {
            throw erroVenda;
        }
        vendaAtualizada = true;

        if (venda.encomenda_para_finalizar !== null) {
            const {error: erroEncomenda} = await supabase
                .from("encomendas")
                .update({status: "FINALIZADA"})
                .eq("id", venda.encomenda_para_finalizar);

            if (erroEncomenda) {
                throw erroEncomenda;
            }
            encomendaAtualizada = true;

            const {data: historico, error: erroHistorico} = await supabase
                .from("historico_etapas")
                .insert({
                    encomenda_id: venda.encomenda_para_finalizar,
                    etapa: "FINALIZADA",
                })
                .select()
                .single();

            if (erroHistorico) {
                throw erroHistorico;
            }
            historicoId = historico.id;
        }

        return novoPagamento;
    } catch (error) {
        // desfaz tudo o que já tinha sido gravado
        if (historicoId !== null) {
            await supabase.from("historico_etapas").delete().eq("id", historicoId);
        }
        if (encomendaAtualizada && venda.encomenda_para_finalizar !== null) {
            await supabase.from("encomendas").update({status: "CONCLUIDO"}).eq("id", venda.encomenda_para_finalizar);
        }
        if (vendaAtualizada) {
            await supabase.from("vendas").update({situacao_pagamento: venda.situacao_anterior}).eq("id", pagamento.venda_id);
        }
        if (lancamentoId !== null) {
            await supabase.from("lancamentos_caixa").delete().eq("id", lancamentoId);
        }
        if (pagamentoId !== null) {
            await supabase.from("pagamentos").delete().eq("id", pagamentoId);
        }

        throw error;
    }
}

// RN18: exclui o pagamento, tira a entrada do caixa, recalcula a venda
// e, se a encomenda estava finalizada, volta ela para Concluído.
async function remove(
    id: string,
    venda: {
        id: number;
        situacao_nova: string;
        encomenda_para_reabrir: number | null;
    }
) {
    const {error: erroLancamento} = await supabase
        .from("lancamentos_caixa")
        .delete()
        .eq("pagamento_id", id);

    if (erroLancamento) {
        throw erroLancamento;
    }

    const {error: erroPagamento} = await supabase
        .from("pagamentos")
        .delete()
        .eq("id", id);

    if (erroPagamento) {
        throw erroPagamento;
    }

    const {error: erroVenda} = await supabase
        .from("vendas")
        .update({situacao_pagamento: venda.situacao_nova})
        .eq("id", venda.id);

    if (erroVenda) {
        throw erroVenda;
    }

    if (venda.encomenda_para_reabrir !== null) {
        const {error: erroEncomenda} = await supabase
            .from("encomendas")
            .update({status: "CONCLUIDO"})
            .eq("id", venda.encomenda_para_reabrir);

        if (erroEncomenda) {
            throw erroEncomenda;
        }

        const {error: erroHistorico} = await supabase
            .from("historico_etapas")
            .insert({
                encomenda_id: venda.encomenda_para_reabrir,
                etapa: "CONCLUIDO",
            });

        if (erroHistorico) {
            throw erroHistorico;
        }
    }
}

export default {
    findByVenda,
    findById,
    findVenda,
    create,
    remove
};