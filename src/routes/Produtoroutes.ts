import { Router } from "express";
import ProdutoController from "../controller/ProdutoController.js";

const router = Router();

router.get("/", ProdutoController.getAll);
router.get("/search/:keyword", ProdutoController.getByKeyword);
router.get("/:id/custo", ProdutoController.getCusto);
router.get("/:id", ProdutoController.getById);
router.post("/", ProdutoController.create);
router.put("/:id", ProdutoController.update);
router.delete("/:id", ProdutoController.remove);

export default router;
