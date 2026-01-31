import React, { useMemo, useState } from "react";

export default function LoginRegister({
  mode = "login",
  onLogin,
  onRegister,
  loading = false,
  error = "",
}) {
  const [tab, setTab] = useState(mode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const canSubmit = useMemo(() => {
    if (loading) return false;
    if (!email.trim() || !password.trim()) return false;
    if (tab === "register" && !name.trim()) return false;
    return true;
  }, [tab, name, email, password, loading]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    if (tab === "login") {
      await onLogin?.(email.trim(), password);
    } else {
      await onRegister?.(name.trim(), email.trim(), password);
    }
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-2xl overflow-hidden">
          <div className="p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs tracking-widest text-white/60">TODO · CHAT · WHATSAPP</div>
                <h1 className="text-2xl font-semibold text-white mt-1">Bem-vindo 👋</h1>
                <p className="text-sm text-white/60 mt-1">Acesse sua conta para continuar.</p>
              </div>
              <div className="h-11 w-11 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center text-white font-bold">W</div>
            </div>

            <div className="mt-6 grid grid-cols-2 rounded-2xl bg-black/30 border border-white/10 p-1">
              <button
                type="button"
                onClick={() => setTab("login")}
                className={`py-2 rounded-xl text-sm font-medium transition ${
                  tab === "login" ? "bg-white/10 text-white" : "text-white/60 hover:text-white"
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => setTab("register")}
                className={`py-2 rounded-xl text-sm font-medium transition ${
                  tab === "register" ? "bg-white/10 text-white" : "text-white/60 hover:text-white"
                }`}
              >
                Criar conta
              </button>
            </div>

            {error ? (
              <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {tab === "register" ? (
                <div>
                  <label className="text-xs text-white/70">Nome</label>
                  <input
                    className="mt-1 w-full rounded-2xl bg-black/30 border border-white/10 px-4 py-3 text-white outline-none focus:border-white/30"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome"
                    autoComplete="name"
                  />
                </div>
              ) : null}

              <div>
                <label className="text-xs text-white/70">Email</label>
                <input
                  className="mt-1 w-full rounded-2xl bg-black/30 border border-white/10 px-4 py-3 text-white outline-none focus:border-white/30"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  autoComplete="email"
                />
              </div>

              <div>
                <label className="text-xs text-white/70">Senha</label>
                <input
                  className="mt-1 w-full rounded-2xl bg-black/30 border border-white/10 px-4 py-3 text-white outline-none focus:border-white/30"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={tab === "login" ? "current-password" : "new-password"}
                />
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className={`w-full rounded-2xl py-3 font-semibold transition border ${
                  canSubmit
                    ? "bg-white text-slate-900 border-white hover:bg-white/90"
                    : "bg-white/10 text-white/40 border-white/10 cursor-not-allowed"
                }`}
              >
                {loading ? "Aguarde..." : tab === "login" ? "Entrar" : "Criar conta"}
              </button>
            </form>

            <div className="mt-6 text-xs text-white/50 leading-relaxed">
              Dica: se der <b>401</b>, confira seu email/senha. Se der <b>409</b>, esse email já existe.
            </div>
          </div>
        </div>
        <div className="mt-4 text-center text-xs text-white/40">© {new Date().getFullYear()} William</div>
      </div>
    </div>
  );
}
