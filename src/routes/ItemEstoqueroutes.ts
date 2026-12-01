import { Router } from "express";
import ItemEstoqueController from "../controller/ItemEstoqueController.js";

const router = Router();

router.get("/", ItemEstoqueController.getAll);
router.get("/situacao/:situacao", ItemEstoqueController.getBySituacao);
router.get("/:id", ItemEstoqueController.getById);
router.post("/", ItemEstoqueController.create);
router.put("/:id", ItemEstoqueController.update);
router.delete("/:id", ItemEstoqueController.remove);

export default router;