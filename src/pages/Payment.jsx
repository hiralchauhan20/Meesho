import { useState, useEffect, useMemo } from "react";
import { 
  FaMoneyBillWave, 
  FaPlus, 
  FaTrash, 
  FaEdit, 
  FaFileExport, 
  FaCalendarAlt, 
  FaSearch, 
  FaTimes, 
  FaStore, 
  FaCheckCircle, 
  FaBuilding, 
  FaReceipt,
  FaCalendarCheck,
  FaCoins
} from "react-icons/fa";
import ConfirmModal from "../components/ConfirmModal";
import { API_URL } from "../config";

function Payment() {
  const [payments, setPayments] = useState([]);
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Form states for adding payment
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [shopName, setShopName] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [upiApp, setUpiApp] = useState("UPI");
  const [referenceId, setReferenceId] = useState("");
  const [bankName, setBankName] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Search & Filter states
  const [searchText, setSearchText] = useState("");
  const [filterShop, setFilterShop] = useState("ALL");
  const [filterDate, setFilterDate] = useState("");
  const [filterMonth, setFilterMonth] = useState("");

  // Edit Modal State
  const [editingPayment, setEditingPayment] = useState(null);
  const [editDate, setEditDate] = useState("");
  const [editShopName, setEditShopName] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] = useState("UPI");
  const [editUpiApp, setEditUpiApp] = useState("UPI");
  const [editReferenceId, setEditReferenceId] = useState("");
  const [editBankName, setEditBankName] = useState("");
  const [editNote, setEditNote] = useState("");

  // Delete Modal State
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  // Alert Modal
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState("Notice");
  const [alertMessage, setAlertMessage] = useState("");

  const showAlert = (message, title = "Notice") => {
    setAlertTitle(title);
    setAlertMessage(message);
    setAlertOpen(true);
  };

  useEffect(() => {
    fetchPayments();
    fetchShops();
  }, []);

  const fetchPayments = async () => {
    try {
      const res = await fetch(`${API_URL}/api/payments`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (!res.ok) throw new Error("Failed to fetch payment records");
      const data = await res.json();
      setPayments(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchShops = async () => {
    try {
      const res = await fetch(`${API_URL}/api/shops`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setShops(data);
        if (data.length > 0 && !shopName) {
          setShopName(data[0].shopName);
        }
      }
    } catch (err) {
      console.error("Failed to fetch shops:", err);
    }
  };

  // Handle Add Payment
  const handleAddPayment = async (e) => {
    e.preventDefault();
    if (!amount || isNaN(amount) || Number(amount) <= 0) {
      showAlert("Please enter a valid payment amount (રૂપિયા દાખલ કરો)", "Validation Error");
      return;
    }

    if (!shopName || !shopName.trim()) {
      showAlert("Please select or enter a shop name (દુકાન/સ્ટોર પસંદ કરો)", "Validation Error");
      return;
    }

    setSubmitting(true);
    try {
      const matchedShop = shops.find(s => s.shopName.toLowerCase() === shopName.trim().toLowerCase());
      const shopPlatform = matchedShop ? (matchedShop.platform || "Meesho") : "Meesho";

      const res = await fetch(`${API_URL}/api/payments/add`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify({
          date,
          amount: Number(amount),
          shopName: shopName.trim(),
          shopPlatform,
          paymentMethod: "UPI",
          upiApp: upiApp.trim() || "UPI",
          referenceId: referenceId.trim(),
          bankName: bankName.trim(),
          note: note.trim()
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || "Failed to add payment");
      }

      const resData = await res.json();
      setPayments(prev => [resData.payment, ...prev]);

      // Reset form fields
      setAmount("");
      setReferenceId("");
      setBankName("");
      setNote("");
      showAlert("Payment added successfully! (પેમેન્ટ સફળતાપૂર્વક ઉમેરાઈ ગયું)", "Success");
    } catch (err) {
      showAlert(err.message, "Error");
    } finally {
      setSubmitting(false);
    }
  };

  // Start Edit
  const handleStartEdit = (p) => {
    setEditingPayment(p);
    setEditDate(new Date(p.date).toISOString().slice(0, 10));
    setEditShopName(p.shopName || "");
    setEditAmount(String(p.amount || ""));
    setEditPaymentMethod("UPI");
    setEditUpiApp(p.upiApp || "UPI");
    setEditReferenceId(p.referenceId || "");
    setEditBankName(p.bankName || "");
    setEditNote(p.note || "");
  };

  // Submit Edit
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editAmount || isNaN(editAmount) || Number(editAmount) <= 0) {
      showAlert("Please enter a valid amount", "Validation Error");
      return;
    }

    setSubmitting(true);
    try {
      const matchedShop = shops.find(s => s.shopName.toLowerCase() === editShopName.trim().toLowerCase());
      const shopPlatform = matchedShop ? (matchedShop.platform || "Meesho") : "Meesho";

      const res = await fetch(`${API_URL}/api/payments/${editingPayment._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify({
          date: editDate,
          shopName: editShopName.trim(),
          shopPlatform,
          amount: Number(editAmount),
          paymentMethod: "UPI",
          upiApp: editUpiApp || "UPI",
          referenceId: editReferenceId.trim(),
          bankName: editBankName.trim(),
          note: editNote.trim()
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || "Failed to update payment");
      }

      const resData = await res.json();
      setPayments(prev => prev.map(item => item._id === editingPayment._id ? resData.payment : item));
      setEditingPayment(null);
      showAlert("Payment updated successfully!", "Success");
    } catch (err) {
      showAlert(err.message, "Error");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Delete
  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await fetch(`${API_URL}/api/payments/${deleteId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (!res.ok) throw new Error("Failed to delete payment");

      setPayments(prev => prev.filter(p => p._id !== deleteId));
      setDeleteConfirmOpen(false);
      setDeleteId(null);
    } catch (err) {
      showAlert(err.message, "Delete Error");
    }
  };

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return payments.filter(item => {
      // Shop filter
      if (filterShop !== "ALL" && (item.shopName || "").toLowerCase() !== filterShop.toLowerCase()) {
        return false;
      }

      // Date filter
      if (filterDate) {
        const itemDateStr = new Date(item.date).toISOString().slice(0, 10);
        if (itemDateStr !== filterDate) return false;
      }

      // Month filter (YYYY-MM)
      if (filterMonth) {
        const itemMonthStr = new Date(item.date).toISOString().slice(0, 7);
        if (itemMonthStr !== filterMonth) return false;
      }

      // Search query (shop, reference, note, bank)
      if (searchText.trim()) {
        const q = searchText.toLowerCase().trim();
        const sMatch = (item.shopName || "").toLowerCase().includes(q);
        const refMatch = (item.referenceId || "").toLowerCase().includes(q);
        const noteMatch = (item.note || "").toLowerCase().includes(q);
        const bankMatch = (item.bankName || "").toLowerCase().includes(q);
        const amtMatch = String(item.amount || "").includes(q);
        if (!sMatch && !refMatch && !noteMatch && !bankMatch && !amtMatch) {
          return false;
        }
      }

      return true;
    });
  }, [payments, filterShop, filterDate, filterMonth, searchText]);

  // Summary Calculations
  const stats = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const todayStr = now.toISOString().slice(0, 10);

    let totalAmount = 0;
    let thisMonthAmount = 0;
    let todayAmount = 0;
    const shopTotals = {};

    payments.forEach(p => {
      const pDate = new Date(p.date);
      const amt = Number(p.amount) || 0;
      totalAmount += amt;

      if (pDate.getFullYear() === currentYear && pDate.getMonth() === currentMonth) {
        thisMonthAmount += amt;
      }

      if (pDate.toISOString().slice(0, 10) === todayStr) {
        todayAmount += amt;
      }

      const s = p.shopName || "Unknown Shop";
      shopTotals[s] = (shopTotals[s] || 0) + amt;
    });

    // Filtered total
    const filteredTotal = filteredPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    return {
      totalAmount,
      thisMonthAmount,
      todayAmount,
      totalCount: payments.length,
      shopTotals,
      filteredTotal
    };
  }, [payments, filteredPayments]);

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredPayments.length === 0) {
      showAlert("No payment records to export", "Info");
      return;
    }

    const headers = ["Date", "Shop Name", "Amount (₹)", "Payment Mode", "UPI App", "UPI Ref / UTR No.", "Note / Account"];
    const rows = filteredPayments.map(p => [
      new Date(p.date).toLocaleDateString("en-IN"),
      `"${(p.shopName || "").replace(/"/g, '""')}"`,
      p.amount || 0,
      `"UPI"`,
      `"${(p.upiApp || "UPI").replace(/"/g, '""')}"`,
      `"${(p.referenceId || "").replace(/"/g, '""')}"`,
      `"${(p.note || p.bankName || "").replace(/"/g, '""')}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Payments_Export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="payment-page animate-fade" style={{ paddingBottom: "60px" }}>
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ fontSize: "22px", fontWeight: "700", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px" }}>
            <FaMoneyBillWave style={{ color: "var(--success)" }} /> Payment Received Ledger
          </h2>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
            કઈ તારીખે કઈ દુકાનમાં કેટલું પેમેન્ટ આવ્યું તેનો ચોક્કસ હિસાબ અને ટ્રેકિંગ (Track shop-wise daily settlements).
          </p>
        </div>

        <button 
          onClick={handleExportCSV}
          disabled={filteredPayments.length === 0}
          className="btn btn-secondary" 
          style={{ display: "flex", alignItems: "center", gap: "8px", height: "38px" }}
        >
          <FaFileExport /> Export CSV
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        gap: "16px",
        marginBottom: "24px"
      }}>
        {/* Total Payment Received */}
        <div style={{
          background: "var(--glass-bg)",
          backdropFilter: "blur(12px)",
          border: "1px solid var(--border-color)",
          borderRadius: "14px",
          padding: "18px 20px",
          boxShadow: "var(--glass-shadow)"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>Total Received (કુલ પેમેન્ટ)</span>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", background: "rgba(34, 197, 94, 0.15)", color: "var(--success)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <FaCoins size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: "800", color: "var(--success)", marginTop: "8px" }}>
            ₹{stats.totalAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
            Across {stats.totalCount} payment transactions
          </div>
        </div>

        {/* This Month's Payment */}
        <div style={{
          background: "var(--glass-bg)",
          backdropFilter: "blur(12px)",
          border: "1px solid var(--border-color)",
          borderRadius: "14px",
          padding: "18px 20px",
          boxShadow: "var(--glass-shadow)"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>This Month (ચાલુ મહિને)</span>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", background: "rgba(99, 102, 241, 0.15)", color: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <FaCalendarCheck size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: "800", color: "var(--primary)", marginTop: "8px" }}>
            ₹{stats.thisMonthAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
            {new Date().toLocaleString("default", { month: "long", year: "numeric" })}
          </div>
        </div>

        {/* Today's Payment */}
        <div style={{
          background: "var(--glass-bg)",
          backdropFilter: "blur(12px)",
          border: "1px solid var(--border-color)",
          borderRadius: "14px",
          padding: "18px 20px",
          boxShadow: "var(--glass-shadow)"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>Today (આજનું પેમેન્ટ)</span>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <FaCalendarAlt size={16} />
            </div>
          </div>
          <div style={{ fontSize: "24px", fontWeight: "800", color: "#f59e0b", marginTop: "8px" }}>
            ₹{stats.todayAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
            Date: {new Date().toLocaleDateString("en-IN")}
          </div>
        </div>

        {/* Filtered Total Display */}
        {(filterShop !== "ALL" || filterDate || filterMonth || searchText) && (
          <div style={{
            background: "rgba(99, 102, 241, 0.08)",
            border: "1px dashed var(--primary)",
            borderRadius: "14px",
            padding: "18px 20px"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--primary)" }}>Filtered Total (ફિલ્ટર કરેલ)</span>
              <span style={{ fontSize: "11px", background: "var(--primary)", color: "#fff", padding: "2px 8px", borderRadius: "10px" }}>
                {filteredPayments.length} entries
              </span>
            </div>
            <div style={{ fontSize: "24px", fontWeight: "800", color: "var(--primary)", marginTop: "8px" }}>
              ₹{stats.filteredTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
              Matching current filters
            </div>
          </div>
        )}
      </div>

      {/* Shop-wise Breakdown Pills */}
      {Object.keys(stats.shopTotals).length > 0 && (
        <div style={{
          background: "var(--glass-bg)",
          border: "1px solid var(--border-color)",
          borderRadius: "12px",
          padding: "14px 18px",
          marginBottom: "24px",
          display: "flex",
          alignItems: "center",
          gap: "10px",
          flexWrap: "wrap"
        }}>
          <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "6px" }}>
            <FaStore /> Shop Breakdown:
          </span>
          {Object.entries(stats.shopTotals).map(([sName, sAmt]) => (
            <button
              key={sName}
              type="button"
              onClick={() => setFilterShop(filterShop === sName ? "ALL" : sName)}
              style={{
                background: filterShop === sName ? "var(--primary)" : "rgba(255, 255, 255, 0.05)",
                border: filterShop === sName ? "1px solid var(--primary)" : "1px solid var(--border-color)",
                color: filterShop === sName ? "#fff" : "var(--text-primary)",
                padding: "4px 12px",
                borderRadius: "20px",
                fontSize: "12px",
                fontWeight: "600",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                transition: "all 0.2s"
              }}
            >
              <span>{sName}</span>
              <span style={{ 
                background: filterShop === sName ? "rgba(255,255,255,0.25)" : "rgba(34, 197, 94, 0.15)",
                color: filterShop === sName ? "#fff" : "var(--success)",
                padding: "2px 8px",
                borderRadius: "12px",
                fontSize: "11px",
                fontWeight: "700"
              }}>
                ₹{sAmt.toLocaleString("en-IN")}
              </span>
            </button>
          ))}
          {filterShop !== "ALL" && (
            <button
              type="button"
              onClick={() => setFilterShop("ALL")}
              style={{ background: "none", border: "none", color: "var(--danger)", fontSize: "12px", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}
            >
              <FaTimes /> Clear
            </button>
          )}
        </div>
      )}

      {/* Quick Entry Form */}
      <form
        onSubmit={handleAddPayment}
        style={{
          background: "var(--glass-bg)",
          backdropFilter: "blur(12px)",
          borderRadius: "14px",
          border: "1px solid var(--border-color)",
          padding: "20px",
          marginBottom: "28px",
          boxShadow: "var(--glass-shadow)"
        }}
      >
        <h3 style={{ fontSize: "16px", fontWeight: "700", marginBottom: "16px", color: "var(--primary)", display: "flex", alignItems: "center", gap: "8px" }}>
          <FaPlus /> Record New Payment Received (નવું પેમેન્ટ એડ કરો)
        </h3>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "14px",
          alignItems: "end"
        }}>
          {/* Date */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Payment Date (તારીખ) *
            </label>
            <input 
              type="date" 
              value={date} 
              onChange={(e) => setDate(e.target.value)} 
              required 
              style={{ width: "100%", height: "38px" }} 
            />
          </div>

          {/* Shop Selection */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Shop / Store (દુકાન) *
            </label>
            {shops.length > 0 ? (
              <select
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                required
                style={{ width: "100%", height: "38px", fontWeight: "600" }}
              >
                <option value="">-- Select Shop --</option>
                {shops.map(s => (
                  <option key={s._id} value={s.shopName}>
                    {s.shopName} ({s.platform || "Meesho"})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder="e.g. HKC Collection"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                required
                style={{ width: "100%", height: "38px" }}
              />
            )}
          </div>

          {/* Amount */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Amount Received (₹ રકમ) *
            </label>
            <input 
              type="number" 
              min="0.01" 
              step="any" 
              placeholder="e.g. 15000" 
              value={amount} 
              onChange={(e) => setAmount(e.target.value)} 
              required 
              style={{ width: "100%", height: "38px", fontWeight: "700", color: "var(--success)" }} 
            />
          </div>

          {/* Payment Method - UPI App */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Payment Mode (માત્ર UPI) ⚡
            </label>
            <select
              value={upiApp}
              onChange={(e) => setUpiApp(e.target.value)}
              style={{ width: "100%", height: "38px", fontWeight: "600", color: "var(--primary)" }}
            >
              <option value="UPI">⚡ UPI</option>
              <option value="PhonePe">📱 PhonePe UPI</option>
              <option value="Google Pay">🟢 Google Pay (GPay)</option>
              <option value="Paytm">🔵 Paytm UPI</option>
              <option value="BHIM UPI">🇮🇳 BHIM UPI</option>
              <option value="Bank UPI">🏦 Bank UPI / NetBanking</option>
              <option value="Other UPI">⚡ Other UPI</option>
            </select>
          </div>

          {/* Reference ID / UTR */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              UPI Ref / UTR No. (12 Digits)
            </label>
            <input 
              type="text" 
              placeholder="e.g. 412345678901" 
              value={referenceId} 
              onChange={(e) => setReferenceId(e.target.value)} 
              style={{ width: "100%", height: "38px", fontFamily: "monospace" }} 
            />
          </div>

          {/* Note / Bank Account */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Note / Bank Account (નોંધ)
            </label>
            <input 
              type="text" 
              placeholder="e.g. HDFC Bank / Week 3" 
              value={note} 
              onChange={(e) => setNote(e.target.value)} 
              style={{ width: "100%", height: "38px" }} 
            />
          </div>

          {/* Submit Button */}
          <div>
            <button 
              type="submit" 
              className="btn btn-primary" 
              disabled={submitting}
              style={{ 
                width: "100%", 
                height: "38px", 
                fontWeight: "700", 
                display: "flex", 
                alignItems: "center", 
                justifyContent: "center", 
                gap: "8px" 
              }}
            >
              <FaPlus /> {submitting ? "Adding..." : "Add Payment"}
            </button>
          </div>
        </div>
      </form>

      {/* Filter and Search Bar */}
      <div style={{
        background: "var(--glass-bg)",
        border: "1px solid var(--border-color)",
        borderRadius: "12px",
        padding: "14px 18px",
        marginBottom: "20px",
        display: "flex",
        flexWrap: "wrap",
        gap: "12px",
        alignItems: "center"
      }}>
        {/* Search */}
        <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
          <FaSearch style={{ position: "absolute", left: "12px", top: "12px", color: "var(--text-muted)", fontSize: "13px" }} />
          <input
            type="text"
            placeholder="Search by shop, reference, amount or note..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: "100%", paddingLeft: "36px", height: "36px", fontSize: "13px" }}
          />
        </div>

        {/* Shop Filter */}
        <div>
          <select
            value={filterShop}
            onChange={(e) => setFilterShop(e.target.value)}
            style={{ height: "36px", fontSize: "13px", padding: "0 10px" }}
          >
            <option value="ALL">All Shops (બધી દુકાનો)</option>
            {shops.map(s => (
              <option key={s._id} value={s.shopName}>{s.shopName}</option>
            ))}
          </select>
        </div>

        {/* Date Filter */}
        <div style={{ position: "relative" }}>
          <input
            type="date"
            value={filterDate}
            onChange={(e) => { setFilterDate(e.target.value); setFilterMonth(""); }}
            style={{ height: "36px", fontSize: "13px", padding: "0 10px" }}
            title="Filter by Specific Date"
          />
        </div>

        {/* Month Filter */}
        <div>
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => { setFilterMonth(e.target.value); setFilterDate(""); }}
            style={{ height: "36px", fontSize: "13px", padding: "0 10px" }}
            title="Filter by Month"
          />
        </div>

        {/* Clear Filters */}
        {(searchText || filterShop !== "ALL" || filterDate || filterMonth) && (
          <button
            type="button"
            onClick={() => { setSearchText(""); setFilterShop("ALL"); setFilterDate(""); setFilterMonth(""); }}
            style={{ background: "none", border: "none", color: "var(--primary)", fontSize: "13px", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}
          >
            <FaTimes /> Clear Filters
          </button>
        )}
      </div>

      {/* Payments Ledger Table */}
      <div style={{
        background: "var(--glass-bg)",
        backdropFilter: "blur(12px)",
        borderRadius: "14px",
        border: "1px solid var(--border-color)",
        overflow: "hidden",
        boxShadow: "var(--glass-shadow)"
      }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h4 style={{ margin: 0, fontSize: "15px", fontWeight: "700", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
            <FaReceipt style={{ color: "var(--primary)" }} /> Payment History ({filteredPayments.length} records)
          </h4>
        </div>

        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "var(--text-secondary)", fontSize: "14px" }}>
            Loading payments data...
          </div>
        ) : error ? (
          <div style={{ padding: "20px", textAlign: "center", color: "var(--danger)", fontSize: "14px" }}>
            Error: {error}
          </div>
        ) : filteredPayments.length === 0 ? (
          <div style={{ padding: "50px 20px", textAlign: "center", color: "var(--text-muted)" }}>
            <FaMoneyBillWave size={36} style={{ opacity: 0.3, marginBottom: "12px" }} />
            <p style={{ margin: 0, fontSize: "14px", fontWeight: "500" }}>No payment records found.</p>
            <p style={{ margin: "4px 0 0 0", fontSize: "12px" }}>ઉપરના ફોર્મમાંથી પેમેન્ટની વિગતો દાખલ કરો.</p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "rgba(99, 102, 241, 0.05)", borderBottom: "1px solid var(--border-color)" }}>
                  <th style={{ padding: "12px 16px", textAlign: "left", color: "var(--text-secondary)", fontWeight: "600" }}>Date (તારીખ)</th>
                  <th style={{ padding: "12px 16px", textAlign: "left", color: "var(--text-secondary)", fontWeight: "600" }}>Shop (દુકાન)</th>
                  <th style={{ padding: "12px 16px", textAlign: "right", color: "var(--text-secondary)", fontWeight: "600" }}>Amount (રકમ)</th>
                  <th style={{ padding: "12px 16px", textAlign: "center", color: "var(--text-secondary)", fontWeight: "600" }}>Payment Mode</th>
                  <th style={{ padding: "12px 16px", textAlign: "left", color: "var(--text-secondary)", fontWeight: "600" }}>UPI Ref / UTR No.</th>
                  <th style={{ padding: "12px 16px", textAlign: "left", color: "var(--text-secondary)", fontWeight: "600" }}>Note / Account</th>
                  <th style={{ padding: "12px 16px", textAlign: "center", color: "var(--text-secondary)", fontWeight: "600" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map((item, idx) => {
                  const pDate = new Date(item.date);
                  const formattedDate = pDate.toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric"
                  });

                  return (
                    <tr 
                      key={item._id || idx}
                      style={{ 
                        borderBottom: "1px solid var(--border-color)",
                        transition: "background 0.2s"
                      }}
                    >
                      {/* Date */}
                      <td style={{ padding: "12px 16px", fontWeight: "600", color: "var(--text-primary)", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <FaCalendarAlt style={{ color: "var(--text-muted)", fontSize: "12px" }} />
                          {formattedDate}
                        </div>
                      </td>

                      {/* Shop Name */}
                      <td style={{ padding: "12px 16px" }}>
                        <span style={{
                          background: "rgba(99, 102, 241, 0.12)",
                          color: "var(--primary)",
                          padding: "4px 10px",
                          borderRadius: "6px",
                          fontSize: "12px",
                          fontWeight: "700",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px"
                        }}>
                          <FaStore size={11} /> {item.shopName}
                        </span>
                      </td>

                      {/* Amount */}
                      <td style={{ padding: "12px 16px", textAlign: "right", fontWeight: "800", color: "var(--success)", fontSize: "14px" }}>
                        ₹{Number(item.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </td>

                      {/* Payment Mode */}
                      <td style={{ padding: "12px 16px", textAlign: "center" }}>
                        <span style={{
                          background: "rgba(16, 185, 129, 0.12)",
                          border: "1px solid rgba(16, 185, 129, 0.3)",
                          color: "#10b981",
                          padding: "3px 10px",
                          borderRadius: "6px",
                          fontSize: "11px",
                          fontWeight: "700",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px"
                        }}>
                          ⚡ UPI {item.upiApp && item.upiApp !== "UPI" ? `• ${item.upiApp}` : ""}
                        </span>
                      </td>

                      {/* Reference ID / UTR */}
                      <td style={{ padding: "12px 16px", fontFamily: "monospace", fontSize: "12px", color: "var(--text-primary)" }}>
                        {item.referenceId ? (
                          <span style={{ background: "rgba(255,255,255,0.04)", padding: "2px 6px", borderRadius: "4px" }}>
                            {item.referenceId}
                          </span>
                        ) : (
                          <span style={{ color: "var(--text-muted)" }}>-</span>
                        )}
                      </td>

                      {/* Note / Remarks */}
                      <td style={{ padding: "12px 16px", color: "var(--text-secondary)", fontSize: "12px", maxWidth: "200px" }}>
                        {item.note || item.bankName ? (
                          <div>
                            {item.note && <div>{item.note}</div>}
                            {item.bankName && <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{item.bankName}</div>}
                          </div>
                        ) : (
                          <span style={{ color: "var(--text-muted)" }}>-</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: "12px 16px", textAlign: "center" }}>
                        <div style={{ display: "inline-flex", gap: "8px" }}>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(item)}
                            title="Edit Payment"
                            style={{
                              background: "rgba(99, 102, 241, 0.1)",
                              border: "none",
                              color: "var(--primary)",
                              padding: "6px 8px",
                              borderRadius: "6px",
                              cursor: "pointer",
                              fontSize: "12px"
                            }}
                          >
                            <FaEdit />
                          </button>
                          <button
                            type="button"
                            onClick={() => { setDeleteId(item._id); setDeleteConfirmOpen(true); }}
                            title="Delete Payment"
                            style={{
                              background: "rgba(239, 68, 68, 0.1)",
                              border: "none",
                              color: "var(--danger)",
                              padding: "6px 8px",
                              borderRadius: "6px",
                              cursor: "pointer",
                              fontSize: "12px"
                            }}
                          >
                            <FaTrash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Payment Modal */}
      {editingPayment && (
        <div style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(15, 23, 42, 0.75)",
          backdropFilter: "blur(8px)",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 1000,
          padding: "20px"
        }}>
          <div style={{
            width: "100%",
            maxWidth: "520px",
            background: "var(--bg-secondary)",
            border: "1px solid var(--border-color)",
            borderRadius: "16px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.4)",
            overflow: "hidden"
          }}>
            <div style={{
              padding: "18px 24px",
              borderBottom: "1px solid var(--border-color)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "8px" }}>
                <FaEdit style={{ color: "var(--primary)" }} /> Edit Payment Record
              </h3>
              <button
                type="button"
                onClick={() => setEditingPayment(null)}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "16px" }}
              >
                <FaTimes />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: "20px 24px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "16px" }}>
                <div>
                  <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Date *
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                    style={{ width: "100%", height: "38px" }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Shop Name *
                  </label>
                  {shops.length > 0 ? (
                    <select
                      value={editShopName}
                      onChange={(e) => setEditShopName(e.target.value)}
                      required
                      style={{ width: "100%", height: "38px" }}
                    >
                      {shops.map(s => (
                        <option key={s._id} value={s.shopName}>{s.shopName}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={editShopName}
                      onChange={(e) => setEditShopName(e.target.value)}
                      required
                      style={{ width: "100%", height: "38px" }}
                    />
                  )}
                </div>

                <div>
                  <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    required
                    style={{ width: "100%", height: "38px", fontWeight: "700", color: "var(--success)" }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                    Payment Mode (માત્ર UPI) ⚡
                  </label>
                  <select
                    value={editUpiApp}
                    onChange={(e) => setEditUpiApp(e.target.value)}
                    style={{ width: "100%", height: "38px", fontWeight: "600", color: "var(--primary)" }}
                  >
                    <option value="UPI">⚡ UPI</option>
                    <option value="PhonePe">📱 PhonePe UPI</option>
                    <option value="Google Pay">🟢 Google Pay (GPay)</option>
                    <option value="Paytm">🔵 Paytm UPI</option>
                    <option value="BHIM UPI">🇮🇳 BHIM UPI</option>
                    <option value="Bank UPI">🏦 Bank UPI / NetBanking</option>
                    <option value="Other UPI">⚡ Other UPI</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  UPI Ref / UTR No. (12 Digits)
                </label>
                <input
                  type="text"
                  value={editReferenceId}
                  onChange={(e) => setEditReferenceId(e.target.value)}
                  placeholder="e.g. 412345678901 (UTR)"
                  style={{ width: "100%", height: "38px", fontFamily: "monospace" }}
                />
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                  Note / Remarks
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="e.g. Settlement for week 3"
                  style={{ width: "100%", height: "38px" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingPayment(null)}
                  style={{ height: "38px", padding: "0 16px" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                  style={{ height: "38px", padding: "0 20px", fontWeight: "700" }}
                >
                  {submitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation and Alert Modals */}
      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title="Delete Payment Entry"
        message="Are you sure you want to delete this payment record? This action cannot be undone."
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteConfirmOpen(false);
          setDeleteId(null);
        }}
        confirmText="Delete"
        cancelText="Cancel"
        type="danger"
      />

      <ConfirmModal
        isOpen={alertOpen}
        title={alertTitle}
        message={alertMessage}
        onConfirm={() => setAlertOpen(false)}
        isAlert={true}
        type="info"
      />
    </div>
  );
}

export default Payment;
