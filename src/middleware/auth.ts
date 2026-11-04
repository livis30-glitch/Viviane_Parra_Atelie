import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import segredo from "../config/jwt.js";

// RNF04 - só deixa passar quem mandou um token válido
function autenticar(req: Request, res: Response, next: NextFunction) {
    const cabecalho = req.headers.authorization;

    if (!cabecalho || !cabecalho.startsWith("Bearer ")) {
        res.status(401).json({
            message: "Faça login para continuar."
        });
        return;
    }

    try {
        res.locals.usuario = jwt.verify(cabecalho.slice(7), segredo);
        next();
    } catch (error) {
        res.status(401).json({
            message: "Sessão expirada. Faça login novamente."
        });
    }
}

export default autenticar;