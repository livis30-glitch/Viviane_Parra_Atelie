import supabase from "../config/supabase.js";

// A tabela caixa tem sempre uma linha só (id = 1) com o saldo inicial
async function findSaldoInicial() {
    const {data, error} = await supabase
        .from("caixa")
        .select("saldo_inicial")
        .eq("id", 1)
        .single();

    if (error) {
        throw error;
    }
    return data.saldo_inicial;
}

async function updateSaldoInicial(saldoInicial: number) {
    const {data, error} = await supabase
        .from("caixa")
        .update({saldo_inicial: saldoInicial})
        .eq("id", 1)
        .select()
        .single();

    if (error) {
        throw error;
    }
    return data;
}

export default {
    findSaldoInicial,
    updateSaldoInicial
};