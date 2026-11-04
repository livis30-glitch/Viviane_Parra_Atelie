import type { Request, Response } from "express";
import ItemEstoque from "../models/ItemEstoque.js";

const situacoes = ["EM_ESTOQUE", "EM_PRODUCAO", "ESGOTADO"];

async function getAll(req: Request, res: Response) {
    try {
        const itens = await ItemEstoque.findAll();

        res.status(200).json(itens);
    } catch (error) {
        console.error("Erro ao buscar itens do estoque: ", error);

        res.status(500).json({
            message: "Erro ao buscar itens do estoque.",
        });
    }
}

async function getBySituacao(req: Request<{ situacao: string }>, res: Response) {
    const { situacao } = req.params;

    if (!situacoes.includes(situacao)) {
        res.status(400).json({
            message: "Situação inválida. Use EM_ESTOQUE, EM_PRODUCAO ou ESGOTADO."
        });
        return;
    }

    try {
        const itens = await ItemEstoque.findBySituacao(situacao);

        res.status(200).json(itens);
    } catch (error) {
        console.error("Erro ao buscar itens por situação: ", error);

        res.status(500).json({
            message: "Erro ao buscar itens do estoque.",
        });
    }
}

// RF06 - item + resultados (custo, lucro, margem e totais do estoque)
async function getById(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do item não informado."
        });
        return;
    }

    try {
        const item = await ItemEstoque.findById(id);
        const materiais = await ItemEstoque.findMateriaisDoProduto(item.produto_id);

        let custoUnitario = 0;
        for (const material of materiais) {
            custoUnitario += material.quantidade * material.custo_unitario;
        }

        const valorVenda = item.produto.valor_venda;
        const lucroUnitario = valorVenda - custoUnitario;
        const margem = valorVenda > 0
            ? (lucroUnitario / valorVenda) * 100
            : 0;

        res.status(200).json({
            item,
            resultados: {
                custo_unitario: Number(custoUnitario.toFixed(2)),
                valor_venda: valorVenda,
                lucro_unitario: Number(lucroUnitario.toFixed(2)),
                margem: Number(margem.toFixed(2)),
                quantidade: item.quantidade,
                custo_total: Number((custoUnitario * item.quantidade).toFixed(2)),
                valor_total: Number((valorVenda * item.quantidade).toFixed(2)),
                lucro_total: Number((lucroUnitario * item.quantidade).toFixed(2)),
            },
        });
    } catch (error) {
        console.error("Erro ao buscar item do estoque: ", error);

        res.status(404).json({
            message: "Item do estoque não encontrado.",
        });
    }
}

async function create(req: Request, res: Response) {
    const { produto_id, tamanho, quantidade, situacao } = req.body;

    if (typeof produto_id != "number") {
        res.status(400).json({
            message: "ID do produto é obrigatório."
        });
        return;
    }

    if (!Number.isInteger(quantidade) || quantidade < 0) {
        res.status(400).json({
            message: "Quantidade deve ser um número inteiro maior ou igual a zero."
        });
        return;
    }

    if (situacao !== undefined && !situacoes.includes(situacao)) {
        res.status(400).json({
            message: "Situação inválida. Use EM_ESTOQUE, EM_PRODUCAO ou ESGOTADO."
        });
        return;
    }

    try {
        const item = await ItemEstoque.create({
            produto_id,
            tamanho: tamanho ?? null,
            quantidade,
            situacao: situacao ?? "EM_ESTOQUE",
        });

        res.status(201).json(item);
    } catch (error) {
        console.error("Erro ao criar item do estoque: ", error);

        // 23503 = produto_id não existe na tabela produtos
        if ((error as { code?: string }).code === "23503") {
            res.status(400).json({
                message: "Produto não encontrado.",
            });
            return;
        }

        res.status(500).json({
            message: "Erro ao criar item do estoque.",
        });
    }
}

async function update(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;
    const { tamanho, quantidade, situacao } = req.body;

    if (!id) {
        res.status(400).json({
            message: "ID do item não informado."
        });
        return;
    }

    if (!Number.isInteger(quantidade) || quantidade < 0) {
        res.status(400).json({
            message: "Quantidade deve ser um número inteiro maior ou igual a zero."
        });
        return;
    }

    if (!situacoes.includes(situacao)) {
        res.status(400).json({
            message: "Situação inválida. Use EM_ESTOQUE, EM_PRODUCAO ou ESGOTADO."
        });
        return;
    }

    try {
        const item = await ItemEstoque.update(id, {
            tamanho: tamanho ?? null,
            quantidade,
            situacao,
        });

        res.status(200).json(item);
    } catch (error) {
        console.error("Erro ao atualizar item do estoque: ", error);

        res.status(500).json({
            message: "Erro ao atualizar item do estoque.",
        });
    }
}

async function remove(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do item não informado."
        });
        return;
    }

    try {
        await ItemEstoque.remove(id);

        res.status(200).json({
            message: "Item removido do estoque com sucesso.",
        });
    } catch (error) {
        console.error("Erro ao remover item do estoque: ", error);

        // 23503 = o item já foi usado em alguma venda
        if ((error as { code?: string }).code === "23503") {
            res.status(409).json({
                message: "Este item já foi vendido e não pode ser excluído.",
            });
            return;
        }

        res.status(500).json({
            message: "Erro ao remover item do estoque.",
        });
    }
}

export default {
    getAll,
    getBySituacao,
    getById,
    create,
    update,
    remove
}