import { Router } from "express";
import DashboardController from "../controller/DashboardController.js";

const router = Router();

router.get("/", DashboardController.getResumo);

export default router;