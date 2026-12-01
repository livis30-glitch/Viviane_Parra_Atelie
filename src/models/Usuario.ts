import supabase from "../config/supabase.js";

async function findByEmail(email: string) {
    const {data, error} = await supabase
        .from("usuarios")
        .select("*")
        .eq("email", email)
        .maybeSingle();

    if (error) {
        throw error;
    }
    return data;
}

async function findById(id: number) {
    const {data, error} = await supabase
        .from("usuarios")
        .select("id, nome, email")
        .eq("id", id)
        .maybeSingle();

    if (error) {
        throw error;
    }
    return data;
}

async function count() {
    const {count, error} = await supabase
        .from("usuarios")
        .select("*", {count: "exact", head: true});

    if (error) {
        throw error;
    }
    return count ?? 0;
}

async function create(usuario: {
    nome: string;
    email: string;
    senha: string;
}) {
    const {data, error} = await supabase
        .from("usuarios")
        .insert(usuario)
        .select("id, nome, email")
        .single();

    if (error) {
        throw error;
    }
    return data;
}

async function updateSenha(id: number, senha: string) {
    const {error} = await supabase
        .from("usuarios")
        .update({senha})
        .eq("id", id);

    if (error) {
        throw error;
    }
}

export default {
    findByEmail,
    findById,
    count,
    create,
    updateSenha
};