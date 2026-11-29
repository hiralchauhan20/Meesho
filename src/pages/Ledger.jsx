import { useState, useEffect, useMemo, Fragment } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
import { useSearchParams } from "react-router-dom";
import { FaPlus, FaTrash, FaEdit, FaTable, FaFileExport, FaCalendarAlt, FaTruck, FaMapMarkerAlt, FaFileInvoice, FaSearch, FaTimes, FaExclamationTriangle, FaCheckCircle, FaBoxes, FaStore, FaTag, FaExchangeAlt, FaCalculator } from "react-icons/fa";
import ConfirmModal from "../components/ConfirmModal";
import { API_URL } from "../config";
import { getPlatformStyle } from "./Shops";

const INDIA_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab",
  "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal", "Delhi", "Jammu & Kashmir", "Other UT"
];

const FILTER_PRODUCTS = [
  "Air Bra (Pack of 3)",
  "Air Bra (Pack of 6)",
  "Megical Bra (Pack of 3)",
  "Megical Bra (Pack of 6)",
  "Shapewear Black",
  "Shapewear Black (Pack of 2)",
  "Shapewear Cream",
  "Shapewear Cream (Pack of 2)",
  "Shapewear Black and Cream (Pack of 2)"
];

// No lock restriction - user can change payment status or edit/delete orders anytime
const isOrderLocked = () => false;

const calculateOrderProfit = (o) => {
  const paymentStatus = o.paymentStatus || "Pending";
  const claimAmt = o.claimAmount || 0;
  if (paymentStatus === "Pending") {
    return 0;
  }
  if (paymentStatus === "Cancel" || paymentStatus === "RTO Returned") {
    return -5;
  }

  const purchaseVal = o.purchasePrice !== undefined && o.purchasePrice !== null ? o.purchasePrice : (o.productId?.purchasePrice || 0);
  const qtyVal = o.quantity || 1;
  const totalPurchaseCost = purchaseVal * qtyVal;

  if (paymentStatus === "Wrong Return") {
    const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "")
      ? Number(o.lossAmount)
      : 0;
    if (o.claimStatus === "Approved") {
      return claimAmt - 157 - loss;
    }
    return -157 - loss;
  }
  if (paymentStatus === "Return") {
    if (o.claimStatus === "Approved") {
      return -157 + claimAmt;
    }
    return -157;
  }

  if (paymentStatus === "Exchange (1 Time)") {
    const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "")
      ? Number(o.lossAmount)
      : 0;
    if (o.claimStatus === "Approved") {
      return claimAmt - 157 - loss;
    }
    return -157 - loss;
  }

  if (paymentStatus === "Exchange (2 Times)") {
    const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "")
      ? Number(o.lossAmount)
      : 0;
    if (o.claimStatus === "Approved") {
      return claimAmt - 340 - loss;
    }
    return -340 - loss;
  }

  // Complete state: calculate profit normally
  const sellingVal = o.sellingPrice !== undefined && o.sellingPrice !== null ? o.sellingPrice : (o.productId?.sellingPrice || 0);
  const gstRate = o.gst || o.productId?.gst || 0;
  const gstAmount = (sellingVal * gstRate) / 100;
  return (sellingVal - purchaseVal - gstAmount) * qtyVal;
};



