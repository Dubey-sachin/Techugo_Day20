import dotenv from 'dotenv';
dotenv.config();
import express from "express";

import router from './src/routes/route.js';
import authRouter from './src/routes/authRoute.js';
import { connectDB } from './src/config/db.js';

connectDB();



const app = express();
app.use(
  "/stripe/webhook",
  express.raw({ type: "application/json" })
);

app.use(express.json());

app.use('/auth',authRouter);
app.use('/stripe',router);
app.get("/success", (req, res) => {
  res.send("Payment Successful");
});
app.get("/cancel", (req, res) => {
  res.send("Payment Cancelled");
});

app.get("/", (req, res) => {
  res.send("Server is running");
});


app.listen(3000, () => {
  console.log("Server running on 3000");
});