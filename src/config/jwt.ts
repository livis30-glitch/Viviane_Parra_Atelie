const valor = process.env.JWT_SECRET;

if (!valor || valor.length < 16) {
    throw new Error("Defina JWT_SECRET no .env com pelo menos 16 caracteres.");
}

const segredo: string = valor;

export default segredo;