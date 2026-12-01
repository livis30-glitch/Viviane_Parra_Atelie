import supabase from "../config/supabase.js";

const tamanhoPagina = 1000;

async function findAll(filtros: {
    tipo: string | null;
    forma: string | null;
    de: string | null;
    ate: string | null;
}) {
    let query = supabase
        .from("lancamentos_caixa")
        .select("*")
        .order("data", {ascending: false})
        .order("id", {ascending: false});

    if (filtros.tipo) {
        query = query.eq("tipo", filtros.tipo);
    }
    if (filtros.forma) {
        query = query.eq("forma", filtros.forma);
    }
    if (filtros.de) {
        query = query.gte("data", filtros.de);
    }
    if (filtros.ate) {
        query = query.lte("data", filtros.ate);
    }

    const {data, error} = await query;

    if (error) {
        throw error;
    }
    return data;
}

async function findById(id: string) {
    const {data, error} = await supabase
        .from("lancamentos_caixa")
        .select("*")
        .eq("id", id)
        .single();

    if (error) {
        throw error;
    }
    return data;
}

// Busca todos os lançamentos (de página em página) para somar o saldo.
// O Supabase devolve no máximo 1000 linhas por consulta.
async function findParaSaldo() {
    const todos: {tipo: string; valor: number; status: string}[] = [];
    let inicio = 0;

    while (true) {
        const {data, error} = await supabase
            .from("lancamentos_caixa")
            .select("tipo, valor, status")
            .order("id", {ascending: true})
            .range(inicio, inicio + tamanhoPagina - 1);

        if (error) {
            throw error;
        }

        todos.push(...data);

        if (data.length < tamanhoPagina) {
            break;
        }
        inicio += tamanhoPagina;
    }
    return todos;
}

async function create(lancamento: {
    tipo: string;
    descricao: string;
    categoria: string | null;
    forma: string | null;
    valor: number;
    data: string;
    status: string;
}) {
    const {data, error} = await supabase
        .from("lancamentos_caixa")
        .insert(lancamento)
        .select()
        .single();

    if (error) {
        throw error;
    }
    return data;
}

async function update(
    id: string,
    lancamento: {
        tipo: string;
        descricao: string;
        categoria: string | null;
        forma: string | null;
        valor: number;
        data: string;
        status: string;
    }
) {
    const {data, error} = await supabase
        .from("lancamentos_caixa")
        .update(lancamento)
        .eq("id", id)
        .select()
        .single();

    if (error) {
        throw error;
    }
    return data;
}

async function remove(id: string) {
    const {data, error} = await supabase
        .from("lancamentos_caixa")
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
    findParaSaldo,
    create,
    update,
    remove
};