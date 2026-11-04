import { Router } from "express";
import LancamentoCaixaController from "../controller/LancamentoCaixaController.js";

const router = Router();

router.get("/", LancamentoCaixaController.getAll);
router.get("/:id", LancamentoCaixaController.getById);
router.post("/", LancamentoCaixaController.create);
router.put("/:id", LancamentoCaixaController.update);
router.delete("/:id", LancamentoCaixaController.remove);

export default router;