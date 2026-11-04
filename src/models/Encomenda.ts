import supabase from "../config/supabase.js";

const vendaResumo = "venda:vendas(id, cliente, valor_total, situacao_pagamento, pagamentos(valor))";

async function findAll(status?: string) {
    let query = supabase
        .from("encomendas")
        .select(`*, ${vendaResumo}`)
        .order("prazo", {ascending: true, nullsFirst: false})
        .order("id", {ascending: true});

    if (status) {
        query = query.eq("status", status);
    }

    const {data, error} = await query;

    if (error) {
        throw error;
    }
    return data;
}

// Encomenda com a venda, os itens e a linha do tempo (RF13)
async function findById(id: string) {
    const {data, error} = await supabase
        .from("encomendas")
        .select(`*,
            venda:vendas(id, cliente, valor_total, situacao_pagamento, vencimento_entrega,
                pagamentos(valor),
                itens:itens_venda(quantidade, item_estoque:itens_estoque(tamanho, produto:produtos(nome)))),
            historico:historico_etapas(id, etapa, data)`)
        .eq("id", id)
        .order("data", {referencedTable: "historico_etapas", ascending: true})
        .single();

    if (error) {
        throw error;
    }
    return data;
}

// Encomendas ainda não concluídas que têm prazo (RF24)
async function findParaAviso() {
    const {data, error} = await supabase
        .from("encomendas")
        .select("id, prazo, status, venda:vendas(id, cliente)")
        .in("status", ["A_FAZER", "EM_ANDAMENTO"])
        .not("prazo", "is", null)
        .order("prazo", {ascending: true});

    if (error) {
        throw error;
    }
    return data;
}

// RF13 + RN02: muda a etapa e guarda na linha do tempo.
// Se a venda já estava paga, a encomenda concluída é finalizada (RN19).
// Se algum passo falhar, desfaz o que já foi feito.
async function mudarEtapa(
    id: string,
    encomenda: {
        etapa_anterior: string;
        etapa_nova: string;
        finalizar: boolean;
    }
) {
    const historicos: number[] = [];

    try {
        const {error: erroStatus} = await supabase
            .from("encomendas")
            .update({status: encomenda.etapa_nova})
            .eq("id", id);

        if (erroStatus) {
            throw erroStatus;
        }

        const {data: historico, error: erroHistorico} = await supabase
            .from("historico_etapas")
            .insert({encomenda_id: id, etapa: encomenda.etapa_nova})
            .select()
            .single();

        if (erroHistorico) {
            throw erroHistorico;
        }
        historicos.push(historico.id);

        if (encomenda.finalizar) {
            const {error: erroFinalizar} = await supabase
                .from("encomendas")
                .update({status: "FINALIZADA"})
                .eq("id", id);

            if (erroFinalizar) {
                throw erroFinalizar;
            }

            const {data: historicoFinal, error: erroHistoricoFinal} = await supabase
                .from("historico_etapas")
                .insert({encomenda_id: id, etapa: "FINALIZADA"})
                .select()
                .single();

            if (erroHistoricoFinal) {
                throw erroHistoricoFinal;
            }
            historicos.push(historicoFinal.id);
        }
    } catch (error) {
        for (const historicoId of historicos) {
            await supabase.from("historico_etapas").delete().eq("id", historicoId);
        }
        await supabase
            .from("encomendas")
            .update({status: encomenda.etapa_anterior})
            .eq("id", id);

        throw error;
    }
}

export default {
    findAll,
    findById,
    findParaAviso,
    mudarEtapa
};