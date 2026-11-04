import supabase from '../config/supabase.js';

async function findByProduto(produtoId: string){
    const { data, error } = await supabase
        .from("produto_materiais")
        .select("*")
        .eq("produto_id", produtoId)
        .order("material", { ascending: true });
       
    if(error){
        throw error;
    }
    return data;
}

async function findById(id: string){
    const { data, error } = await supabase
        .from("produto_materiais")
        .select("*")
        .eq("id", id)
        .single();

    if(error){
        throw error;
    }
    return data;
}

async function create(material: {
    produto_id: number;
    material: string;
    quantidade: number;
    unidade: string;
    custo_unitario: number;
}){
    const { data, error } = await supabase
        .from("produto_materiais")
        .insert(material)
        .select()
        .single();

    if(error){
        throw error;
    }
    return data;
}

async function update(
    id: string,
    material: {
        material: string;
        quantidade: number;
        unidade: string;
        custo_unitario: number;
    }
){
    const { data, error } = await supabase
        .from("produto_materiais")
        .update(material)
        .eq("id", id)
        .select()
        .single();

    if(error){
        throw error;
    }
    return data;
}

async function remove(id: string){
    const { data, error } = await supabase
        .from("produto_materiais")
        .delete()
        .eq("id", id)
        .single();

    if(error){
        throw error;
    }   
    return data;
}

export default {
    findByProduto,
    findById,
    create,
    update,
    remove
};