import supabase from "../config/supabase.js";

const tamanhoPagina = 1000;

// O Supabase devolve no máximo 1000 linhas por consulta,
// então busca de página em página até acabar.
async function buscarTodas(
    consulta: (inicio: number, fim: number) => PromiseLike<{ data: any[] | null; error: any }>
) {
    const todas: any[] = [];
    let inicio = 0;

    while (true) {
        const {data, error} = await consulta(inicio, inicio + tamanhoPagina - 1);

        if (error) {
            throw error;
        }

        const pagina = data ?? [];
        todas.push(...pagina);

        if (pagina.length < tamanhoPagina) {
            break;
        }
        inicio += tamanhoPagina;
    }
    return todas;
}

// Vendas do período, com o custo dos itens (para o lucro)
async function findVendas(de: string | null, ate: string | null) {
    return buscarTodas((inicio, fim) => {
        let query = supabase
            .from("vendas")
            .select("id, valor_total, data, itens:itens_venda(quantidade, custo_unit)")
            .order("id", {ascending: true});

        if (de) {
            query = query.gte("data", de);
        }
        if (ate) {
            query = query.lte("data", ate);
        }

        return query.range(inicio, fim);
    });
}

// Vendas ainda não quitadas, com o que já foi pago (para o valor a receber)
async function findVendasEmAberto() {
    return buscarTodas((inicio, fim) => supabase
        .from("vendas")
        .select("id, valor_total, pagamentos(valor)")
        .neq("situacao_pagamento", "PAGO")
        .order("id", {ascending: true})
        .range(inicio, fim));
}

async function contarEncomendas(status: string) {
    const {count, error} = await supabase
        .from("encomendas")
        .select("*", {count: "exact", head: true})
        .eq("status", status);

    if (error) {
        throw error;
    }
    return count ?? 0;
}

export default {
    findVendas,
    findVendasEmAberto,
    contarEncomendas
};