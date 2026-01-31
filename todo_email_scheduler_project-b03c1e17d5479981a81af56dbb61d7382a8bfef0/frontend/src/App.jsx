// src/App.jsx
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";

import Sidebar from "./components/Sidebar";
import MobileMenu from "./components/MobileMenu";
import HamburgerButton from "./components/HamburgerButton";
import ChatWidget from "./components/ChatWidget";
import LoginCard from "./components/LoginCard";

import { saveAuth, getToken, getUser, clearAuth } from "./utils/auth";

import "./App.css";

/* ============================================
   CONFIG (IMPORTANTE: alinhar com backend)
   - Seu backend tem:
     POST /api/send-whatsapp
     POST /api/whatsapp/schedule
============================================ */
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000";

const API_TODOS = `${API_BASE}/todos`;
const API_AI = `${API_BASE}/api/ai`;

// ✅ endpoints corretos pro server.js que você mandou
const API_WA_SEND = `${API_BASE}/api/send-whatsapp`;
const API_WA_SCHEDULE = `${API_BASE}/api/whatsapp/schedule`;

const API_SUBS = `${API_BASE}/api/subscriptions`;
const API_ADMIN_OVERVIEW = `${API_BASE}/api/admin/overview`;
const API_ADMIN_LOGS = `${API_BASE}/api/admin/logs`;
const API_ADMIN_CONVS = `${API_BASE}/api/admin/conversations`;
const API_HISTORY = `${API_BASE}/api/history`;
const API_STATS_OVERVIEW = `${API_BASE}/api/stats/overview`;

const API_AUTH_LOGIN = `${API_BASE}/api/auth/login`;
const API_AUTH_REGISTER = `${API_BASE}/api/auth/register`;
const API_AUTH_ME = `${API_BASE}/api/auth/me`;
// ==========================
// TIMEZONE HELPERS (BRASIL)
// ==========================

// recebe "2026-01-30T19:24" (datetime-local)
// retorna "2026-01-30T19:24:00-03:00"
function toBrazilISO(datetimeLocal) {
  if (!datetimeLocal) return null;

  const s = String(datetimeLocal).trim();
  if (!s) return null;

  // se já vier com timezone, NÃO mexe
  if (/Z$|[+-]\d{2}:\d{2}$/.test(s)) return s;

  const withSeconds = s.length === 16 ? `${s}:00` : s;
  return `${withSeconds}-03:00`;
}

/* ============================================
   HELPERS
============================================ */
function nowLocalISOStringSlice16() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  const local = new Date(d.getTime() - tz);
  return local.toISOString().slice(0, 16);
}

