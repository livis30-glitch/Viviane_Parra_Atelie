import { Router } from "express";
import ProdutoMaterialController from "../controller/ProdutoMaterialController.js";

const router = Router();

router.get("/produto/:produtoId", ProdutoMaterialController.getByProduto);
router.get("/:id", ProdutoMaterialController.getById);
router.post("/", ProdutoMaterialController.create);
router.put("/:id", ProdutoMaterialController.update);
router.delete("/:id", ProdutoMaterialController.remove);

export default router;
