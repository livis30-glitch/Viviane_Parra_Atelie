import express from "express";
import produtoRoutes from "./routes/Produtoroutes.js";
import produtoMaterialRoutes from "./routes/ProdutoMaterialroutes.js";
import itemEstoqueRoutes from "./routes/ItemEstoqueroutes.js";
import vendaRoutes from "./routes/Vendaroutes.js";
import pagamentoRoutes from "./routes/Pagamentoroutes.js";
import encomendaRoutes from "./routes/Encomendaroutes.js";
import caixaRoutes from "./routes/Caixaroutes.js";
import lancamentoCaixaRoutes from "./routes/LancamentoCaixaroutes.js";
import dashboardRoutes from "./routes/Dashboardroutes.js";
import authRoutes from "./routes/Authroutes.js";
import autenticar from "./middleware/auth.js";

const app = express();
app.set("trust proxy", 1);
app.use(express.json());
app.use(express.static("public"));


// =================
//  Root
// =================
app.get("/", (req, res) => {
    res.status(200).json({
        message: "API Bendita Costura",
        version: "1.0.0"
    });
});

// =================
// Produtos
// =================
app.use("/produtos", produtoRoutes);

// =================
// Materiais dos produtos
// =================
app.use("/materiais", produtoMaterialRoutes);

// ================
// Item Estoque
// ================
app.use("/estoque", itemEstoqueRoutes);
    
// =================
// Vendas
// =================
app.use("/vendas", vendaRoutes);

// =================
// Pagamentos
// =================
app.use("/pagamentos", pagamentoRoutes);

// =================
// Encomendas
// =================
app.use("/encomendas", encomendaRoutes);
    
// =================
// Caixa
// =================
app.use("/caixa", caixaRoutes);
app.use("/lancamentos", lancamentoCaixaRoutes);

// =================
// Dashboard
// =================
app.use("/dashboard", dashboardRoutes);

// =================
// Autenticação
// =================
app.use("/auth", authRoutes);
app.use(autenticar); 

export default app;
