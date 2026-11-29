import Payment from "../models/Payment.js";

// Add Payment
export const addPayment = async (req, res) => {
  try {
    const { date, amount, shopName, shopPlatform, paymentMethod, referenceId, bankName, note, upiApp } = req.body;

    if (!amount || isNaN(amount) || Number(amount) < 0) {
      return res.status(400).json({ message: "Valid payment amount is required" });
    }

    if (!shopName || !shopName.trim()) {
      return res.status(400).json({ message: "Shop Name is required" });
    }

    const payment = await Payment.create({
      userId: req.user.id,
      date: date ? new Date(date) : new Date(),
      amount: Number(amount),
      shopName: shopName.trim(),
      shopPlatform: shopPlatform || "Meesho",
      paymentMethod: "UPI",
      upiApp: upiApp ? upiApp.trim() : "Bank UPI",
      referenceId: referenceId ? referenceId.trim() : "",
      bankName: bankName ? bankName.trim() : "",
      note: note ? note.trim() : "",
    });

    res.status(201).json({
      message: "Payment Logged Successfully",
      payment,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Get All Payments
export const getPayments = async (req, res) => {
  try {
    const userId = req.user.id;
    const { shop, startDate, endDate } = req.query;

    const filter = { userId };

    if (shop && shop !== "All") {
      filter.shopName = shop;
    }

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) {
        filter.date.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const payments = await Payment.find(filter).sort({ date: -1, createdAt: -1 });

    res.status(200).json(payments);
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Update Payment
export const updatePayment = async (req, res) => {
  try {
    const updateData = {
      ...req.body,
      paymentMethod: "UPI",
    };
    if (req.body.amount !== undefined) {
      updateData.amount = Number(req.body.amount);
    }
    if (req.body.date) {
      updateData.date = new Date(req.body.date);
    }
    if (req.body.upiApp !== undefined) {
      updateData.upiApp = req.body.upiApp ? req.body.upiApp.trim() : "Bank UPI";
    }

    const payment = await Payment.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      updateData,
      { new: true }
    );

    if (!payment) {
      return res.status(404).json({
        message: "Payment record not found",
      });
    }

    res.status(200).json({
      message: "Payment Updated Successfully",
      payment,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Delete Payment
export const deletePayment = async (req, res) => {
  try {
    const payment = await Payment.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!payment) {
      return res.status(404).json({
        message: "Payment record not found",
      });
    }

    res.status(200).json({
      message: "Payment Deleted Successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Get Payment Stats / Summary
export const getPaymentStats = async (req, res) => {
  try {
    const userId = req.user.id;
    const payments = await Payment.find({ userId });

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    let totalAmount = 0;
    let thisMonthAmount = 0;
    let todayAmount = 0;
    const todayStr = now.toISOString().slice(0, 10);

    const shopBreakdown = {};

    payments.forEach((p) => {
      const pDate = new Date(p.date);
      const amt = p.amount || 0;
      totalAmount += amt;

      if (pDate.getFullYear() === currentYear && pDate.getMonth() === currentMonth) {
        thisMonthAmount += amt;
      }

      if (pDate.toISOString().slice(0, 10) === todayStr) {
        todayAmount += amt;
      }

      const sName = p.shopName || "Unknown Shop";
      shopBreakdown[sName] = (shopBreakdown[sName] || 0) + amt;
    });

    res.status(200).json({
      totalCount: payments.length,
      totalAmount,
      thisMonthAmount,
      todayAmount,
      shopBreakdown,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};
