import express from 'express';
import { testplan,checkoutSession, stripeWebhook } from '../controllers/stripeController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router=express.Router();

router.post('/test-plan',testplan);
router.post('/create-checkout-session',authMiddleware,checkoutSession)

router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhook
);

router.get("/success", (req, res) => {
  res.send("Payment Successful");
});

router.get("/cancel", (req, res) => {
  res.send("Payment Cancelled");
});

export default router