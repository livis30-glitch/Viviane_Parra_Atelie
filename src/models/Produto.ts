import supabase from '../config/supabase.js';

async function findAll(){
    const { data, error } = await supabase
        .from("produtos")
        .select("*")
        .order("nome", { ascending: true });

    if (error) {
        throw error;
    }
    return data;    
}

async function findById(id: string){
    const { data, error } = await supabase
        .from("produtos")
        .select("*")
        .eq("id", id)
        .single();
    
    if (error){
        throw error;
    }
    return data;
}

async function create(produto:{
    nome: string;
    categoria: string | null;
    tamanho: string | null;
    valor_venda: number;
}){
    const { data, error } = await supabase
        .from("produtos")
        .insert(produto)
        .select()
        .single();
    
    if (error){
        throw error;
    }
    return data;
}

async function update(
    id: string,
    produto: {
        nome: string;
        categoria: string | null;
        tamanho: string | null;
        valor_venda: number;
    }
){
    const { data, error } = await supabase
        .from("produtos")
        .update(produto)
        .eq("id", id)
        .select()
        .single();
    
    if (error){
        throw error;
    }
    return data;
}

async function remove(id: string){
    const { data, error } = await supabase
        .from("produtos")
        .delete()
        .eq("id", id)
        .single();

    if (error){
        throw error;
    }
    return data;
}

async function searchByKeyword(keyword: string){
    const { data, error } = await supabase
        .from("produtos")
        .select("*")
        .or(`nome.ilike.%${keyword}%,categoria.ilike.%${keyword}%`)
        .order("nome", { ascending: true });

    if (error){
        throw error;
    }
    return data;
}

export default {
    findAll,
    findById,
    create,
    update,
    remove,
    searchByKeyword
};