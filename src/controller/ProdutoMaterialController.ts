import type { Request, Response } from "express";
import ProdutoMaterial from "../models/ProdutoMaterial.js";

async function getByProduto(req: Request<{ produtoId: string }>, res: Response) {
    const { produtoId } = req.params;

    if (!produtoId) {
        res.status(400).json({
            message: "ID do Produto não informado."
        });
        return;
    }

    try {
        const materiais = await ProdutoMaterial.findByProduto(produtoId);

        res.status(200).json(materiais);
    } catch (error) {
        console.error("Erro ao buscar materiais: ", error);

        res.status(500).json({
            message: "Erro ao buscar materiais.",
        });
    }
}

async function getById(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Material não informado."
        });
        return;
    }

    try {
        const material = await ProdutoMaterial.findById(id);

        res.status(200).json(material);
    } catch (error) {
        console.error("Erro ao buscar material: ", error);

        res.status(404).json({
            message: "Material não encontrado.",
        });
    }
}

async function create(req: Request, res: Response) {
    const { produto_id, material, quantidade, unidade, custo_unitario } = req.body;

    if (typeof produto_id != "number") {
        res.status(400).json({
            message: "ID do produto é obrigatório."
        });
        return;
    }

    if (!material || typeof material != "string") {
        res.status(400).json({
            message: "Nome do material é obrigatório."
        });
        return;
    }

    if (typeof quantidade != "number" || quantidade <= 0) {
        res.status(400).json({
            message: "Quantidade deve ser um número maior que zero."
        });
        return;
    }

    if (!unidade || typeof unidade != "string") {
        res.status(400).json({
            message: "Unidade é obrigatória."
        });
        return;
    }

    if (typeof custo_unitario != "number" || custo_unitario < 0) {
        res.status(400).json({
            message: "Custo unitário deve ser um número maior ou igual a zero."
        });
        return;
    }

    try {
        const novoMaterial = await ProdutoMaterial.create({
            produto_id,
            material,
            quantidade,
            unidade,
            custo_unitario,
        });

        res.status(201).json(novoMaterial);
    } catch (error) {
        console.error("Erro ao criar material: ", error);

        // 23503 = produto_id não existe na tabela produtos
        if ((error as { code?: string }).code === "23503") {
            res.status(400).json({
                message: "Produto não encontrado.",
            });
            return;
        }

        res.status(500).json({
            message: "Erro ao criar material.",
        });
    }
}

async function update(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;
    const { material, quantidade, unidade, custo_unitario } = req.body;

    if (!id) {
        res.status(400).json({
            message: "ID do Material não informado."
        });
        return;
    }

    if (!material || typeof material != "string") {
        res.status(400).json({
            message: "Nome do material é obrigatório."
        });
        return;
    }

    if (typeof quantidade != "number" || quantidade <= 0) {
        res.status(400).json({
            message: "Quantidade deve ser um número maior que zero."
        });
        return;
    }

    if (!unidade || typeof unidade != "string") {
        res.status(400).json({
            message: "Unidade é obrigatória."
        });
        return;
    }

    if (typeof custo_unitario != "number" || custo_unitario < 0) {
        res.status(400).json({
            message: "Custo unitário deve ser um número maior ou igual a zero."
        });
        return;
    }

    try {
        const materialAtualizado = await ProdutoMaterial.update(id, {
            material,
            quantidade,
            unidade,
            custo_unitario,
        });

        res.status(200).json(materialAtualizado);
    } catch (error) {
        console.error("Erro ao atualizar material: ", error);

        res.status(500).json({
            message: "Erro ao atualizar material.",
        });
    }
}

async function remove(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Material não informado."
        });
        return;
    }

    try {
        await ProdutoMaterial.remove(id);

        res.status(200).json({
            message: "Material removido com sucesso.",
        });
    } catch (error) {
        console.error("Erro ao remover material: ", error);

        res.status(500).json({
            message: "Erro ao remover material.",
        });
    }
}

export default {
    getByProduto,
    getById,
    create,
    update,
    remove
}