function safeJsonParse(str) {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

export default function App() {
  // ✅ AUTH GATE
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState(null);

  // layout + navigation
  const [activePage, setActivePage] = useState("login");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "dark");

  // todos
  const [todos, setTodos] = useState([]);
  const [editingTodo, setEditingTodo] = useState(null);
  const [input, setInput] = useState({
    title: "",
    description: "",
    due: nowLocalISOStringSlice16(),
    priority: "Média",
    tags: [],
    tagInput: "",
    email: "",
    whatsapp: "",
    repeat: "nenhum",
  });

  // chat
  const [chatInput, setChatInput] = useState("");
  const [chatQuickReply, setChatQuickReply] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [typing, setTyping] = useState(false);
  const chatBottomRef = useRef(null);

  // auth ui
  const [authError, setAuthError] = useState("");
  const [authTab, setAuthTab] = useState("login");
  const [authBusy, setAuthBusy] = useState(false);

  // admin/subs/history/stats
  const [mySubs, setMySubs] = useState([]);
  const [overview, setOverview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [convs, setConvs] = useState([]);
  const [serverHistory, setServerHistory] = useState([]);
  const [stats, setStats] = useState(null);

  /* ============================================
     THEME
  ============================================ */
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  function setAuthToken(token) {
    if (!token) return;
    axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  }

  /* ============================================
     BOOT AUTH
  ============================================ */
  useEffect(() => {
    (async () => {
      try {
        const token = getToken();
        const cachedUser = getUser();

        if (!token) {
          setUser(null);
          setActivePage("login");
          return;
        }

        setAuthToken(token);

        const r = await axios.get(API_AUTH_ME);
        const serverUser = r?.data?.user || cachedUser || null;
        if (!serverUser) throw new Error("Sessão inválida.");

        setUser(serverUser);
        setActivePage("dashboard");
      } catch {
        clearAuth();
        delete axios.defaults.headers.common["Authorization"];
        setUser(null);
        setActivePage("login");
      } finally {
        setAuthLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ============================================
     LOAD DATA WHEN LOGGED
  ============================================ */
  useEffect(() => {
    if (!user) return;
    loadTodos();
    loadMySubs();
    loadStats();
    loadAdminOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  /* ============================================
     TODOS
  ============================================ */
  async function loadTodos() {
    try {
      const res = await axios.get(API_TODOS);
      setTodos(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Erro ao carregar todos:", err);
      setTodos([]);
    }
  }

  function addTag() {
    if (!input.tagInput || !input.tagInput.trim()) return;
    setInput((prev) => ({ ...prev, tags: [...prev.tags, prev.tagInput.trim()], tagInput: "" }));
  }

  function removeTag(tag) {
    setInput((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));
  }

  function resetForm() {
    setEditingTodo(null);
    setInput({
      title: "",
      description: "",
      due: nowLocalISOStringSlice16(),
      priority: "Média",
      tags: [],
      tagInput: "",
      email: "",
      whatsapp: "",
      repeat: "nenhum",
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (new Date(input.due) < new Date()) {
      alert("Escolha uma data futura!");
      return;
    }
    try {
      if (editingTodo) {
        await axios.put(`${API_TODOS}/${editingTodo._id}`, input);
      } else {
        await axios.post(API_TODOS, input);
      }
      resetForm();
      loadTodos();
    } catch (err) {
      console.error("Erro ao salvar:", err);
      alert("Erro ao salvar.");
    }
  }

  function handleEdit(todo) {
    setEditingTodo(todo);
    setInput({
      title: todo.title || "",
      description: todo.description || "",
      due: todo.due ? String(todo.due).slice(0, 16) : nowLocalISOStringSlice16(),
      priority: todo.priority || "Média",
      tags: todo.tags || [],
      tagInput: "",
      email: todo.email || "",
      whatsapp: todo.whatsapp || "",
      repeat: todo.repeat || "nenhum",
    });
    setActivePage("todos");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleRemove(id) {
    try {
      await axios.delete(`${API_TODOS}/${id}`);
      loadTodos();
    } catch (err) {
      console.error(err);
    }
  }

  async function toggleCompleted(id, current) {
    try {
      await axios.put(`${API_TODOS}/${id}`, { completed: !current });
      loadTodos();
    } catch (err) {
      console.error(err);
    }
  }

  /* ============================================
     AI INLINE
  ============================================ */
  useEffect(() => {
    if (!chatInput.trim()) {
      setChatQuickReply("");
      return;
    }
    const timer = setTimeout(() => askAIInline(chatInput), 650);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatInput]);

  async function askAIInline(text) {
    if (!text || !text.trim()) return;
    try {
      setTyping(true);
      const res = await axios.post(API_AI, { message: text });
      const reply = res.data?.reply || "";
      const replyStr = typeof reply === "string" ? reply : JSON.stringify(reply);
      setChatQuickReply(replyStr);

      const json = safeJsonParse(replyStr);
      if (json?.action) handleAIAction(json);
    } catch (err) {
      console.error("askAIInline error:", err);
      setChatQuickReply("❌ Erro ao se comunicar com a IA.");
    } finally {
      setTyping(false);
    }
  }

  /* ============================================
     CHAT WIDGET
  ============================================ */
  async function sendChatMessage(text) {
    if (!text || !text.trim()) return;

    setChatMessages((m) => [...m, { role: "user", text }]);

    try {
      const res = await axios.post(API_AI, { message: text });
      const reply = res.data?.reply || "—";
      const replyStr = typeof reply === "string" ? reply : JSON.stringify(reply);

      setChatMessages((m) => [...m, { role: "bot", text: replyStr }]);

      const json = safeJsonParse(replyStr);
      if (json?.action) handleAIAction(json);
    } catch (err) {
      console.error("sendChatMessage err:", err);
      setChatMessages((m) => [...m, { role: "bot", text: "❌ Erro ao falar com a IA." }]);
    } finally {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }
  

  /* ============================================
     AI ACTIONS
  ============================================ */
  async function handleAIAction(json) {
    try {
      if (json.action === "send_whatsapp") {
        const to = json.to || json.phone || json.number || json.whatsapp;
        const text = json.text || json.body || json.message;

        if (!to || !text) {
          setChatMessages((m) => [
            ...m,
            { role: "bot", text: "⚠️ Para enviar WhatsApp preciso de 'to' e 'text'." },
          ]);
          return;
        }

        const r = await axios.post(API_WA_SEND, { to, text });
        setChatMessages((m) => [
          ...m,
          { role: "bot", text: `📱 WhatsApp enfileirado (id: ${r.data?.logId || "-"})` },
        ]);
      } else if (json.action === "schedule_whatsapp") {
        const to = json.to || json.phone || json.number || json.whatsapp;
        const text = json.text || json.body || json.message;
        const whenISO = json.whenISO || json.when || json.dateTime;

        if (!to || !text || !whenISO) {
          setChatMessages((m) => [
            ...m,
            { role: "bot", text: "⚠️ Para agendar WhatsApp preciso de 'to', 'text' e 'whenISO'." },
          ]);
          return;
        }

        const r = await axios.post(API_WA_SCHEDULE, { to, text, whenISO });
        setChatMessages((m) => [
          ...m,
          { role: "bot", text: `⏰ WhatsApp agendado (id: ${r.data?.logId || "-"})` },
        ]);
      } else if (json.action === "send_email") {
        const forward = await axios.post(API_AI, { message: JSON.stringify(json) });
        setChatMessages((m) => [...m, { role: "bot", text: forward.data?.reply || "✅ OK" }]);
      } else if (json.action === "schedule_daily") {
        await axios.post(API_SUBS, {
          name: json.name || "Auto",
          whatsapp: json.whatsapp,
          email: json.email,
          time: json.time || "09:00",
        });
        setChatMessages((m) => [...m, { role: "bot", text: "✅ Assinatura criada." }]);
        loadMySubs();
      } else {
        setChatMessages((m) => [...m, { role: "bot", text: `Ação desconhecida: ${json.action}` }]);
      }
    } catch (err) {
      console.error("handleAIAction:", err);
      setChatMessages((m) => [...m, { role: "bot", text: "⚠️ Falha ao executar ação solicitada pela IA." }]);
    }
  }

  
  /* ============================================
     REMINDERS
  ============================================ */
  async function sendReminderWhatsApp(todo) {
    const text = `Lembrete: ${todo.title}\n${todo.description || ""}`;
    const to = todo.whatsapp || todo.phone || "";
    if (!to) return alert("Esse todo não tem WhatsApp preenchido.");

    try {
      await axios.post(API_WA_SEND, { to, text });
      alert("Enfileirado envio WhatsApp.");
    } catch (err) {
      console.error(err);
      alert("Erro ao enfileirar WA");
    }
  }

  async function scheduleReminderWhatsApp(todo) {
  try {
    const to = (todo.whatsapp || todo.phone || "").trim();
    if (!to) {
      alert("❌ Falta o WhatsApp da tarefa.");
      return;
    }

    const text = `Lembrete: ${todo.title}\n${todo.description || ""}`;

    // 🔥 AQUI ESTAVA O PROBLEMA
    // todo.due / input.due vêm sem timezone
    const rawWhen = todo.due || input.due;
    if (!rawWhen) {
      alert("❌ Falta a data da tarefa.");
      return;
    }

    // ✅ CONVERSÃO CORRETA PARA BRASIL
    const whenISO = toBrazilISO(rawWhen);

    const payload = { to, text, whenISO };

    console.log("📡 AGENDANDO WHATSAPP:", payload);

    const r = await axios.post(API_WA_SCHEDULE, payload);

    alert(
      "✅ WhatsApp agendado com sucesso!\n\n" +
        `ID: ${r.data?.logId}\n` +
        `Data (BR): ${new Date(r.data?.scheduledFor || whenISO)
          .toLocaleString("pt-BR")}`
    );
  } catch (err) {
    const status = err?.response?.status;
    const data = err?.response?.data;

    console.error("❌ schedule WA error:", status, data);

    alert(
      "❌ Erro ao agendar WhatsApp\n\n" +
        "Status: " + (status || "-") + "\n" +
        "Resposta: " + (data?.error || JSON.stringify(data, null, 2))
    );
  }
}



  async function sendReminderEmail(todo) {
    try {
      const payload = {
        action: "send_email",
        to: todo.email,
        subject: `Lembrete: ${todo.title}`,
        text: todo.description || "",
      };
      const res = await axios.post(API_AI, { message: JSON.stringify(payload) });
      alert(res.data?.reply || "Solicitação enviada");
    } catch (err) {
      console.error(err);
      alert("Erro ao enviar email");
    }
  }

  /* ============================================
     SUBS / ADMIN / HISTORY / STATS
  ============================================ */
  async function loadMySubs() {
    try {
      const r = await axios.get(API_SUBS);
      setMySubs(r.data || []);
    } catch (err) {
      console.error(err);
      setMySubs([]);
    }
  }

  async function loadAdminOverview() {
    try {
      const r = await axios.get(API_ADMIN_OVERVIEW);
      setOverview(r.data);
    } catch (e) {
      console.error(e);
      setOverview(null);
    }
  }

  async function loadAdminLogs() {
    try {
      const r = await axios.get(API_ADMIN_LOGS);
      setLogs(r.data || []);
    } catch (e) {
      console.error(e);
      setLogs([]);
    }
  }

  async function loadConvs() {
    try {
      const r = await axios.get(API_ADMIN_CONVS);
      setConvs(r.data || []);
    } catch (e) {
      console.error(e);
      setConvs([]);
    }
  }

  async function loadHistory() {
    try {
      const r = await axios.get(API_HISTORY + "?limit=100");
      setServerHistory(r.data || []);
    } catch (e) {
      console.error(e);
      setServerHistory([]);
    }
  }

  async function loadStats() {
    try {
      const r = await axios.get(API_STATS_OVERVIEW);
      setStats(r.data);
    } catch (e) {
      console.error(e);
      setStats(null);
    }
  }

  /* ============================================
     AUTH
  ============================================ */
  async function handleLoginRequest(email, password) {
    setAuthError("");
    setAuthBusy(true);
    try {
      const r = await axios.post(API_AUTH_LOGIN, { email, password });
      const token = r?.data?.token;
      const userResp = r?.data?.user;

      if (!token) throw new Error("Token não retornou do login");

      saveAuth({ token, user: userResp || null });
      setAuthToken(token);

      setUser(userResp || null);
      setActivePage("dashboard");
      return { ok: true };
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || "Falha no login";
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleRegisterRequest(name, email, password) {
    setAuthError("");
    setAuthBusy(true);
    try {
      const r = await axios.post(API_AUTH_REGISTER, { name, email, password });
      const token = r?.data?.token;
      const userResp = r?.data?.user;

      if (!token) throw new Error("Token não retornou do registro");

      saveAuth({ token, user: userResp || null });
      setAuthToken(token);

      setUser(userResp || null);
      setActivePage("dashboard");
      return { ok: true };
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || "Falha no registro";
      setAuthError(msg);
      return { ok: false, error: msg };
    } finally {
      setAuthBusy(false);
    }
  }

  function handleLogout() {
    clearAuth();
    delete axios.defaults.headers.common["Authorization"];
    setUser(null);
    setActivePage("login");
  }

  /* ============================================
     UI
  ============================================ */
  function Topbar() {
    return (
      <header className="topbar">
        <div className="brand">
          <div className="logo-square">AI</div>
          <div className="brand-text">
            <h1>Todo+AI</h1>
            <small>Organização • Inteligência</small>
          </div>
        </div>

        <div className="top-actions">
          {user && (
            <>
              <button
                className="btn tiny"
                onClick={() => {
                  setActivePage("dashboard");
                  loadStats();
                  loadAdminOverview();
                }}
              >
                Dashboard
              </button>

              <button className="btn tiny danger" onClick={handleLogout}>
                🚪 Logout
              </button>
            </>
          )}

          <button className="theme-toggle" onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}>
            {theme === "dark" ? "☀️" : "🌙"}
          </button>

          <HamburgerButton onClick={() => setMobileOpen(true)} />
        </div>
      </header>
    );
  }

  function LoginRegisterView() {
    return (
      <LoginCard
        mode={authTab}
        loading={authBusy}
        error={authError}
        onSwitchMode={setAuthTab}
        onLogin={handleLoginRequest}
        onRegister={handleRegisterRequest}
        onSuccess={() => setActivePage("dashboard")}
      />
    );
  }

  function TodosView() {
    return (
      <div className="content-panel">
        <h2>{editingTodo ? "Editar tarefa" : "Nova tarefa"}</h2>

        <form className="task-form" onSubmit={handleSubmit}>
          <div className="field">
            <label>Título</label>
            <input value={input.title} onChange={(e) => setInput({ ...input, title: e.target.value })} required />
          </div>

          <div className="field">
            <label>Descrição</label>
            <textarea value={input.description} onChange={(e) => setInput({ ...input, description: e.target.value })} />
          </div>

          <div className="two-col">
            <div className="field">
              <label>Email</label>
              <input type="email" value={input.email} onChange={(e) => setInput({ ...input, email: e.target.value })} />
            </div>

            <div className="field">
              <label>WhatsApp</label>
              <input
                placeholder="5511999999999"
                value={input.whatsapp}
                onChange={(e) => setInput({ ...input, whatsapp: e.target.value })}
              />
            </div>
          </div>

          <div className="two-col">
            <div className="field">
              <label>Data limite</label>
              <input
                type="datetime-local"
                value={input.due}
                min={nowLocalISOStringSlice16()}
                onChange={(e) => setInput({ ...input, due: e.target.value })}
                required
              />
            </div>

            <div className="field">
              <label>Prioridade</label>
              <select value={input.priority} onChange={(e) => setInput({ ...input, priority: e.target.value })}>
                <option>Alta</option>
                <option>Média</option>
                <option>Baixa</option>
              </select>
            </div>
          </div>

          <div className="tags-row">
            {input.tags.map((t, i) => (
              <div key={i} className="tag" onClick={() => removeTag(t)}>
                {t} ✖
              </div>
            ))}
            <input
              className="tag-input"
              placeholder="Adicionar tag"
              value={input.tagInput}
              onChange={(e) => setInput({ ...input, tagInput: e.target.value })}
            />
            <button type="button" className="btn tiny primary" onClick={addTag}>
              +
            </button>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn primary" type="submit">
              {editingTodo ? "Salvar" : "Adicionar"}
            </button>
            {editingTodo && (
              <button type="button" className="btn ghost" onClick={resetForm}>
                Cancelar
              </button>
            )}
          </div>
        </form>

        <hr />

        <h3>Tarefas</h3>
        <ul className="todo-list">
          {todos.map((todo) => (
            <li key={todo._id} className="todo-item">
              <div className="todo-main">
                <div
                  className={`priority-dot ${
                    todo.priority === "Alta" ? "p-high" : todo.priority === "Média" ? "p-medium" : "p-low"
                  }`}
                />
                <div className="todo-info">
                  <div className="todo-title">{todo.title}</div>
                  <div className="todo-desc">{todo.description}</div>

                  <div className="todo-meta">
                    <span className="muted">📧 {todo.email || "—"}</span>
                    <span className="muted">📱 {todo.whatsapp || "—"}</span>
                    <span className="pill">{todo.priority}</span>
                    {(todo.tags || []).map((t, i) => (
                      <span key={i} className="pill">
                        #{t}
                      </span>
                    ))}
                    <span className="muted">📅 {todo.due ? new Date(todo.due).toLocaleString() : "—"}</span>
                  </div>
                </div>
              </div>

              <div className="todo-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn small primary" onClick={() => toggleCompleted(todo._id, todo.completed)}>
                  {todo.completed ? "Desmarcar" : "Concluir"}
                </button>
                <button className="btn small ghost" onClick={() => handleEdit(todo)}>
                  Editar
                </button>
                <button className="btn small ghost" onClick={() => handleRemove(todo._id)}>
                  Excluir
                </button>

                <button className="btn small" onClick={() => sendReminderWhatsApp(todo)}>
                  Enviar WA
                </button>

                <button className="btn small" onClick={() => scheduleReminderWhatsApp(todo)}>
                  Agendar WA
                </button>

                <button className="btn small" onClick={() => sendReminderEmail(todo)}>
                  Enviar Email
                </button>
              </div>
            </li>
          ))}
        </ul>

        <div className="ai-inline">
          <input placeholder="Pergunte algo..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
          <button className="btn primary" onClick={() => askAIInline(chatInput)}>
            {typing ? "..." : "Enviar"}
          </button>
          {chatQuickReply && <div className="ai-quick-reply">{chatQuickReply}</div>}
        </div>
      </div>
    );
  }

  function DashboardView() {
    const t = stats?.todos;
    const d = stats?.delivery;

    return (
      <div className="content-panel">
        <h2>📊 Dashboard</h2>

        {!stats ? (
          <div className="panel glass" style={{ padding: 16 }}>
            Carregando dados...
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <div className="panel glass" style={{ padding: 16 }}>
                <div className="muted">Tarefas</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{t?.total ?? 0}</div>
                <div className="muted">Total</div>
              </div>

              <div className="panel glass" style={{ padding: 16 }}>
                <div className="muted">Pendentes</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{t?.pending ?? 0}</div>
                <div className="muted">Não concluídas</div>
              </div>

              <div className="panel glass" style={{ padding: 16 }}>
                <div className="muted">Concluídas</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{t?.completed ?? 0}</div>
                <div className="muted">Finalizadas</div>
              </div>

              <div className="panel glass" style={{ padding: 16 }}>
                <div className="muted">Vence em 24h</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{t?.dueSoon ?? 0}</div>
                <div className="muted">Urgentes</div>
              </div>
            </div>

            <div style={{ height: 12 }} />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
              <div className="panel glass" style={{ padding: 16 }}>
                <h3 style={{ marginTop: 0 }}>📨 Envios</h3>
                <div className="muted">
                  Total logs: <b>{d?.total ?? 0}</b>
                </div>
                <div className="muted">
                  Pending: <b>{d?.pending ?? 0}</b>
                </div>
                <div className="muted">
                  Scheduled: <b>{d?.scheduled ?? 0}</b>
                </div>
                <div className="muted">
                  Sent: <b>{d?.sent ?? 0}</b>
                </div>
                <div className="muted">
                  Failed: <b>{d?.failed ?? 0}</b>
                </div>

                <button className="btn primary" style={{ marginTop: 12 }} onClick={() => loadStats()}>
                  Atualizar
                </button>
              </div>

              <div className="panel glass" style={{ padding: 16 }}>
                <h3 style={{ marginTop: 0 }}>🧾 Últimos logs</h3>

                {!d?.latest?.length ? (
                  <div className="muted">Sem logs ainda.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {d.latest.map((l) => (
                      <div
                        key={l._id}
                        style={{
                          border: "1px solid var(--border)",
                          borderRadius: 12,
                          padding: 10,
                          background: "rgba(255,255,255,.04)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                          <b>{l.channel || "?"}</b>
                          <span className="muted">{l.status}</span>
                        </div>
                        <div className="muted" style={{ marginTop: 6 }}>
                          Para: {l.to || "-"}
                        </div>
                        <div className="muted" style={{ marginTop: 6, fontSize: 12 }}>
                          {l.createdAt ? new Date(l.createdAt).toLocaleString() : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  function WhatsAppView() {
    return (
      <div className="content-panel">
        <h2>📨 WhatsApp</h2>
        <p className="muted">O envio é feito via IA (ações) ou pelos botões nas tarefas.</p>

        <div className="panel glass" style={{ marginTop: 12 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn tiny" onClick={loadAdminLogs}>
              Carregar logs
            </button>
          </div>

          <div style={{ marginTop: 10 }}>
            {logs?.length ? (
              <ul className="todo-list">
                {logs.slice(0, 20).map((l) => (
                  <li key={l._id} className="todo-item">
                    <div className="todo-info">
                      <div className="todo-title">{l.to}</div>
                      <div className="muted">
                        status: {l.status} • tentativas: {l.attempts}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="muted">Sem logs (ou carregue acima).</div>
            )}
          </div>
        </div>
      </div>
    );
  }

  function SubsView() {
    return (
      <div className="content-panel">
        <h2>⏰ Assinaturas</h2>
        <button className="btn tiny" onClick={loadMySubs}>
          Recarregar
        </button>
        <div style={{ marginTop: 12 }}>
          {mySubs?.length ? (
            <ul className="todo-list">
              {mySubs.map((s) => (
                <li key={s._id} className="todo-item">
                  <div className="todo-info">
                    <div className="todo-title">{s.name || "Assinatura"}</div>
                    <div className="muted">
                      {s.time} • 📱 {s.whatsapp || "—"} • 📧 {s.email || "—"}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="muted">Sem assinaturas.</div>
          )}
        </div>
      </div>
    );
  }

  function AdminView() {
    return (
      <div className="content-panel">
        <h2>🛠️ Admin</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn tiny" onClick={loadAdminLogs}>
            Logs
          </button>
          <button className="btn tiny" onClick={loadConvs}>
            Conversas
          </button>
        </div>

        <div className="panel glass" style={{ marginTop: 12 }}>
          <h3>Conversas</h3>
          {convs?.length ? (
            <ul className="todo-list">
              {convs.slice(0, 30).map((c) => (
                <li key={c._id} className="todo-item">
                  <div className="todo-info">
                    <div className="todo-title">{c.title || "Conversa"}</div>
                    <div className="muted">{new Date(c.createdAt || Date.now()).toLocaleString()}</div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="muted">Sem conversas (ou carregue).</div>
          )}
        </div>
      </div>
    );
  }

  function HistoryView() {
    return (
      <div className="content-panel">
        <h2>📜 Histórico IA</h2>
        <button className="btn tiny" onClick={loadHistory}>
          Carregar
        </button>
        <div style={{ marginTop: 12 }}>
          {serverHistory?.length ? (
            <ul className="todo-list">
              {serverHistory.slice(0, 50).map((h) => (
                <li key={h._id} className="todo-item">
                  <div className="todo-info">
                    <div className="todo-title">{h.intent || "—"}</div>
                    <div className="muted" style={{ whiteSpace: "pre-wrap" }}>
                      {h.text || h.message || ""}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="muted">Sem histórico.</div>
          )}
        </div>
      </div>
    );
  }

  function ProfileView() {
    return (
      <div className="content-panel">
        <h2>👤 Perfil</h2>
        <div className="panel glass" style={{ padding: 16 }}>
          <div>
            <strong>Nome:</strong> {user?.name || "—"}
          </div>
          <div>
            <strong>Email:</strong> {user?.email || "—"}
          </div>
        </div>
      </div>
    );
  }

  /* ============================================
     GATE FINAL
  ============================================ */
  if (authLoading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
        <div className="card" style={{ maxWidth: 420, width: "100%" }}>
          <h2 style={{ margin: 0 }}>Carregando…</h2>
          <p className="muted" style={{ marginTop: 8 }}>
            Validando sessão
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
        <LoginRegisterView />
      </div>
    );
  }

  return (
    <div className="app-root">
      <Sidebar
        active={activePage}
        onNavigate={(p) => {
          setActivePage(p);
          setMobileOpen(false);
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        user={user}
        onLogout={handleLogout}
      />

      <MobileMenu
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        active={activePage}
        onNavigate={(p) => {
          setActivePage(p);
          setMobileOpen(false);
        }}
        user={user}
        onLogout={handleLogout}
      />

      <div className="main-shell">
        <Topbar />

        <div className="page-body">
          {activePage === "todos" && <TodosView />}
          {activePage === "dashboard" && <DashboardView />}
          {activePage === "whatsapp" && <WhatsAppView />}
          {activePage === "subs" && <SubsView />}
          {activePage === "admin" && <AdminView />}
          {activePage === "history" && <HistoryView />}
          {activePage === "profile" && <ProfileView />}
        </div>
      </div>

      <ChatWidget messages={chatMessages} onSend={sendChatMessage} bottomRef={chatBottomRef} />
    </div>
  );
}
