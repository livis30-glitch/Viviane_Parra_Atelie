import type { Request, Response } from "express";
import Caixa from "../models/Caixa.js";
import LancamentoCaixa from "../models/LancamentoCaixa.js";

// trabalha em centavos para não dar erro de arredondamento
function centavos(valor: number) {
    return Math.round(valor * 100);
}

// RF21 + RN22 - saldo atual = saldo inicial + entradas - saídas (só as pagas)
async function getSaldo(req: Request, res: Response) {
    try {
        const saldoInicial = await Caixa.findSaldoInicial();
        const lancamentos = await LancamentoCaixa.findParaSaldo();

        let entradas = 0;
        let saidas = 0;
        let previstoEntradas = 0;
        let previstoSaidas = 0;

        for (const lancamento of lancamentos) {
            const valor = centavos(lancamento.valor);

            if (lancamento.status === "PAGO") {
                if (lancamento.tipo === "ENTRADA") {
                    entradas += valor;
                } else {
                    saidas += valor;
                }
            } else {
                if (lancamento.tipo === "ENTRADA") {
                    previstoEntradas += valor;
                } else {
                    previstoSaidas += valor;
                }
            }
        }

        res.status(200).json({
            saldo_inicial: saldoInicial,
            total_entradas: entradas / 100,
            total_saidas: saidas / 100,
            saldo_atual: (centavos(saldoInicial) + entradas - saidas) / 100,
            previsto_entradas: previstoEntradas / 100,
            previsto_saidas: previstoSaidas / 100,
        });
    } catch (error) {
        console.error("Erro ao calcular saldo do caixa: ", error);

        res.status(500).json({
            message: "Erro ao calcular saldo do caixa.",
        });
    }
}

async function updateSaldoInicial(req: Request, res: Response) {
    const { saldo_inicial } = req.body;

    if (typeof saldo_inicial != "number" || saldo_inicial < 0) {
        res.status(400).json({
            message: "Saldo inicial deve ser um número maior ou igual a zero."
        });
        return;
    }

    try {
        const caixa = await Caixa.updateSaldoInicial(saldo_inicial);

        res.status(200).json(caixa);
    } catch (error) {
        console.error("Erro ao atualizar saldo inicial: ", error);

        res.status(500).json({
            message: "Erro ao atualizar saldo inicial.",
        });
    }
}

export default {
    getSaldo,
    updateSaldoInicial
}