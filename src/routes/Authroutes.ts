import { Router } from "express";
import AuthController from "../controller/AuthController.js";
import autenticar from "../middleware/auth.js";

const router = Router();

router.get("/status", AuthController.getStatus);
router.post("/login", AuthController.login);
router.post("/primeiro-acesso", AuthController.primeiroAcesso);
router.get("/me", autenticar, AuthController.me);
router.put("/senha", autenticar, AuthController.alterarSenha);
router.post("/usuarios", autenticar, AuthController.criarUsuario);

export default router;