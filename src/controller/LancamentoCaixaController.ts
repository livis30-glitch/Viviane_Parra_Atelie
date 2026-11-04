import type { Request, Response } from "express";
import LancamentoCaixa from "../models/LancamentoCaixa.js";

const tipos = ["ENTRADA", "SAIDA"];
const formas = ["DINHEIRO", "BANCO_TRANSFERENCIA", "OUTROS"];
const statusValidos = ["PAGO", "PENDENTE"];
const formatoData = /^\d{4}-\d{2}-\d{2}$/;

function hoje() {
    return new Date().toLocaleDateString("sv-SE");
}

// confere os campos do lançamento; devolve a mensagem de erro ou null se estiver tudo certo
function validar(body: any, dataObrigatoria: boolean) {
    const { tipo, descricao, categoria, forma, valor, data, status } = body;

    if (!tipos.includes(tipo)) {
        return "Tipo inválido. Use ENTRADA ou SAIDA.";
    }
    if (!descricao || typeof descricao != "string") {
        return "Descrição é obrigatória.";
    }
    if (categoria !== undefined && categoria !== null && typeof categoria != "string") {
        return "Categoria deve ser um texto.";
    }
    if (forma !== undefined && forma !== null && !formas.includes(forma)) {
        return "Forma de pagamento inválida. Use DINHEIRO, BANCO_TRANSFERENCIA ou OUTROS.";
    }
    if (typeof valor != "number" || Math.round(valor * 100) <= 0) {
        return "Valor deve ser um número maior que zero.";
    }
    if (data === undefined && dataObrigatoria) {
        return "Data é obrigatória.";
    }
    if (data !== undefined && (typeof data != "string" || !formatoData.test(data))) {
        return "Data deve estar no formato AAAA-MM-DD.";
    }
    if (status !== undefined && !statusValidos.includes(status)) {
        return "Status inválido. Use PAGO ou PENDENTE.";
    }
    return null;
}

function textoDaQuery(valor: unknown) {
    return typeof valor == "string" && valor !== "" ? valor : null;
}

async function getAll(req: Request, res: Response) {
    const tipo = textoDaQuery(req.query.tipo);
    const forma = textoDaQuery(req.query.forma);
    const de = textoDaQuery(req.query.de);
    const ate = textoDaQuery(req.query.ate);

    if (tipo && !tipos.includes(tipo)) {
        res.status(400).json({
            message: "Tipo inválido. Use ENTRADA ou SAIDA."
        });
        return;
    }

    if (forma && !formas.includes(forma)) {
        res.status(400).json({
            message: "Forma de pagamento inválida. Use DINHEIRO, BANCO_TRANSFERENCIA ou OUTROS."
        });
        return;
    }

    if ((de && !formatoData.test(de)) || (ate && !formatoData.test(ate))) {
        res.status(400).json({
            message: "As datas devem estar no formato AAAA-MM-DD."
        });
        return;
    }

    try {
        const lancamentos = await LancamentoCaixa.findAll({ tipo, forma, de, ate });

        res.status(200).json(lancamentos);
    } catch (error) {
        console.error("Erro ao buscar lançamentos: ", error);

        res.status(500).json({
            message: "Erro ao buscar lançamentos.",
        });
    }
}

async function getById(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Lançamento não informado."
        });
        return;
    }

    try {
        const lancamento = await LancamentoCaixa.findById(id);

        res.status(200).json(lancamento);
    } catch (error) {
        console.error("Erro ao buscar lançamento: ", error);

        res.status(404).json({
            message: "Lançamento não encontrado.",
        });
    }
}

// RF19 - lançamento manual (sem pagamento de venda)
async function create(req: Request, res: Response) {
    const erro = validar(req.body, false);

    if (erro) {
        res.status(400).json({
            message: erro
        });
        return;
    }

    const { tipo, descricao, categoria, forma, valor, data, status } = req.body;

    try {
        const lancamento = await LancamentoCaixa.create({
            tipo,
            descricao,
            categoria: categoria ?? null,
            forma: forma ?? null,
            valor,
            data: data ?? hoje(),
            status: status ?? "PAGO",
        });

        res.status(201).json(lancamento);
    } catch (error) {
        console.error("Erro ao criar lançamento: ", error);

        res.status(500).json({
            message: "Erro ao criar lançamento.",
        });
    }
}

async function update(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Lançamento não informado."
        });
        return;
    }

    const erro = validar(req.body, true);

    if (erro) {
        res.status(400).json({
            message: erro
        });
        return;
    }

    let atual: any;
    try {
        atual = await LancamentoCaixa.findById(id);
    } catch (error) {
        res.status(404).json({
            message: "Lançamento não encontrado.",
        });
        return;
    }

    // RN23 - entrada gerada por pagamento só muda pelo pagamento
    if (atual.pagamento_id !== null) {
        res.status(409).json({
            message: "Este lançamento foi gerado por um pagamento de venda. Para corrigir, exclua o pagamento.",
        });
        return;
    }

    const { tipo, descricao, categoria, forma, valor, data, status } = req.body;

    try {
        const lancamento = await LancamentoCaixa.update(id, {
            tipo,
            descricao,
            categoria: categoria ?? null,
            forma: forma ?? null,
            valor,
            data,
            status: status ?? "PAGO",
        });

        res.status(200).json(lancamento);
    } catch (error) {
        console.error("Erro ao atualizar lançamento: ", error);

        res.status(500).json({
            message: "Erro ao atualizar lançamento.",
        });
    }
}

async function remove(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Lançamento não informado."
        });
        return;
    }

    let atual: any;
    try {
        atual = await LancamentoCaixa.findById(id);
    } catch (error) {
        res.status(404).json({
            message: "Lançamento não encontrado.",
        });
        return;
    }

    // RN23
    if (atual.pagamento_id !== null) {
        res.status(409).json({
            message: "Este lançamento foi gerado por um pagamento de venda. Para corrigir, exclua o pagamento.",
        });
        return;
    }

    try {
        await LancamentoCaixa.remove(id);

        res.status(200).json({
            message: "Lançamento removido com sucesso.",
        });
    } catch (error) {
        console.error("Erro ao remover lançamento: ", error);

        res.status(500).json({
            message: "Erro ao remover lançamento.",
        });
    }
}

export default {
    getAll,
    getById,
    create,
    update,
    remove
}