function Ledger() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialShopParam = searchParams.get("shop") || "All";
  const initialPlatformParam = searchParams.get("platform") || "All";

  const [orders, setOrders] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [products, setProducts] = useState([]);
  const [shops, setShops] = useState([]);
  const [courierList, setCourierList] = useState(["Valmo", "Xpressbees", "Shadowfax", "Delhivery"]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Search / Filter states
  const [filterShop, setFilterShop] = useState(initialShopParam);
  const [filterPlatform, setFilterPlatform] = useState(initialPlatformParam);
  const [filterProduct, setFilterProduct] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterCourier, setFilterCourier] = useState("");
  const [filterCustomerState, setFilterCustomerState] = useState("");
  const [filterOrderNo, setFilterOrderNo] = useState("");

  useEffect(() => {
    const shopParam = searchParams.get("shop");
    const platformParam = searchParams.get("platform");
    if (shopParam) {
      setFilterShop(shopParam);
    }
    if (platformParam) {
      setFilterPlatform(platformParam);
    } else if (!shopParam) {
      setFilterPlatform("All");
    }
  }, [searchParams]);

  useEffect(() => {
    if (filterShop) {
      const matched = shops.find(s =>
        (s.shopName || "").toLowerCase() === filterShop.trim().toLowerCase() &&
        (filterPlatform === "All" || (s.platform || "").toLowerCase() === filterPlatform.trim().toLowerCase())
      ) || shops.find(s => (s.shopName || "").toLowerCase() === filterShop.trim().toLowerCase());

      localStorage.setItem("currentViewingShop", JSON.stringify({
        shopName: filterShop,
        platform: matched?.platform || (filterPlatform !== "All" ? filterPlatform : "")
      }));
      window.dispatchEvent(new Event("shopChange"));
    }
  }, [filterShop, filterPlatform, shops]);

  useEffect(() => {
    if (filterShop && filterShop !== "All") {
      setShopName(filterShop);
      setPdfSelectedShop(filterShop);
      const matched = shops.find(s =>
        (s.shopName || "").toLowerCase() === filterShop.trim().toLowerCase() &&
        (filterPlatform === "All" || (s.platform || "").toLowerCase() === filterPlatform.trim().toLowerCase())
      ) || shops.find(s => (s.shopName || "").toLowerCase() === filterShop.trim().toLowerCase());

      if (matched) {
        setShopPlatform(matched.platform || "Meesho");
      }
    }
  }, [filterShop, filterPlatform, shops]);

  const currentShopInfo = useMemo(() => {
    if (!filterShop || filterShop === "All") return null;
    return shops.find(s => (s.shopName || "").toLowerCase() === filterShop.trim().toLowerCase());
  }, [filterShop, shops]);

  const currentShopStyle = useMemo(() => {
    if (!currentShopInfo) return null;
    return getPlatformStyle(currentShopInfo.platform);
  }, [currentShopInfo]);

  // Form states for fast entry
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); // Default today
  const [shopName, setShopName] = useState("HKC Collection");
  const [shopPlatform, setShopPlatform] = useState("Meesho");
  const [orderNo, setOrderNo] = useState(""); // Order ID
  const [productId, setProductId] = useState(""); // Selected Product ID
  const [productName, setProductName] = useState("");
  const [customerState, setCustomerState] = useState("Gujarat"); // India State
  const [purchasePrice, setPurchasePrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [gst, setGst] = useState("18"); // Default 18% GST
  const [courierPartner, setCourierPartner] = useState("Valmo"); // Default Valmo courier
  const [awbId, setAwbId] = useState(""); // Airway Bill / Tracking ID

  // Edit Form States
  const [editingOrder, setEditingOrder] = useState(null);
  const [editShopName, setEditShopName] = useState("HKC Collection");
  const [editShopPlatform, setEditShopPlatform] = useState("Meesho");
  const [editDate, setEditDate] = useState("");
  const [editOrderNo, setEditOrderNo] = useState("");
  const [editProductId, setEditProductId] = useState("");
  const [editProductName, setEditProductName] = useState("");
  const [editCustomerState, setEditCustomerState] = useState("Gujarat");
  const [editPurchasePrice, setEditPurchasePrice] = useState("");
  const [editSellingPrice, setEditSellingPrice] = useState("");
  const [editQuantity, setEditQuantity] = useState("1");
  const [editGst, setEditGst] = useState("18");
  const [editCourierPartner, setEditCourierPartner] = useState("Valmo");
  const [editAwbId, setEditAwbId] = useState("");
  const [editPaymentStatus, setEditPaymentStatus] = useState("Pending");
  const [editDispatchStatus, setEditDispatchStatus] = useState("Pending");
  const [editClaimStatus, setEditClaimStatus] = useState("No Claim");
  const [editClaimAmount, setEditClaimAmount] = useState("0");
  const [editLossAmount, setEditLossAmount] = useState("");

  // Exchange / Return Loss Modal States
  const [lossModalOpen, setLossModalOpen] = useState(false);
  const [lossModalOrder, setLossModalOrder] = useState(null);
  const [lossModalStatus, setLossModalStatus] = useState("Exchange (1 Time)");
  const [lossModalAmount, setLossModalAmount] = useState("");
  const [lossModalClaimStatus, setLossModalClaimStatus] = useState("No Claim");
  const [lossModalClaimAmount, setLossModalClaimAmount] = useState("0");

  // Custom Modal States
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState("Alert");
  const [alertMessage, setAlertMessage] = useState("");

  const showAlert = (message, title = "Notice") => {
    setAlertTitle(title);
    setAlertMessage(message);
    setAlertOpen(true);
  };

  // PDF Parsing states
  const [pdfParsing, setPdfParsing] = useState(false);
  const [pdfProgress, setPdfProgress] = useState("");
  const [pdfSelectedShop, setPdfSelectedShop] = useState("HKC Collection");
  const [pdfSelectedPlatform, setPdfSelectedPlatform] = useState("Meesho");
  const [parsedOrders, setParsedOrders] = useState([]);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [expandedRawText, setExpandedRawText] = useState(null);
  const [modalSelectedShopFilter, setModalSelectedShopFilter] = useState("ALL");
  const [modalPage, setModalPage] = useState(1);
  const [modalPageSize, setModalPageSize] = useState(50);
  const [batchAssignShop, setBatchAssignShop] = useState("");
  const getStateFromPincode = (pincodeStr) => {
    if (!pincodeStr || typeof pincodeStr !== "string") return null;
    const pin = parseInt(pincodeStr.replace(/\D/g, ""), 10);
    if (isNaN(pin) || pin < 110000 || pin > 999999) return null;

    const prefix2 = Math.floor(pin / 10000);
    const prefix3 = Math.floor(pin / 1000);

    if (prefix2 === 11) return "Delhi";
    if (prefix2 >= 12 && prefix2 <= 13) return "Haryana";
    if (prefix2 >= 14 && prefix2 <= 15) return "Punjab";
    if (prefix2 === 16) return "Chandigarh";
    if (prefix2 === 17) return "Himachal Pradesh";
    if (prefix2 >= 18 && prefix2 <= 19) return "Jammu & Kashmir";

    if (prefix3 >= 246 && prefix3 <= 249) return "Uttarakhand";
    if (prefix3 >= 262 && prefix3 <= 263) return "Uttarakhand";
    if (prefix2 >= 20 && prefix2 <= 28) return "Uttar Pradesh";

    if (prefix2 >= 30 && prefix2 <= 34) return "Rajasthan";
    if (prefix2 >= 36 && prefix2 <= 39) return "Gujarat";

    if (prefix3 === 403) return "Goa";
    if (prefix2 >= 40 && prefix2 <= 44) return "Maharashtra";

    if (prefix2 >= 45 && prefix2 <= 48) return "Madhya Pradesh";
    if (prefix2 === 49) return "Chhattisgarh";

    if (prefix2 === 50) return "Telangana";
    if (prefix2 >= 51 && prefix2 <= 53) return "Andhra Pradesh";

    if (prefix2 >= 56 && prefix2 <= 59) return "Karnataka";

    if (prefix2 >= 60 && prefix2 <= 64) return "Tamil Nadu";
    if (prefix2 >= 67 && prefix2 <= 69) return "Kerala";

    if (prefix3 === 744) return "Other UT";
    if (prefix2 >= 70 && prefix2 <= 74) return "West Bengal";

    if (prefix2 >= 75 && prefix2 <= 77) return "Odisha";
    if (prefix2 === 78) return "Assam";

    if (prefix3 >= 790 && prefix3 <= 792) return "Arunachal Pradesh";
    if (prefix3 >= 793 && prefix3 <= 794) return "Meghalaya";
    if (prefix3 === 795) return "Manipur";
    if (prefix3 === 796) return "Mizoram";
    if (prefix3 >= 797 && prefix3 <= 798) return "Nagaland";
    if (prefix3 === 799) return "Tripura";
    if (prefix3 === 737) return "Sikkim";

    if ((prefix2 >= 81 && prefix2 <= 83) || (prefix3 >= 814 && prefix3 <= 835)) return "Jharkhand";
    if (prefix2 >= 80 && prefix2 <= 85) return "Bihar";

    return null;
  };

  // Pre-index product catalog before parsing pages for blazing speed
  const precomputeProductCatalog = (productsList) => {
    if (!productsList || productsList.length === 0) return [];
    const cleanStr = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    return productsList.map(p => {
      const pName = p.productName || "";
      const pLower = pName.toLowerCase();
      const normPName = cleanStr(pName);
      const isMegical = /\b(?:megical|magical|magic)\b/i.test(pLower);
      const isNetBra = /\bnet\b/i.test(pLower);
      const isAirBra = /\bair\b/i.test(pLower);
      const isShapewear = /\bshapewear\b/i.test(pLower);

      let packNum = null;
      const packMatch = pLower.match(/\bpack\s*(?:of)?\s*([1-6])\b/i);
      if (packMatch) {
        packNum = parseInt(packMatch[1], 10);
      } else if (/\b6\s*(?:pk|pcs?)\b/i.test(pLower)) packNum = 6;
      else if (/\b5\s*(?:pk|pcs?)\b/i.test(pLower)) packNum = 5;
      else if (/\b4\s*(?:pk|pcs?)\b/i.test(pLower)) packNum = 4;
      else if (/\b3\s*(?:pk|pcs?)\b/i.test(pLower)) packNum = 3;
      else if (/\b2\s*(?:pk|pcs?)\b/i.test(pLower)) packNum = 2;
      else if (/\b1\s*(?:pk|pcs?)\b/i.test(pLower)) packNum = 1;

      const pSizeMatch = pName.match(/\b(28|30|32|34|36|38|40)\s*([ABab])\b/i) || pName.match(/\b(28|30|32|34|36|38|40)([ABab])\b/i);
      const pSize = pSizeMatch ? `${pSizeMatch[1]}${pSizeMatch[2].toUpperCase()}` : null;
      
      const pHasRuby = /\b(?:ruby|ruby\s*red|wine)\b/i.test(pLower);
      const pHasDarkPink = /\b(?:dark\s*pink|darkpink|dpk)\b/i.test(pLower);
      const pHasLightPink = /\b(?:light\s*pink|lightpink|lpk)\b/i.test(pLower);
      const pHasCream = /\b(?:cream|crm|c\s*ream|beige|brige|skin|nude)\b/i.test(pLower);
      const pHasBlack = /\b(?:black|blk)\b/i.test(pLower);
      const pHasRed = /\bred\b/i.test(pLower) && !pHasRuby;
      const tokens = pLower.split(/[^a-z0-9]+/).filter(t => t.length > 1 && !["pack", "of", "the", "and", "in", "bra"].includes(t));
      return {
        product: p,
        pName,
        pLower,
        normPName,
        isMegical,
        isNetBra,
        isAirBra,
        isShapewear,
        packNum,
        pSize,
        pHasRuby,
        pHasDarkPink,
        pHasLightPink,
        pHasCream,
        pHasBlack,
        pHasRed,
        tokens
      };
    });
  };

  // Helper matching functions for PDF Label Import
  const autoMatchProduct = (text, catalogOrProducts) => {
    if (!catalogOrProducts || catalogOrProducts.length === 0 || !text) return null;

    const catalog = catalogOrProducts[0]?.normPName !== undefined
      ? catalogOrProducts
      : precomputeProductCatalog(catalogOrProducts);

    const pageLower = text.toLowerCase();
    const cleanStr = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const normPage = cleanStr(pageLower);

    // 1. Direct exact match (only if entire normalized string matches)
    for (const item of catalog) {
      if (item.normPName && normPage === item.normPName) {
        return item.product;
      }
    }

    // 2. Extract Key Features from Label Text:
    // (A) Product Family
    const isMegical = /\b(?:megical|magical|magic)\b/i.test(pageLower);
    const isNetBra = /\b(?:net\s*bra|netbra|net)\b/i.test(pageLower) || /\bnb\b/i.test(pageLower);
    const isShapewear = /\b(?:shapewear|shape\s*wear|tummy|slimming\s*panties|waist\s*shaper|tucker)\b/i.test(pageLower);
    const isAirBra = !isMegical && !isNetBra && !isShapewear && (/\b(?:air\s*bra|airbra|sports?\s*bra|cotton\s*full\s*coverage)\b/i.test(pageLower) || /\bab\b/i.test(pageLower));

    // (B) Extract Parenthesized / Combo Color Counts
    const comboColorCounts = {};
    let comboItemCount = 0;

    const recognizedColors = [
      { key: "ruby", regex: /\b(?:ruby|ruby\s*red|wine)\b/i },
      { key: "darkpink", regex: /\b(?:dark\s*pink|darkpink|dpk)\b/i },
      { key: "lightpink", regex: /\b(?:light\s*pink|lightpink|lpk)\b/i },
      { key: "cream", regex: /\b(?:cream|crm|c\s*ream|beige|brige|skin|nude)\b/i },
      { key: "black", regex: /\b(?:black|blk)\b/i },
      { key: "red", regex: /\b(?:red)\b/i, exclude: /\b(?:ruby|wine)\b/i },
      { key: "white", regex: /\b(?:white)\b/i },
      { key: "grey", regex: /\b(?:grey|gray)\b/i }
    ];

    const parenMatches = [...pageLower.matchAll(/\(([^)]+)\)|\[([^\]]+)\]/g)];
    for (const match of parenMatches) {
      const inside = match[1] || match[2] || "";
      const parts = inside.split(/[+\/,]|(?:\band\b)|(?:\s*-\s*)/).map(p => p.trim().toLowerCase()).filter(Boolean);

      let foundInParen = 0;
      for (const part of parts) {
        for (const col of recognizedColors) {
          if (col.regex.test(part) && (!col.exclude || !col.exclude.test(part))) {
            comboColorCounts[col.key] = (comboColorCounts[col.key] || 0) + 1;
            foundInParen++;
            break;
          }
        }
      }
      if (foundInParen > 1) {
        comboItemCount = Math.max(comboItemCount, foundInParen);
      }
    }

    // Direct text fallback for combo patterns like "cream + cream" or "black + black" if not in brackets
    if (!comboItemCount) {
      if (/\b(?:cream|crm|c\s*ream|beige|brige)\s*\+\s*(?:cream|crm|c\s*ream|beige|brige)\b/i.test(pageLower)) {
        comboColorCounts["cream"] = (comboColorCounts["cream"] || 0) + 2;
        comboItemCount = 2;
      } else if (/\b(?:black|blk)\s*\+\s*(?:black|blk)\b/i.test(pageLower)) {
        comboColorCounts["black"] = (comboColorCounts["black"] || 0) + 2;
        comboItemCount = 2;
      } else if (
        /\b(?:black|blk)\s*(?:\+|and|&)\s*(?:cream|crm|c\s*ream|beige|brige)\b/i.test(pageLower) ||
        /\b(?:cream|crm|c\s*ream|beige|brige)\s*(?:\+|and|&)\s*(?:black|blk)\b/i.test(pageLower)
      ) {
        comboColorCounts["black"] = (comboColorCounts["black"] || 0) + 1;
        comboColorCounts["cream"] = (comboColorCounts["cream"] || 0) + 1;
        comboItemCount = 2;
      }
    }

    // (C) Pack Count
    let extractedPack = null;
    if (/\b(?:pack\s*(?:of)?\s*6|6\s*(?:pack|pk|pcs|pc|set))\b/i.test(pageLower) || /\b6pk\b/i.test(pageLower)) {
      extractedPack = 6;
    } else if (/\b(?:pack\s*(?:of)?\s*5|5\s*(?:pack|pk|pcs|pc|set))\b/i.test(pageLower) || /\b5pk\b/i.test(pageLower)) {
      extractedPack = 5;
    } else if (/\b(?:pack\s*(?:of)?\s*4|4\s*(?:pack|pk|pcs|pc|set))\b/i.test(pageLower) || /\b4pk\b/i.test(pageLower)) {
      extractedPack = 4;
    } else if (/\b(?:pack\s*(?:of)?\s*3|3\s*(?:pack|pk|pcs|pc|set))\b/i.test(pageLower) || /\b3pk\b/i.test(pageLower)) {
      extractedPack = 3;
    } else if (/\b(?:pack\s*(?:of)?\s*2|2\s*(?:pack|pk|pcs|pc|set))\b/i.test(pageLower) || /\b2pk\b/i.test(pageLower)) {
      extractedPack = 2;
    } else if (/\b(?:pack\s*(?:of)?\s*1|1\s*(?:pack|pk|pcs|pc|set))\b/i.test(pageLower) || /\b1pk\b/i.test(pageLower)) {
      extractedPack = 1;
    } else if (comboItemCount >= 1) {
      extractedPack = comboItemCount;
    }

    // (D) Size & Cup
    let extractedSize = null;
    const sizeMatch = pageLower.match(/\b(28|30|32|34|36|38|40)\s*([a-d])\b/i) || pageLower.match(/\b(28|30|32|34|36|38|40)([a-d])\b/i);
    if (sizeMatch) {
      extractedSize = `${sizeMatch[1]}${sizeMatch[2].toUpperCase()}`;
    } else {
      const explicitSizeMatch = pageLower.match(/\bsize\s*[:\-]?\s*([234][08246])\b/i);
      if (explicitSizeMatch) {
        extractedSize = explicitSizeMatch[1];
      }
    }

    // (E) Color clues on page/label
    const hasRuby = (comboColorCounts["ruby"] || 0) > 0 || /\b(?:ruby|ruby\s*red|wine)\b/i.test(pageLower);
    const hasDarkPink = (comboColorCounts["darkpink"] || 0) > 0 || /\b(?:dark\s*pink|darkpink|dpk)\b/i.test(pageLower);
    const hasLightPink = (comboColorCounts["lightpink"] || 0) > 0 || /\b(?:light\s*pink|lightpink|lpk)\b/i.test(pageLower);
    const hasCream = (comboColorCounts["cream"] || 0) > 0 || /\b(?:cream|crm|c\s*ream|beige|brige|skin|nude)\b/i.test(pageLower);
    const hasBlack = (comboColorCounts["black"] || 0) > 0 || /\b(?:black|blk)\b/i.test(pageLower);
    const hasRed = ((comboColorCounts["red"] || 0) > 0 || /\b(?:red)\b/i.test(pageLower)) && !hasRuby;

    const creamCount = comboColorCounts["cream"] || (hasCream ? 1 : 0);
    const blackCount = comboColorCounts["black"] || (hasBlack ? 1 : 0);

    // Score each precomputed product
    let scoredCandidates = [];

    for (const item of catalog) {
      let score = 0;

      // 1. Check Family
      if (isMegical) {
        if (item.isMegical) score += 200;
        else score -= 1000;
      } else if (isNetBra) {
        if (item.isNetBra) score += 200;
        else score -= 1000;
      } else if (isShapewear) {
        if (item.isShapewear) score += 200;
        else score -= 1000;
      } else if (isAirBra) {
        if (item.isAirBra) score += 200;
        else score -= 1000;
      }

      if (item.isNetBra && !isNetBra && !extractedSize) {
        score -= 500;
      }

      // 2. Net Bra Specific Precision Matching
      if (isNetBra && item.isNetBra) {
        if (extractedPack && item.packNum) {
          if (extractedPack === item.packNum) {
            score += 350;
          } else {
            score -= 800; // Pack count mismatch!
          }
        }

        const labelColors = { ruby: hasRuby, darkpink: hasDarkPink, lightpink: hasLightPink, cream: hasCream, black: hasBlack, red: hasRed };
        const prodColors = { ruby: item.pHasRuby, darkpink: item.pHasDarkPink, lightpink: item.pHasLightPink, cream: item.pHasCream, black: item.pHasBlack, red: item.pHasRed };

        for (const col of ["ruby", "darkpink", "lightpink", "cream", "black", "red"]) {
          if (labelColors[col] && prodColors[col]) {
            score += 150; // Exact color match
          } else if (!labelColors[col] && prodColors[col]) {
            score -= 100; // Product has extra color
          } else if (labelColors[col] && !prodColors[col]) {
            score -= 250; // Product lacks requested color
          }
        }
      }

      // 3. General Pack Count check for other items
      if (!isNetBra) {
        if (extractedPack === 6) {
          if (item.packNum === 6) score += 100;
          else if (item.packNum === 3 || item.packNum === 2) score -= 500;
        } else if (extractedPack === 3) {
          if (item.packNum === 3) score += 100;
          else if (item.packNum === 6 || item.packNum === 2) score -= 500;
        } else if (extractedPack === 2) {
          if (item.packNum === 2) score += 100;
          else if (item.packNum === 6 || item.packNum === 3) score -= 500;
        }
      }

      // 4. Check Size & Cup
      if (extractedSize) {
        if (item.pSize === extractedSize) {
          score += 200;
        } else if (item.pSize) {
          score -= 1000;
        }
      } else if (item.pSize) {
        score -= 100;
      }

      // 5. Precise Shapewear Color & Pack Matching
      if (isShapewear) {
        const pHasBoth = item.pHasBlack && item.pHasCream;

        if (creamCount >= 2 && blackCount === 0) {
          if (item.pHasCream && !item.pHasBlack && item.pPack2) {
            score += 600;
          } else if (item.pHasCream && !item.pHasBlack && !item.pPack2) {
            score -= 300;
          } else {
            score -= 1000;
          }
        } else if (blackCount >= 2 && creamCount === 0) {
          if (item.pHasBlack && !item.pHasCream && item.pPack2) {
            score += 600;
          } else if (item.pHasBlack && !item.pHasCream && !item.pPack2) {
            score -= 300;
          } else {
            score -= 1000;
          }
        } else if (creamCount >= 1 && blackCount >= 1) {
          if (pHasBoth) {
            score += 600;
          } else {
            score -= 800;
          }
        } else if (creamCount === 1 && blackCount === 0) {
          if (item.pHasCream && !item.pHasBlack) {
            score += extractedPack === 2 ? (item.pPack2 ? 500 : -200) : (item.pPack2 ? -300 : 500);
          } else {
            score -= 1000;
          }
        } else if (blackCount === 1 && creamCount === 0) {
          if (item.pHasBlack && !item.pHasCream) {
            score += extractedPack === 2 ? (item.pPack2 ? 500 : -200) : (item.pPack2 ? -300 : 500);
          } else {
            score -= 1000;
          }
        }
      }

      // General token overlap
      for (const tok of item.tokens) {
        if (pageLower.includes(tok)) {
          score += 10;
        }
      }

      if (score > 50) {
        scoredCandidates.push({ product: item.product, score });
      }
    }

    scoredCandidates.sort((a, b) => b.score - a.score);

    if (scoredCandidates.length > 0) {
      return scoredCandidates[0].product;
    }

    return null;
  };

  const extractCourierPartner = (text) => {
    const t = text.toLowerCase().replace(/\s+/g, "");
    for (const c of courierList) {
      const cClean = c.toLowerCase().replace(/\s+/g, "");
      if (t.includes(cClean)) return c;
    }
    if (t.includes("delhivery")) return "Delhivery";
    if (t.includes("shadowfax")) return "Shadowfax";
    if (t.includes("xpressbees") || t.includes("expressbees")) return "Xpressbees";
    if (t.includes("ecomexpress") || t.includes("ecom")) return "Ecom Express";
    if (t.includes("ekart")) return "Ekart";
    if (t.includes("valmo")) return "Valmo";
    return courierList[0] || "Valmo";
  };

  const extractCustomerState = (text, statesList = INDIA_STATES) => {
    if (!text) return "Gujarat";

    // 1. Separate customer section from seller return section
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    let customerLines = [];
    let isReturnSection = false;

    for (const line of lines) {
      if (/if\s*undelivered|return\s*to|sold\s*by|seller\s*details/i.test(line)) {
        isReturnSection = true;
      }
      if (!isReturnSection) {
        customerLines.push(line);
      }
    }

    const customerText = customerLines.length > 0 ? customerLines.join("\n") : text;

    const stateRegexes = [
      { state: "Andhra Pradesh", regex: /\b(?:andhra\s*pradesh|andhra|\bap\b)\b/i },
      { state: "Arunachal Pradesh", regex: /\b(?:arunachal\s*pradesh|arunachal)\b/i },
      { state: "Assam", regex: /\b(?:assam|\bas\b)\b/i },
      { state: "Bihar", regex: /\b(?:bihar|\bbr\b)\b/i },
      { state: "Chandigarh", regex: /\b(?:chandigarh|\bch\b)\b/i },
      { state: "Chhattisgarh", regex: /\b(?:chhattisgarh|chhatisgarh|chattisgarh|\bcg\b|\bct\b)\b/i },
      { state: "Goa", regex: /\b(?:goa|\bga\b)\b/i },
      { state: "Gujarat", regex: /\b(?:gujarat|\bgj\b)\b/i },
      { state: "Haryana", regex: /\b(?:haryana|\bhr\b)\b/i },
      { state: "Himachal Pradesh", regex: /\b(?:himachal\s*pradesh|himachal|\bhp\b)\b/i },
      { state: "Jharkhand", regex: /\b(?:jharkhand|\bjh\b)\b/i },
      { state: "Karnataka", regex: /\b(?:karnataka|\bka\b)\b/i },
      { state: "Kerala", regex: /\b(?:kerala|\bkl\b)\b/i },
      { state: "Madhya Pradesh", regex: /\b(?:madhya\s*pradesh|\bmp\b)\b/i },
      { state: "Maharashtra", regex: /\b(?:maharashtra|\bmh\b)\b/i },
      { state: "Manipur", regex: /\b(?:manipur|\bmn\b)\b/i },
      { state: "Meghalaya", regex: /\b(?:meghalaya|\bml\b)\b/i },
      { state: "Mizoram", regex: /\b(?:mizoram|\bmz\b)\b/i },
      { state: "Nagaland", regex: /\b(?:nagaland|\bnl\b)\b/i },
      { state: "Odisha", regex: /\b(?:odisha|orissa|\bod\b|\bor\b)\b/i },
      { state: "Punjab", regex: /\b(?:punjab|\bpb\b)\b/i },
      { state: "Rajasthan", regex: /\b(?:rajasthan|\brj\b)\b/i },
      { state: "Sikkim", regex: /\b(?:sikkim|\bsk\b)\b/i },
      { state: "Tamil Nadu", regex: /\b(?:tamil\s*nadu|tamilnadu|\btn\b)\b/i },
      { state: "Telangana", regex: /\b(?:telangana|telengana|\bts\b)\b/i },
      { state: "Tripura", regex: /\b(?:tripura|\btr\b)\b/i },
      { state: "Uttar Pradesh", regex: /\b(?:uttar\s*pradesh|\bup\b)\b/i },
      { state: "Uttarakhand", regex: /\b(?:uttarakhand|uttaranchal|\buk\b|\but\b)\b/i },
      { state: "West Bengal", regex: /\b(?:west\s*bengal|bengal|\bwb\b)\b/i },
      { state: "Delhi", regex: /\b(?:delhi|new\s*delhi|\bdl\b)\b/i },
      { state: "Jammu & Kashmir", regex: /\b(?:jammu\s*&?\s*kashmir|kashmir|jammu|\bjk\b)\b/i }
    ];

    // 2. Look for explicit "State: [Name]"
    const stateFieldMatch = customerText.match(/(?:state|state\s*code|destination\s*state)\s*[:\-\s]*([a-zA-Z\s&]+)/i);
    if (stateFieldMatch && stateFieldMatch[1]) {
      const rawState = stateFieldMatch[1].trim();
      for (const item of stateRegexes) {
        if (item.regex.test(rawState)) {
          return item.state;
        }
      }
    }

    // 3. Look for 6-digit destination pincode in the customer section
    const pincodeMatches = customerText.match(/\b([1-9][0-9]{5})\b/g) || [];
    const destPincodes = pincodeMatches.filter(p => p !== "394107");
    if (destPincodes.length > 0) {
      const pinState = getStateFromPincode(destPincodes[0]);
      if (pinState) {
        return pinState;
      }
    }

    // 4. Match full state names with word boundaries in customer lines
    for (const item of stateRegexes) {
      if (item.regex.test(customerText)) {
        return item.state;
      }
    }

    // 5. Look for any 6-digit pincode in the entire page text (excluding 394107)
    const allPins = (text.match(/\b([1-9][0-9]{5})\b/g) || []).filter(p => p !== "394107");
    if (allPins.length > 0) {
      const pinState = getStateFromPincode(allPins[0]);
      if (pinState) {
        return pinState;
      }
    }

    // 6. Non-Gujarat state in full text fallback
    for (const item of stateRegexes) {
      if (item.state !== "Gujarat" && item.regex.test(text)) {
        return item.state;
      }
    }

    if (stateRegexes.find(i => i.state === "Gujarat").regex.test(text)) {
      return "Gujarat";
    }

    return "Gujarat";
  };

  const extractShopName = (text = "", shopsList = [], fileName = "") => {
    // 1. First check if file name directly contains a shop name
    if (fileName && shopsList && shopsList.length > 0) {
      const cleanFileName = fileName.toLowerCase().replace(/[^a-z0-9]/g, "");
      const sortedShops = [...shopsList].sort((a, b) => (b.shopName || "").length - (a.shopName || "").length);
      for (const s of sortedShops) {
        if (!s.shopName) continue;
        const cleanShop = s.shopName.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (cleanShop.length >= 3 && cleanFileName.includes(cleanShop)) {
          return s.shopName;
        }
      }
    }

    if (!text) return "";
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

    // 2. Search return-to / sold-by lines
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const inlineMatch = line.match(/(?:if\s*undelivered,?\s*return\s*to|return\s*to|sold\s*by|seller\s*details)[:\s\-]+(.+)/i);
      if (inlineMatch && inlineMatch[1].trim()) {
        const candidate = inlineMatch[1].trim().replace(/^[:\-\s]+/, "").split(/[,;\n]/)[0].trim();
        if (candidate) {
          const matched = shopsList.find(s => (s.shopName || "").toLowerCase() === candidate.toLowerCase());
          if (matched) return matched.shopName;
          const looseMatch = shopsList.find(s => {
            const sClean = (s.shopName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            const cClean = candidate.toLowerCase().replace(/[^a-z0-9]/g, "");
            return sClean && cClean && (sClean.includes(cClean) || cClean.includes(sClean));
          });
          if (looseMatch) return looseMatch.shopName;
          return candidate;
        }
      }
      if (/^(?:if\s*undelivered,?\s*return\s*to|return\s*to|sold\s*by|seller\s*details)[:\s\-]?$/i.test(line)) {
        if (i + 1 < lines.length) {
          const candidate = lines[i + 1].trim().split(/[,;\n]/)[0].trim();
          if (candidate && !candidate.toLowerCase().startsWith("if undelivered") && !candidate.toLowerCase().startsWith("return to")) {
            const matched = shopsList.find(s => (s.shopName || "").toLowerCase() === candidate.toLowerCase());
            if (matched) return matched.shopName;
            const looseMatch = shopsList.find(s => {
              const sClean = (s.shopName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
              const cClean = candidate.toLowerCase().replace(/[^a-z0-9]/g, "");
              return sClean && cClean && (sClean.includes(cClean) || cClean.includes(sClean));
            });
            if (looseMatch) return looseMatch.shopName;
            return candidate;
          }
        }
      }
    }

    // 3. Fallback: check if any known shop name is present in label text
    const sortedShops = [...shopsList].sort((a, b) => (b.shopName || "").length - (a.shopName || "").length);
    for (const s of sortedShops) {
      if (s.shopName && s.shopName.trim()) {
        const cleanS = s.shopName.toLowerCase().replace(/[^a-z0-9]/g, "");
        const cleanT = text.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (cleanS.length >= 3 && cleanT.includes(cleanS)) {
          return s.shopName;
        }
      }
    }
    return "";
  };

  const extractOrderNo = (text) => {
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

    const ensureSuffix = (val) => {
      if (!val) return "";
      return val.includes("_") ? val : `${val}_1`;
    };

    // 1. Look for explicit "Order No." or "Purchase Order No." line
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Check line itself having "Order No. 32998..." or "Purchase Order No. 32998..."
      const matchInline = line.match(/(?:purchase\s*order\s*no\.?|order\s*no\.?|order\s*id)\s*[:\s\-]*([0-9]{15,19}(?:_\d+)?)/i);
      if (matchInline && matchInline[1]) {
        return ensureSuffix(matchInline[1]);
      }

      // Check if current line is "Order No." or "Purchase Order No."
      if (/^(?:purchase\s*order\s*no\.?|order\s*no\.?|order\s*id)[:\s\-]?$/i.test(line)) {
        for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
          const nextClean = lines[j].replace(/\s+/g, "");
          const nextMatch = nextClean.match(/(3\d{14,18}(?:_\d+)?)/);
          if (nextMatch) {
            return ensureSuffix(nextMatch[1]);
          }
        }
      }
    }

    // 2. Search each line individually for 18-digit Meesho order numbers (e.g. 329987429074634816_1 or 329987429074634816)
    for (const line of lines) {
      const clean = line.replace(/\s+/g, "");
      const m = clean.match(/(3\d{17}(?:_\d+)?)/);
      if (m) return ensureSuffix(m[1]);
    }

    // 3. Search each line individually for any 15-18 digit number starting with 3
    for (const line of lines) {
      const clean = line.replace(/\s+/g, "");
      const m = clean.match(/(3\d{14,17}(?:_\d+)?)/);
      if (m) return ensureSuffix(m[1]);
    }

    return "";
  };

  const extractAwbId = (text, orderNo, courier) => {
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    const orderBase = (orderNo || "").split("_")[0];

    const isValidAwb = (val) => {
      if (!val) return false;
      const clean = val.replace(/\s+/g, "");
      if (!clean) return false;
      if (clean === orderNo || clean === orderBase || (orderBase && clean.includes(orderBase)) || (orderBase && orderBase.includes(clean))) return false;
      if (clean.includes("394107") || clean.includes("4512757")) return false; // Return code / facility code
      if (/^[6-9]\d{9}$/.test(clean)) return false; // 10-digit Indian mobile number
      if (/^\d{6}$/.test(clean)) return false; // 6-digit Indian pincode
      if (clean.length < 8) return false;
      const lower = clean.toLowerCase();
      if (lower.includes("invoice") || lower.includes("order") || lower.includes("logistics") || lower.includes("reverse") || lower.includes("charge")) return false;
      return true;
    };

    // 1. Explicit keywords in lines: AWB / Tracking No / Waybill
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(/\b(?:awb(?:\s*no\.?)?|tracking\s*(?:no\.?|id)|waybill)\b\s*[:\s\-]*([a-zA-Z0-9_\-\/]+)/i);
      if (match && isValidAwb(match[1])) {
        return match[1];
      }
    }

    // 2. Specific carrier formats:
    // Valmo: VL followed by 10-15 digits
    for (const line of lines) {
      const clean = line.replace(/\s+/g, "");
      const m = clean.match(/(VL\d{10,15})/i);
      if (m && isValidAwb(m[1])) return m[1].toUpperCase();
    }

    // Shadowfax: SF followed by digits + chars (e.g. SF4000508476FPL)
    for (const line of lines) {
      const clean = line.replace(/\s+/g, "");
      const m = clean.match(/(SF[a-zA-Z0-9]{10,16})/i);
      if (m && isValidAwb(m[1])) return m[1].toUpperCase();
    }

    // Delhivery / Xpressbees / Ecom Waybills:
    // Pure 12-to-16 digit numbers on their own line (like 1490841081343832 or 134096137723799)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const clean = line.replace(/\s+/g, "");
      if (/^\d{12,16}$/.test(clean) && isValidAwb(clean)) {
        return clean;
      }
    }

    // Alphanumeric AWB (e.g. standard tracking codes with digits and chars)
    for (const line of lines) {
      const clean = line.replace(/\s+/g, "");
      const m = clean.match(/\b([a-zA-Z0-9]{12,16})\b/);
      if (m && isValidAwb(m[1]) && /\d{6,}/.test(m[1])) {
        return m[1];
      }
    }

    return "";
  };

  const extractQuantity = (text) => {
    const match = text.match(/qty\s*[:\s\-]*([0-9]+)/i) || text.match(/quantity\s*[:\s\-]*([0-9]+)/i);
    if (match && match[1]) {
      const qty = parseInt(match[1], 10);
      if (!isNaN(qty) && qty > 0) {
        return qty;
      }
    }
    return 1;
  };

  const extractOrderDate = (text) => {
    const normalized = text.replace(/\s*([\.\-\/])\s*/g, "$1");
    const lines = normalized.split("\n").map(l => l.trim()).filter(Boolean);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const dateMatchInline = line.match(/(?:order\s*date|invoice\s*date|date)[:\s\-]*\b(\d{1,2})[\.\-\/](\d{1,2})[\.\-\/](\d{4})\b/i);
      if (dateMatchInline) {
        const [_, day, month, year] = dateMatchInline;
        return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      }

      if (/^(?:order\s*date|invoice\s*date|date)$/i.test(line)) {
        for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
          const nextMatch = lines[j].match(/\b(\d{1,2})[\.\-\/](\d{1,2})[\.\-\/](\d{4})\b/);
          if (nextMatch) {
            const [_, day, month, year] = nextMatch;
            return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
          }
        }
      }
    }

    const generalMatch = normalized.match(/\b(\d{1,2})[\.\-\/](\d{1,2})[\.\-\/](\d{4})\b/);
    if (generalMatch) {
      const [_, day, month, year] = generalMatch;
      return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    }

    return new Date().toISOString().slice(0, 10);
  };

  const extractSize = (text) => {
    if (!text || typeof text !== "string") return "";
    const cleanText = text.replace(/\r/g, "");
    const lines = cleanText.split("\n").map(l => l.trim()).filter(Boolean);

    // 1. Explicit Size keyword: "Size: 32", "Size : 32A", "Size:34B", "Size - 36"
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(/\bsize\s*[:\-]?\s*([234][08246])\s*([a-d])?\b/i);
      if (match) {
        return `${match[1]}${match[2] ? match[2].toUpperCase() : ""}`;
      }
      // "Size" on one line, number on next line
      if (/^size\s*[:\-]?$/i.test(line) && i + 1 < lines.length) {
        const nextMatch = lines[i + 1].match(/\b([234][08246])\s*([a-d])?\b/i);
        if (nextMatch) {
          return `${nextMatch[1]}${nextMatch[2] ? nextMatch[2].toUpperCase() : ""}`;
        }
      }
    }

    // 2. Chest size with Cup anywhere in text: e.g. 32A, 34B, 36A, 38B, 40A, 28A, 30B
    const withCupMatch = cleanText.match(/\b(28|30|32|34|36|38|40)\s*([A-Da-d])\b/);
    if (withCupMatch) {
      return `${withCupMatch[1]}${withCupMatch[2].toUpperCase()}`;
    }

    // 3. Size in SKU line: SKU / Item: ...-32 or ..._34
    for (const line of lines) {
      if (/sku|item|product|description/i.test(line)) {
        const skuMatch = line.match(/[_\-\s](28|30|32|34|36|38|40)(?:[_\-\s]|$)/);
        if (skuMatch) {
          return skuMatch[1];
        }
      }
    }

    // 4. Any standalone chest size number on its own line: 28, 30, 32, 34, 36, 38, 40
    for (const line of lines) {
      const lineMatch = line.match(/\b(28|30|32|34|36|38|40)\b/);
      if (lineMatch) {
        const noSpaces = line.replace(/\s+/g, "");
        if (!/^\d{6}$/.test(noSpaces) && !/3\d{14,}/.test(noSpaces)) {
          return lineMatch[1];
        }
      }
    }

    return "";
  };

  const handlePdfUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setPdfParsing(true);
    setPdfProgress(`Preparing ${files.length} PDF file(s) for extraction...`);

    // Allow UI to render the progress state
    await new Promise(r => setTimeout(r, 20));

    try {
      const parsedRows = [];
      const precomputedCatalog = precomputeProductCatalog(products);

      // Pre-build sets for O(1) instantaneous duplicate checks
      const existingOrderNos = new Set(orders.map(o => (o.orderNo || "").trim()).filter(Boolean));
      const existingAwbIds = new Set(orders.map(o => (o.awbId || "").trim()).filter(Boolean));
      const currentBatchOrderNos = new Set();
      const currentBatchAwbIds = new Set();

      const totalFiles = files.length;
      let totalPagesScanned = 0;

      for (let fIdx = 0; fIdx < totalFiles; fIdx++) {
        const file = files[fIdx];
        let fileShop = extractShopName("", shops, file.name);

        setPdfProgress(`Reading File ${fIdx + 1} of ${totalFiles} (${file.name})... [${parsedRows.length} labels found]`);

        let arrayBuffer;
        try {
          arrayBuffer = await file.arrayBuffer();
        } catch (err) {
          console.error(`Failed to read buffer: ${file.name}`, err);
          continue;
        }

        let pdf;
        try {
          pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        } catch (err) {
          console.error(`Failed to parse PDF: ${file.name}`, err);
          continue;
        }

        const totalPages = pdf.numPages;
        totalPagesScanned += totalPages;

        for (let i = 1; i <= totalPages; i++) {
          if (i === 1 || i % 8 === 0 || i === totalPages) {
            setPdfProgress(`File ${fIdx + 1}/${totalFiles} (${file.name}): page ${i}/${totalPages} — Extracted ${parsedRows.length} orders...`);
            // Yield execution to keep the browser responsive for 100+ files
            await new Promise(r => setTimeout(r, 0));
          }

          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const textItems = textContent.items.map(item => item.str);
          const pageText = textItems.join("\n");

          if (!pageText.trim()) continue;

          // Check shop name on this page / file
          let pageShop = extractShopName(pageText, shops, file.name);
          if (pageShop) {
            if (!fileShop) fileShop = pageShop;
          } else if (fileShop) {
            pageShop = fileShop;
          } else {
            pageShop = pdfSelectedShop || (shops[0] ? shops[0].shopName : "HKC Collection");
          }

          const matchedShopObj = shops.find(s => (s.shopName || "").toLowerCase() === (pageShop || "").toLowerCase());
          const pagePlatform = matchedShopObj ? (matchedShopObj.platform || "Meesho") : "Meesho";

          const orderNoMatch = extractOrderNo(pageText);
          const courier = extractCourierPartner(pageText);
          const awbIdMatch = extractAwbId(pageText, orderNoMatch, courier);
          const state = extractCustomerState(pageText, INDIA_STATES);
          const qty = extractQuantity(pageText);
          const dateMatch = extractOrderDate(pageText);
          const sizeMatch = extractSize(pageText);

          const matchedP = autoMatchProduct(pageText, precomputedCatalog);

          let finalProductName = matchedP ? matchedP.productName : "";
          if (matchedP && sizeMatch) {
            const isNet = /\bnet\b/i.test(matchedP.productName);
            if (isNet && !matchedP.productName.includes(sizeMatch)) {
              finalProductName = `${matchedP.productName} ${sizeMatch}`;
            }
          }

          const isDuplicateInCurrentUpload = (orderNoMatch && currentBatchOrderNos.has(orderNoMatch.trim())) ||
                                             (awbIdMatch && currentBatchAwbIds.has(awbIdMatch.trim()));
          const isDuplicateOrder = orderNoMatch && (existingOrderNos.has(orderNoMatch.trim()) || currentBatchOrderNos.has(orderNoMatch.trim()));
          const isDuplicateAwb = awbIdMatch && (existingAwbIds.has(awbIdMatch.trim()) || currentBatchAwbIds.has(awbIdMatch.trim()));

          if (orderNoMatch) currentBatchOrderNos.add(orderNoMatch.trim());
          if (awbIdMatch) currentBatchAwbIds.add(awbIdMatch.trim());

          parsedRows.push({
            tempId: `parsed-${fIdx}-${i}-${Date.now()}-${Math.random()}`,
            pageNum: i,
            fileName: file.name,
            shopName: pageShop,
            shopPlatform: pagePlatform,
            date: dateMatch,
            orderNo: orderNoMatch,
            awbId: awbIdMatch,
            courierPartner: courier,
            customerState: state,
            size: sizeMatch,
            quantity: String(qty),
            gst: matchedP ? String(matchedP.gst) : "18",
            productId: matchedP ? matchedP._id : "",
            productName: finalProductName,
            purchasePrice: matchedP ? String(matchedP.purchasePrice) : "",
            sellingPrice: matchedP ? String(matchedP.sellingPrice) : "",
            pageText: pageText,
            isDuplicate: isDuplicateOrder || isDuplicateAwb,
            duplicateReason: isDuplicateOrder && isDuplicateAwb
              ? "Duplicate Order ID & Tracking ID"
              : isDuplicateOrder
                ? "Duplicate Order ID"
                : isDuplicateAwb
                  ? "Duplicate Tracking ID (AWB)"
                  : ""
          });
        }
      }

      if (parsedRows.length === 0) {
        throw new Error("Could not find any readable text/shipping labels in the selected PDF files. Please ensure they are standard digital Meesho shipping label PDFs.");
      }

      setParsedOrders(parsedRows);
      setModalSelectedShopFilter("ALL");
      setModalPage(1);
      setPreviewModalOpen(true);
    } catch (err) {
      showAlert(err.message, "Parsing Error");
    } finally {
      setPdfParsing(false);
      setPdfProgress("");
      e.target.value = "";
    }
  };

  const handleParsedProductChange = (tempId, pId) => {
    const matchedP = products.find(p => p._id === pId);
    setParsedOrders(prev => prev.map(item => {
      if (item.tempId === tempId) {
        let finalPName = matchedP ? matchedP.productName : "";
        if (matchedP && item.size && /\bnet\b/i.test(matchedP.productName) && !matchedP.productName.includes(item.size)) {
          finalPName = `${matchedP.productName} ${item.size}`;
        }
        return {
          ...item,
          productId: pId,
          productName: finalPName,
          purchasePrice: matchedP ? String(matchedP.purchasePrice) : "",
          sellingPrice: matchedP ? String(matchedP.sellingPrice) : "",
          gst: matchedP ? String(matchedP.gst) : "18"
        };
      }
      return item;
    }));
  };

  const handleParsedFieldChange = (tempId, field, value) => {
    setParsedOrders(prev => prev.map(item => {
      if (item.tempId === tempId) {
        const updated = { ...item, [field]: value };
        if (field === "shopName") {
          const matched = shops.find(s => s.shopName.toLowerCase() === value.toLowerCase());
          if (matched) updated.shopPlatform = matched.platform || "Meesho";
        }
        if (field === "orderNo" || field === "awbId") {
          const checkOrderNo = field === "orderNo" ? value : item.orderNo;
          const checkAwbId = field === "awbId" ? value : item.awbId;
          const isDuplicateOrder = checkOrderNo && orders.some(o => o.orderNo && o.orderNo.trim() === checkOrderNo.trim());
          const isDuplicateAwb = checkAwbId && orders.some(o => o.awbId && o.awbId.trim() === checkAwbId.trim());
          updated.isDuplicate = isDuplicateOrder || isDuplicateAwb;
          updated.duplicateReason = isDuplicateOrder && isDuplicateAwb
            ? "Duplicate Order ID & Tracking ID"
            : isDuplicateOrder
              ? "Duplicate Order ID"
              : isDuplicateAwb
                ? "Duplicate Tracking ID (AWB)"
                : "";
        }
        return updated;
      }
      return item;
    }));
  };

  const handleBatchAssignShop = (targetShopName) => {
    if (!targetShopName) return;
    const matched = shops.find(s => s.shopName.toLowerCase() === targetShopName.toLowerCase());
    const matchedPlatform = matched ? (matched.platform || "Meesho") : "Meesho";

    setParsedOrders(prev => prev.map(item => {
      if (modalSelectedShopFilter === "ALL" || item.shopName === modalSelectedShopFilter) {
        return {
          ...item,
          shopName: targetShopName,
          shopPlatform: matchedPlatform
        };
      }
      return item;
    }));
  };

  const handleRemoveParsedRow = (tempId) => {
    setParsedOrders(prev => prev.filter(item => item.tempId !== tempId));
  };

  const handleImportParsedOrders = async () => {
    const validOrders = parsedOrders.filter(item => !item.isDuplicate && item.productId);
    if (validOrders.length === 0) {
      showAlert("No valid, non-duplicate orders with products selected to import.", "Import Info");
      return;
    }

    setPdfParsing(true);
    setPdfProgress(`Saving ${validOrders.length} orders across their respective shops...`);

    try {
      const payload = {
        orders: validOrders.map(item => {
          const matchedShop = shops.find(s => s.shopName.toLowerCase() === (item.shopName || "").toLowerCase());
          const targetPlatform = item.shopPlatform || (matchedShop ? matchedShop.platform : "Meesho");
          return {
            date: item.date,
            shopName: item.shopName || (matchedShop ? matchedShop.shopName : "HKC Collection"),
            shopPlatform: targetPlatform,
            orderNo: item.orderNo.trim(),
            awbId: item.awbId.trim(),
            courierPartner: item.courierPartner,
            customerState: item.customerState,
            productId: item.productId,
            productName: item.productName,
            purchasePrice: Number(item.purchasePrice),
            sellingPrice: Number(item.sellingPrice),
            quantity: Number(item.quantity),
            gst: Number(item.gst),
            paymentStatus: "Pending",
            dispatchStatus: "Dispatched",
            claimStatus: "No Claim",
            claimAmount: 0
          };
        })
      };

      const res = await fetch(`${API_URL}/api/orders/bulk-add`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || "Failed to bulk import orders");
      }

      const resData = await res.json();
      setPreviewModalOpen(false);
      setParsedOrders([]);
      fetchOrders();
      showAlert(resData.message, "Import Successful");
    } catch (err) {
      showAlert(err.message, "Import Error");
    } finally {
      setPdfParsing(false);
      setPdfProgress("");
    }
  };

  const startEdit = (o) => {
    setEditingOrder(o);
    setEditShopName(o.shopName || "HKC Collection");
    setEditShopPlatform(o.shopPlatform || "Meesho");
    setEditDate(new Date(o.date || o.createdAt).toISOString().slice(0, 10));
    setEditOrderNo(o.orderNo || "");
    setEditProductId(o.productId?._id || o.productId || "");
    setEditProductName(o.productName || o.productId?.productName || "");
    setEditCustomerState(o.customerState || "Gujarat");
    setEditPurchasePrice(o.purchasePrice !== undefined && o.purchasePrice !== null ? o.purchasePrice : (o.productId?.purchasePrice || ""));
    setEditSellingPrice(o.sellingPrice !== undefined && o.sellingPrice !== null ? o.sellingPrice : (o.productId?.sellingPrice || ""));
    setEditQuantity(o.quantity || "1");
    setEditGst(o.gst || o.productId?.gst || "18");
    setEditCourierPartner(o.courierPartner || "Valmo");
    setEditAwbId(o.awbId || "");
    setEditPaymentStatus(o.paymentStatus || "Pending");
    setEditDispatchStatus(o.dispatchStatus || "Pending");
    setEditClaimStatus(o.claimStatus || "No Claim");
    setEditClaimAmount(o.claimAmount !== undefined ? String(o.claimAmount) : "0");
    setEditLossAmount(o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount > 0 ? String(o.lossAmount) : "");
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!editProductName.trim() || !editPurchasePrice || !editSellingPrice) {
      showAlert("Please fill in the Product Name, Purchase Price, and Selling Price.", "Validation Error");
      return;
    }

    setSubmitting(true);

    try {
      const selectedShopObj = shops.find(s =>
        s.shopName.toLowerCase() === editShopName.trim().toLowerCase() &&
        (s.platform || "Meesho").toLowerCase() === (editShopPlatform || "Meesho").toLowerCase()
      ) || shops.find(s => s.shopName.toLowerCase() === editShopName.trim().toLowerCase());
      const chosenPlatform = editShopPlatform || (selectedShopObj ? selectedShopObj.platform : "Meesho");

      let finalClaimStatus = editClaimStatus;
      if (editPaymentStatus === "Wrong Return" && (!editClaimStatus || editClaimStatus === "No Claim")) {
        finalClaimStatus = "Pending";
      }

      const payload = {
        shopName: editShopName || "HKC Collection",
        shopPlatform: chosenPlatform,
        orderNo: editOrderNo.trim(),
        awbId: editAwbId.trim(),
        customerState: editCustomerState,
        productId: editProductId || undefined,
        productName: editProductName.trim(),
        purchasePrice: Number(editPurchasePrice),
        sellingPrice: Number(editSellingPrice),
        quantity: Number(editQuantity),
        gst: Number(editGst),
        courierPartner: editCourierPartner,
        paymentStatus: editPaymentStatus,
        dispatchStatus: editDispatchStatus,
        claimStatus: finalClaimStatus,
        claimAmount: Number(editClaimAmount) || 0,
        lossAmount: Number(editLossAmount) >= 0 ? Number(editLossAmount) : 0,
        date: new Date(editDate).toISOString()
      };

      const res = await fetch(`${API_URL}/api/orders/${editingOrder._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || "Failed to update entry");
      }

      setEditingOrder(null);
      fetchOrders();
      fetchStockSummary();
    } catch (err) {
      showAlert(err.message, "Error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleProductSelect = (value) => {
    setProductName(value);

    const matchedProduct = products.find(
      (p) => p.productName.toLowerCase().trim() === value.toLowerCase().trim()
    );
    if (matchedProduct) {
      setProductId(matchedProduct._id);
      setPurchasePrice(String(matchedProduct.purchasePrice));
      setSellingPrice(String(matchedProduct.sellingPrice));
      setGst(String(matchedProduct.gst || 18));
    } else {
      setProductId("");
    }
  };

  const handleEditProductSelect = (value) => {
    setEditProductName(value);

    const matchedProduct = products.find(
      (p) => p.productName.toLowerCase().trim() === value.toLowerCase().trim()
    );
    if (matchedProduct) {
      setEditProductId(matchedProduct._id);
      setEditPurchasePrice(String(matchedProduct.purchasePrice));
      setEditSellingPrice(String(matchedProduct.sellingPrice));
      setEditGst(String(matchedProduct.gst || 18));
    } else {
      setEditProductId("");
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchStockSummary();
    fetchProducts();
    fetchShops();
    fetchCouriers();
  }, []);

  const fetchCouriers = async () => {
    try {
      const res = await fetch(`${API_URL}/api/couriers`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const names = data.map(c => c.name);
          setCourierList(names);
          const def = data.find(c => c.isDefault);
          if (def) {
            setCourierPartner(def.name);
          }
        }
      }
    } catch (err) {
      console.error("Failed to fetch couriers:", err);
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
        const def = data.find(s => s.isDefault) || data[0];
        if (def) {
          setShopName(def.shopName);
          setShopPlatform(def.platform || "Meesho");
          setPdfSelectedShop(def.shopName);
        }
      }
    } catch (err) {
      console.error("Failed to fetch shops:", err);
    }
  };

  const handleShopSelect = (selectedCompositeOrName) => {
    if (selectedCompositeOrName.includes("|||")) {
      const [sName, sPlat] = selectedCompositeOrName.split("|||");
      setShopName(sName);
      setShopPlatform(sPlat);
    } else {
      setShopName(selectedCompositeOrName);
      const matched = shops.find(s => s.shopName === selectedCompositeOrName);
      if (matched) {
        setShopPlatform(matched.platform || "Meesho");
      }
    }
  };

  const handleEditShopSelect = (selectedCompositeOrName) => {
    if (selectedCompositeOrName.includes("|||")) {
      const [sName, sPlat] = selectedCompositeOrName.split("|||");
      setEditShopName(sName);
      setEditShopPlatform(sPlat);
    } else {
      setEditShopName(selectedCompositeOrName);
      const matched = shops.find(s => s.shopName === selectedCompositeOrName);
      if (matched) {
        setEditShopPlatform(matched.platform || "Meesho");
      }
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await fetch(`${API_URL}/api/products`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setProducts(data);
      }
    } catch (err) {
      console.error("Failed to fetch products:", err);
    }
  };

  const fetchStockSummary = async () => {
    try {
      const res = await fetch(`${API_URL}/api/investments/stock`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setStocks(data);
      }
    } catch (err) {
      console.error("Failed to fetch stock summary:", err);
    }
  };

  const matchedStock = useMemo(() => {
    if (!productName.trim()) return null;
    const key = productName.trim().toLowerCase();
    return stocks.find(s => s.productName.toLowerCase() === key || s.productName.toLowerCase().includes(key));
  }, [productName, stocks]);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/orders`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (!res.ok) throw new Error("Failed to fetch accounts data");
      const data = await res.json();
      // Sort by date descending
      const sorted = data.sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));
      setOrders(sorted);
      setSelectedOrderIds([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };


  const handleAddRow = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!productName.trim() || !purchasePrice || !sellingPrice) {
      showAlert("Please fill in the Product Name, Purchase Price, and Selling Price.", "Validation Error");
      return;
    }

    const trimmedOrderNo = orderNo.trim();
    const trimmedAwbId = awbId.trim();

    // Check duplicate Order ID in current state
    if (trimmedOrderNo) {
      const dupOrder = orders.find(o => o.orderNo && o.orderNo.trim().toLowerCase() === trimmedOrderNo.toLowerCase());
      if (dupOrder) {
        showAlert(`❌ Duplicate Order ID: "${trimmedOrderNo}" is already logged! Duplicate Order IDs are not allowed.`, "Duplicate Order ID");
        return;
      }
    }

    // Check duplicate Tracking ID in current state
    if (trimmedAwbId) {
      const dupAwb = orders.find(o => o.awbId && o.awbId.trim().toLowerCase() === trimmedAwbId.toLowerCase());
      if (dupAwb) {
        showAlert(`❌ Duplicate Tracking ID: "${trimmedAwbId}" is already logged! Duplicate Tracking IDs are not allowed.`, "Duplicate Tracking ID");
        return;
      }
    }

    setSubmitting(true);

    try {
      const selectedShopObj = shops.find(s =>
        s.shopName.toLowerCase() === shopName.trim().toLowerCase() &&
        (s.platform || "Meesho").toLowerCase() === (shopPlatform || "Meesho").toLowerCase()
      ) || shops.find(s => s.shopName.toLowerCase() === shopName.trim().toLowerCase());
      const currentPlatform = shopPlatform || (selectedShopObj ? selectedShopObj.platform : "Meesho");

      const payload = {
        shopName: shopName || "HKC Collection",
        shopPlatform: currentPlatform,
        orderNo: trimmedOrderNo,
        awbId: trimmedAwbId,
        customerState,
        productId: productId || undefined,
        productName: productName.trim(),
        purchasePrice: Number(purchasePrice),
        sellingPrice: Number(sellingPrice),
        quantity: Number(quantity),
        shippingCost: 0, // Set to 0 since field is removed
        gst: Number(gst),
        courierPartner,
        paymentStatus: "Pending",
        date: new Date(date).toISOString(),
        customerName: "Customer",
        status: "Completed",
        deliveryStatus: "Delivered"
      };

      const res = await fetch(`${API_URL}/api/orders/add`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json();
        showAlert(`❌ ${errData.message || "Failed to add entry to accounts"}`, "Error");
        setSubmitting(false);
        return;
      }

      // Reset entry form except product name if they want to log different pricing or dates
      setOrderNo("");
      setAwbId("");
      setProductId("");
      setProductName("");
      setPurchasePrice("");
      setSellingPrice("");
      setQuantity("1");
      setGst("18");
      setCourierPartner("Valmo");
      setCustomerState("Gujarat");

      fetchOrders();
      fetchStockSummary();
    } catch (err) {
      showAlert(err.message, "Error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRow = (id) => {
    setDeleteId(id);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    setDeleteConfirmOpen(false);
    if (!deleteId) return;

    try {
      const res = await fetch(`${API_URL}/api/orders/${deleteId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        }
      });
      if (!res.ok) throw new Error("Failed to delete entry");

      setOrders(orders.filter((o) => o._id !== deleteId));
      fetchStockSummary();
    } catch (err) {
      showAlert(err.message, "Error");
    } finally {
      setDeleteId(null);
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    const orderToUpdate = orders.find(o => o._id === id);
    if (!orderToUpdate) return;

    if (newStatus === "Exchange (1 Time)" || newStatus === "Exchange (2 Times)" || newStatus === "Wrong Return") {
      setLossModalOrder(orderToUpdate);
      setLossModalStatus(newStatus);
      setLossModalAmount(orderToUpdate.lossAmount !== undefined && orderToUpdate.lossAmount !== null && orderToUpdate.lossAmount > 0 ? String(orderToUpdate.lossAmount) : "");
      setLossModalClaimStatus(orderToUpdate.claimStatus && orderToUpdate.claimStatus !== "No Claim" ? orderToUpdate.claimStatus : (newStatus === "Wrong Return" ? "Pending" : "No Claim"));
      setLossModalClaimAmount(orderToUpdate.claimAmount !== undefined && orderToUpdate.claimAmount > 0 ? String(orderToUpdate.claimAmount) : "0");
      setLossModalOpen(true);
      return;
    }

    try {
      const updatePayload = {
        paymentStatus: newStatus,
        lossAmount: 0
      };

      const res = await fetch(`${API_URL}/api/orders/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify(updatePayload)
      });
      if (!res.ok) throw new Error("Failed to update status");

      const data = await res.json();
      setOrders((prev) => prev.map((o) => (o._id === id ? data.order : o)));
      fetchStockSummary();
    } catch (err) {
      showAlert(err.message, "Error");
    }
  };

  const handleOpenLossModal = (order) => {
    setLossModalOrder(order);
    setLossModalStatus(order.paymentStatus || "Exchange (1 Time)");
    setLossModalAmount(order.lossAmount !== undefined && order.lossAmount !== null && order.lossAmount > 0 ? String(order.lossAmount) : "");
    setLossModalClaimStatus(order.claimStatus || "No Claim");
    setLossModalClaimAmount(order.claimAmount !== undefined && order.claimAmount > 0 ? String(order.claimAmount) : "0");
    setLossModalOpen(true);
  };

  const handleSaveLossModal = async (e) => {
    if (e) e.preventDefault();
    if (!lossModalOrder || submitting) return;

    setSubmitting(true);
    try {
      const lossVal = Number(lossModalAmount) >= 0 ? Number(lossModalAmount) : 0;
      const claimVal = lossModalClaimStatus === "Approved" ? (Number(lossModalClaimAmount) || 0) : 0;

      const updatePayload = {
        paymentStatus: lossModalStatus,
        lossAmount: lossVal,
        claimStatus: lossModalClaimStatus,
        claimAmount: claimVal
      };

      const res = await fetch(`${API_URL}/api/orders/${lossModalOrder._id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify(updatePayload)
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || "Failed to update exchange loss details");
      }

      const data = await res.json();
      setOrders((prev) => prev.map((o) => (o._id === lossModalOrder._id ? data.order : o)));
      fetchStockSummary();
      setLossModalOpen(false);
      setLossModalOrder(null);
    } catch (err) {
      showAlert(err.message, "Error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateExchangeReDispatch = (order) => {
    if (!order) return;

    let nextOrderNo = (order.orderNo || "").trim();
    if (nextOrderNo) {
      if (nextOrderNo.endsWith("-EX1")) {
        nextOrderNo = nextOrderNo.replace(/-EX1$/, "-EX2");
      } else if (nextOrderNo.endsWith("-EX2")) {
        nextOrderNo = nextOrderNo.replace(/-EX2$/, "-EX3");
      } else if (!nextOrderNo.includes("-EX")) {
        nextOrderNo = `${nextOrderNo}-EX1`;
      } else {
        nextOrderNo = `${nextOrderNo}-EX`;
      }
    }

    setOrderNo(nextOrderNo);
    setAwbId(""); // Reset so they can enter the new tracking AWB
    setShopName(order.shopName || "HKC Collection");
    setShopPlatform(order.shopPlatform || "Meesho");
    setProductName(order.productName || order.productId?.productName || "");
    setProductId(order.productId?._id || order.productId || "");
    setPurchasePrice(order.purchasePrice !== undefined ? String(order.purchasePrice) : (order.productId?.purchasePrice ? String(order.productId.purchasePrice) : ""));
    setSellingPrice(order.sellingPrice !== undefined ? String(order.sellingPrice) : (order.productId?.sellingPrice ? String(order.productId.sellingPrice) : ""));
    setQuantity(String(order.quantity || "1"));
    setGst(String(order.gst || order.productId?.gst || "18"));
    setCourierPartner(order.courierPartner || "Valmo");
    setCustomerState(order.customerState || "Gujarat");

    // Close the loss modal if open
    setLossModalOpen(false);
    setLossModalOrder(null);

    // Scroll smoothly to add entry form
    window.scrollTo({ top: 0, behavior: "smooth" });

    showAlert(
      `🔁 Exchange 2nd Dispatch Pre-filled!\n\nOrder No: ${nextOrderNo}\nProduct: ${order.productName || order.productId?.productName}\n\n👉 Enter the NEW Tracking ID (AWB) from the Meesho exchange label and click "Add Entry to Accounts".`,
      "Exchange Re-Dispatch"
    );
  };



  const exportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Accounts - Spreadsheet\n\n";
    csvContent += "Date,Order No,AWB ID,Product Name,State,Purchase Price (Buying),Selling Price,Quantity,GST (%),Courier Partner,Payment Status,Net Profit\n";

    orders.forEach((o) => {
      const purchaseVal = o.purchasePrice !== undefined && o.purchasePrice !== null ? o.purchasePrice : (o.productId?.purchasePrice || 0);
      const sellingVal = o.sellingPrice !== undefined && o.sellingPrice !== null ? o.sellingPrice : (o.productId?.sellingPrice || 0);
      const gstRate = o.gst || o.productId?.gst || 0;
      const qtyVal = o.quantity || 1;
      const courier = o.courierPartner || "Valmo";
      const orderNumber = o.orderNo || "";
      const awbNumber = o.awbId || "";
      const state = o.customerState || "Gujarat";

      const profit = calculateOrderProfit(o);
      const formattedDate = new Date(o.date || o.createdAt).toLocaleDateString("en-IN");
      const prodName = o.productName || o.productId?.productName || "Unknown Product";
      const payStatus = o.paymentStatus || "Pending";
      csvContent += `"${formattedDate}","${orderNumber}","${awbNumber}","${prodName}","${state}",${purchaseVal},${sellingVal},${qtyVal},${gstRate},"${courier}","${payStatus}",${profit.toFixed(2)}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `accounts_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getLedgerStats = () => {
    let totalQty = 0;
    let totalPurchase = 0;
    let totalSales = 0;
    let totalProfit = 0;
    let totalReturnCost = 0;

    orders.forEach((o) => {
      const purchaseVal = o.purchasePrice !== undefined && o.purchasePrice !== null ? o.purchasePrice : (o.productId?.purchasePrice || 0);
      const sellingVal = o.sellingPrice !== undefined && o.sellingPrice !== null ? o.sellingPrice : (o.productId?.sellingPrice || 0);
      const qtyVal = o.quantity || 1;

      const profit = calculateOrderProfit(o);
      const payStatus = o.paymentStatus || "Pending";
      const claimAmt = o.claimAmount || 0;

      totalQty += qtyVal;
      totalProfit += profit;

      // Income (totalSales) & totalPurchase ONLY count after order is Complete!
      if (payStatus === "Complete") {
        totalPurchase += purchaseVal * qtyVal;
        totalSales += sellingVal * qtyVal;
      }

      if (payStatus === "Return") {
        totalReturnCost += (o.claimStatus === "Approved" ? (157 - claimAmt) : 157);
      } else if (payStatus === "Wrong Return") {
        const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "") ? Number(o.lossAmount) : 0;
        if (o.claimStatus === "Approved") {
          totalReturnCost += (157 + loss - claimAmt);
        } else {
          totalReturnCost += (157 + loss);
        }
      } else if (payStatus === "Exchange (1 Time)") {
        const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "") ? Number(o.lossAmount) : 0;
        totalReturnCost += (o.claimStatus === "Approved" ? (157 + loss - claimAmt) : (157 + loss));
      } else if (payStatus === "Exchange (2 Times)") {
        const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "") ? Number(o.lossAmount) : 0;
        totalReturnCost += (o.claimStatus === "Approved" ? (340 + loss - claimAmt) : (340 + loss));
      }
    });

    return { totalQty, totalPurchase, totalSales, totalProfit, totalReturnCost };
  };

  const stats = getLedgerStats();

  // Filtered orders based on search inputs
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // Shop filter
      if (filterShop && filterShop !== "All") {
        const orderShop = (o.shopName || "").trim().toLowerCase();
        if (orderShop !== filterShop.trim().toLowerCase()) return false;

        if (filterPlatform && filterPlatform !== "All") {
          const orderPlatform = (o.shopPlatform || "").trim().toLowerCase();
          if (orderPlatform && orderPlatform !== filterPlatform.trim().toLowerCase()) return false;
        }
      }
      // Date filter (Start Date to End Date range)
      if (filterStartDate || filterEndDate) {
        const orderDate = new Date(o.date || o.createdAt).toISOString().slice(0, 10);
        if (filterStartDate && orderDate < filterStartDate) return false;
        if (filterEndDate && orderDate > filterEndDate) return false;
      }
      // Status filter
      if (filterStatus && (o.paymentStatus || "Pending") !== filterStatus) return false;
      // Product filter
      if (filterProduct) {
        const prodName = (o.productName || o.productId?.productName || "Unknown Product").trim().toLowerCase();
        if (prodName !== filterProduct.trim().toLowerCase()) return false;
      }
      // Courier Partner filter
      if (filterCourier) {
        const courier = o.courierPartner || "Valmo";
        if (courier !== filterCourier) return false;
      }
      // Customer State filter
      if (filterCustomerState) {
        const stateName = o.customerState || "Gujarat";
        if (stateName !== filterCustomerState) return false;
      }
      // Order ID filter
      if (filterOrderNo.trim()) {
        const orderNoStr = (o.orderNo || "").toLowerCase();
        if (!orderNoStr.includes(filterOrderNo.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [orders, filterShop, filterPlatform, filterStartDate, filterEndDate, filterStatus, filterProduct, filterCourier, filterCustomerState, filterOrderNo]);

  // Stats for filtered results
  const filteredStats = useMemo(() => {
    let totalQty = 0;
    let totalProfit = 0;
    let totalSales = 0;
    let totalReturnCost = 0;

    filteredOrders.forEach((o) => {
      const sellingVal = o.sellingPrice !== undefined && o.sellingPrice !== null ? o.sellingPrice : (o.productId?.sellingPrice || 0);
      const qtyVal = o.quantity || 1;
      const profit = calculateOrderProfit(o);
      const payStatus = o.paymentStatus || "Pending";
      const claimAmt = o.claimAmount || 0;

      totalQty += qtyVal;
      totalProfit += profit;

      if (payStatus === "Complete") {
        totalSales += sellingVal * qtyVal;
      }

      if (payStatus === "Return") {
        totalReturnCost += (o.claimStatus === "Approved" ? (157 - claimAmt) : 157);
      } else if (payStatus === "Wrong Return") {
        const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "") ? Number(o.lossAmount) : 0;
        if (o.claimStatus === "Approved") {
          totalReturnCost += (157 + loss - claimAmt);
        } else {
          totalReturnCost += (157 + loss);
        }
      } else if (payStatus === "Exchange (1 Time)") {
        const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "") ? Number(o.lossAmount) : 0;
        totalReturnCost += (o.claimStatus === "Approved" ? (157 + loss - claimAmt) : (157 + loss));
      } else if (payStatus === "Exchange (2 Times)") {
        const loss = (o.lossAmount !== undefined && o.lossAmount !== null && o.lossAmount !== "") ? Number(o.lossAmount) : 0;
        totalReturnCost += (o.claimStatus === "Approved" ? (340 + loss - claimAmt) : (340 + loss));
      }
    });

    return { totalQty, totalProfit, totalSales, totalReturnCost };
  }, [filteredOrders]);

  const handleToggleSelect = (id) => {
    setSelectedOrderIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    const visibleIds = filteredOrders.map(o => o._id);
    const allVisibleSelected = visibleIds.every(id => selectedOrderIds.includes(id));

    if (allVisibleSelected) {
      setSelectedOrderIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedOrderIds(prev => {
        const union = new Set([...prev, ...visibleIds]);
        return Array.from(union);
      });
    }
  };

  const handleBulkDeleteClick = () => {
    if (selectedOrderIds.length === 0) return;
    setBulkDeleteConfirmOpen(true);
  };

  const handleConfirmBulkDelete = async () => {
    setBulkDeleteConfirmOpen(false);
    if (selectedOrderIds.length === 0) return;

    try {
      const res = await fetch(`${API_URL}/api/orders/bulk-delete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`
        },
        body: JSON.stringify({ ids: selectedOrderIds })
      });

      const resData = await res.json();
      if (!res.ok) throw new Error(resData.message || "Failed to bulk delete entries");

      fetchOrders();
      fetchStockSummary();
      showAlert(resData.message, "Success");
    } catch (err) {
      showAlert(err.message, "Error");
    }
  };

  const isAllSelected = filteredOrders.length > 0 && filteredOrders.every(o => selectedOrderIds.includes(o._id));

  const claimStats = useMemo(() => {
    let totalClaims = 0;
    let pendingClaims = 0;
    let approvedClaims = 0;
    let rejectedClaims = 0;
    let approvedAmount = 0;

    orders.forEach((o) => {
      if (o.claimStatus && o.claimStatus !== "No Claim") {
        totalClaims++;
        if (o.claimStatus === "Pending") {
          pendingClaims++;
        } else if (o.claimStatus === "Approved") {
          approvedClaims++;
          approvedAmount += o.claimAmount || 0;
        } else if (o.claimStatus === "Rejected") {
          rejectedClaims++;
        }
      }
    });

    return { totalClaims, pendingClaims, approvedClaims, rejectedClaims, approvedAmount };
  }, [orders]);

  const hasFilter = (filterShop && filterShop !== "All") || (filterPlatform && filterPlatform !== "All") || filterStartDate || filterEndDate || filterStatus || filterProduct || filterCourier || filterCustomerState || filterOrderNo.trim();
  const clearFilters = () => {
    setFilterShop("All");
    setFilterPlatform("All");
    setFilterProduct("");
    setFilterStartDate("");
    setFilterEndDate("");
    setFilterStatus("");
    setFilterCourier("");
    setFilterCustomerState("");
    setFilterOrderNo("");
    setSearchParams({});
  };

  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 10px" }}>
      <div className="page-header" style={{ marginBottom: "24px" }}>
        <div className="page-title-group">
          <h2 style={{ fontSize: "24px", fontWeight: "700", color: "var(--text-primary)" }}>Accounts</h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "14px", marginTop: "4px" }}>
            Record product purchases, selling prices, and track instant profits like Excel
          </p>
        </div>
        <button
          className="btn btn-secondary"
          onClick={exportCSV}
          style={{ gap: "8px", height: "42px", padding: "0 16px", borderRadius: "8px" }}
        >
          <FaFileExport /> Export to Excel (CSV)
        </button>
      </div>

      {error && (
        <div style={{ padding: "14px", backgroundColor: "rgba(239, 68, 68, 0.1)", color: "var(--danger)", border: "1px solid rgba(239, 68, 68, 0.2)", borderRadius: "8px", marginBottom: "24px" }}>
          {error}
        </div>
      )}





      {/* Search & Filter Bar */}
      <div style={{
        background: "var(--glass-bg)",
        border: "1px solid var(--border-color)",
        borderRadius: "12px",
        padding: "20px",
        marginBottom: "20px",
        boxShadow: "var(--glass-shadow)"
      }}>
        {/* Filter Inputs Grid */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: "16px",
          alignItems: "flex-end"
        }}>
          {/* Shop / Account Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
              Shop / Account
            </label>
            <select
              value={filterShop === "All" ? "All" : (filterPlatform !== "All" ? `${filterShop}|||${filterPlatform}` : filterShop)}
              onChange={(e) => {
                const val = e.target.value;
                if (val === "All") {
                  setFilterShop("All");
                  setFilterPlatform("All");
                  setSearchParams({});
                } else if (val.includes("|||")) {
                  const [sName, sPlatform] = val.split("|||");
                  setFilterShop(sName);
                  setFilterPlatform(sPlatform);
                  setSearchParams({ shop: sName, platform: sPlatform });
                } else {
                  setFilterShop(val);
                  setFilterPlatform("All");
                  setSearchParams({ shop: val });
                }
              }}
              style={{ height: "38px", fontSize: "13px", padding: "6px 12px" }}
            >
              <option value="All">All Shops</option>
              {shops.map((s) => (
                <option key={s._id} value={`${s.shopName}|||${s.platform}`}>
                  {s.shopName} ({s.platform})
                </option>
              ))}
              {Array.from(new Set(orders.map(o => o.shopName).filter(Boolean)))
                .filter(name => !shops.some(s => s.shopName === name))
                .map(name => (
                  <option key={name} value={name}>{name}</option>
                ))
              }
            </select>
          </div>

          {/* Order No Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Order No. / ID</label>
            <input
              type="text"
              placeholder="Filter by Order ID..."
              value={filterOrderNo}
              onChange={(e) => setFilterOrderNo(e.target.value)}
              style={{ height: "38px", fontSize: "13px", padding: "6px 12px" }}
            />
          </div>

          {/* Product Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Product Name</label>
            <select
              value={filterProduct}
              onChange={(e) => setFilterProduct(e.target.value)}
              style={{ height: "38px", fontSize: "13px", padding: "6px 12px" }}
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p._id} value={p.productName}>{p.productName}</option>
              ))}
              {Array.from(new Set(orders.map(o => o.productName || o.productId?.productName || "")))
                .filter(name => name && !products.some(p => p.productName === name))
                .map(name => (
                  <option key={name} value={name}>{name} (Legacy)</option>
                ))
              }
            </select>
          </div>

          {/* Start Date Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>From Date</label>
            <div style={{ position: "relative" }}>
              <FaCalendarAlt style={{ position: "absolute", left: "10px", top: "11px", color: "var(--text-muted)", fontSize: "12px" }} />
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                style={{ paddingLeft: "32px", paddingRight: "12px", height: "38px", fontSize: "13px" }}
                title="Start Date (શરૂઆતની તારીખ)"
              />
            </div>
          </div>

          {/* End Date Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>To Date</label>
            <div style={{ position: "relative" }}>
              <FaCalendarAlt style={{ position: "absolute", left: "10px", top: "11px", color: "var(--text-muted)", fontSize: "12px" }} />
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                style={{ paddingLeft: "32px", paddingRight: "12px", height: "38px", fontSize: "13px" }}
                title="End Date (અંતિમ તારીખ)"
              />
            </div>
          </div>

          {/* Status Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Payment Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              style={{ height: "38px", fontSize: "13px", padding: "6px 12px" }}
            >
              <option value="">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Complete">Complete</option>
              <option value="Exchange (1 Time)">Exchange (1 Time)</option>
              <option value="Exchange (2 Times)">Exchange (2 Times)</option>
              <option value="Cancel">Cancel</option>
              <option value="RTO Returned">RTO Returned</option>
              <option value="Return">Return</option>
              <option value="Wrong Return">Wrong Return</option>
            </select>
          </div>

          {/* Courier Partner Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Courier Partner</label>
            <select
              value={filterCourier}
              onChange={(e) => setFilterCourier(e.target.value)}
              style={{ height: "38px", fontSize: "13px", padding: "6px 12px" }}
            >
              <option value="">All Couriers</option>
              {courierList.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Customer State Filter */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Customer State</label>
            <select
              value={filterCustomerState}
              onChange={(e) => setFilterCustomerState(e.target.value)}
              style={{ height: "38px", fontSize: "13px", padding: "6px 12px" }}
            >
              <option value="">All States</option>
              {INDIA_STATES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>



          {/* Clear Button Container */}
          <div style={{ display: "flex", alignItems: "flex-end", height: "38px" }}>
            {hasFilter && (
              <button
                onClick={clearFilters}
                style={{
                  height: "38px", padding: "0 14px", borderRadius: "8px", fontSize: "13px",
                  background: "rgba(239,68,68,0.1)", color: "var(--danger)",
                  border: "1px solid rgba(239,68,68,0.2)", cursor: "pointer",
                  display: "flex", alignItems: "center", gap: "6px", width: "100%", justifyContent: "center"
                }}
              >
                <FaTimes /> Clear Filters
              </button>
            )}
          </div>
        </div>

        {/* Stats Summary Panel */}
        <div style={{
          marginTop: "16px",
          paddingTop: "12px",
          borderTop: "1px solid var(--border-color)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px"
        }}>
          <div style={{ fontSize: "13px", color: "var(--text-secondary)", fontWeight: "500" }}>
            {hasFilter ? (
              <span>Active filters applied. Showing matching results.</span>
            ) : (
              <span>Showing all transactions. Use filters above to narrow down.</span>
            )}
          </div>

          <div style={{
            background: "rgba(255, 255, 255, 0.03)",
            border: "1px solid var(--border-color)",
            borderRadius: "8px",
            padding: "6px 14px",
            fontSize: "13px",
            color: "var(--text-secondary)",
            fontWeight: "600",
            whiteSpace: "nowrap",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.05)"
          }}>
            {hasFilter ? (
              <>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>Filtered</span>
                <span>Orders: <strong style={{ color: "var(--primary)" }}>{filteredOrders.length}</strong></span>
                <span>Qty: <strong style={{ color: "#f59e0b" }}>{filteredStats.totalQty}</strong></span>
                <span>Sales: <strong style={{ color: "#10b981" }}>₹{filteredStats.totalSales.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</strong></span>
                <span>Return Cost: <strong style={{ color: "#ef4444" }}>₹{filteredStats.totalReturnCost.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</strong></span>
                <span>Profit: <strong style={{ color: filteredStats.totalProfit >= 0 ? "var(--success)" : "var(--danger)" }}>₹{filteredStats.totalProfit.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
              </>
            ) : (
              <>
                <span style={{ color: "var(--text-muted)", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>Total</span>
                <span>Orders: <strong style={{ color: "var(--primary)" }}>{orders.length}</strong></span>
                <span>Qty: <strong style={{ color: "#f59e0b" }}>{stats.totalQty}</strong></span>
                <span>Sales: <strong style={{ color: "#10b981" }}>₹{stats.totalSales.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</strong></span>
                <span>Return Cost: <strong style={{ color: "#ef4444" }}>₹{stats.totalReturnCost.toLocaleString("en-IN", { maximumFractionDigits: 0 })}</strong></span>
                <span>Profit: <strong style={{ color: stats.totalProfit >= 0 ? "var(--success)" : "var(--danger)" }}>₹{stats.totalProfit.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bulk Import Meesho Labels PDF */}
      <div
        style={{
          background: "var(--glass-bg)",
          border: "2px dashed var(--primary)",
          borderRadius: "12px",
          padding: "24px",
          marginBottom: "20px",
          boxShadow: "var(--glass-shadow)",
          textAlign: "center",
          position: "relative",
          cursor: "pointer",
          transition: "all 0.3s ease"
        }}
      >
        <input
          type="file"
          accept=".pdf"
          multiple
          onChange={handlePdfUpload}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            opacity: 0,
            width: "100%",
            cursor: "pointer"
          }}
          disabled={pdfParsing}
        />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
          <FaFileInvoice style={{ fontSize: "36px", color: "var(--primary)" }} />
          <div>
            <h4 style={{ fontSize: "15px", fontWeight: "700", color: "var(--text-primary)" }}>
              {pdfParsing ? pdfProgress : "Bulk Import Meesho Labels PDF"}
            </h4>
            <p style={{ color: "var(--text-secondary)", fontSize: "13px", marginTop: "4px" }}>
              {pdfParsing ? "Processing labels... please wait." : "Drag & drop or click to upload one or more Meesho shipping label PDF files"}
            </p>
          </div>
        </div>
      </div>

      {/* Spreadsheet Quick Entry Form */}
      <form
        onSubmit={handleAddRow}
        style={{
          background: "var(--glass-bg)",
          border: "1px solid var(--border-color)",
          borderRadius: "12px",
          padding: "24px",
          marginBottom: "30px",
          boxShadow: "var(--glass-shadow)"
        }}
      >
        <h3 style={{ fontSize: "16px", fontWeight: "600", marginBottom: "20px", display: "flex", alignItems: "center", gap: "10px", color: "var(--primary)" }}>
          <FaTable /> Log New Sale Transaction
        </h3>

        {/* Balanced Grid for Desktop and Tablet */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "20px" }}>

          {/* Row 1: General Details */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} max={new Date().toISOString().slice(0, 10)} required style={{ width: "100%" }} />
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Shop / Account</label>
            <select value={`${shopName}|||${shopPlatform}`} onChange={(e) => handleShopSelect(e.target.value)} style={{ width: "100%" }}>
              {shops.map((s) => (
                <option key={s._id} value={`${s.shopName}|||${s.platform}`}>
                  {s.shopName} ({s.platform})
                </option>
              ))}
              {shopName && !shops.some(s => s.shopName === shopName && (s.platform || "Meesho") === shopPlatform) && (
                <option value={`${shopName}|||${shopPlatform}`}>{shopName} ({shopPlatform})</option>
              )}
            </select>
          </div>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>Order No. / ID</label>
              {orderNo.trim() && orders.some(o => o.orderNo && o.orderNo.trim().toLowerCase() === orderNo.trim().toLowerCase()) && (
                <span style={{ fontSize: "11px", fontWeight: "700", color: "var(--danger)" }}>❌ Already Exists</span>
              )}
            </div>
            <input
              type="text"
              placeholder="e.g. 30880548..."
              value={orderNo}
              onChange={(e) => setOrderNo(e.target.value)}
              style={{
                width: "100%",
                borderColor: orderNo.trim() && orders.some(o => o.orderNo && o.orderNo.trim().toLowerCase() === orderNo.trim().toLowerCase()) ? "var(--danger)" : undefined
              }}
            />
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Customer State</label>
            <select value={customerState} onChange={(e) => setCustomerState(e.target.value)} style={{ width: "100%" }}>
              {INDIA_STATES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Courier Partner</label>
            <select value={courierPartner} onChange={(e) => setCourierPartner(e.target.value)} style={{ width: "100%" }}>
              {courierList.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Row 2: Product info */}
          <div style={{ gridColumn: "span 2" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>Product Name</label>
              {matchedStock && (
                <span style={{
                  fontSize: "11px",
                  fontWeight: "700",
                  padding: "2px 10px",
                  borderRadius: "12px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  background: matchedStock.status === "OUT_OF_STOCK" ? "rgba(239, 68, 68, 0.15)" : matchedStock.status === "LOW_STOCK" ? "rgba(245, 158, 11, 0.15)" : "rgba(34, 197, 94, 0.15)",
                  color: matchedStock.status === "OUT_OF_STOCK" ? "var(--danger)" : matchedStock.status === "LOW_STOCK" ? "#b45309" : "var(--success)",
                  border: matchedStock.status === "OUT_OF_STOCK" ? "1px solid rgba(239, 68, 68, 0.3)" : matchedStock.status === "LOW_STOCK" ? "1px solid rgba(245, 158, 11, 0.3)" : "1px solid rgba(34, 197, 94, 0.3)"
                }}>
                  {matchedStock.status === "OUT_OF_STOCK" ? <FaExclamationTriangle /> : matchedStock.status === "LOW_STOCK" ? <FaExclamationTriangle /> : <FaCheckCircle />}
                  {matchedStock.status === "OUT_OF_STOCK" ? "OUT OF STOCK (0 left)" : matchedStock.status === "LOW_STOCK" ? `LOW STOCK (${matchedStock.remainingPcs} left)` : `IN STOCK (${matchedStock.remainingPcs} left)`}
                </span>
              )}
            </div>
            <div style={{ position: "relative" }}>
              <input
                type="text"
                list="ledgerProductsDatalist"
                placeholder="Type or select product (e.g. Net Bra, Shapewear...)"
                value={productName}
                onChange={(e) => handleProductSelect(e.target.value)}
                required
                style={{ width: "100%", paddingRight: productName ? "32px" : "12px" }}
                autoComplete="off"
              />
              <datalist id="ledgerProductsDatalist">
                {products.map((p) => (
                  <option key={p._id} value={p.productName} />
                ))}
                {products.length === 0 && (
                  <>
                    <option value="Air Bra (Pack of 3)" />
                    <option value="Air Bra (Pack of 6)" />
                    <option value="Megical Bra (Pack of 3)" />
                    <option value="Megical Bra (Pack of 6)" />
                    <option value="Shapewear Black" />
                    <option value="Shapewear Black (Pack of 2)" />
                    <option value="Shapewear Cream" />
                    <option value="Shapewear Cream (Pack of 2)" />
                    <option value="Shapewear Black and Cream (Pack of 2)" />
                  </>
                )}
              </datalist>
              {productName && (
                <button
                  type="button"
                  onClick={() => handleProductSelect("")}
                  style={{
                    position: "absolute",
                    right: "10px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "var(--text-muted)",
                    cursor: "pointer",
                    fontSize: "14px",
                    padding: "2px"
                  }}
                  title="Clear product name"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Buying Price (₹)</label>
            <input type="number" min="0" placeholder="Your buying price" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} required style={{ width: "100%" }} />
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Selling Price (₹)</label>
            <input type="number" min="0" placeholder="Selling price" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} required style={{ width: "100%" }} />
          </div>

          {/* Row 3: Metrics & Insert */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>Quantity (Qty)</label>
            <input type="number" min="0.01" step="any" placeholder="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required style={{ width: "100%" }} />
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>GST Rate (%)</label>
            <select value={gst} onChange={(e) => setGst(e.target.value)} style={{ width: "100%" }}>
              <option value="0">0% GST</option>
              <option value="5">5% GST</option>
              <option value="12">12% GST</option>
              <option value="18">18% GST</option>
              <option value="28">28% GST</option>
            </select>
          </div>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>AWB ID / Tracking No.</label>
              {awbId.trim() && orders.some(o => o.awbId && o.awbId.trim().toLowerCase() === awbId.trim().toLowerCase()) && (
                <span style={{ fontSize: "11px", fontWeight: "700", color: "var(--danger)" }}>❌ Already Exists</span>
              )}
            </div>
            <input
              type="text"
              placeholder="e.g. 1435252..."
              value={awbId}
              onChange={(e) => setAwbId(e.target.value)}
              style={{
                width: "100%",
                borderColor: awbId.trim() && orders.some(o => o.awbId && o.awbId.trim().toLowerCase() === awbId.trim().toLowerCase()) ? "var(--danger)" : undefined
              }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
              style={{
                width: "100%",
                height: "44px",
                borderRadius: "8px",
                fontSize: "14px",
                fontWeight: "600",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                background: "linear-gradient(135deg, var(--primary), var(--primary-hover))"
              }}
            >
              <FaPlus /> {submitting ? "Inserting..." : "Insert Row"}
            </button>
          </div>

        </div>
      </form>

      {/* Spreadsheet Table Grid */}
      {loading ? (
        <div style={{ textAlign: "center", padding: "60px 0", color: "var(--text-secondary)", fontSize: "15px" }}>
          Loading accounts...
        </div>
      ) : (
        <>
          {/* Bulk Action Toolbar */}
          {selectedOrderIds.length > 0 && (
            <div
              className="animate-fade"
              style={{
                background: "rgba(239, 68, 68, 0.1)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                borderRadius: "8px",
                padding: "12px 20px",
                marginBottom: "16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                boxShadow: "var(--glass-shadow)"
              }}
            >
              <div style={{ color: "var(--text-primary)", fontSize: "14px", fontWeight: "600" }}>
                Selected <strong style={{ color: "#ef4444" }}>{selectedOrderIds.length}</strong> orders from list
              </div>
              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={() => setSelectedOrderIds([])}
                  style={{
                    background: "transparent",
                    border: "1px solid var(--border-color)",
                    color: "var(--text-secondary)",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: "600",
                    cursor: "pointer"
                  }}
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={handleBulkDeleteClick}
                  style={{
                    background: "#ef4444",
                    border: "none",
                    color: "#ffffff",
                    padding: "8px 16px",
                    borderRadius: "6px",
                    fontSize: "13px",
                    fontWeight: "600",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  <FaTrash /> Delete Selected
                </button>
              </div>
            </div>
          )}

          <div
            className="table-container animate-fade"
            style={{
              boxShadow: "var(--glass-shadow)",
              borderRadius: "12px",
              border: "1px solid var(--border-color)",
              background: "var(--glass-bg)",
              overflowX: "auto"
            }}
          >
            <table className="premium-table" style={{ width: "100%", borderCollapse: "collapse", minWidth: "1000px" }}>
              <thead>
                <tr style={{ background: "rgba(0, 0, 0, 0.25)", borderBottom: "2px solid var(--border-color)" }}>
                  <th style={{ padding: "14px 16px", textAlign: "center", width: "40px" }}>
                    <input type="checkbox" checked={isAllSelected} onChange={handleToggleSelectAll} style={{ cursor: "pointer" }} />
                  </th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>Date</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>Shop / Store</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>Order No.</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>AWB ID</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>Product Name</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>State</th>
                  <th style={{ padding: "14px 16px", textAlign: "right", fontSize: "13px" }}>Buying (₹)</th>
                  <th style={{ padding: "14px 16px", textAlign: "right", fontSize: "13px" }}>Selling (₹)</th>
                  <th style={{ padding: "14px 16px", textAlign: "center", fontSize: "13px" }}>Qty</th>
                  <th style={{ padding: "14px 16px", textAlign: "center", fontSize: "13px" }}>GST</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>Courier</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>Payment</th>
                  <th style={{ padding: "14px 16px", textAlign: "left", fontSize: "13px" }}>Platform Claim</th>
                  <th style={{ padding: "14px 16px", textAlign: "right", fontSize: "13px" }}>Net Profit (₹)</th>
                  <th style={{ padding: "14px 16px", textAlign: "center", fontSize: "13px" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan="16" style={{ textAlign: "center", color: "var(--text-muted)", padding: "40px", fontSize: "14px" }}>
                      {orders.length === 0 ? "No transactions logged in your accounts. Insert a row above to get started." : "No orders match your search/filter. Try different criteria or clear filters."}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((o, idx) => {
                    const purchaseVal = o.purchasePrice !== undefined && o.purchasePrice !== null ? o.purchasePrice : (o.productId?.purchasePrice || 0);
                    const sellingVal = o.sellingPrice !== undefined && o.sellingPrice !== null ? o.sellingPrice : (o.productId?.sellingPrice || 0);
                    const gstRate = o.gst || o.productId?.gst || 0;
                    const qtyVal = o.quantity || 1;
                    const courier = o.courierPartner || "Valmo";
                    const orderNumber = o.orderNo || "-";
                    const stateName = o.customerState || "Gujarat";
                    const profit = calculateOrderProfit(o);
                    const pStyle = getPlatformStyle(o.shopPlatform || "Meesho");

                    const formattedDate = new Date(o.date || o.createdAt).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric"
                    });

                    return (
                      <tr
                        key={o._id}
                        style={{
                          borderBottom: "1px solid var(--border-color)",
                          background: idx % 2 === 0 ? "rgba(255,255,255,0.01)" : "rgba(255,255,255,0.03)",
                          transition: "background var(--transition-fast)"
                        }}
                        className="ledger-row-hover"
                      >
                        <td style={{ padding: "14px 16px", textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={selectedOrderIds.includes(o._id)}
                            onChange={() => handleToggleSelect(o._id)}
                            style={{ cursor: "pointer" }}
                          />
                        </td>
                        <td style={{ padding: "14px 16px", fontSize: "13px", color: "var(--text-secondary)" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <FaCalendarAlt style={{ color: "var(--text-muted)" }} />
                            {formattedDate}
                          </div>
                        </td>
                        <td style={{ padding: "14px 16px", fontSize: "13px" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                            <span style={{ fontWeight: "700", color: "var(--text-primary)", fontSize: "13px" }}>
                              {o.shopName || "HKC Collection"}
                            </span>
                            <span style={{
                              fontSize: "10px",
                              fontWeight: "700",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              background: pStyle.bg,
                              color: pStyle.color,
                              border: `1px solid ${pStyle.border}`,
                              width: "fit-content",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "3px"
                            }}>
                              <FaTag style={{ fontSize: "8px" }} /> {o.shopPlatform || "Meesho"}
                            </span>
                          </div>
                        </td>
                        <td style={{ padding: "14px 16px", fontFamily: "monospace", fontSize: "12px", color: "var(--text-muted)" }}>
                          {orderNumber}
                        </td>
                        <td style={{ padding: "14px 16px", fontFamily: "monospace", fontSize: "12px", color: "var(--text-muted)" }}>
                          {o.awbId || "-"}
                        </td>
                        <td style={{ padding: "14px 16px", fontWeight: "600", color: "var(--text-primary)", fontSize: "13px" }}>
                          {o.productName || o.productId?.productName || "Unknown Product"}
                        </td>
                        <td style={{ padding: "14px 16px", fontSize: "13px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <FaMapMarkerAlt style={{ color: "var(--text-muted)", fontSize: "11px" }} />
                            {stateName}
                          </div>
                        </td>
                        <td style={{ padding: "14px 16px", textAlign: "right", fontSize: "13px", fontWeight: "500" }}>
                          ₹{purchaseVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: "14px 16px", textAlign: "right", fontSize: "13px", fontWeight: "500" }}>
                          ₹{sellingVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: "14px 16px", textAlign: "center", fontSize: "13px" }}>{qtyVal}</td>
                        <td style={{ padding: "14px 16px", textAlign: "center", fontSize: "13px", color: "var(--text-secondary)" }}>
                          {gstRate}%
                        </td>
                        <td style={{ padding: "14px 16px", fontSize: "13px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--text-secondary)" }}>
                            <FaTruck style={{ fontSize: "11px", color: "var(--text-muted)" }} />
                            {courier}
                          </div>
                        </td>
                        <td style={{ padding: "10px 16px", fontSize: "13px" }}>
                          <select
                            value={o.paymentStatus || "Pending"}
                            onChange={(e) => handleStatusChange(o._id, e.target.value)}
                            style={{
                              padding: "6px 10px",
                              borderRadius: "8px",
                              fontSize: "12px",
                              fontWeight: "600",
                              border: "1px solid var(--border-color)",
                              cursor: "pointer",
                              width: "145px",
                              backgroundColor:
                                o.paymentStatus === "Complete" ? "rgba(16, 185, 129, 0.15)" :
                                  o.paymentStatus === "Pending" ? "rgba(245, 158, 11, 0.15)" :
                                    o.paymentStatus === "RTO Returned" ? "rgba(14, 165, 233, 0.15)" :
                                      o.paymentStatus === "Return" ? "rgba(139, 92, 246, 0.15)" :
                                        o.paymentStatus === "Wrong Return" ? "rgba(239, 68, 68, 0.2)" :
                                          o.paymentStatus === "Exchange (1 Time)" ? "rgba(249, 115, 22, 0.15)" :
                                            o.paymentStatus === "Exchange (2 Times)" ? "rgba(225, 29, 72, 0.2)" :
                                              "rgba(239, 68, 68, 0.15)",
                              color:
                                o.paymentStatus === "Complete" ? "var(--success)" :
                                  o.paymentStatus === "Pending" ? "var(--warning)" :
                                    o.paymentStatus === "RTO Returned" ? "var(--info)" :
                                      o.paymentStatus === "Return" ? "#a78bfa" :
                                        o.paymentStatus === "Wrong Return" ? "var(--danger)" :
                                          o.paymentStatus === "Exchange (1 Time)" ? "#fb923c" :
                                            o.paymentStatus === "Exchange (2 Times)" ? "#f43f5e" :
                                              "var(--danger)"
                            }}
                          >
                            <option value="Pending" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>Pending</option>
                            <option value="Complete" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>Complete</option>
                            <option value="Exchange (1 Time)" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>Exchange (1 Time)</option>
                            <option value="Exchange (2 Times)" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>Exchange (2 Times)</option>
                            <option value="RTO Returned" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>RTO Returned</option>
                            <option value="Cancel" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>Cancel</option>
                            <option value="Return" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>Return</option>
                            <option value="Wrong Return" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>Wrong Return</option>
                          </select>
                          {(o.paymentStatus === "Wrong Return" || o.paymentStatus === "Exchange (1 Time)" || o.paymentStatus === "Exchange (2 Times)") && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "4px" }}>
                              <div
                                onClick={() => handleOpenLossModal(o)}
                                style={{
                                  fontSize: "11px",
                                  color: o.lossAmount > 0 ? "var(--danger)" : "#fb923c",
                                  fontWeight: "600",
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  backgroundColor: o.lossAmount > 0 ? "rgba(239, 68, 68, 0.12)" : "rgba(249, 115, 22, 0.1)",
                                  border: `1px dashed ${o.lossAmount > 0 ? "rgba(239, 68, 68, 0.35)" : "rgba(249, 115, 22, 0.35)"}`
                                }}
                                title="Click to edit product loss amount"
                              >
                                <span>{o.lossAmount > 0 ? `Loss: ₹${o.lossAmount}` : `+ Add Loss (₹0)`}</span>
                                <FaEdit style={{ fontSize: "10px" }} />
                              </div>

                              {(o.paymentStatus === "Exchange (1 Time)" || o.paymentStatus === "Exchange (2 Times)") && (
                                <button
                                  type="button"
                                  onClick={() => handleCreateExchangeReDispatch(o)}
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: "600",
                                    background: "rgba(99, 102, 241, 0.1)",
                                    border: "1px solid rgba(99, 102, 241, 0.3)",
                                    borderRadius: "4px",
                                    color: "var(--primary)",
                                    cursor: "pointer",
                                    padding: "2px 6px",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "3px"
                                  }}
                                  title="Create 2nd Dispatch Entry / બીજી વાર મોકલેલ પાર્સલની એન્ટ્રી કરો"
                                >
                                  <FaBoxes style={{ fontSize: "9px" }} /> +2nd Dispatch
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Platform Claim status and amount */}
                        <td style={{ padding: "14px 16px", fontSize: "13px" }}>
                          {o.claimStatus && o.claimStatus !== "No Claim" ? (
                            <div>
                              <span style={{
                                padding: "3px 6px",
                                borderRadius: "4px",
                                fontSize: "11px",
                                fontWeight: "600",
                                backgroundColor:
                                  o.claimStatus === "Approved" ? "rgba(16, 185, 129, 0.15)" :
                                    o.claimStatus === "Pending" ? "rgba(245, 158, 11, 0.15)" :
                                      "rgba(239, 68, 68, 0.15)",
                                color:
                                  o.claimStatus === "Approved" ? "var(--success)" :
                                    o.claimStatus === "Pending" ? "var(--warning)" :
                                      "var(--danger)",
                                display: "inline-block",
                                marginBottom: "2px"
                              }}>
                                {o.claimStatus}
                              </span>
                              {o.claimStatus === "Approved" && o.claimAmount > 0 && (
                                <div style={{ fontSize: "11px", fontWeight: "600", color: "var(--success)" }}>
                                  +₹{o.claimAmount}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: "var(--text-muted)", fontStyle: "italic", fontSize: "12px" }}>-</span>
                          )}
                        </td>
                        <td
                          style={{
                            padding: "14px 16px",
                            textAlign: "right",
                            fontSize: "14px",
                            fontWeight: "700",
                            color: profit >= 0 ? "var(--success)" : "var(--danger)"
                          }}
                        >
                          ₹{profit.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: "14px 16px", textAlign: "center" }}>
                          <div style={{ display: "flex", justifyContent: "center", gap: "4px", alignItems: "center" }}>
                            <button
                              type="button"
                              onClick={() => startEdit(o)}
                              style={{
                                background: "none",
                                border: "none",
                                color: "var(--primary)",
                                cursor: "pointer",
                                fontSize: "15px",
                                padding: "4px 8px",
                                borderRadius: "4px",
                                transition: "all var(--transition-fast)"
                              }}
                              className="edit-btn-hover"
                              title="Edit Row"
                            >
                              <FaEdit />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(o._id)}
                              style={{
                                background: "none",
                                border: "none",
                                color: "rgba(239, 68, 68, 0.7)",
                                cursor: "pointer",
                                fontSize: "15px",
                                padding: "4px 8px",
                                borderRadius: "4px",
                                transition: "all var(--transition-fast)"
                              }}
                              className="delete-btn-hover"
                              title="Delete Row"
                            >
                              <FaTrash />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
                {/* Excel-style Summary Row */}
                {orders.length > 0 && (
                  <tr
                    style={{
                      background: "rgba(99, 102, 241, 0.08)",
                      fontWeight: "700",
                      borderTop: "2px solid var(--primary)",
                      borderBottom: "2px solid var(--primary)"
                    }}
                  >
                    <td colSpan="7" style={{ padding: "16px", textTransform: "uppercase", fontSize: "12px", color: "var(--primary)", trackingSpacing: "1px" }}>
                      <FaFileInvoice /> Accounts Totals
                    </td>
                    <td style={{ padding: "16px", textAlign: "right", fontSize: "13px", color: "var(--text-primary)" }}>
                      ₹{stats.totalPurchase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td style={{ padding: "16px", textAlign: "right", fontSize: "13px", color: "var(--primary)" }}>
                      ₹{stats.totalSales.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td style={{ padding: "16px", textAlign: "center", fontSize: "13px", color: "var(--text-primary)" }}>
                      {stats.totalQty}
                    </td>
                    <td colSpan="4" style={{ padding: "16px" }}></td>
                    <td
                      style={{
                        padding: "16px",
                        textAlign: "right",
                        fontSize: "15px",
                        fontWeight: "800",
                        color: stats.totalProfit >= 0 ? "var(--success)" : "var(--danger)"
                      }}
                    >
                      ₹{stats.totalProfit.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td style={{ padding: "16px" }}></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Edit Sale Transaction Modal */}
      {editingOrder && (
        <div className="modal-overlay">
          <div
            className="modal-content"
            style={{
              maxWidth: "650px",
              maxHeight: "90vh",
              padding: 0,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden"
            }}
          >
            <div className="modal-header" style={{ padding: "18px 24px", margin: 0, borderBottom: "1px solid var(--border-color)" }}>
              <h3 className="modal-title">Edit Sale Transaction</h3>
              <button className="modal-close" onClick={() => setEditingOrder(null)}>&times;</button>
            </div>
            <form onSubmit={handleEditSubmit} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
              <div
                className="form-grid"
                style={{
                  padding: "20px 24px",
                  overflowY: "auto",
                  flex: 1,
                  maxHeight: "calc(90vh - 140px)"
                }}
              >
                <div>
                  <label>Date</label>
                  <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} max={new Date().toISOString().slice(0, 10)} required />
                </div>
                <div>
                  <label>Shop / Account</label>
                  <select value={`${editShopName}|||${editShopPlatform}`} onChange={(e) => handleEditShopSelect(e.target.value)}>
                    {shops.map((s) => (
                      <option key={s._id} value={`${s.shopName}|||${s.platform}`}>
                        {s.shopName} ({s.platform})
                      </option>
                    ))}
                    {editShopName && !shops.some(s => s.shopName === editShopName && (s.platform || "Meesho") === editShopPlatform) && (
                      <option value={`${editShopName}|||${editShopPlatform}`}>{editShopName} ({editShopPlatform})</option>
                    )}
                  </select>
                </div>
                <div>
                  <label>Order No. / ID</label>
                  <input type="text" value={editOrderNo} onChange={(e) => setEditOrderNo(e.target.value)} />
                </div>
                <div>
                  <label>Customer State</label>
                  <select value={editCustomerState} onChange={(e) => setEditCustomerState(e.target.value)}>
                    {INDIA_STATES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>Courier Partner</label>
                  <select value={editCourierPartner} onChange={(e) => setEditCourierPartner(e.target.value)}>
                    {courierList.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="form-full">
                  <label>Product Name</label>
                  <div style={{ position: "relative" }}>
                    <input
                      type="text"
                      list="editProductsDatalist"
                      placeholder="Type or select product..."
                      value={editProductName}
                      onChange={(e) => handleEditProductSelect(e.target.value)}
                      required
                      style={{ width: "100%", paddingRight: editProductName ? "32px" : "12px" }}
                      autoComplete="off"
                    />
                    <datalist id="editProductsDatalist">
                      {products.map((p) => (
                        <option key={p._id} value={p.productName} />
                      ))}
                    </datalist>
                    {editProductName && (
                      <button
                        type="button"
                        onClick={() => handleEditProductSelect("")}
                        style={{
                          position: "absolute",
                          right: "10px",
                          top: "50%",
                          transform: "translateY(-50%)",
                          background: "none",
                          border: "none",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          fontSize: "14px",
                          padding: "2px"
                        }}
                        title="Clear product name"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label>Buying Price (₹)</label>
                  <input type="number" min="0" value={editPurchasePrice} onChange={(e) => setEditPurchasePrice(e.target.value)} required />
                </div>
                <div>
                  <label>Selling Price (₹)</label>
                  <input type="number" min="0" value={editSellingPrice} onChange={(e) => setEditSellingPrice(e.target.value)} required />
                </div>
                <div>
                  <label>Quantity (Qty)</label>
                  <input type="number" min="0.01" step="any" value={editQuantity} onChange={(e) => setEditQuantity(e.target.value)} required />
                </div>
                <div>
                  <label>GST Rate (%)</label>
                  <select value={editGst} onChange={(e) => setEditGst(e.target.value)}>
                    <option value="0">0% GST</option>
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST</option>
                    <option value="28">28% GST</option>
                  </select>
                </div>
                <div className="form-full">
                  <label>AWB ID / Tracking No.</label>
                  <input type="text" value={editAwbId} onChange={(e) => setEditAwbId(e.target.value)} />
                </div>
                <div className="form-full">
                  <label>Payment Status</label>
                  <select value={editPaymentStatus} onChange={(e) => setEditPaymentStatus(e.target.value)}>
                    <option value="Pending">Pending</option>
                    <option value="Complete">Complete</option>
                    <option value="Exchange (1 Time)">Exchange (1 Time)</option>
                    <option value="Exchange (2 Times)">Exchange (2 Times)</option>
                    <option value="RTO Returned">RTO Returned</option>
                    <option value="Cancel">Cancel</option>
                    <option value="Return">Return</option>
                    <option value="Wrong Return">Wrong Return</option>
                  </select>
                </div>
                {(editPaymentStatus === "Wrong Return" || editPaymentStatus === "Exchange (1 Time)" || editPaymentStatus === "Exchange (2 Times)") && (
                  <>
                    <div className="form-full">
                      <label>
                        Product Damage / Loss / Missing Amount (₹)
                        <span style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: "normal", marginLeft: "6px" }}>
                          (જો એક્સચેન્જમાં પ્રોડક્ટ ગાયબ/ખોવાઈ હોય તો તે નુકસાનની રકમ લખો)
                        </span>
                      </label>
                      <input
                        type="number"
                        value={editLossAmount}
                        onChange={(e) => setEditLossAmount(e.target.value)}
                        placeholder="દા.ત. ₹200 (પ્રોડક્ટ મિસિંગ અથવા ડેમેજ નુકસાન)"
                        min="0"
                        step="0.01"
                      />
                    </div>
                    {(() => {
                      const baseCharge = editPaymentStatus === "Exchange (2 Times)" ? 340 : 157;
                      const lossVal = Number(editLossAmount) || 0;
                      const claimVal = editClaimStatus === "Approved" ? (Number(editClaimAmount) || 0) : 0;
                      const netLoss = claimVal - baseCharge - lossVal;
                      return (
                        <div className="form-full" style={{
                          padding: "12px 16px",
                          background: "rgba(239, 68, 68, 0.06)",
                          border: "1px dashed rgba(239, 68, 68, 0.35)",
                          borderRadius: "10px",
                          marginTop: "2px"
                        }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", fontSize: "12px" }}>
                            <span style={{ color: "var(--text-secondary)" }}>🚚 Base Shipping Charge ({editPaymentStatus}):</span>
                            <strong style={{ color: "var(--danger)" }}>-₹{baseCharge.toFixed(2)}</strong>
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", fontSize: "12px" }}>
                            <span style={{ color: "var(--text-secondary)" }}>📦 Product Loss / Damage:</span>
                            <strong style={{ color: lossVal > 0 ? "var(--danger)" : "var(--text-muted)" }}>-₹{lossVal.toFixed(2)}</strong>
                          </div>
                          {editClaimStatus === "Approved" && (
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", fontSize: "12px" }}>
                              <span style={{ color: "var(--text-secondary)" }}>🛡️ Claim Approved:</span>
                              <strong style={{ color: "var(--success)" }}>+₹{claimVal.toFixed(2)}</strong>
                            </div>
                          )}
                          <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            paddingTop: "8px",
                            borderTop: "1px solid rgba(239, 68, 68, 0.2)"
                          }}>
                            <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--text-primary)" }}>
                              📉 Net Total Loss (કુલ નુકસાન):
                            </span>
                            <strong style={{ fontSize: "14px", fontWeight: "800", color: netLoss >= 0 ? "var(--success)" : "var(--danger)" }}>
                              ₹{netLoss.toFixed(2)}
                            </strong>
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}

                <div className="form-full">
                  <label>Platform Claim Status</label>
                  <select value={editClaimStatus} onChange={(e) => setEditClaimStatus(e.target.value)}>
                    <option value="No Claim">No Claim</option>
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
                {editClaimStatus === "Approved" && (
                  <div className="form-full">
                    <label>Claim Amount (₹)</label>
                    <input
                      type="number"
                      value={editClaimAmount}
                      onChange={(e) => setEditClaimAmount(e.target.value)}
                      min="0"
                      step="0.01"
                    />
                  </div>
                )}
              </div>
              <div className="modal-footer" style={{ padding: "16px 24px", margin: 0, borderTop: "1px solid var(--border-color)", background: "rgba(0,0,0,0.1)" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingOrder(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Saving..." : "Save Changes"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PDF Parsed Orders Preview Modal */}
      {previewModalOpen && (() => {
        const shopCounts = {};
        parsedOrders.forEach(o => {
          const s = o.shopName || "Unassigned";
          shopCounts[s] = (shopCounts[s] || 0) + 1;
        });
        const shopKeys = Object.keys(shopCounts);

        const filtered = modalSelectedShopFilter === "ALL"
          ? parsedOrders
          : parsedOrders.filter(o => (o.shopName || "Unassigned") === modalSelectedShopFilter);

        const totalModalPages = Math.max(1, Math.ceil(filtered.length / modalPageSize));
        const safePage = Math.min(modalPage, totalModalPages);
        const startIndex = (safePage - 1) * modalPageSize;
        const pageItems = filtered.slice(startIndex, startIndex + modalPageSize);

        const totalValid = parsedOrders.filter(item => !item.isDuplicate && item.productId).length;

        return (
          <div style={{
            position: "fixed",
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(15, 23, 42, 0.8)",
            backdropFilter: "blur(8px)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
            padding: "20px"
          }}>
            <div style={{
              width: "100%",
              maxWidth: "1280px",
              maxHeight: "92vh",
              background: "var(--bg-secondary)",
              border: "1px solid var(--border-color)",
              borderRadius: "16px",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.4)",
              overflow: "hidden"
            }}>
              {/* Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 24px", borderBottom: "1px solid var(--border-color)" }}>
                <div>
                  <h3 style={{ fontSize: "18px", fontWeight: "700", color: "var(--text-primary)", display: "flex", alignItems: "center", gap: "10px" }}>
                    <FaFileInvoice style={{ color: "var(--primary)" }} /> Review Extracted Orders ({parsedOrders.length} labels across {shopKeys.length} shop{shopKeys.length > 1 ? 's' : ''})
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "12px", marginTop: "4px" }}>
                    Labels have been automatically separated by shop/store. Review matching products and adjust shops if necessary.
                  </p>
                </div>
                <button
                  onClick={() => { setPreviewModalOpen(false); setParsedOrders([]); }}
                  style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "18px", padding: "4px" }}
                >
                  <FaTimes />
                </button>
              </div>

              {/* Shop Filter Pills & Batch Toolbar */}
              <div style={{
                padding: "12px 24px",
                background: "rgba(99, 102, 241, 0.05)",
                borderBottom: "1px solid var(--border-color)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "12px"
              }}>
                {/* Shop Filter Tabs */}
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--text-secondary)", marginRight: "4px" }}>
                    Shop Filter:
                  </span>
                  <button
                    type="button"
                    onClick={() => { setModalSelectedShopFilter("ALL"); setModalPage(1); }}
                    style={{
                      padding: "4px 12px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      fontWeight: "600",
                      cursor: "pointer",
                      border: modalSelectedShopFilter === "ALL" ? "1px solid var(--primary)" : "1px solid var(--border-color)",
                      background: modalSelectedShopFilter === "ALL" ? "var(--primary)" : "var(--bg-primary)",
                      color: modalSelectedShopFilter === "ALL" ? "#fff" : "var(--text-primary)",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px"
                    }}
                  >
                    <span>All Stores</span>
                    <span style={{
                      fontSize: "10px",
                      padding: "1px 6px",
                      borderRadius: "10px",
                      background: modalSelectedShopFilter === "ALL" ? "rgba(255,255,255,0.25)" : "var(--bg-secondary)"
                    }}>
                      {parsedOrders.length}
                    </span>
                  </button>
                  {shopKeys.map(sName => (
                    <button
                      key={sName}
                      type="button"
                      onClick={() => { setModalSelectedShopFilter(sName); setModalPage(1); }}
                      style={{
                        padding: "4px 12px",
                        borderRadius: "20px",
                        fontSize: "12px",
                        fontWeight: "600",
                        cursor: "pointer",
                        border: modalSelectedShopFilter === sName ? "1px solid var(--primary)" : "1px solid var(--border-color)",
                        background: modalSelectedShopFilter === sName ? "var(--primary)" : "var(--bg-primary)",
                        color: modalSelectedShopFilter === sName ? "#fff" : "var(--text-primary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      <FaStore size={11} />
                      <span>{sName}</span>
                      <span style={{
                        fontSize: "10px",
                        padding: "1px 6px",
                        borderRadius: "10px",
                        background: modalSelectedShopFilter === sName ? "rgba(255,255,255,0.25)" : "var(--bg-secondary)"
                      }}>
                        {shopCounts[sName]}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Batch Re-assign Shop */}
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Re-assign {modalSelectedShopFilter === "ALL" ? "all visible" : `"${modalSelectedShopFilter}"`} to:
                  </span>
                  <select
                    value={batchAssignShop}
                    onChange={(e) => setBatchAssignShop(e.target.value)}
                    style={{
                      padding: "4px 8px",
                      borderRadius: "6px",
                      fontSize: "12px",
                      background: "var(--bg-primary)",
                      border: "1px solid var(--border-color)",
                      color: "var(--text-primary)"
                    }}
                  >
                    <option value="">-- Choose Store --</option>
                    {shops.map(s => (
                      <option key={s._id} value={s.shopName}>{s.shopName} ({s.platform || "Meesho"})</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!batchAssignShop}
                    onClick={() => {
                      if (batchAssignShop) {
                        handleBatchAssignShop(batchAssignShop);
                        setBatchAssignShop("");
                      }
                    }}
                    style={{
                      padding: "4px 12px",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "600",
                      background: batchAssignShop ? "var(--primary)" : "var(--bg-primary)",
                      color: batchAssignShop ? "#fff" : "var(--text-muted)",
                      border: "1px solid var(--border-color)",
                      cursor: batchAssignShop ? "pointer" : "not-allowed"
                    }}
                  >
                    Apply
                  </button>
                </div>
              </div>

              {/* Scrollable Content Table */}
              <div style={{ padding: "16px 24px", overflowY: "auto", flex: 1 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-color)", textTransform: "uppercase", fontSize: "11px", color: "var(--text-secondary)" }}>
                      <th style={{ padding: "10px 8px", textAlign: "left", width: "100px" }}>File / Page</th>
                      <th style={{ padding: "10px 8px", textAlign: "left", width: "135px" }}>Shop / Store</th>
                      <th style={{ padding: "10px 8px", textAlign: "left", width: "115px" }}>Date</th>
                      <th style={{ padding: "10px 8px", textAlign: "left", width: "135px" }}>Order ID</th>
                      <th style={{ padding: "10px 8px", textAlign: "left", width: "130px" }}>AWB ID</th>
                      <th style={{ padding: "10px 8px", textAlign: "left", width: "95px" }}>Courier</th>
                      <th style={{ padding: "10px 8px", textAlign: "left", width: "110px" }}>State</th>
                      <th style={{ padding: "10px 8px", textAlign: "left" }}>Product Match</th>
                      <th style={{ padding: "10px 8px", textAlign: "center", width: "50px" }}>Qty</th>
                      <th style={{ padding: "10px 8px", textAlign: "center", width: "70px" }}>Status</th>
                      <th style={{ padding: "10px 8px", textAlign: "center", width: "50px" }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((item) => (
                      <Fragment key={item.tempId}>
                        <tr
                          style={{
                            borderBottom: "1px solid var(--border-color)",
                            background: item.isDuplicate ? "rgba(239, 68, 68, 0.05)" : "transparent"
                          }}
                        >
                          <td style={{ padding: "8px", textAlign: "left", color: "var(--text-muted)", fontSize: "11px" }}>
                            <div style={{ maxWidth: "90px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={item.fileName}>
                              {item.fileName ? `${item.fileName}` : ''}
                            </div>
                            <span style={{ fontSize: "10px", color: "var(--primary)" }}>p.{item.pageNum}</span>
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <select
                              value={item.shopName || ""}
                              onChange={(e) => handleParsedFieldChange(item.tempId, "shopName", e.target.value)}
                              style={{
                                height: "34px",
                                fontSize: "12px",
                                fontWeight: "600",
                                padding: "4px 8px",
                                width: "100%",
                                background: "var(--bg-primary)",
                                border: "1px solid var(--border-color)",
                                borderRadius: "4px",
                                color: "var(--text-primary)"
                              }}
                            >
                              {shops.map(s => (
                                <option key={s._id} value={s.shopName}>
                                  {s.shopName}
                                </option>
                              ))}
                              {item.shopName && !shops.some(s => s.shopName.toLowerCase() === item.shopName.toLowerCase()) && (
                                <option value={item.shopName}>{item.shopName}</option>
                              )}
                            </select>
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <input
                              type="date"
                              value={item.date || ""}
                              onChange={(e) => handleParsedFieldChange(item.tempId, "date", e.target.value)}
                              style={{ height: "34px", fontSize: "12px", padding: "4px 8px", width: "100%", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", color: "var(--text-primary)" }}
                            />
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <input
                              type="text"
                              value={item.orderNo}
                              onChange={(e) => handleParsedFieldChange(item.tempId, "orderNo", e.target.value)}
                              style={{ height: "34px", fontSize: "12px", padding: "4px 8px", width: "100%", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", color: "var(--text-primary)" }}
                            />
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <input
                              type="text"
                              value={item.awbId}
                              onChange={(e) => handleParsedFieldChange(item.tempId, "awbId", e.target.value)}
                              style={{ height: "34px", fontSize: "12px", padding: "4px 8px", width: "100%", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", color: "var(--text-primary)" }}
                            />
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <select
                              value={item.courierPartner}
                              onChange={(e) => handleParsedFieldChange(item.tempId, "courierPartner", e.target.value)}
                              style={{ height: "34px", fontSize: "12px", padding: "4px 8px", width: "100%", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", color: "var(--text-primary)" }}
                            >
                              {courierList.map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <select
                              value={item.customerState}
                              onChange={(e) => handleParsedFieldChange(item.tempId, "customerState", e.target.value)}
                              style={{ height: "34px", fontSize: "12px", padding: "4px 8px", width: "100%", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", color: "var(--text-primary)" }}
                            >
                              {INDIA_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                              <select
                                value={item.productId}
                                onChange={(e) => handleParsedProductChange(item.tempId, e.target.value)}
                                style={{
                                  height: "34px",
                                  fontSize: "12px",
                                  padding: "4px 8px",
                                  flex: 1,
                                  minWidth: "180px",
                                  background: !item.productId ? "rgba(245, 158, 11, 0.05)" : "var(--bg-primary)",
                                  borderColor: !item.productId ? "var(--warning)" : "var(--border-color)",
                                  borderWidth: "1px",
                                  borderStyle: "solid",
                                  borderRadius: "4px",
                                  color: "var(--text-primary)"
                                }}
                              >
                                <option value="">-- UNMATCHED (Please Select) --</option>
                                {products.map(p => (
                                  <option key={p._id} value={p._id}>{p.productName} (Buy: ₹{p.purchasePrice} | Sell: ₹{p.sellingPrice})</option>
                                ))}
                              </select>
                              {item.size && (
                                <span style={{
                                  fontSize: "11px",
                                  fontWeight: "700",
                                  background: "rgba(99, 102, 241, 0.15)",
                                  color: "var(--primary)",
                                  border: "1px solid rgba(99, 102, 241, 0.3)",
                                  padding: "3px 7px",
                                  borderRadius: "4px",
                                  whiteSpace: "nowrap"
                                }} title={`Size detected from PDF label: ${item.size}`}>
                                  Size {item.size}
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: "6px 8px" }}>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) => handleParsedFieldChange(item.tempId, "quantity", e.target.value)}
                              style={{ height: "34px", fontSize: "12px", padding: "4px 8px", width: "100%", textAlign: "center", background: "var(--bg-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", color: "var(--text-primary)" }}
                            />
                          </td>
                          <td style={{ padding: "8px", textAlign: "center" }}>
                            {item.isDuplicate ? (
                              <span
                                title={item.duplicateReason}
                                style={{
                                  background: "rgba(239, 68, 68, 0.15)",
                                  color: "var(--danger)",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  fontSize: "10px",
                                  fontWeight: "bold",
                                  display: "inline-block",
                                  maxWidth: "80px",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap"
                                }}
                              >
                                Duplicate
                              </span>
                            ) : !item.productId ? (
                              <span
                                style={{
                                  background: "rgba(245, 158, 11, 0.15)",
                                  color: "#b45309",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  fontSize: "10px",
                                  fontWeight: "bold",
                                  display: "inline-block"
                                }}
                              >
                                No Product
                              </span>
                            ) : (
                              <span
                                style={{
                                  background: "rgba(34, 197, 94, 0.15)",
                                  color: "var(--success)",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  fontSize: "10px",
                                  fontWeight: "bold",
                                  display: "inline-block"
                                }}
                              >
                                Ready
                              </span>
                            )}
                          </td>
                          <td style={{ padding: "6px 8px", textAlign: "center" }}>
                            <div style={{ display: "inline-flex", gap: "6px" }}>
                              <button
                                type="button"
                                onClick={() => setExpandedRawText(expandedRawText === item.tempId ? null : item.tempId)}
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: expandedRawText === item.tempId ? "var(--primary)" : "var(--text-muted)",
                                  cursor: "pointer",
                                  padding: "4px"
                                }}
                                title="View Extracted Text"
                              >
                                <FaSearch size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveParsedRow(item.tempId)}
                                style={{ background: "none", border: "none", color: "var(--danger)", cursor: "pointer", padding: "4px" }}
                                title="Remove label page"
                              >
                                <FaTrash size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {expandedRawText === item.tempId && (
                          <tr style={{ background: "rgba(255, 255, 255, 0.02)" }}>
                            <td colSpan="11" style={{ padding: "12px 20px" }}>
                              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px", fontWeight: "bold" }}>
                                RAW TEXT EXTRACTED FROM FILE: {item.fileName || 'N/A'} (PAGE {item.pageNum}):
                              </div>
                              <pre style={{
                                whiteSpace: "pre-wrap",
                                background: "var(--bg-primary)",
                                padding: "10px",
                                borderRadius: "6px",
                                fontSize: "11px",
                                color: "var(--text-secondary)",
                                maxHeight: "150px",
                                overflowY: "auto",
                                border: "1px solid var(--border-color)",
                                fontFamily: "monospace",
                                textAlign: "left"
                              }}>{item.pageText}</pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Bar */}
              {totalModalPages > 1 && (
                <div style={{
                  padding: "10px 24px",
                  background: "var(--bg-primary)",
                  borderTop: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "12px",
                  color: "var(--text-secondary)"
                }}>
                  <div>
                    Showing <strong>{filtered.length === 0 ? 0 : startIndex + 1}</strong> to <strong>{Math.min(startIndex + modalPageSize, filtered.length)}</strong> of <strong>{filtered.length}</strong> orders
                    {modalSelectedShopFilter !== "ALL" && ` (filtered for ${modalSelectedShopFilter})`}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span>Rows per page:</span>
                    <select
                      value={modalPageSize}
                      onChange={(e) => { setModalPageSize(Number(e.target.value)); setModalPage(1); }}
                      style={{
                        padding: "3px 8px",
                        borderRadius: "4px",
                        fontSize: "12px",
                        background: "var(--bg-secondary)",
                        border: "1px solid var(--border-color)",
                        color: "var(--text-primary)"
                      }}
                    >
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value={250}>250</option>
                    </select>

                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setModalPage(p => Math.max(1, p - 1))}
                      style={{
                        padding: "4px 12px",
                        borderRadius: "4px",
                        fontSize: "12px",
                        background: safePage <= 1 ? "var(--bg-secondary)" : "var(--primary)",
                        color: safePage <= 1 ? "var(--text-muted)" : "#fff",
                        border: "1px solid var(--border-color)",
                        cursor: safePage <= 1 ? "not-allowed" : "pointer"
                      }}
                    >
                      Previous
                    </button>
                    <span>Page <strong>{safePage}</strong> of <strong>{totalModalPages}</strong></span>
                    <button
                      type="button"
                      disabled={safePage >= totalModalPages}
                      onClick={() => setModalPage(p => Math.min(totalModalPages, p + 1))}
                      style={{
                        padding: "4px 12px",
                        borderRadius: "4px",
                        fontSize: "12px",
                        background: safePage >= totalModalPages ? "var(--bg-secondary)" : "var(--primary)",
                        color: safePage >= totalModalPages ? "var(--text-muted)" : "#fff",
                        border: "1px solid var(--border-color)",
                        cursor: safePage >= totalModalPages ? "not-allowed" : "pointer"
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}

              {/* Footer */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 24px", borderTop: "1px solid var(--border-color)", background: "rgba(0,0,0,0.1)" }}>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  <span>Valid orders to import: </span>
                  <strong style={{ color: "var(--success)", fontSize: "15px" }}>
                    {totalValid}
                  </strong>
                  <span> / {parsedOrders.length} total across <strong>{shopKeys.length}</strong> shop{shopKeys.length > 1 ? 's' : ''}. (Duplicates & unmatched skipped).</span>
                </div>
                <div style={{ display: "flex", gap: "12px" }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => { setPreviewModalOpen(false); setParsedOrders([]); }}
                    style={{ height: "40px" }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleImportParsedOrders}
                    style={{ height: "40px", padding: "0 24px" }}
                    disabled={pdfParsing || totalValid === 0}
                  >
                    {pdfParsing ? "Importing..." : `Import ${totalValid} Orders to Respective Shops`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Exchange & Return Loss Quick Modal */}
      {lossModalOpen && lossModalOrder && (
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
            {/* Modal Header */}
            <div style={{
              padding: "18px 24px",
              background: lossModalStatus === "Exchange (2 Times)"
                ? "linear-gradient(135deg, rgba(225, 29, 72, 0.15), rgba(225, 29, 72, 0.05))"
                : lossModalStatus === "Wrong Return"
                  ? "linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(239, 68, 68, 0.05))"
                  : "linear-gradient(135deg, rgba(249, 115, 22, 0.15), rgba(249, 115, 22, 0.05))",
              borderBottom: "1px solid var(--border-color)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  backgroundColor: lossModalStatus === "Exchange (2 Times)"
                    ? "rgba(225, 29, 72, 0.2)"
                    : lossModalStatus === "Wrong Return"
                      ? "rgba(239, 68, 68, 0.2)"
                      : "rgba(249, 115, 22, 0.2)",
                  color: lossModalStatus === "Exchange (2 Times)"
                    ? "#f43f5e"
                    : lossModalStatus === "Wrong Return"
                      ? "var(--danger)"
                      : "#fb923c",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "16px"
                }}>
                  <FaExchangeAlt />
                </div>
                <div>
                  <h3 style={{ fontSize: "16px", fontWeight: "700", color: "var(--text-primary)", margin: 0 }}>
                    {lossModalStatus} Loss Details
                  </h3>
                  <p style={{ fontSize: "11px", color: "var(--text-secondary)", margin: "2px 0 0 0" }}>
                    એક્સચેન્જમાં થયેલ નુકસાન / લોસ અમાઉન્ટ દાખલ કરો
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setLossModalOpen(false); setLossModalOrder(null); }}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "16px", padding: "4px" }}
              >
                <FaTimes />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveLossModal} style={{ padding: "20px 24px" }}>
              {/* Order summary info */}
              <div style={{
                background: "var(--bg-primary)",
                border: "1px solid var(--border-color)",
                borderRadius: "12px",
                padding: "12px 16px",
                marginBottom: "16px",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "10px",
                fontSize: "12px"
              }}>
                <div style={{ gridColumn: "span 2", fontWeight: "600", color: "var(--text-primary)", borderBottom: "1px solid var(--border-color)", paddingBottom: "6px" }}>
                  📦 {lossModalOrder.productName || lossModalOrder.productId?.productName || "Product"}
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Order ID:</span>
                  <span style={{ fontFamily: "monospace", fontWeight: "600" }}>{lossModalOrder.orderNo || "-"}</span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Tracking (AWB):</span>
                  <span style={{ fontFamily: "monospace", fontWeight: "600" }}>{lossModalOrder.awbId || "-"}</span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Product Purchase Cost:</span>
                  <span style={{ fontWeight: "600", color: "var(--text-primary)" }}>
                    ₹{((lossModalOrder.purchasePrice !== undefined && lossModalOrder.purchasePrice !== null ? lossModalOrder.purchasePrice : (lossModalOrder.productId?.purchasePrice || 0)) * (lossModalOrder.quantity || 1)).toFixed(2)}
                  </span>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Status:</span>
                  <span style={{
                    fontWeight: "700",
                    color: lossModalStatus === "Exchange (2 Times)" ? "#f43f5e" : "#fb923c"
                  }}>
                    {lossModalStatus}
                  </span>
                </div>
              </div>

              {/* Base Shipping Charge Alert */}
              <div style={{
                background: lossModalStatus === "Exchange (2 Times)" ? "rgba(225, 29, 72, 0.08)" : "rgba(249, 115, 22, 0.08)",
                border: `1px solid ${lossModalStatus === "Exchange (2 Times)" ? "rgba(225, 29, 72, 0.25)" : "rgba(249, 115, 22, 0.25)"}`,
                borderRadius: "10px",
                padding: "10px 14px",
                marginBottom: "16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between"
              }}>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  <span>🚚 Base Meesho Courier Charge:</span>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                    {lossModalStatus === "Exchange (2 Times)" ? "2x Exchange Shipping Deduction" : "1x Exchange Shipping Deduction"}
                  </div>
                </div>
                <strong style={{ fontSize: "14px", color: "var(--danger)" }}>
                  -₹{lossModalStatus === "Exchange (2 Times)" ? "340.00" : "157.00"}
                </strong>
              </div>

              {/* Product Loss Input */}
              <div style={{ marginBottom: "16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                  <label style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-primary)" }}>
                    Product Loss Amount (₹) / પ્રોડક્ટ નુકસાન
                  </label>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    (ડેમેજ અથવા ખોવાયેલ પ્રોડક્ટ લોસ)
                  </span>
                </div>
                <div style={{ position: "relative" }}>
                  <span style={{
                    position: "absolute",
                    left: "14px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    fontWeight: "bold",
                    color: "var(--text-muted)",
                    fontSize: "14px"
                  }}>₹</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={lossModalAmount}
                    onChange={(e) => setLossModalAmount(e.target.value)}
                    placeholder="0.00"
                    autoFocus
                    style={{
                      width: "100%",
                      padding: "10px 14px 10px 30px",
                      borderRadius: "10px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-primary)",
                      color: "var(--text-primary)",
                      fontSize: "14px",
                      fontWeight: "600",
                      outline: "none"
                    }}
                  />
                </div>

                {/* Quick Helper Buttons */}
                {(() => {
                  const pVal = lossModalOrder.purchasePrice !== undefined && lossModalOrder.purchasePrice !== null ? lossModalOrder.purchasePrice : (lossModalOrder.productId?.purchasePrice || 0);
                  const qVal = lossModalOrder.quantity || 1;
                  const totalCost = pVal * qVal;
                  return (
                    <div style={{ display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => setLossModalAmount("0")}
                        style={{
                          fontSize: "11px",
                          padding: "4px 10px",
                          borderRadius: "6px",
                          border: "1px solid var(--border-color)",
                          background: lossModalAmount === "0" || lossModalAmount === "" ? "rgba(16, 185, 129, 0.15)" : "var(--bg-primary)",
                          color: lossModalAmount === "0" || lossModalAmount === "" ? "var(--success)" : "var(--text-secondary)",
                          cursor: "pointer",
                          fontWeight: "600"
                        }}
                      >
                        ₹0 (Only Courier Charge)
                      </button>
                      {totalCost > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setLossModalAmount(String(totalCost))}
                            style={{
                              fontSize: "11px",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              border: "1px solid var(--border-color)",
                              background: lossModalAmount === String(totalCost) ? "rgba(239, 68, 68, 0.15)" : "var(--bg-primary)",
                              color: lossModalAmount === String(totalCost) ? "var(--danger)" : "var(--text-secondary)",
                              cursor: "pointer",
                              fontWeight: "600"
                            }}
                          >
                            Full Product Cost (₹{totalCost})
                          </button>
                          <button
                            type="button"
                            onClick={() => setLossModalAmount(String(Math.round(totalCost / 2)))}
                            style={{
                              fontSize: "11px",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              border: "1px solid var(--border-color)",
                              background: lossModalAmount === String(Math.round(totalCost / 2)) ? "rgba(249, 115, 22, 0.15)" : "var(--bg-primary)",
                              color: lossModalAmount === String(Math.round(totalCost / 2)) ? "#fb923c" : "var(--text-secondary)",
                              cursor: "pointer",
                              fontWeight: "600"
                            }}
                          >
                            50% Cost (₹{Math.round(totalCost / 2)})
                          </button>
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Platform Claim Status */}
              <div style={{
                background: "var(--bg-primary)",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                padding: "12px",
                marginBottom: "16px"
              }}>
                <div style={{ display: "grid", gridTemplateColumns: lossModalClaimStatus === "Approved" ? "1fr 1fr" : "1fr", gap: "10px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", marginBottom: "4px" }}>
                      Platform Claim Status
                    </label>
                    <select
                      value={lossModalClaimStatus}
                      onChange={(e) => setLossModalClaimStatus(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color)",
                        background: "var(--bg-secondary)",
                        color: "var(--text-primary)",
                        fontSize: "12px",
                        fontWeight: "600"
                      }}
                    >
                      <option value="No Claim">No Claim</option>
                      <option value="Pending">Pending Claim</option>
                      <option value="Approved">Approved</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </div>
                  {lossModalClaimStatus === "Approved" && (
                    <div>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)", marginBottom: "4px" }}>
                        Claim Received Amount (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={lossModalClaimAmount}
                        onChange={(e) => setLossModalClaimAmount(e.target.value)}
                        placeholder="0.00"
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: "8px",
                          border: "1px solid var(--border-color)",
                          background: "var(--bg-secondary)",
                          color: "var(--text-primary)",
                          fontSize: "12px",
                          fontWeight: "600"
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Live Net Loss Calculation Box */}
              {(() => {
                const baseCharge = lossModalStatus === "Exchange (2 Times)" ? 340 : 157;
                const enteredLoss = Number(lossModalAmount) || 0;
                const enteredClaim = lossModalClaimStatus === "Approved" ? (Number(lossModalClaimAmount) || 0) : 0;
                const netLoss = enteredClaim - baseCharge - enteredLoss;

                return (
                  <div style={{
                    padding: "16px",
                    background: "rgba(239, 68, 68, 0.08)",
                    border: "1px solid rgba(239, 68, 68, 0.3)",
                    borderRadius: "12px",
                    marginBottom: "20px"
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", fontSize: "12px" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Base Shipping Charge:</span>
                      <strong style={{ color: "var(--danger)" }}>-₹{baseCharge.toFixed(2)}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", fontSize: "12px" }}>
                      <span style={{ color: "var(--text-secondary)" }}>Product Damage / Missing Loss:</span>
                      <strong style={{ color: enteredLoss > 0 ? "var(--danger)" : "var(--text-muted)" }}>
                        -₹{enteredLoss.toFixed(2)}
                      </strong>
                    </div>
                    {lossModalClaimStatus === "Approved" && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", fontSize: "12px" }}>
                        <span style={{ color: "var(--text-secondary)" }}>Platform Claim Credit:</span>
                        <strong style={{ color: "var(--success)" }}>+₹{enteredClaim.toFixed(2)}</strong>
                      </div>
                    )}
                    <div style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginTop: "8px",
                      paddingTop: "10px",
                      borderTop: "1px dashed rgba(239, 68, 68, 0.3)"
                    }}>
                      <div>
                        <span style={{ fontSize: "13px", fontWeight: "700", color: "var(--text-primary)", display: "block" }}>
                          Total Loss (કુલ ચોખ્ખો લોસ):
                        </span>
                        <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                          ({lossModalStatus} final impact on ledger)
                        </span>
                      </div>
                      <strong style={{
                        fontSize: "18px",
                        fontWeight: "800",
                        color: netLoss >= 0 ? "var(--success)" : "var(--danger)"
                      }}>
                        ₹{netLoss.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              {/* Re-Dispatch Shortcut Banner in Modal */}
              {(lossModalStatus === "Exchange (1 Time)" || lossModalStatus === "Exchange (2 Times)") && (
                <div style={{
                  background: "rgba(99, 102, 241, 0.08)",
                  border: "1px dashed rgba(99, 102, 241, 0.35)",
                  borderRadius: "10px",
                  padding: "10px 14px",
                  marginBottom: "16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px"
                }}>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    <span style={{ fontWeight: "600", color: "var(--text-primary)" }}>📦 Need to dispatch 2nd replacement item?</span>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                      બીજી વાર રિપ્લેસમેન્ટ પ્રોડક્ટ મોકલવાની એન્ટ્રી કરો ({lossModalOrder.orderNo ? `${lossModalOrder.orderNo}-EX1` : "Re-dispatch"})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreateExchangeReDispatch(lossModalOrder)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: "6px",
                      background: "var(--primary)",
                      color: "white",
                      border: "none",
                      fontSize: "11px",
                      fontWeight: "700",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      display: "flex",
                      alignItems: "center",
                      gap: "5px"
                    }}
                  >
                    <FaBoxes /> Create 2nd Dispatch
                  </button>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => { setLossModalOpen(false); setLossModalOrder(null); }}
                  style={{ height: "42px", padding: "0 18px", borderRadius: "10px" }}
                >
                  Cancel (રદ કરો)
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                  style={{
                    height: "42px",
                    padding: "0 24px",
                    borderRadius: "10px",
                    background: lossModalStatus === "Exchange (2 Times)" ? "linear-gradient(135deg, #e11d48, #be123c)" : "linear-gradient(135deg, #ea580c, #c2410c)",
                    border: "none",
                    fontWeight: "700",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px"
                  }}
                >
                  <FaCalculator />
                  {submitting ? "Saving..." : "Confirm & Save Loss (સેવ કરો)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Confirmation and Alert Modals */}
      <ConfirmModal
        isOpen={deleteConfirmOpen}
        title="Delete Order Row"
        message="Are you sure you want to delete this order entry from the sales ledger? This action cannot be undone."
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
        isOpen={bulkDeleteConfirmOpen}
        title="Delete Selected Orders"
        message={`Are you sure you want to delete the ${selectedOrderIds.length} selected order entries from the sales ledger? This action cannot be undone.`}
        onConfirm={handleConfirmBulkDelete}
        onCancel={() => {
          setBulkDeleteConfirmOpen(false);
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

export default Ledger;
