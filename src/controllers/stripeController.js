import stripe from "../config/stripe.js";
import { User } from "../models/userModel.js";

const planType = {
  gold: "price_1TULMiEB3JwyLFM5g8WGF1T6",
  silver: "price_1TULOCEB3JwyLFM5j5pDP5bD"
};

export const testplan = (req, res) => {
  const { plan } = req.body;

  const priceId = planType[plan];

  if (!priceId) {
    return res.status(400).json({ message: "Invalid plan" });
  }

  res.json({
    plan,
    priceId,
  });
}


 export const checkoutSession =async (req, res) => {
  try {
    const { plan } = req.body;

    const priceId = planType[plan];

    if (!priceId) {
      return res.status(400).json({ message: "Invalid plan" });
    }

    const userId = req.user.id;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: "http://localhost:3000/stripe/success",
      cancel_url: "http://localhost:3000/stripe/cancel",

      metadata: {
        userId,
        plan,
      },
    });

    res.json({
      url: session.url,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}


export const stripeWebhook = async (req, res) => {
  let event;

  try {
    const sig = req.headers["stripe-signature"];

    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;

  
    const userId = session.metadata.userId;
    const plan = session.metadata.plan;


    await User.findByIdAndUpdate(userId, {
      plan: plan,
      isActive: true,
      stripeSubscriptionId: session.subscription,
    });
  }
  if (event.type === "customer.subscription.created") {
      const subscription = event.data.object;

      console.log("📦 Subscription created:", subscription.id);
    }

     if (event.type === "customer.subscription.updated") {
      const subscription = event.data.object;

      console.log("🔄 Subscription updated:", subscription.id);
    }

    if (event.type === "customer.subscription.deleted") {
      const subscription = event.data.object;

      const customerId = subscription.customer;

      await User.findOneAndUpdate(
        { stripeCustomerId: customerId },
        {
          isActive: false,
          plan: "free",
        }
      );

      console.log("❌ Subscription canceled → user downgraded");
    }

     if (event.type === "invoice.payment_succeeded") {
      const invoice = event.data.object;

      console.log("💰 Invoice paid:", invoice.id);
    }

     if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object;

      const customerId = invoice.customer;

      await User.findOneAndUpdate(
        { stripeCustomerId: customerId },
        {
          isActive: false,
        }
      );

      console.log("❌ Payment failed → user deactivated");
    }
    if (event.type === "payment_intent.succeeded") {
      console.log("💳 Payment intent succeeded");
    }

    if (event.type === "payment_intent.payment_failed") {
      console.log("❌ Payment intent failed");
    }


  res.json({ received: true });
};