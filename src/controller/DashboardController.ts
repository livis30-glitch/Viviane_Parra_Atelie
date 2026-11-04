import type { Request, Response } from "express";
import Dashboard from "../models/Dashboard.js";
import Caixa from "../models/Caixa.js";
import LancamentoCaixa from "../models/LancamentoCaixa.js";
import Encomenda from "../models/Encomenda.js";

const formatoData = /^\d{4}-\d{2}-\d{2}$/;
const diasAviso = 7;

// trabalha em centavos para não dar erro de arredondamento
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

function textoDaQuery(valor: unknown) {
    return typeof valor == "string" && valor !== "" ? valor : null;
}

// RF23 - resumo da página inicial
async function getResumo(req: Request, res: Response) {
    const de = textoDaQuery(req.query.de);
    const ate = textoDaQuery(req.query.ate);

    if ((de && !formatoData.test(de)) || (ate && !formatoData.test(ate))) {
        res.status(400).json({
            message: "As datas devem estar no formato AAAA-MM-DD."
        });
        return;
    }

    try {
        const [
            vendas,
            vendasEmAberto,
            saldoInicial,
            lancamentos,
            aFazer,
            emAndamento,
            concluido,
            finalizada,
            pendencias,
            paraAviso,
        ] = await Promise.all([
            Dashboard.findVendas(de, ate),
            Dashboard.findVendasEmAberto(),
            Caixa.findSaldoInicial(),
            LancamentoCaixa.findParaSaldo(),
            Dashboard.contarEncomendas("A_FAZER"),
            Dashboard.contarEncomendas("EM_ANDAMENTO"),
            Dashboard.contarEncomendas("CONCLUIDO"),
            Dashboard.contarEncomendas("FINALIZADA"),
            Encomenda.findAll("CONCLUIDO"),
            Encomenda.findParaAviso(),
        ]);

        // Vendas e lucro do período (RF10)
        let totalVendido = 0;
        let custoTotal = 0;
        for (const venda of vendas) {
            totalVendido += centavos(venda.valor_total);

            for (const item of venda.itens) {
                custoTotal += centavos(item.custo_unit) * item.quantidade;
            }
        }

        // Valores a receber: o que falta pagar das vendas não quitadas (RN24)
        let aReceber = 0;
        for (const venda of vendasEmAberto) {
            let pago = 0;
            for (const pagamento of venda.pagamentos) {
                pago += centavos(pagamento.valor);
            }
            aReceber += centavos(venda.valor_total) - pago;
        }

        let aReceberConcluidas = 0;
        for (const encomenda of pendencias as any[]) {
            let pago = 0;
            for (const pagamento of encomenda.venda.pagamentos) {
                pago += centavos(pagamento.valor);
            }
            aReceberConcluidas += centavos(encomenda.venda.valor_total) - pago;
        }

        // Caixa (mesmo cálculo do CaixaController, RN22)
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

        // Avisos de prazo (RF24, RN11)
        const atrasadas = [];
        const proximas = [];
        for (const encomenda of paraAviso as any[]) {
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
            periodo: { de, ate },
            vendas: {
                quantidade: vendas.length,
                total_vendido: totalVendido / 100,
                custo_total: custoTotal / 100,
                lucro: (totalVendido - custoTotal) / 100,
            },
            a_receber: {
                total: aReceber / 100,
                vendas_em_aberto: vendasEmAberto.length,
                em_encomendas_concluidas: aReceberConcluidas / 100,
            },
            caixa: {
                saldo_inicial: saldoInicial,
                total_entradas: entradas / 100,
                total_saidas: saidas / 100,
                saldo_atual: (centavos(saldoInicial) + entradas - saidas) / 100,
                previsto_entradas: previstoEntradas / 100,
                previsto_saidas: previstoSaidas / 100,
            },
            encomendas: {
                a_fazer: aFazer,
                em_andamento: emAndamento,
                concluido,
                finalizada,
            },
            avisos: {
                dias_aviso: diasAviso,
                atrasadas,
                proximas,
            },
        });
    } catch (error) {
        console.error("Erro ao montar o dashboard: ", error);

        res.status(500).json({
            message: "Erro ao montar o dashboard.",
        });
    }
}

export default {
    getResumo
}