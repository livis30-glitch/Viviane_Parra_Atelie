import { Router } from "express";
import PagamentoController from "../controller/PagamentoController.js";

const router = Router();

router.get("/venda/:vendaId", PagamentoController.getByVenda);
router.get("/:id", PagamentoController.getById);
router.post("/", PagamentoController.create);
router.delete("/:id", PagamentoController.remove);

export default router;