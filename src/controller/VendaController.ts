import type { Request, Response } from "express";
import Venda from "../models/Venda.js";

const situacoes = ["PENDENTE", "PARCIAL", "PAGO"];
const formatoData = /^\d{4}-\d{2}-\d{2}$/;

function arredondar(valor: number) {
    return Number(valor.toFixed(2));
}

// RF07 e RF10 - valor pago, valor restante, custo e lucro da venda
function montarResumo(venda: any) {
    let valorPago = 0;
    for (const pagamento of venda.pagamentos) {
        valorPago += pagamento.valor;
    }

    let custoTotal = 0;
    for (const item of venda.itens) {
        custoTotal += item.custo_unit * item.quantidade;
    }

    return {
        valor_pago: arredondar(valorPago),
        valor_restante: arredondar(venda.valor_total - valorPago),
        custo_total: arredondar(custoTotal),
        lucro: arredondar(venda.valor_total - custoTotal),
    };
}

async function getAll(req: Request, res: Response) {
    try {
        const vendas = await Venda.findAll();

        res.status(200).json(vendas.map(({ itens, pagamentos, ...venda }: any) => ({
            ...venda,
            ...montarResumo({ ...venda, itens, pagamentos }),
        })));
    } catch (error) {
        console.error("Erro ao buscar vendas: ", error);

        res.status(500).json({
            message: "Erro ao buscar vendas.",
        });
    }
}

// RF11 - filtro por situação do pagamento
async function getBySituacao(req: Request<{ situacao: string }>, res: Response) {
    const { situacao } = req.params;

    if (!situacoes.includes(situacao)) {
        res.status(400).json({
            message: "Situação inválida. Use PENDENTE, PARCIAL ou PAGO."
        });
        return;
    }

    try {
        const vendas = await Venda.findAll(situacao);

        res.status(200).json(vendas.map(({ itens, pagamentos, ...venda }: any) => ({
            ...venda,
            ...montarResumo({ ...venda, itens, pagamentos }),
        })));
    } catch (error) {
        console.error("Erro ao buscar vendas por situação: ", error);

        res.status(500).json({
            message: "Erro ao buscar vendas.",
        });
    }
}

async function getById(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID da Venda não informado."
        });
        return;
    }

    try {
        const venda = await Venda.findById(id);

        res.status(200).json({
            ...venda,
            ...montarResumo(venda),
        });
    } catch (error) {
        console.error("Erro ao buscar venda: ", error);

        res.status(404).json({
            message: "Venda não encontrada.",
        });
    }
}

async function create(req: Request, res: Response) {
    const { cliente, vencimento_entrega, itens } = req.body;

    if (!cliente || typeof cliente != "string") {
        res.status(400).json({
            message: "Nome do cliente é obrigatório."
        });
        return;
    }

    if (vencimento_entrega !== undefined && vencimento_entrega !== null
        && (typeof vencimento_entrega != "string" || !formatoData.test(vencimento_entrega))) {
        res.status(400).json({
            message: "Vencimento da entrega deve estar no formato AAAA-MM-DD."
        });
        return;
    }

    if (!Array.isArray(itens) || itens.length === 0) {
        res.status(400).json({
            message: "A venda precisa ter pelo menos um item."
        });
        return;
    }

    const ids: number[] = [];
    for (const item of itens) {
        if (typeof item.item_estoque_id != "number") {
            res.status(400).json({
                message: "Cada item precisa do ID do item do estoque."
            });
            return;
        }

        if (!Number.isInteger(item.quantidade) || item.quantidade <= 0) {
            res.status(400).json({
                message: "A quantidade de cada item deve ser um número inteiro maior que zero."
            });
            return;
        }

        if (item.valor_unit !== undefined && (typeof item.valor_unit != "number" || item.valor_unit < 0)) {
            res.status(400).json({
                message: "O valor unitário deve ser um número maior ou igual a zero."
            });
            return;
        }

        if (ids.includes(item.item_estoque_id)) {
            res.status(400).json({
                message: "Item do estoque repetido. Some as quantidades em uma linha só."
            });
            return;
        }
        ids.push(item.item_estoque_id);
    }

    try {
        const itensEstoque: any[] = await Venda.findItensEstoque(ids);

        if (itensEstoque.length !== ids.length) {
            res.status(400).json({
                message: "Algum item do estoque não foi encontrado."
            });
            return;
        }

        const linhas = [];
        let valorTotal = 0;

        for (const item of itens) {
            const estoque = itensEstoque.find((e) => e.id === item.item_estoque_id);

            // RN12 - não vende mais do que tem no estoque
            if (item.quantidade > estoque.quantidade) {
                res.status(400).json({
                    message: `Estoque insuficiente para "${estoque.produto.nome}": disponível ${estoque.quantidade}.`
                });
                return;
            }

            // RN15 - custo do produto no momento da venda (RN08)
            let custoUnit = 0;
            for (const material of estoque.produto.materiais) {
                custoUnit += material.quantidade * material.custo_unitario;
            }

            const valorUnit = item.valor_unit ?? estoque.produto.valor_venda;
            valorTotal += valorUnit * item.quantidade;

            linhas.push({
                item_estoque_id: item.item_estoque_id,
                quantidade: item.quantidade,
                valor_unit: valorUnit,
                custo_unit: arredondar(custoUnit),
                estoque_atual: estoque.quantidade,
                situacao: estoque.situacao,
            });
        }

        const novaVenda = await Venda.create({
            cliente,
            vencimento_entrega: vencimento_entrega ?? null,
            valor_total: arredondar(valorTotal),
        }, linhas);

        const venda = await Venda.findById(String(novaVenda.id));

        res.status(201).json({
            ...venda,
            ...montarResumo(venda),
        });
    } catch (error) {
        console.error("Erro ao criar venda: ", error);

        res.status(500).json({
            message: "Erro ao criar venda.",
        });
    }
}

async function update(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;
    const { cliente, vencimento_entrega } = req.body;

    if (!id) {
        res.status(400).json({
            message: "ID da Venda não informado."
        });
        return;
    }

    if (!cliente || typeof cliente != "string") {
        res.status(400).json({
            message: "Nome do cliente é obrigatório."
        });
        return;
    }

    if (vencimento_entrega !== undefined && vencimento_entrega !== null
        && (typeof vencimento_entrega != "string" || !formatoData.test(vencimento_entrega))) {
        res.status(400).json({
            message: "Vencimento da entrega deve estar no formato AAAA-MM-DD."
        });
        return;
    }

    try {
        const venda = await Venda.update(id, {
            cliente,
            vencimento_entrega: vencimento_entrega ?? null,
        });

        res.status(200).json(venda);
    } catch (error) {
        console.error("Erro ao atualizar venda: ", error);

        res.status(500).json({
            message: "Erro ao atualizar venda.",
        });
    }
}

async function remove(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID da Venda não informado."
        });
        return;
    }

    try {
        const venda = await Venda.findById(id);

        // RN16 - venda com pagamento não pode ser excluída
        if (venda.pagamentos.length > 0) {
            res.status(409).json({
                message: "Esta venda já tem pagamento registrado e não pode ser excluída.",
            });
            return;
        }

        await Venda.remove(id);
        await Venda.devolverEstoque(venda.itens);

        res.status(200).json({
            message: "Venda removida com sucesso.",
        });
    } catch (error) {
        console.error("Erro ao remover venda: ", error);

        res.status(500).json({
            message: "Erro ao remover venda.",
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