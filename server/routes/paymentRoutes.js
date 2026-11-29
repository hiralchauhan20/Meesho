import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  addPayment,
  getPayments,
  updatePayment,
  deletePayment,
  getPaymentStats,
} from "../controllers/paymentController.js";

const router = express.Router();

router.post("/add", authMiddleware, addPayment);
router.get("/", authMiddleware, getPayments);
router.get("/stats", authMiddleware, getPaymentStats);
router.put("/:id", authMiddleware, updatePayment);
router.delete("/:id", authMiddleware, deletePayment);

export default router;
