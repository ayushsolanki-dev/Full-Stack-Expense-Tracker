import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { api } from "./App.jsx";

const monthKey = (d) => d.toLocaleDateString("en-CA").slice(0, 7);

export default function Insights({ list, cats, money, fail }) {
  const [all, setAll] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [category, setCategory] = useState(cats[0]);
  const [limit, setLimit] = useState("");

  // list changes after every add/edit/delete, so totals stay fresh
  useEffect(() => {
    api("/transactions").then(setAll).catch(fail);
  }, [list, fail]);
  useEffect(() => {
    api("/budgets").then(setBudgets).catch(fail);
  }, [fail]);

  const now = new Date();
  const total = (month, type, cat) =>
    all
      .filter(
        (t) =>
          t.date.startsWith(month) &&
          t.type === type &&
          (!cat || t.category === cat),
      )
      .reduce((s, t) => s + t.amount, 0);
  const trend = [5, 4, 3, 2, 1, 0].map((i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return {
      month: d.toLocaleString("en-IN", { month: "short" }),
      Income: total(monthKey(d), "income"),
      Expense: total(monthKey(d), "expense"),
    };
  });

  const save = async (e) => {
    e.preventDefault();
    try {
      await api("/budgets", "PUT", { category, limit: Number(limit) });
      setBudgets(await api("/budgets"));
      setLimit("");
    } catch (err) {
      fail(err);
    }
  };

  const exportCsv = () => {
    // prefix formula characters so spreadsheets treat notes as text
    const cell = (v) =>
      '"' +
      String(v)
        .replace(/^[=+\-@]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const rows = [
      ["Date", "Type", "Category", "Amount", "Note"],
      ...list.map((t) => [
        t.date.slice(0, 10),
        t.type,
        t.category,
        t.amount,
        t.note,
      ]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([rows.map((r) => r.map(cell).join(",")).join("\n")], {
        type: "text/csv",
      }),
    );
    a.download = "transactions.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <h2>Monthly budgets</h2>
      <form className="row" onSubmit={save}>
        <select
          aria-label="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          type="number"
          min="1"
          required
          placeholder="Monthly limit"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <button>Set budget</button>
      </form>
      {budgets.map((b) => {
        const spent = total(monthKey(now), "expense", b.category);
        return (
          <p key={b._id} className={spent > b.limit ? "error" : ""}>
            {b.category}: {money(spent)} of {money(b.limit)}{" "}
            {spent > b.limit
              ? "(over budget)"
              : spent >= 0.8 * b.limit
                ? "(near limit)"
                : ""}
            <br />
            <progress max={b.limit} value={spent} />
          </p>
        );
      })}
      <h2>Last 6 months</h2>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={trend}>
          <XAxis dataKey="month" />
          <YAxis />
          <Tooltip formatter={money} />
          <Legend />
          <Bar dataKey="Income" fill="#1d6b52" />
          <Bar dataKey="Expense" fill="#b0413e" />
        </BarChart>
      </ResponsiveContainer>
      <button onClick={exportCsv}>Export CSV</button>
    </>
  );
}
