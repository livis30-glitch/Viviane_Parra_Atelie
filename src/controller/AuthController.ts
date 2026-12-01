import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import Usuario from "../models/Usuario.js";
import segredo from "../config/jwt.js";

const formatoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const maxTentativas = 10;
const janela = 15 * 60 * 1000;
const tentativas = new Map<string, { total: number; ate: number }>();
// usado para gastar o mesmo tempo quando o e-mail não existe
const hashFalso = bcrypt.hashSync("senha-falsa", 10);

function bloqueado(chave: string) {
    const t = tentativas.get(chave);

    if (!t) {
        return false;
    }
    if (Date.now() > t.ate) {
        tentativas.delete(chave);
        return false;
    }
    return t.total >= maxTentativas;
}

function registrarFalha(chave: string) {
    const t = tentativas.get(chave);

    if (!t || Date.now() > t.ate) {
        tentativas.set(chave, { total: 1, ate: Date.now() + janela });
    } else {
        t.total++;
    }
}

function gerarToken(usuario: { id: number; nome: string; email: string }) {
    return jwt.sign(
        { id: usuario.id, nome: usuario.nome, email: usuario.email },
        segredo,
        { expiresIn: "7d" }
    );
}

// confere nome, e-mail e senha de um usuário novo; devolve a mensagem de erro ou null
function validarUsuario(body: any) {
    if (!body.nome || typeof body.nome != "string") {
        return "Nome é obrigatório.";
    }
    if (typeof body.email != "string" || !formatoEmail.test(body.email.trim())) {
        return "E-mail inválido.";
    }
    if (typeof body.senha != "string" || body.senha.length < 8) {
        return "A senha deve ter pelo menos 8 caracteres.";
    }
    return null;
}

async function getStatus(req: Request, res: Response) {
    try {
        const total = await Usuario.count();

        res.status(200).json({ precisa_primeiro_acesso: total === 0 });
    } catch (error) {
        console.error("Erro ao verificar usuários: ", error);

        res.status(500).json({
            message: "Erro ao verificar usuários.",
        });
    }
}

async function login(req: Request, res: Response) {
    const email = typeof req.body.email == "string" ? req.body.email.trim().toLowerCase() : "";
    const senha = req.body.senha;

    if (!email || typeof senha != "string" || !senha) {
        res.status(400).json({
            message: "Informe e-mail e senha."
        });
        return;
    }

    const chave = req.ip ?? "desconhecido";

    if (bloqueado(chave)) {
        res.status(429).json({
            message: "Muitas tentativas. Tente de novo em alguns minutos."
        });
        return;
    }

    try {
        const usuario = await Usuario.findByEmail(email);
        const senhaCerta = await bcrypt.compare(senha, usuario ? usuario.senha : hashFalso);

        if (!usuario || !senhaCerta) {
            registrarFalha(chave);

            res.status(401).json({
                message: "E-mail ou senha incorretos."
            });
            return;
        }

        tentativas.delete(chave);

        res.status(200).json({
            token: gerarToken(usuario),
            usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email },
        });
    } catch (error) {
        console.error("Erro ao fazer login: ", error);

        res.status(500).json({
            message: "Erro ao fazer login.",
        });
    }
}

// só funciona enquanto não existe nenhum usuário (primeira configuração)
async function primeiroAcesso(req: Request, res: Response) {
    const erro = validarUsuario(req.body);

    if (erro) {
        res.status(400).json({
            message: erro
        });
        return;
    }

    try {
        if (await Usuario.count() > 0) {
            res.status(403).json({
                message: "O sistema já tem usuário cadastrado. Faça login."
            });
            return;
        }

        const usuario = await Usuario.create({
            nome: req.body.nome,
            email: req.body.email.trim().toLowerCase(),
            senha: await bcrypt.hash(req.body.senha, 10),
        });

        res.status(201).json({
            token: gerarToken(usuario),
            usuario,
        });
    } catch (error) {
        console.error("Erro no primeiro acesso: ", error);

        res.status(500).json({
            message: "Erro ao criar o primeiro usuário.",
        });
    }
}

async function me(req: Request, res: Response) {
    try {
        const usuario = await Usuario.findById(res.locals.usuario.id);

        if (!usuario) {
            res.status(401).json({
                message: "Usuário não encontrado. Faça login novamente."
            });
            return;
        }

        res.status(200).json(usuario);
    } catch (error) {
        console.error("Erro ao buscar usuário: ", error);

        res.status(500).json({
            message: "Erro ao buscar usuário.",
        });
    }
}

async function alterarSenha(req: Request, res: Response) {
    const { senha_atual, senha_nova } = req.body;

    if (typeof senha_atual != "string" || typeof senha_nova != "string" || senha_nova.length < 8) {
        res.status(400).json({
            message: "Informe a senha atual e uma senha nova com pelo menos 8 caracteres."
        });
        return;
    }

    try {
        const usuario = await Usuario.findByEmail(res.locals.usuario.email);

        if (!usuario || !(await bcrypt.compare(senha_atual, usuario.senha))) {
            res.status(400).json({
                message: "Senha atual incorreta."
            });
            return;
        }

        await Usuario.updateSenha(usuario.id, await bcrypt.hash(senha_nova, 10));

        res.status(200).json({
            message: "Senha alterada com sucesso.",
        });
    } catch (error) {
        console.error("Erro ao alterar senha: ", error);

        res.status(500).json({
            message: "Erro ao alterar senha.",
        });
    }
}

// usuário logado cadastra outra pessoa
async function criarUsuario(req: Request, res: Response) {
    const erro = validarUsuario(req.body);

    if (erro) {
        res.status(400).json({
            message: erro
        });
        return;
    }

    try {
        const usuario = await Usuario.create({
            nome: req.body.nome,
            email: req.body.email.trim().toLowerCase(),
            senha: await bcrypt.hash(req.body.senha, 10),
        });

        res.status(201).json(usuario);
    } catch (error) {
        console.error("Erro ao criar usuário: ", error);

        // 23505 = já existe um usuário com esse e-mail
        if ((error as { code?: string }).code === "23505") {
            res.status(409).json({
                message: "Já existe um usuário com esse e-mail.",
            });
            return;
        }

        res.status(500).json({
            message: "Erro ao criar usuário.",
        });
    }
}

export default {
    getStatus,
    login,
    primeiroAcesso,
    me,
    alterarSenha,
    criarUsuario
}