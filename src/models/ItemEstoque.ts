import supabase from "../config/supabase.js";

const produtoRelacionado = "*, produto:produtos(id, nome, categoria, tamanho, valor_venda)";

async function findAll() {
    const {data, error} = await supabase
        .from("itens_estoque")
        .select(produtoRelacionado)
        .order("id", {ascending: true});

    if (error) {
        throw error;
    }
    return data;
}

async function findBySituacao(situacao: string) {
    const {data, error} = await supabase
        .from("itens_estoque")
        .select(produtoRelacionado)
        .eq("situacao", situacao)
        .order("id", {ascending: true});

    if (error) {
        throw error;
    }
    return data;
}

async function findById(id: string) {
    const {data, error} = await supabase
        .from("itens_estoque")
        .select(produtoRelacionado)
        .eq("id", id)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

// Materiais do produto, usados para calcular o custo (RN08).
// Busca direto aqui para o estoque não depender do módulo de materiais.
async function findMateriaisDoProduto(produtoId: number) {
    const {data, error} = await supabase
        .from("produto_materiais")
        .select("quantidade, custo_unitario")
        .eq("produto_id", produtoId);

    if (error) {
        throw error;
    }
    return data;
}

async function create(item: {
    produto_id: number;
    tamanho: string | null;
    quantidade: number;
    situacao: string;
}) {
    const {data, error} = await supabase
        .from("itens_estoque")
        .insert(item)
        .select(produtoRelacionado)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

async function update(
    id: string,
    item: {
        tamanho: string | null;
        quantidade: number;
        situacao: string;
    }
) {
    const {data, error} = await supabase
        .from("itens_estoque")
        .update(item)
        .eq("id", id)
        .select(produtoRelacionado)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

async function remove(id: string) {
    const {data, error} = await supabase
        .from("itens_estoque")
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
    findBySituacao,
    findById,
    findMateriaisDoProduto,
    create,
    update,
    remove
};