import { Router } from "express";
import CaixaController from "../controller/CaixaController.js";

const router = Router();

router.get("/saldo", CaixaController.getSaldo);
router.put("/saldo-inicial", CaixaController.updateSaldoInicial);

export default router;