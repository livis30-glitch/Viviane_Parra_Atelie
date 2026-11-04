import { Router } from "express";
import EncomendaController from "../controller/EncomendaController.js";

const router = Router();

router.get("/", EncomendaController.getAll);
router.get("/status/:status", EncomendaController.getByStatus);
router.get("/pendencias", EncomendaController.getPendencias);
router.get("/avisos", EncomendaController.getAvisos);
router.get("/:id", EncomendaController.getById);
router.put("/:id/etapa", EncomendaController.mudarEtapa);

export default router;