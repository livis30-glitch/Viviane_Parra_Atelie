import type { Request, Response } from "express";
import Produto from "../models/Produto.js";
import ProdutoMaterial from "../models/ProdutoMaterial.js";

async function getAll(req: Request, res: Response) {
    try {
        const produtos = await Produto.findAll();

        res.status(200).json(produtos);
    } catch (error) {
        console.error("Erro ao buscar produtos: ", error);

        res.status(500).json({
            message: "Erro ao buscar produtos.",
        });
    }
}

async function getByKeyword(req: Request<{ keyword: string }>, res: Response) {
    const { keyword } = req.params;

    if (!keyword || typeof keyword != "string") {
        res.status(400).json({
            message: "Palavra-chave não informada."
        });
        return;
    }

    try {
        const produtos = await Produto.searchByKeyword(keyword);

        res.status(200).json(produtos);
    } catch (error) {
        console.error("Erro ao pesquisar por produto: ", error);

        res.status(500).json({
            message: "Erro ao pesquisar produto.",
        });
    }
}

async function getById(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Produto não informado."
        });
        return;
    }

    try {
        const produto = await Produto.findById(id);

        res.status(200).json(produto);
    } catch (error) {
        console.error("Erro ao buscar produto: ", error);

        res.status(404).json({
            message: "Produto não encontrado.",
        });
    }
}

// RF04 - custo total, lucro e margem a partir dos materiais (RN08)
async function getCusto(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Produto não informado."
        });
        return;
    }

    try {
        const produto = await Produto.findById(id);
        const materiais = await ProdutoMaterial.findByProduto(id);

        let custoTotal = 0;
        for (const material of materiais) {
            custoTotal += material.quantidade * material.custo_unitario;
        }

        const lucro = produto.valor_venda - custoTotal;
        const margem = produto.valor_venda > 0
            ? (lucro / produto.valor_venda) * 100
            : 0;

        res.status(200).json({
            produto,
            materiais,
            custo_total: Number(custoTotal.toFixed(2)),
            lucro: Number(lucro.toFixed(2)),
            margem: Number(margem.toFixed(2)),
        });
    } catch (error) {
        console.error("Erro ao calcular custo do produto: ", error);

        res.status(404).json({
            message: "Produto não encontrado.",
        });
    }
}

async function create(req: Request, res: Response) {
    const { nome, categoria, tamanho, valor_venda } = req.body;

    if (!nome || typeof nome != "string") {
        res.status(400).json({
            message: "Nome do produto é obrigatório."
        });
        return;
    }

    if (typeof valor_venda != "number" || valor_venda < 0) {
        res.status(400).json({
            message: "Valor de venda deve ser um número maior ou igual a zero."
        });
        return;
    }

    try {
        const produto = await Produto.create({
            nome,
            categoria: categoria ?? null,
            tamanho: tamanho ?? null,
            valor_venda,
        });

        res.status(201).json(produto);
    } catch (error) {
        console.error("Erro ao criar produto: ", error);

        res.status(500).json({
            message: "Erro ao criar produto.",
        });
    }
}

async function update(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;
    const { nome, categoria, tamanho, valor_venda } = req.body;

    if (!id) {
        res.status(400).json({
            message: "ID do Produto não informado."
        });
        return;
    }

    if (!nome || typeof nome != "string") {
        res.status(400).json({
            message: "Nome do produto é obrigatório."
        });
        return;
    }

    if (typeof valor_venda != "number" || valor_venda < 0) {
        res.status(400).json({
            message: "Valor de venda deve ser um número maior ou igual a zero."
        });
        return;
    }

    try {
        const produto = await Produto.update(id, {
            nome,
            categoria: categoria ?? null,
            tamanho: tamanho ?? null,
            valor_venda,
        });

        res.status(200).json(produto);
    } catch (error) {
        console.error("Erro ao atualizar produto: ", error);

        res.status(500).json({
            message: "Erro ao atualizar produto.",
        });
    }
}

async function remove(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Produto não informado."
        });
        return;
    }

    try {
        await Produto.remove(id);

        res.status(200).json({
            message: "Produto removido com sucesso.",
        });
    } catch (error) {
        console.error("Erro ao remover produto: ", error);

        // 23503 = ainda existem itens desse produto no estoque
        if ((error as { code?: string }).code === "23503") {
            res.status(409).json({
                message: "Este produto tem itens no estoque. Exclua os itens do estoque primeiro.",
            });
            return;
        }

        res.status(500).json({
            message: "Erro ao remover produto.",
        });
    }
}

export default {
    getAll,
    getById,
    getByKeyword,
    getCusto,
    create,
    update,
    remove
}
