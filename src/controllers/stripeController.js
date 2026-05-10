import stripe from "../config/stripe.js";
import { User } from "../models/userModel.js";

const planType = {
  gold: "price_1TUkrBEB3JwyLFM5Pgz0rmZR",
  silver: "price_1TUksEEB3JwyLFM5GLe4FNpJ",
};

export const checkoutSession = async (req, res) => {
  try {
    const { plan } = req.body;

    const priceId = planType[plan];

    if (!priceId) {
      return res.status(400).json({ message: "Invalid plan",});
    }

    const user = await User.findById(req.user.id);

    const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        payment_method_types: ["card"],
        customer_email: user.email,
        line_items: [{
            price: priceId,
            quantity: 1,
          },],

        success_url: "http://localhost:3000/success",
        cancel_url: "http://localhost:3000/cancel",
        metadata: {
          userId: user._id.toString(),
          plan,
          type: "new_subscription",
        },
      });

    res.json({success: true,url: session.url,});
  } catch (err) {
    res.status(500).json({
      error: err.message,
    });
  }
};


export const createUpgradeCheckout =
  async (req, res) => {
    try {
      const { plan } = req.body;

      const newPriceId = planType[plan];

      if (!newPriceId) {
        return res.status(400).json({
          message: "Invalid plan",
        });
      }

      const user =await User.findById(req.user.id);

      if (!user.stripeSubscriptionId) {
        return res.status(400).json({
          message: "No active subscription",
        });}

      const subscription = await stripe.subscriptions.retrieve(
          user.stripeSubscriptionId );

      const itemId = subscription.items.data[0].id;


      const currentPlanPrice = {
        silver: 30000,
        gold: 50000,
      };


      const currentPrice =currentPlanPrice[user.plan];
      const newPrice = currentPlanPrice[plan];
      const amountToPay = newPrice - currentPrice;

      if (amountToPay <= 0) {
        return res.status(400).json({
          message: "Invalid upgrade amount",
        });}

      const session = await stripe.checkout.sessions.create({
          mode: "payment",
          payment_method_types: [ "card",],

          customer: user.stripeCustomerId,

          line_items: [
            {
              price_data: {
               currency: "inr",
                product_data: {
                  name: `Upgrade to ${plan}`,
                },

                unit_amount: amountToPay,
              },
              quantity: 1,
            },
          ],

          success_url: "http://localhost:3000/success",

          cancel_url:"http://localhost:3000/cancel",

          metadata: {
            type: "upgrade",
            userId: user._id.toString(),
            newPlan: plan,
            subscriptionId: user.stripeSubscriptionId,
            itemId,
            newPriceId,
          },
        });

      res.json({
        success: true,
        amountToPay:amountToPay / 100,
        url: session.url,
      });
    } catch (err) {
      res.status(500).json({
        error: err.message,
      });
    }
  };


export const stripeWebhook = async (req,res) => {
  let event;
  try {
    const sig =req.headers["stripe-signature"];

    event =stripe.webhooks.constructEvent(req.body,sig,
      process.env .STRIPE_WEBHOOK_SECRET
      );
  } catch (err) {
    return res.status(400).send(
      `Webhook Error: ${err.message}`
    );
  }

  if (
    event.type === "checkout.session.completed") {
    const session = event.data.object;
    if (
      session.metadata.type ==="new_subscription") {
      const userId =session.metadata.userId;

      const plan = session.metadata.plan;

      const subscription = await stripe.subscriptions.retrieve(
          session.subscription
        );

      await User.findByIdAndUpdate(
        userId,
        { plan,
          isActive: true,
          stripeCustomerId: session.customer,
          stripeSubscriptionId:session.subscription,

          subscriptionStatus:subscription.status,

          cancelAtPeriodEnd:subscription.cancel_at_period_end,

          currentPeriodEnd: subscription.current_period_end? new Date(
                subscription.current_period_end *
                1000
              )
              : null,
        }
      );

      console.log( "New subscription activated");
    }
    if (
      session.metadata.type ==="upgrade") {
      const {userId,newPlan,subscriptionId,itemId,newPriceId, } = session.metadata;


      const updatedSubscription =
        await stripe.subscriptions.update(
          subscriptionId,
          {
            items: [
              {
                id: itemId,
                price: newPriceId,
              },
            ],
           proration_behavior: "none",
          }
        );

      await User.findByIdAndUpdate(
        userId,
        {
          plan: newPlan,
          subscriptionStatus: updatedSubscription.status,
        }
      );

      console.log( "Subscription upgraded" );
    }
  }


  if (
    event.type === "customer.subscription.updated") {
    const subscription = event.data.object;

    await User.findOneAndUpdate(
      {
        stripeSubscriptionId: subscription.id,
      },
      {
        subscriptionStatus: subscription.status,

        cancelAtPeriodEnd: subscription.cancel_at_period_end,

        currentPeriodEnd: subscription.current_period_end
            ? new Date( subscription.current_period_end *  1000 ) : null,
      }
    );

    console.log( "Subscription updated" );
  }


  if (
    event.type === "customer.subscription.deleted") {
    const subscription = event.data.object;

    await User.findOneAndUpdate(
      {
        stripeSubscriptionId: subscription.id,
      },
      {
        isActive: false,
        plan: "free",

        subscriptionStatus: "canceled",

        cancelAtPeriodEnd: false,

        stripeSubscriptionId: null,
      }
    );

    console.log( "Subscription canceled"  );
  }

  if (
    event.type === "invoice.payment_failed") {
    const invoice = event.data.object;

    await User.findOneAndUpdate(
      {
        stripeCustomerId:
          invoice.customer,
      },
      {
        subscriptionStatus:
          "past_due",
      },
    );

    console.log("Payment failed");
  }

  res.json({received: true,
  });
};


export const cancelSubscription =async (req, res) => {
    try {
      const user = await User.findById(req.user.id);

      if ( !user?.stripeSubscriptionId) {
        return res.status(400).json({
          message: "No active subscription found",
        });
      }

      const subscription = await stripe.subscriptions.update(
          user.stripeSubscriptionId,
          {
            cancel_at_period_end: true,
          }
        );

      await User.findByIdAndUpdate(
        req.user.id,
        {
          cancelAtPeriodEnd:  subscription.cancel_at_period_end,
          subscriptionStatus: subscription.status,
          currentPeriodEnd: subscription.current_period_end
              ? new Date(
                subscription.current_period_end * 1000
              )
              : null,
        }
      );

      res.json({
        success: true,
        message: "Subscription will cancel at billing period end",
      });
    } catch (err) {
      res.status(500).json({
        error: err.message,
      });
    }
  };



