import { useCallback, useEffect, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import Insights from "./Insights.jsx";

const API_URL = import.meta.env.VITE_API_URL;

const COLORS = [
  "#1d6b52",
  "#d08a1e",
  "#3b5ba9",
  "#b0413e",
  "#7a5195",
  "#4f8a8b",
];

const CATS = ["Food", "Travel", "Rent", "Bills", "Shopping", "Salary", "Other"];

const money = (n) => "₹" + n.toLocaleString("en-IN");

const blank = () => ({
  type: "expense",
  amount: "",
  category: "Food",
  note: "",
  date: new Date().toLocaleDateString("en-CA"),
});

// API Function
export async function api(path, method = "GET", body) {
  if (!API_URL) {
    throw new Error("VITE_API_URL is not configured");
  }

  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + localStorage.getItem("token"),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw Object.assign(
      new Error(data.error || data.message || "Server not reachable"),
      { status: res.status },
    );
  }

  return data;
}

// Authentication
function Auth({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({
    email: "",
    password: "",
  });
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      const { token } = await api("/" + mode, "POST", f);

      if (!token) {
        throw new Error("Authentication token not received");
      }

      localStorage.setItem("token", token);
      onLogin();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <main className="auth">
      <h1>Expense Tracker</h1>

      <form onSubmit={submit}>
        <input
          type="email"
          placeholder="Email"
          required
          value={f.email}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />

        <input
          type="password"
          placeholder="Password"
          minLength="6"
          required
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />

        <button>{mode === "login" ? "Log in" : "Create account"}</button>
      </form>

      <p className="error">{error}</p>

      <button
        className="link"
        onClick={() => {
          setMode(mode === "login" ? "register" : "login");
          setError("");
        }}
      >
        {mode === "login"
          ? "New here? Create an account"
          : "Already registered? Log in"}
      </button>
    </main>
  );
}

// Dashboard
function Dashboard({ onLogout }) {
  const [list, setList] = useState([]);

  const [filter, setFilter] = useState({
    type: "",
    category: "",
    from: "",
    to: "",
  });

  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  const fail = useCallback(
    (e) => {
      if (e.status === 401) {
        onLogout();
      } else {
        setError(e.message);
      }
    },
    [onLogout],
  );

  const load = useCallback(() => {
    const q = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));

    return api("/transactions?" + q)
      .then(setList)
      .catch(fail);
  }, [filter, fail]);

  useEffect(() => {
    load();
  }, [load]);

  const reset = () => {
    setForm(blank());
    setEditId(null);
    setError("");
  };

  const save = async (e) => {
    e.preventDefault();
    setError("");

    try {
      await api(
        "/transactions" + (editId ? "/" + editId : ""),
        editId ? "PUT" : "POST",
        {
          ...form,
          amount: Number(form.amount),
        },
      );

      reset();
      load();
    } catch (err) {
      fail(err);
    }
  };

  const remove = (id) =>
    window.confirm("Delete this transaction?") &&
    api("/transactions/" + id, "DELETE")
      .then(() => {
        if (id === editId) reset();
        load();
      })
      .catch(fail);

  const sum = (type) =>
    list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);

  const byCat = {};

  list
    .filter((t) => t.type === "expense")
    .forEach((t) => {
      byCat[t.category] = (byCat[t.category] || 0) + t.amount;
    });

  const chart = Object.entries(byCat).map(([name, value]) => ({ name, value }));

  const field = (obj, set, key) => ({
    "aria-label": key,
    value: obj[key],
    onChange: (e) => set({ ...obj, [key]: e.target.value }),
  });

  const types = (
    <>
      <option value="expense">Expense</option>
      <option value="income">Income</option>
    </>
  );

  const cats = CATS.map((c) => <option key={c}>{c}</option>);

  return (
    <main>
      <header>
        <h1>Expense Tracker</h1>

        <button className="link" onClick={onLogout}>
          Log out
        </button>
      </header>

      <section className="totals">
        <div>
          Income
          <b>{money(sum("income"))}</b>
        </div>

        <div>
          Expense
          <b>{money(sum("expense"))}</b>
        </div>

        <div>
          Balance
          <b>{money(sum("income") - sum("expense"))}</b>
        </div>
      </section>

      <h2>{editId ? "Edit transaction" : "Add transaction"}</h2>

      <form className="row" onSubmit={save}>
        <select {...field(form, setForm, "type")}>{types}</select>

        <input
          type="number"
          min="0.01"
          step="0.01"
          placeholder="Amount"
          required
          {...field(form, setForm, "amount")}
        />

        <select {...field(form, setForm, "category")}>{cats}</select>

        <input type="date" required {...field(form, setForm, "date")} />

        <input placeholder="Note" {...field(form, setForm, "note")} />

        <button>{editId ? "Save changes" : "Add"}</button>

        {editId && (
          <button type="button" className="link" onClick={reset}>
            Cancel
          </button>
        )}
      </form>

      <p className="error">{error}</p>

      <h2>Spending by category</h2>

      {chart.length ? (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie
              data={chart}
              dataKey="value"
              nameKey="name"
              innerRadius={60}
              outerRadius={100}
            >
              {chart.map((c, i) => (
                <Cell key={c.name} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>

            <Tooltip formatter={money} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      ) : (
        <p>No expenses to show.</p>
      )}

      <Insights
        list={list}
        cats={CATS.filter((c) => c !== "Salary")}
        money={money}
        fail={fail}
      />

      <h2>Transactions</h2>

      <div className="row">
        <select {...field(filter, setFilter, "type")}>
          <option value="">All types</option>
          {types}
        </select>

        <select {...field(filter, setFilter, "category")}>
          <option value="">All categories</option>
          {cats}
        </select>

        <input type="date" {...field(filter, setFilter, "from")} />

        <input type="date" {...field(filter, setFilter, "to")} />
      </div>

      <ul>
        {list.map((t) => (
          <li key={t._id}>
            <span>
              {t.category}
              {t.note && <small>{t.note}</small>}
              <small>{t.date.slice(0, 10)}</small>
            </span>

            <b className={t.type}>
              {t.type === "income" ? "+" : "-"}
              {money(t.amount)}
            </b>

            <button
              className="link"
              onClick={() => {
                setEditId(t._id);
                setForm({
                  ...t,
                  date: t.date.slice(0, 10),
                });
                window.scrollTo(0, 0);
              }}
            >
              Edit
            </button>

            <button className="link" onClick={() => remove(t._id)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

// Main App
export default function App() {
  const [logged, setLogged] = useState(!!localStorage.getItem("token"));

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setLogged(false);
  }, []);

  return logged ? (
    <Dashboard onLogout={logout} />
  ) : (
    <Auth onLogin={() => setLogged(true)} />
  );
}
