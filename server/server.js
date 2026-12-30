import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const User = mongoose.model(
  "User",
  new mongoose.Schema({
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true },
  }),
);
const Tx = mongoose.model(
  "Transaction",
  new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    category: { type: String, required: true, trim: true },
    note: { type: String, trim: true, default: "" },
    date: { type: Date, required: true },
  }),
);

const Budget = mongoose.model(
  "Budget",
  new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    category: { type: String, required: true },
    limit: { type: Number, required: true, min: 1 },
  }),
);

const app = express();
app.use(cors(), express.json());

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const token = (u) => ({
  token: jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: "7d" }),
});

app.post(
  "/api/register",
  wrap(async (req, res) => {
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();
    const password = String(req.body.password || "");
    if (!email.includes("@") || password.length < 6)
      return res
        .status(400)
        .json({ error: "Valid email and 6+ character password required" });
    if (await User.findOne({ email }))
      return res.status(409).json({ error: "Email already registered" });
    const user = await User.create({
      email,
      password: await bcrypt.hash(password, 10),
    });
    res.status(201).json(token(user));
  }),
);
app.post(
  "/api/login",
  wrap(async (req, res) => {
    const user = await User.findOne({
      email: String(req.body.email || "")
        .trim()
        .toLowerCase(),
    });
    if (
      !user ||
      !(await bcrypt.compare(String(req.body.password || ""), user.password))
    )
      return res.status(401).json({ error: "Wrong email or password" });
    res.json(token(user));
  }),
);

const auth = (req, res, next) => {
  try {
    req.userId = jwt.verify(
      (req.headers.authorization || "").split(" ")[1],
      process.env.JWT_SECRET,
    ).id;
    next();
  } catch {
    res.status(401).json({ error: "Please log in again" });
  }
};
const pick = ({ type, amount, category, note, date }) => ({
  type,
  amount,
  category,
  note,
  date,
});

app.get(
  "/api/transactions",
  auth,
  wrap(async (req, res) => {
    const { type, category, from, to } = req.query;
    const q = { user: req.userId };
    if (type) q.type = String(type);
    if (category) q.category = String(category);
    if (from || to)
      q.date = {
        ...(from && { $gte: new Date(from) }),
        ...(to && { $lte: new Date(to) }),
      };
    res.json(await Tx.find(q).sort({ date: -1 }));
  }),
);
app.post(
  "/api/transactions",
  auth,
  wrap(async (req, res) => {
    res
      .status(201)
      .json(await Tx.create({ ...pick(req.body), user: req.userId }));
  }),
);
app.put(
  "/api/transactions/:id",
  auth,
  wrap(async (req, res) => {
    const t = await Tx.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      pick(req.body),
      { new: true, runValidators: true },
    );
    t ? res.json(t) : res.status(404).json({ error: "Not found" });
  }),
);
app.delete(
  "/api/transactions/:id",
  auth,
  wrap(async (req, res) => {
    const t = await Tx.findOneAndDelete({
      _id: req.params.id,
      user: req.userId,
    });
    t ? res.json({ ok: true }) : res.status(404).json({ error: "Not found" });
  }),
);
app.get(
  "/api/budgets",
  auth,
  wrap(async (req, res) => {
    res.json(await Budget.find({ user: req.userId }));
  }),
);
app.put(
  "/api/budgets",
  auth,
  wrap(async (req, res) => {
    const b = await Budget.findOneAndUpdate(
      { user: req.userId, category: String(req.body.category) },
      { limit: req.body.limit },
      { new: true, upsert: true, runValidators: true },
    );
    res.json(b);
  }),
);
app.use((err, req, res, next) => {
  const bad = ["ValidationError", "CastError"].includes(err.name);
  res
    .status(bad ? 400 : 500)
    .json({ error: bad ? "Invalid data" : "Server error" });
});

await mongoose.connect(process.env.MONGO_URI);
app.listen(process.env.PORT || 5000, () => console.log("API running"));
