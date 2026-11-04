import type { Request, Response } from "express";
import Pagamento from "../models/Pagamento.js";

const formas = ["DINHEIRO", "BANCO_TRANSFERENCIA", "OUTROS"];
const formatoData = /^\d{4}-\d{2}-\d{2}$/;

// trabalha em centavos para não dar erro de arredondamento (0.1 + 0.2)
function centavos(valor: number) {
    return Math.round(valor * 100);
}

// RN04 - situação do pagamento da venda
function calcularSituacao(valorTotal: number, valorPago: number) {
    if (centavos(valorPago) <= 0) {
        return "PENDENTE";
    }
    if (centavos(valorPago) < centavos(valorTotal)) {
        return "PARCIAL";
    }
    return "PAGO";
}

function somar(pagamentos: { valor: number }[]) {
    let total = 0;
    for (const pagamento of pagamentos) {
        total += pagamento.valor;
    }
    return total;
}

function hoje() {
    return new Date().toLocaleDateString("sv-SE");
}

async function getByVenda(req: Request<{ vendaId: string }>, res: Response) {
    const { vendaId } = req.params;

    if (!vendaId) {
        res.status(400).json({
            message: "ID da Venda não informado."
        });
        return;
    }

    try {
        const pagamentos = await Pagamento.findByVenda(vendaId);

        res.status(200).json(pagamentos);
    } catch (error) {
        console.error("Erro ao buscar pagamentos: ", error);

        res.status(500).json({
            message: "Erro ao buscar pagamentos.",
        });
    }
}

async function getById(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Pagamento não informado."
        });
        return;
    }

    try {
        const pagamento = await Pagamento.findById(id);

        res.status(200).json(pagamento);
    } catch (error) {
        console.error("Erro ao buscar pagamento: ", error);

        res.status(404).json({
            message: "Pagamento não encontrado.",
        });
    }
}

async function create(req: Request, res: Response) {
    const { venda_id, valor, forma, data } = req.body;

    if (typeof venda_id != "number") {
        res.status(400).json({
            message: "ID da venda é obrigatório."
        });
        return;
    }

    if (typeof valor != "number" || centavos(valor) <= 0) {
        res.status(400).json({
            message: "Valor do pagamento deve ser um número maior que zero."
        });
        return;
    }

    if (!formas.includes(forma)) {
        res.status(400).json({
            message: "Forma de pagamento inválida. Use DINHEIRO, BANCO_TRANSFERENCIA ou OUTROS."
        });
        return;
    }

    if (data !== undefined && (typeof data != "string" || !formatoData.test(data))) {
        res.status(400).json({
            message: "Data deve estar no formato AAAA-MM-DD."
        });
        return;
    }

    let venda: any;
    try {
        venda = await Pagamento.findVenda(String(venda_id));
    } catch (error) {
        res.status(404).json({
            message: "Venda não encontrada.",
        });
        return;
    }

    const valorPago = somar(venda.pagamentos);
    const restante = (centavos(venda.valor_total) - centavos(valorPago)) / 100;

    // RN05 - não pode pagar mais do que falta
    if (centavos(valor) > centavos(restante)) {
        res.status(400).json({
            message: `Valor maior que o restante da venda (R$ ${restante.toFixed(2)}).`
        });
        return;
    }

    const situacaoNova = calcularSituacao(venda.valor_total, valorPago + valor);

    // RN07 - quitou e a encomenda já estava concluída: finaliza
    const finalizar = situacaoNova === "PAGO"
        && venda.encomenda
        && venda.encomenda.status === "CONCLUIDO";

    try {
        const pagamento = await Pagamento.create(
            {
                venda_id,
                valor,
                forma,
                data: data ?? hoje(),
            },
            {
                descricao: `Pagamento da venda #${venda.id} - ${venda.cliente}`,
            },
            {
                situacao_anterior: venda.situacao_pagamento,
                situacao_nova: situacaoNova,
                encomenda_para_finalizar: finalizar ? venda.encomenda.id : null,
            }
        );

        res.status(201).json({
            pagamento,
            venda: {
                id: venda.id,
                valor_total: venda.valor_total,
                valor_pago: (centavos(valorPago) + centavos(valor)) / 100,
                valor_restante: (centavos(restante) - centavos(valor)) / 100,
                situacao_pagamento: situacaoNova,
                status_encomenda: finalizar ? "FINALIZADA" : venda.encomenda?.status ?? null,
            },
        });
    } catch (error) {
        console.error("Erro ao registrar pagamento: ", error);

        res.status(500).json({
            message: "Erro ao registrar pagamento.",
        });
    }
}

async function remove(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID do Pagamento não informado."
        });
        return;
    }

    let pagamento: any;
    try {
        pagamento = await Pagamento.findById(id);
    } catch (error) {
        res.status(404).json({
            message: "Pagamento não encontrado.",
        });
        return;
    }

    try {
        const venda: any = await Pagamento.findVenda(String(pagamento.venda_id));

        const valorPagoRestante = somar(venda.pagamentos) - pagamento.valor;
        const situacaoNova = calcularSituacao(venda.valor_total, valorPagoRestante);

        // RN18 - se estava finalizada e deixou de estar paga, volta para Concluído
        const reabrir = situacaoNova !== "PAGO"
            && venda.encomenda
            && venda.encomenda.status === "FINALIZADA";

        await Pagamento.remove(id, {
            id: venda.id,
            situacao_nova: situacaoNova,
            encomenda_para_reabrir: reabrir ? venda.encomenda.id : null,
        });

        res.status(200).json({
            message: "Pagamento removido com sucesso.",
        });
    } catch (error) {
        console.error("Erro ao remover pagamento: ", error);

        res.status(500).json({
            message: "Erro ao remover pagamento.",
        });
    }
}

export default {
    getByVenda,
    getById,
    create,
    remove
}