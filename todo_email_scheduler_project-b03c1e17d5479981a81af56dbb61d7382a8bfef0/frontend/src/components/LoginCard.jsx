import React, { useState } from "react";
import "../styles/layout.css";

export default function LoginCard(props) {
  const { onLogin, onRegister, onSuccess } = props;
  const [mode, setMode] = useState("login"); // login | register
  const [name, setName] = useState("");
  const [email, setEmail] = useState("teste@exemplo.com");
  const [password, setPassword] = useState("123456");
  const [error, setError] = useState("");
  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      if (mode === "login") {
        await onLogin?.(email, password);
      } else {
        await onRegister?.(name, email, password);
      }
      if (typeof onSuccess === "function") onSuccess();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Erro");
    }
  }
  return (
    <div className="page-center">
      <div className="card">
        <h1 className="title">{mode === "login" ? "Entrar" : "Criar conta"}</h1>
        <form onSubmit={onSubmit} className="form">
          {mode === "register" && (
            <label className="field">
              <span>Nome</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemplo.com" />
          </label>
          <label className="field">
            <span>Senha</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="error">{error}</div>}
          <button className="btn primary" type="submit">
            {mode === "login" ? "Entrar" : "Cadastrar"}
          </button>
        </form>
        <button className="btn link" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "Ainda não tenho conta" : "Já tenho conta"}
        </button>
        <div className="muted">
          Dica: se quiser testar rápido, cadastre com qualquer email e senha.
        </div>
      </div>
    </div>
  );
}
