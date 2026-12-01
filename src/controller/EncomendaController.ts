import type { Request, Response } from "express";
import Encomenda from "../models/Encomenda.js";

const etapas = ["A_FAZER", "EM_ANDAMENTO", "CONCLUIDO"];
const statusValidos = ["A_FAZER", "EM_ANDAMENTO", "CONCLUIDO", "FINALIZADA"];
const diasAviso = 7;

function centavos(valor: number) {
    return Math.round(valor * 100);
}

function hoje() {
    return new Date().toLocaleDateString("sv-SE");
}

// dias entre hoje e o prazo (negativo = atrasada)
function diasAteOPrazo(prazo: string) {
    const umDia = 24 * 60 * 60 * 1000;
    const diferenca = Date.parse(`${prazo}T00:00:00`) - Date.parse(`${hoje()}T00:00:00`);

    return Math.round(diferenca / umDia);
}

// troca a lista de pagamentos por valor pago e valor restante
function resumirVenda(venda: any) {
    let valorPago = 0;
    for (const pagamento of venda.pagamentos) {
        valorPago += pagamento.valor;
    }

    const { pagamentos, ...resto } = venda;

    return {
        ...resto,
        valor_pago: valorPago,
        valor_restante: (centavos(venda.valor_total) - centavos(valorPago)) / 100,
    };
}

function resumirEncomenda(encomenda: any) {
    return {
        ...encomenda,
        venda: resumirVenda(encomenda.venda),
    };
}

async function getAll(req: Request, res: Response) {
    try {
        const encomendas = await Encomenda.findAll();

        res.status(200).json(encomendas.map(resumirEncomenda));
    } catch (error) {
        console.error("Erro ao buscar encomendas: ", error);

        res.status(500).json({
            message: "Erro ao buscar encomendas.",
        });
    }
}

async function getByStatus(req: Request<{ status: string }>, res: Response) {
    const { status } = req.params;

    if (!statusValidos.includes(status)) {
        res.status(400).json({
            message: "Status inválido. Use A_FAZER, EM_ANDAMENTO, CONCLUIDO ou FINALIZADA."
        });
        return;
    }

    try {
        const encomendas = await Encomenda.findAll(status);

        res.status(200).json(encomendas.map(resumirEncomenda));
    } catch (error) {
        console.error("Erro ao buscar encomendas por status: ", error);

        res.status(500).json({
            message: "Erro ao buscar encomendas.",
        });
    }
}

// RF17 - encomendas concluídas esperando pagamento (total ou o que falta)
async function getPendencias(req: Request, res: Response) {
    try {
        const encomendas = await Encomenda.findAll("CONCLUIDO");

        res.status(200).json(encomendas.map(resumirEncomenda));
    } catch (error) {
        console.error("Erro ao buscar pendências: ", error);

        res.status(500).json({
            message: "Erro ao buscar pendências.",
        });
    }
}

// RF24 + RN11 - avisos de prazo do dashboard
async function getAvisos(req: Request, res: Response) {
    try {
        const encomendas: any[] = await Encomenda.findParaAviso();

        const atrasadas = [];
        const proximas = [];

        for (const encomenda of encomendas) {
            const dias = diasAteOPrazo(encomenda.prazo);

            const aviso = {
                id: encomenda.id,
                cliente: encomenda.venda.cliente,
                venda_id: encomenda.venda.id,
                prazo: encomenda.prazo,
                status: encomenda.status,
                dias_restantes: dias,
            };

            if (dias < 0) {
                atrasadas.push(aviso);
            } else if (dias <= diasAviso) {
                proximas.push(aviso);
            }
        }

        res.status(200).json({
            dias_aviso: diasAviso,
            atrasadas,
            proximas,
        });
    } catch (error) {
        console.error("Erro ao buscar avisos de prazo: ", error);

        res.status(500).json({
            message: "Erro ao buscar avisos de prazo.",
        });
    }
}

async function getById(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;

    if (!id) {
        res.status(400).json({
            message: "ID da Encomenda não informado."
        });
        return;
    }

    try {
        const encomenda = await Encomenda.findById(id);

        res.status(200).json(resumirEncomenda(encomenda));
    } catch (error) {
        console.error("Erro ao buscar encomenda: ", error);

        res.status(404).json({
            message: "Encomenda não encontrada.",
        });
    }
}

async function mudarEtapa(req: Request<{ id: string }>, res: Response) {
    const { id } = req.params;
    const { etapa } = req.body;

    if (!id) {
        res.status(400).json({
            message: "ID da Encomenda não informado."
        });
        return;
    }

    if (!etapas.includes(etapa)) {
        res.status(400).json({
            message: "Etapa inválida. Use A_FAZER, EM_ANDAMENTO ou CONCLUIDO."
        });
        return;
    }

    let encomenda: any;
    try {
        encomenda = await Encomenda.findById(id);
    } catch (error) {
        res.status(404).json({
            message: "Encomenda não encontrada.",
        });
        return;
    }

    // RN20 - encomenda finalizada não muda de etapa
    if (encomenda.status === "FINALIZADA") {
        res.status(409).json({
            message: "Encomenda finalizada não pode mudar de etapa."
        });
        return;
    }

    if (encomenda.status === etapa) {
        res.status(400).json({
            message: "A encomenda já está nessa etapa."
        });
        return;
    }

    // RN19 - concluiu e a venda já estava paga: finaliza
    const finalizar = etapa === "CONCLUIDO"
        && encomenda.venda.situacao_pagamento === "PAGO";

    try {
        await Encomenda.mudarEtapa(id, {
            etapa_anterior: encomenda.status,
            etapa_nova: etapa,
            finalizar,
        });

        const atualizada = await Encomenda.findById(id);

        res.status(200).json(resumirEncomenda(atualizada));
    } catch (error) {
        console.error("Erro ao mudar etapa da encomenda: ", error);

        res.status(500).json({
            message: "Erro ao mudar etapa da encomenda.",
        });
    }
}

export default {
    getAll,
    getByStatus,
    getPendencias,
    getAvisos,
    getById,
    mudarEtapa
}