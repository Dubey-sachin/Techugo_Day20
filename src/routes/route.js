import express from 'express';
import { checkoutSession, stripeWebhook, createUpgradeCheckout } from '../controllers/stripeController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router=express.Router();


router.post('/create-checkout-session',authMiddleware,checkoutSession)
// router.post(
//   "/cancel",
//   authMiddleware,
//   cancelSubscription
// );

router.post(
 "/upgrade-checkout",
 authMiddleware,
 createUpgradeCheckout
);

router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhook
);



export default router