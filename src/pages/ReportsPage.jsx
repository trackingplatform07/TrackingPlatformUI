import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiCalendar, FiChevronDown, FiColumns, FiDollarSign, FiDownload, FiEye, FiFilter, FiInfo, FiLayers, FiMousePointer, FiPlay, FiTarget, FiTrendingUp, FiX } from "react-icons/fi";
import { FaRegCreditCard } from "react-icons/fa6";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import { TIMEZONES, useCurrencies } from "../data/billingOptions";
import "../css/ReportsPage.css";

// ---------------------------------------------------------------------------
// Basic Report table: which column picks (Columns panel) it can show, how each is
// labelled, which header band it sits under, and how its value is read from a row.
// Metric values come from tracking data; until a tracking API exists they are 0.
const BASIC_COLUMN_DEFS = {
  OfferID: { label: "Offer ID", band: "dim", value: (row) => row.offerId },
  Advertiser: { label: "Advertiser", band: "dim", value: (row) => row.advertiserName },
  AdvertiserID: { label: "Advertiser ID", band: "dim", value: (row) => row.advertiserId },
  Affiliate: { label: "Affiliate", band: "dim", value: (row) => row.affiliateName },
  AffiliateID: { label: "Affiliate ID", band: "dim", value: (row) => row.affiliateId },
  AffiliateManager: { label: "Affiliate Manager", band: "dim", value: (row) => row.affiliateManager },
  OfferCategory: { label: "Offer Category", band: "dim", value: (row) => row.offerCategoryId },
  ExternalOfferID: { label: "External Offer ID", band: "dim", value: (row) => row.externalOfferId },
  GrossImps: { label: "Impressions", band: "traffic", numeric: true, value: (row) => row.impressions },
  UniqueImps: { label: "Unique Imps", band: "traffic", numeric: true, value: (row) => row.uniqueImpressions },
  GrossClicksTotal: { label: "Gross Clicks", band: "traffic", numeric: true, value: (row) => row.clicks },
  UniqueClicks: { label: "Unique Clicks", band: "traffic", numeric: true, value: (row) => row.uniqueClicks },
  ConversionsTotal: { label: "Conversions", band: "performance", numeric: true, value: (row) => row.conversions },
  CR: { label: "CR", band: "performance", numeric: true, percent: true, value: (row) => (row.clicks ? (row.conversions / row.clicks) * 100 : 0) },
  AdvertiserModel: { label: "Advertiser Model", band: "performance", value: (row) => row.advertiserModel },
  AffiliateModel: { label: "Affiliate Model", band: "performance", value: (row) => row.affiliateModel },
  AdvertiserPrice: { label: "Advertiser Price", band: "revenue", numeric: true, money: true, value: (row) => row.revenue },
  AffiliatePayout: { label: "Affiliate Payout", band: "revenue", numeric: true, money: true, value: (row) => row.payout },
  Profit: { label: "Profit", band: "revenue", numeric: true, money: true, value: (row) => row.revenue - row.payout },
  Currency: { label: "Currency", band: "tail", value: (row) => row.currency },
  Status: { label: "Status", band: "tail", value: (row) => row.status },
};

const COLUMN_RANK = Object.keys(BASIC_COLUMN_DEFS);
const BAND_ORDER = ["dim", "traffic", "performance", "revenue", "tail", "other"];
const BAND_LABELS = { traffic: "Traffic", performance: "Performance", revenue: "Revenue" };

const EMPTY_REPORT_FILTERS = {
  offerId: "",
  advertiserId: "",
  affiliateId: "",
  manager: "",
  event: "",
  currencyConvert: "",
  subOffer: "",
  logType: "",
  hourFilter: "",
  status: "",
  searchBy: "",
  searchValue: "",
  timezone: "+00:00",
  orderBy: "impressions",
  orderDir: "desc",
  reportExport: false,
};

const ORDER_BY_OPTIONS = [
  { value: "impressions", label: "Impressions" },
  { value: "clicks", label: "Clicks" },
  { value: "conversions", label: "Conversions" },
  { value: "revenue", label: "Revenue" },
  { value: "payout", label: "Payout" },
  { value: "profit", label: "Profit" },
  { value: "offerId", label: "Offer ID" },
];

const SEARCH_BY_OPTIONS = [
  { value: "offerName", label: "Offer Name" },
  { value: "offerId", label: "Offer ID" },
  { value: "affiliate", label: "Affiliate" },
  { value: "advertiser", label: "Advertiser" },
];

const pad = (number) => String(number).padStart(2, "0");
const localDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dayRange = (start, end = start) => ({ start: `${localDate(start)}T00:00:00`, end: `${localDate(end)}T23:59:59` });

// quick ranges for the period picker
const PERIOD_PRESETS = [
  { label: "Today", range: () => dayRange(new Date()) },
  { label: "Yesterday", range: () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayRange(d); } },
  { label: "Last 7 Days", range: () => { const d = new Date(); d.setDate(d.getDate() - 6); return dayRange(d, new Date()); } },
  { label: "This Month", range: () => { const n = new Date(); return dayRange(new Date(n.getFullYear(), n.getMonth(), 1), new Date(n.getFullYear(), n.getMonth() + 1, 0)); } },
  { label: "Last Month", range: () => { const n = new Date(); return dayRange(new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 0)); } },
];

const formatPeriod = (value) => {
  if (!value) return "—";
  const text = value.replace("T", " ").slice(0, 19);
  return text.length === 16 ? `${text}:00` : text;
};
const formatNumber = (value, digits = 0) =>
  Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

const toList = (data) => (Array.isArray(data) ? data : data?.items || data?.data || []);

const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const downloadCsv = (fileName, header, rows) => {
  const body = [header, ...rows].map((line) => line.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const reportTemplates = [
  { key: "basic", label: "Basic Report", icon: "📊" },
  { key: "offer", label: "Offer" },
  { key: "affiliate", label: "Affiliate" },
  { key: "country", label: "Country" },
  { key: "events", label: "Events" },
  { key: "fraud-fender", label: "Fraud Fender", icon: "🛡", accent: true },
  { key: "igaming-badge", label: "iGaming", icon: "📶" },
];

const reportTemplatesRow2 = [
  { key: "smart-offer", label: "Smart Offer", icon: "🔀" },
  { key: "igaming", label: "igaming", hasCaret: true },
];

const COLUMN_GROUPS = [
  {
    title: "Timing",
    columns: [
      "Date", "Month", "Hour", "Time",
      "OfferID", "SubOfferID", "ExternalOfferID", "AdvertiserID",
      "Advertiser", "AdvertiserManager", "AffiliateID", "Affiliate",
      "AffiliateManager", "SubAffiliate", "OfferCategory",
    ],
  },
  {
    title: "Sum/Count Reports",
    columns: [
      "GrossClicksTotal", "GrossClicksApproved", "GrossClicksRejected", "UniqueClicks",
      "GrossImps", "UniqueImps", "ConversionsTotal", "ConversionsApproved",
      "ConversionsPending", "ConversionsRejected", "AdvertiserModel", "AffiliateModel",
      "AdvertiserPrice", "AdvertiserPriceApproved", "AdvertiserPricePending", "AdvertiserPriceRejected",
      "AffiliatePayout", "AffiliatePayoutApproved", "AffiliatePayoutPending", "AffiliatePayoutRejected",
      "Sale", "SaleApproved", "SalePending", "SaleRejected",
      "Profit", "ProfitApproved", "ProfitPending", "ProfitRejected",
      "Profit(Total-Approved)", "Currency",
    ],
  },
  {
    title: "Device Data",
    columns: [
      "IPaddress", "ProxyIP", "GeoCountry", "GeoState",
      "GeoCity", "GeoISP", "CouponID", "ProductID",
    ],
  },
  {
    title: "Data Sources",
    columns: [
      "UserAgent", "ReferralDomain", "ReferralURL", "DeviceType",
      "DeviceBrowser", "DeviceOS", "DeviceOSver", "DeviceBrand",
      "DeviceModel", "DeviceLanguage", "Event", "TID",
      "ImpressionID", "AffiliateClickID", "AffiliateSub1", "AffiliateSub2",
      "AffiliateSub3", "AffiliateSub4", "AffiliateSub5", "AffiliateSub6",
      "AffiliateSub7", "AffiliateSub8", "AffiliateSub9", "AffiliateSub10",
      "CreativeID", "AdvertiserSub1", "AdvertiserSub2", "AdvertiserSub3",
      "AdvertiserSub4", "AdvertiserSub5", "AdvertiserSub7", "OutURL",
      "TrackingDomain", "LandingPage", "SourceID", "DeviceID",
      "iosIDFA", "ShortURL", "GoogleAID", "AndroidID",
      "FallbackOffer", "FallbackURL", "ClickPixel", "Status",
      "CTR", "EPC", "CPC", "eCPM",
      "eRPM", "eCostPerConversion", "eRevenuePerConversion", "CR",
      "CRApproved", "FilterLog", "StatusType", "CRRejected",
      "CRApprovedClicks/GrossConv.",
    ],
  },
  {
    title: "iGaming",
    columns: [
      "Registrations", "Deposits", "DepositsAmount", "FTD",
      "FTDAmount", "Re-deposits", "Re-depositsAmount", "Wins",
      "WinsAmount", "Withdrawals", "WithdrawalsAmount", "Bonuses",
      "BonusesAmount", "GGR", "NGR", "UserID",
      "(IG)ProductID", "CRReg", "CRDep", "CR(Reg-Dep)",
    ],
  },
];

const DEFAULT_SELECTED_COLUMNS = [
  "OfferID", "Advertiser", "Affiliate",
  "GrossImps", "GrossClicksTotal", "ConversionsTotal", "CR", "AdvertiserPrice", "AffiliatePayout", "Profit", "Currency",
  "Status",
];

const TOTAL_COLUMN_COUNT = COLUMN_GROUPS.reduce((total, group) => total + group.columns.length, 0);

const COUNTRY_FLAGS = {
  "India": "🇮🇳",
  "United States": "🇺🇸",
  "United Kingdom": "🇬🇧",
  "Canada": "🇨🇦",
  "Australia": "🇦🇺",
  "Germany": "🇩🇪",
  "France": "🇫🇷",
  "Japan": "🇯🇵",
  "Brazil": "🇧🇷",
};

const countryFlag = (country) => COUNTRY_FLAGS[country] || "🌐";

const IGAMING_METRICS = [
  "Registrations", "Deposits", "DepositsAmount", "Bets", "BetsAmount",
  "Wins", "WinsAmount", "Withdrawals", "WithdrawalsAmount", "Bonuses",
  "BonusesAmount", "GGR", "NGR",
];

const FRAUD_FENDER_CARDS = [
  { key: "ip", title: "IP Address", icon: "📶", column: "IP Address" },
  { key: "proxyIp", title: "Proxy IP", icon: "📶", column: "IP Address" },
  { key: "country", title: "Country", icon: "⚑", column: "Country" },
  { key: "isp", title: "ISP", icon: "📶", column: "ISP" },
  { key: "os", title: "OS", icon: "▦", column: "OS" },
  { key: "device", title: "Device", icon: "📱", column: "Device" },
  { key: "browser", title: "Browser", icon: "▭", column: "Browser" },
  { key: "affiliate", title: "Affiliate", icon: "👥", column: "Affiliate" },
  { key: "offer", title: "Offer", icon: "⊙", column: "Offer" },
  { key: "hourly", title: "Hourly", icon: "🕐", column: "Hour" },
  { key: "refDomain", title: "Ref Domain", icon: "📶", column: "Ref Domain" },
  { key: "subAffId", title: "Sub Affiliate ID", icon: "📶", column: "Sub Aff ID" },
];

// mode "test": the Test Reports page — the same report for one test affiliate
export default function ReportsPage({ mode = "live" }) {
  const isTest = mode === "test";
  const navigate = useNavigate();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState("basic");
  // default period: today in local time
  const [periodStart, setPeriodStart] = useState(() => dayRange(new Date()).start);
  const [periodEnd, setPeriodEnd] = useState(() => dayRange(new Date()).end);
  const [showEntries, setShowEntries] = useState(10);
  // name of the quick range picked in the period picker ("Custom" after editing the dates)
  const [periodPreset, setPeriodPreset] = useState("Today");
  const [testAffiliateId, setTestAffiliateId] = useState("");

  const [reportRows, setReportRows] = useState([]);
  const [reportRowsLoading, setReportRowsLoading] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  // header click sorting: { key, dir } — overrides "Order By" from the Filters panel
  const [sort, setSort] = useState(null);
  const [periodOpen, setPeriodOpen] = useState(false);
  const periodRef = useRef(null);

  // Filters panel: what is being edited, and what is applied to the table
  const [draftFilters, setDraftFilters] = useState(EMPTY_REPORT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_REPORT_FILTERS);
  const [filterLists, setFilterLists] = useState({ offers: [], affiliates: [], advertisers: [], employees: [], events: [], loaded: false });
  const currencies = useCurrencies();

  const [fraudSubAffFilter, setFraudSubAffFilter] = useState("");
  const [fraudAffiliateId, setFraudAffiliateId] = useState("");
  const [fraudOfferId, setFraudOfferId] = useState("");
  const [fraudDateStart, setFraudDateStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [fraudDateEnd, setFraudDateEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [fraudOffers, setFraudOffers] = useState([]);
  const [fraudOffersLoading, setFraudOffersLoading] = useState(false);
  const [fraudAffiliates, setFraudAffiliates] = useState([]);
  const [fraudAffiliatesLoading, setFraudAffiliatesLoading] = useState(false);

  useEffect(() => {
    if (activeTemplate !== "fraud-fender") return undefined;
    const controller = new AbortController();

    const loadFraudOffers = async () => {
      try {
        setFraudOffersLoading(true);
        const response = await fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" }, signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load offers");
        const data = await response.json();
        setFraudOffers(Array.isArray(data) ? data : data.items || data.data || []);
      } catch (error) {
        if (error.name !== "AbortError") setFraudOffers([]);
      } finally {
        if (!controller.signal.aborted) setFraudOffersLoading(false);
      }
    };

    loadFraudOffers();
    return () => controller.abort();
  }, [activeTemplate]);

  useEffect(() => {
    if (activeTemplate !== "fraud-fender") return undefined;
    const controller = new AbortController();

    const loadFraudAffiliates = async () => {
      try {
        setFraudAffiliatesLoading(true);
        const response = await fetch("https://localhost:7029/api/Affiliates", { headers: { accept: "*/*" }, signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load affiliates");
        const data = await response.json();
        setFraudAffiliates(Array.isArray(data) ? data : data.items || data.data || []);
      } catch (error) {
        if (error.name !== "AbortError") setFraudAffiliates([]);
      } finally {
        if (!controller.signal.aborted) setFraudAffiliatesLoading(false);
      }
    };

    loadFraudAffiliates();
    return () => controller.abort();
  }, [activeTemplate]);

  const [fraudSettings, setFraudSettings] = useState([]);
  const [fraudSettingsLoading, setFraudSettingsLoading] = useState(false);

  useEffect(() => {
    if (activeTemplate !== "fraud-fender") return undefined;
    const controller = new AbortController();

    const loadFraudSettings = async () => {
      try {
        setFraudSettingsLoading(true);
        const response = await fetch("https://localhost:7150/api/AntiFraudSettings", { headers: { accept: "*/*" }, signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load anti fraud settings");
        const data = await response.json();
        setFraudSettings(Array.isArray(data) ? data : data.items || data.data || []);
      } catch (error) {
        if (error.name !== "AbortError") setFraudSettings([]);
      } finally {
        if (!controller.signal.aborted) setFraudSettingsLoading(false);
      }
    };

    loadFraudSettings();
    return () => controller.abort();
  }, [activeTemplate]);

  const parseClickBlockFilters = (setting) => {
    try {
      return JSON.parse(setting.clickBlockFiltersJson || "{}") || {};
    } catch {
      return {};
    }
  };

  const fraudFenderCardRows = (cardKey) => {
    const filterField = { ip: "ip", refDomain: "referral_domain", subAffId: "sub_aff_id" }[cardKey];

    if (filterField) {
      const seen = new Set();
      const rows = [];
      fraudSettings.forEach((setting) => {
        const value = parseClickBlockFilters(setting)[filterField];
        if (value && value.trim() && !seen.has(value)) {
          seen.add(value);
          rows.push({ key: `${setting.id}-${value}`, value });
        }
      });
      return rows;
    }

    if (cardKey === "affiliate") {
      const seen = new Set();
      const rows = [];
      fraudSettings.forEach((setting) => {
        const affId = parseClickBlockFilters(setting).aff_id;
        if (affId && affId.trim() && !seen.has(affId)) {
          seen.add(affId);
          const affiliate = fraudAffiliates.find((item) => String(item.id) === String(affId));
          rows.push({ key: `${setting.id}-${affId}`, value: affiliate ? `${affiliate.id} ~ ${affiliateName(affiliate)}` : affId });
        }
      });
      return rows;
    }

    if (cardKey === "offer") {
      const seen = new Set();
      const rows = [];
      fraudSettings.forEach((setting) => {
        if (setting.offerId && !seen.has(setting.offerId)) {
          seen.add(setting.offerId);
          const offer = fraudOffers.find((item) => String(item.id) === String(setting.offerId));
          rows.push({ key: `${setting.id}-${setting.offerId}`, value: offer ? `${offer.id} ~ ${offer.offerName}` : String(setting.offerId) });
        }
      });
      return rows;
    }

    return null;
  };

  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  // the drawer shows either the Filters or the Columns section

  const [panelMode, setPanelMode] = useState("filters");
  const [filtersSectionOpen, setFiltersSectionOpen] = useState(false);
  const [columnsSectionOpen, setColumnsSectionOpen] = useState(true);
  const [columnSearch, setColumnSearch] = useState("");
  const [selectedColumns, setSelectedColumns] = useState(() => new Set(DEFAULT_SELECTED_COLUMNS));

  const toggleColumn = (column) => {
    setSelectedColumns((current) => {
      const next = new Set(current);
      if (next.has(column)) next.delete(column);
      else next.add(column);
      return next;
    });
  };

  const columnMatchesSearch = (column) =>
    !columnSearch.trim() || column.toLowerCase().includes(columnSearch.trim().toLowerCase());

  const affiliateName = (affiliate) =>
    [affiliate.firstName, affiliate.lastName].filter(Boolean).join(" ") || affiliate.companyName || "Unnamed Affiliate";

  const isWithinPeriod = (value) => {
    if (!value) return true;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return true;
    const start = periodStart ? new Date(periodStart) : null;
    const end = periodEnd ? new Date(periodEnd) : null;
    if (start && date < start) return false;
    if (end && date > end) return false;
    return true;
  };

  const selectTemplate = (key) => {
    setActiveTemplate(key);
    setReportSubmitted(false);
    setReportRows([]);
    setCurrentPage(1);
    setSort(null);
  };

  // close the period picker on an outside click
  useEffect(() => {
    if (!periodOpen) return undefined;
    const close = (event) => { if (periodRef.current && !periodRef.current.contains(event.target)) setPeriodOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [periodOpen]);

  // dropdown lists for the Filters panel, loaded the first time it opens
  const loadFilterLists = async () => {
    if (filterLists.loaded) return;
    const load = (url) => fetch(url, { headers: { accept: "*/*" } }).then((response) => (response.ok ? response.json() : [])).then(toList).catch(() => []);
    const [offers, affiliates, advertisers, employees, events] = await Promise.all([
      load("https://localhost:7150/api/Offers"),
      load("https://localhost:7029/api/Affiliates"),
      load("https://localhost:7129/api/Advertisers"),
      load("https://localhost:7150/api/EmployeeAccesses"),
      load("https://localhost:7150/api/EventGoals"),
    ]);
    setFilterLists({ offers, affiliates, advertisers, employees, events, loaded: true });
  };

  useEffect(() => {
    if (isTest) loadFilterLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTest]);

  const testAffiliate = filterLists.affiliates.find((affiliate) => String(affiliate.id) === testAffiliateId);
  const testAffiliateLabel = testAffiliate ? `${testAffiliate.id} - ${affiliateName(testAffiliate)}` : "";

  const openPanel = (mode) => {
    setPanelMode(mode);
    if (mode === "filters") {
      setFiltersSectionOpen(true);
      setDraftFilters(appliedFilters);
      loadFilterLists();
    } else {
      setColumnsSectionOpen(true);
    }
    setShowFiltersPanel(true);
  };

  const updateDraft = (key, value) => setDraftFilters((current) => ({ ...current, [key]: value }));

  const metricOf = (row, key) => {
    if (key === "profit") return Number(row.revenue || 0) - Number(row.payout || 0);
    if (key === "offerId") return Number(row.offerId ?? row.id ?? 0);
    return Number(row[key] || 0);
  };

  // rows after the Filters panel, then sorted (header click first, else Order By)
  const filteredRows = useMemo(() => {
    const f = appliedFilters;
    const term = f.searchValue.trim().toLowerCase();
    const rows = reportRows.filter((row) => {
      if (f.offerId && row.offerId !== undefined && String(row.offerId) !== f.offerId) return false;
      if (f.advertiserId && row.advertiserId !== undefined && String(row.advertiserId) !== f.advertiserId) return false;
      if (f.affiliateId && row.affiliateId !== undefined && String(row.affiliateId) !== f.affiliateId) return false;
      // test mode: only the chosen test affiliate's rows (rows without an affiliate are left out)
      if (isTest && testAffiliateId && String(row.affiliateId ?? "") !== testAffiliateId) return false;
      if (f.manager && row.affiliateManager !== undefined && String(row.affiliateManager).toLowerCase() !== f.manager.toLowerCase()) return false;
      if (f.event && row.event !== undefined && row.event !== f.event) return false;
      if (f.subOffer && row.subOfferId !== undefined && String(row.subOfferId) !== f.subOffer.trim()) return false;
      if (f.status && row.status !== undefined && String(row.status).toLowerCase() !== f.status.toLowerCase()) return false;
      if (term && f.searchBy) {
        const field = {
          offerName: row.offerName ?? row.label,
          offerId: row.offerId ?? row.id,
          affiliate: row.affiliateName ?? row.affiliateLabel,
          advertiser: row.advertiserName,
        }[f.searchBy];
        if (!String(field ?? "").toLowerCase().includes(term)) return false;
      }
      return true;
    });
    const key = sort?.key || f.orderBy;
    const dir = sort ? sort.dir : f.orderDir;
    if (!key) return rows;
    const factor = dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const def = BASIC_COLUMN_DEFS[key];
      const left = def ? def.value(a) : metricOf(a, key);
      const right = def ? def.value(b) : metricOf(b, key);
      if (typeof left === "number" && typeof right === "number") return (left - right) * factor;
      return String(left ?? "").localeCompare(String(right ?? ""), undefined, { numeric: true }) * factor;
    });
  }, [reportRows, appliedFilters, sort, isTest, testAffiliateId]);

  const pageSize = Math.max(1, Number(showEntries) || 10);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const page = Math.min(currentPage, totalPages);
  const pagedRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  // summary cards: totals of the rows in the table
  const totals = filteredRows.reduce((sum, row) => ({
    impressions: sum.impressions + metricOf(row, "impressions"),
    clicks: sum.clicks + metricOf(row, "clicks"),
    conversions: sum.conversions + metricOf(row, "conversions"),
    revenue: sum.revenue + metricOf(row, "revenue"),
    payout: sum.payout + metricOf(row, "payout"),
  }), { impressions: 0, clicks: 0, conversions: 0, revenue: 0, payout: 0 });

  const activeFilterCount = ["offerId", "advertiserId", "affiliateId", "manager", "event", "currencyConvert", "subOffer", "logType", "hourFilter", "status", "searchValue"]
    .filter((key) => String(appliedFilters[key] || "").trim()).length;

  // Basic Report columns, from the Columns panel picks, grouped into header bands
  const basicColumns = COLUMN_GROUPS.flatMap((group) => group.columns)
    .filter((key) => selectedColumns.has(key))
    .map((key) => ({ key, ...(BASIC_COLUMN_DEFS[key] || { label: key, band: "other", value: (row) => row[key] }) }))
    .sort((a, b) => (BAND_ORDER.indexOf(a.band) - BAND_ORDER.indexOf(b.band))
      || (COLUMN_RANK.indexOf(a.key) === -1 ? 999 : COLUMN_RANK.indexOf(a.key)) - (COLUMN_RANK.indexOf(b.key) === -1 ? 999 : COLUMN_RANK.indexOf(b.key)));
  const basicBands = basicColumns.reduce((bands, column) => {
    const last = bands[bands.length - 1];
    // Offer ID takes two cells (id + offer name)
    const width = column.key === "OfferID" ? 2 : 1;
    if (last && last.band === column.band) last.span += width;
    else bands.push({ band: column.band, span: width });
    return bands;
  }, []);

  const toggleSort = (key) => {
    setSort((current) => (current?.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
    setCurrentPage(1);
  };

  const cellText = (column, row) => {
    const value = column.value(row);
    if (column.percent) return `${formatNumber(value, 2)}%`;
    if (column.money) return formatNumber(value, 2);
    if (column.numeric) return formatNumber(value);
    return value === undefined || value === null || value === "" ? "-" : value;
  };

  const totalText = (column) => {
    if (column.key === "CR") return `${formatNumber(totals.clicks ? (totals.conversions / totals.clicks) * 100 : 0, 2)}%`;
    if (!column.numeric) return "";
    const sum = filteredRows.reduce((total, row) => total + Number(column.value(row) || 0), 0);
    return column.money ? formatNumber(sum, 2) : formatNumber(sum);
  };

  const exportRows = () => {
    if (activeTemplate === "basic") {
      downloadCsv(`basic-report-${localDate(new Date())}.csv`, basicColumns.map((column) => column.label),
        filteredRows.map((row) => basicColumns.map((column) => cellText(column, row))));
      return;
    }
    const keys = [...new Set(filteredRows.flatMap((row) => Object.keys(row)))].filter((key) => !/Path$/.test(key));
    downloadCsv(`${activeTemplate}-report-${localDate(new Date())}.csv`, keys, filteredRows.map((row) => keys.map((key) => row[key])));
  };

  // "Report Export" ticked: Apply also downloads the report once the new filters are in place
  const exportAfterApply = useRef(false);

  const applyFilters = () => {
    exportAfterApply.current = draftFilters.reportExport;
    setAppliedFilters({ ...draftFilters, reportExport: false });
    setDraftFilters((current) => ({ ...current, reportExport: false }));
    setSort(null);
    setCurrentPage(1);
    setShowFiltersPanel(false);
  };

  useEffect(() => {
    if (!exportAfterApply.current) return;
    exportAfterApply.current = false;
    if (reportSubmitted && filteredRows.length) exportRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedFilters]);

  const resetFilters = () => {
    setDraftFilters(EMPTY_REPORT_FILTERS);
    setAppliedFilters(EMPTY_REPORT_FILTERS);
    setSort(null);
    setCurrentPage(1);
  };

  const submitReport = async () => {
    if (activeTemplate !== "offer" && activeTemplate !== "affiliate" && activeTemplate !== "country" && activeTemplate !== "events" && activeTemplate !== "igaming-badge" && activeTemplate !== "smart-offer" && activeTemplate !== "basic") {
      setReportRows([]);
      setReportSubmitted(true);
      return;
    }

    try {
      setReportRowsLoading(true);
      setCurrentPage(1);
      if (activeTemplate === "basic") {
        const [offersResponse, affiliatesResponse, linkingRulesResponse, advertisersResponse, statsResponse] = await Promise.all([
          fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7029/api/Affiliates", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7150/api/OfferLinkingRules", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7129/api/Advertisers", { headers: { accept: "*/*" } }).catch(() => null),
          // clicks / conversions / revenue / payout recorded by the tracking links (/c, /p) in the period
          fetch(`https://localhost:7150/api/Tracking/stats?from=${encodeURIComponent(new Date(periodStart).toISOString())}&to=${encodeURIComponent(new Date(periodEnd).toISOString())}`, { headers: { accept: "*/*" } }).catch(() => null),
        ]);
        if (!offersResponse.ok) throw new Error("Unable to load offers");
        const offersData = await offersResponse.json();
        const affiliatesData = affiliatesResponse.ok ? await affiliatesResponse.json() : [];
        const linkingRulesData = linkingRulesResponse.ok ? await linkingRulesResponse.json() : [];
        const advertisersData = advertisersResponse?.ok ? await advertisersResponse.json() : [];
        const affiliateItems = Array.isArray(affiliatesData) ? affiliatesData : affiliatesData.items || affiliatesData.data || [];
        const linkingRules = Array.isArray(linkingRulesData) ? linkingRulesData : linkingRulesData.items || linkingRulesData.data || [];
        const advertiserItems = toList(advertisersData);
        const trackingStats = statsResponse?.ok ? toList(await statsResponse.json()) : [];
        const statsFor = (offerId) => trackingStats
          .filter((row) => String(row.offerId) === String(offerId))
          .reduce((sum, row) => ({
            clicks: sum.clicks + Number(row.clicks || 0),
            uniqueClicks: sum.uniqueClicks + Number(row.uniqueClicks || 0),
            conversions: sum.conversions + Number(row.conversions || 0),
            revenue: sum.revenue + Number(row.revenue || 0),
            payout: sum.payout + Number(row.payout || 0),
          }), { clicks: 0, uniqueClicks: 0, conversions: 0, revenue: 0, payout: 0 });
        const items = (Array.isArray(offersData) ? offersData : offersData.items || offersData.data || []).filter((offer) => isWithinPeriod(offer.createdOn));
        setReportRows(items.map((offer) => {
          const rule = linkingRules.find((row) =>
            String(row.offerIds || "").split(",").map((value) => value.trim()).includes(String(offer.id))
          );
          const affId = rule ? String(rule.affiliateIds || "").split(",").map((value) => value.trim()).filter(Boolean)[0] : "";
          const affiliate = affiliateItems.find((item) => String(item.id) === String(affId));
          const advertiser = advertiserItems.find((item) => String(item.id) === String(offer.advertiserId));
          return {
            id: offer.id,
            offerId: offer.id,
            offerName: offer.offerName || "Untitled offer",
            externalOfferId: offer.externalOfferId,
            offerCategoryId: offer.offerCategoryId,
            label: `${offer.id} ~ ${offer.offerName}`,
            editPath: `/offers/${offer.id}/edit`,
            advertiserId: offer.advertiserId,
            advertiserName: advertiser
              ? [advertiser.firstName, advertiser.lastName].filter(Boolean).join(" ") || advertiser.companyName
              : (offer.advertiserId ? `#${offer.advertiserId}` : "-"),
            advertiserModel: offer.advertiserModel ? String(offer.advertiserModel).toUpperCase() : "-",
            affiliateModel: offer.affiliateModel ? String(offer.affiliateModel).toUpperCase() : "-",
            affiliateId: affiliate ? affiliate.id : (affId || undefined),
            affiliateName: affiliate ? affiliateName(affiliate) : (affId || "-"),
            affiliateManager: affiliate?.manager || "",
            affiliateLabel: affiliate ? `${affiliate.id} ~ ${affiliateName(affiliate)}` : (affId || "-"),
            affiliateEditPath: affiliate ? `/affiliate/${affiliate.id}` : null,
            // tracking metrics from the click / postback links (impressions are not tracked yet)
            impressions: 0,
            uniqueImpressions: 0,
            ...statsFor(offer.id),
            currency: offer.affiliateCurrency || offer.advertiserCurrency || "-",
            status: offer.status || "-",
          };
        }));
      } else if (activeTemplate === "smart-offer") {
        const [offersResponse, affiliatesResponse, linkingRulesResponse] = await Promise.all([
          fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7029/api/Affiliates", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7150/api/OfferLinkingRules", { headers: { accept: "*/*" } }),
        ]);
        if (!linkingRulesResponse.ok) throw new Error("Unable to load offer linking rules");
        const offersData = offersResponse.ok ? await offersResponse.json() : [];
        const affiliatesData = affiliatesResponse.ok ? await affiliatesResponse.json() : [];
        const linkingRulesData = await linkingRulesResponse.json();
        const offerItems = Array.isArray(offersData) ? offersData : offersData.items || offersData.data || [];
        const affiliateItems = Array.isArray(affiliatesData) ? affiliatesData : affiliatesData.items || affiliatesData.data || [];
        const linkingRules = (Array.isArray(linkingRulesData) ? linkingRulesData : linkingRulesData.items || linkingRulesData.data || [])
          .filter((rule) => isWithinPeriod(rule.createdOn));

        const rows = [];
        linkingRules.forEach((rule) => {
          const offerIds = String(rule.offerIds || "").split(",").map((value) => value.trim()).filter(Boolean);
          if (offerIds.length < 2) return;
          const [primaryOfferId, ...subOfferIds] = offerIds;
          const primaryOffer = offerItems.find((item) => String(item.id) === String(primaryOfferId));
          const affId = String(rule.affiliateIds || "").split(",").map((value) => value.trim()).filter(Boolean)[0];
          const affiliate = affiliateItems.find((item) => String(item.id) === String(affId));
          subOfferIds.forEach((subOfferId) => {
            rows.push({
              id: `${rule.id}-${subOfferId}`,
              offerId: primaryOfferId,
              subOfferId,
              affiliateLabel: affiliate ? `${affiliate.id} ~ ${affiliateName(affiliate)}` : (affId || "-"),
              currency: primaryOffer?.affiliateCurrency || primaryOffer?.advertiserCurrency || "-",
              status: primaryOffer?.status || rule.status || "-",
            });
          });
        });
        setReportRows(rows);
      } else if (activeTemplate === "igaming-badge") {
        const [offersResponse, affiliatesResponse, linkingRulesResponse] = await Promise.all([
          fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7029/api/Affiliates", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7150/api/OfferLinkingRules", { headers: { accept: "*/*" } }),
        ]);
        if (!offersResponse.ok) throw new Error("Unable to load offers");
        const offersData = await offersResponse.json();
        const affiliatesData = affiliatesResponse.ok ? await affiliatesResponse.json() : [];
        const linkingRulesData = linkingRulesResponse.ok ? await linkingRulesResponse.json() : [];
        const affiliateItems = Array.isArray(affiliatesData) ? affiliatesData : affiliatesData.items || affiliatesData.data || [];
        const linkingRules = Array.isArray(linkingRulesData) ? linkingRulesData : linkingRulesData.items || linkingRulesData.data || [];
        const items = (Array.isArray(offersData) ? offersData : offersData.items || offersData.data || []).filter((offer) => isWithinPeriod(offer.createdOn));
        setReportRows(items.map((offer) => {
          const rule = linkingRules.find((row) =>
            String(row.offerIds || "").split(",").map((value) => value.trim()).includes(String(offer.id))
          );
          const affId = rule ? String(rule.affiliateIds || "").split(",").map((value) => value.trim()).filter(Boolean)[0] : "";
          const affiliate = affiliateItems.find((item) => String(item.id) === String(affId));
          return {
            id: offer.id,
            label: `${offer.id} ~ ${offer.offerName}`,
            editPath: `/offers/${offer.id}/edit`,
            affiliateId: affiliate ? affiliate.id : (affId || "-"),
            currency: offer.affiliateCurrency || offer.advertiserCurrency || "-",
          };
        }));
      } else if (activeTemplate === "offer" || activeTemplate === "country") {
        const response = await fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" } });
        if (!response.ok) throw new Error("Unable to load offers");
        const data = await response.json();
        const items = (Array.isArray(data) ? data : data.items || data.data || []).filter((offer) => isWithinPeriod(offer.createdOn));
        setReportRows(items.map((offer) => ({
          id: offer.id,
          label: `${offer.id} ~ ${offer.offerName}`,
          editPath: `/offers/${offer.id}/edit`,
          currency: offer.affiliateCurrency || offer.advertiserCurrency || "-",
          status: offer.status || "-",
          geoCountry: offer.targetGeo || "All Countries",
        })));
      } else if (activeTemplate === "affiliate") {
        const response = await fetch("https://localhost:7029/api/Affiliates", { headers: { accept: "*/*" } });
        if (!response.ok) throw new Error("Unable to load affiliates");
        const data = await response.json();
        const items = (Array.isArray(data) ? data : data.items || data.data || []).filter((affiliate) => isWithinPeriod(affiliate.createdOn));
        setReportRows(items.map((affiliate) => ({
          id: affiliate.id,
          label: `${affiliate.id} ~ ${affiliateName(affiliate)} (${affiliate.companyName || affiliateName(affiliate)})`,
          editPath: `/affiliate/${affiliate.id}`,
          currency: affiliate.currency || "-",
          status: affiliate.status || "-",
        })));
      } else {
        const [eventsResponse, offersResponse] = await Promise.all([
          fetch("https://localhost:7150/api/EventGoals", { headers: { accept: "*/*" } }),
          fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" } }),
        ]);
        if (!eventsResponse.ok) throw new Error("Unable to load event goals");
        const eventsData = await eventsResponse.json();
        const offersData = offersResponse.ok ? await offersResponse.json() : [];
        const offerItems = Array.isArray(offersData) ? offersData : offersData.items || offersData.data || [];
        const items = (Array.isArray(eventsData) ? eventsData : eventsData.items || eventsData.data || []).filter((row) => isWithinPeriod(row.createdOn));
        setReportRows(items.map((row) => {
          const offer = offerItems.find((item) => String(item.id) === String(row.offerId));
          return {
            id: row.id,
            currency: offer?.affiliateCurrency || offer?.advertiserCurrency || "-",
            status: offer?.status || "-",
            event: row.eventName || "",
          };
        }));
      }
      setReportSubmitted(true);
    } catch {
      setReportRows([]);
      setReportSubmitted(true);
      alert("Unable to load the report data. Please check the API and try again.");
    } finally {
      setReportRowsLoading(false);
    }
  };

  return (
    <div className="of-layout">
      <Sidebar isCollapsed={isSidebarCollapsed} />
      <div className="of-main">
        <Header
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed((value) => !value)}
        />

        <main className="reports-page">
          <section className="reports-page-card">
            <p className="rp-subtitle">
              {isTest
                ? "Analyze clicks, conversions, revenue and profit generated by your test affiliate."
                : "Analyze clicks, conversions, revenue and profit across your network."}
            </p>

            {/* toolbar: template, period, page size, Filters, Columns, Submit */}
            <div className="rp-toolbar">
              <label className="rp-template">
                <FiLayers aria-hidden="true" />
                <span>Template:</span>
                <select value={activeTemplate} onChange={(event) => selectTemplate(event.target.value)} aria-label="Report template">
                  {[...reportTemplates, ...reportTemplatesRow2].map((template) => (
                    <option key={template.key} value={template.key}>{isTest && template.key === "basic" ? "Test Report" : template.label}</option>
                  ))}
                </select>
              </label>

              {isTest && (
                <label className="rp-template rp-test-affiliate">
                  <span>Affiliate:</span>
                  <select value={testAffiliateId} onChange={(event) => { setTestAffiliateId(event.target.value); setCurrentPage(1); }} aria-label="Test affiliate">
                    <option value="">Select affiliate</option>
                    {filterLists.affiliates.map((affiliate) => (
                      <option key={affiliate.id} value={String(affiliate.id)}>{affiliate.id} - {affiliateName(affiliate)}</option>
                    ))}
                  </select>
                </label>
              )}

              <div className="rp-period" ref={periodRef}>
                <button type="button" className="rp-period-btn" onClick={() => setPeriodOpen((open) => !open)} aria-expanded={periodOpen}>
                  {isTest ? (
                    <>
                      <FiCalendar aria-hidden="true" className="rp-period-cal" />
                      <span className="rp-period-preset">{periodPreset}</span>
                      <FiChevronDown aria-hidden="true" />
                      <span className="rp-period-range">
                        {formatPeriod(periodStart).slice(0, 16)} – {periodStart.slice(0, 10) === periodEnd.slice(0, 10) ? formatPeriod(periodEnd).slice(11, 16) : formatPeriod(periodEnd).slice(0, 16)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>{formatPeriod(periodStart)}</span>
                      <span className="rp-period-dash">–</span>
                      <span>{formatPeriod(periodEnd)}</span>
                      <FiChevronDown aria-hidden="true" />
                    </>
                  )}
                </button>
                {periodOpen && (
                  <div className="rp-period-menu">
                    <div className="rp-period-presets">
                      {PERIOD_PRESETS.map((preset) => (
                        <button
                          type="button"
                          key={preset.label}
                          onClick={() => {
                            const { start, end } = preset.range();
                            setPeriodStart(start);
                            setPeriodEnd(end);
                            setPeriodPreset(preset.label);
                          }}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <label>From
                      <input type="datetime-local" step="1" value={periodStart} onChange={(event) => { setPeriodStart(event.target.value); setPeriodPreset("Custom"); }} />
                    </label>
                    <label>To
                      <input type="datetime-local" step="1" value={periodEnd} onChange={(event) => { setPeriodEnd(event.target.value); setPeriodPreset("Custom"); }} />
                    </label>
                    <div className="rp-period-foot">
                      <button type="button" className="rp-period-done" onClick={() => setPeriodOpen(false)}>Done</button>
                    </div>
                  </div>
                )}
              </div>

              <label className="rp-pagesize">
                <select value={showEntries} onChange={(event) => { setShowEntries(Number(event.target.value)); setCurrentPage(1); }} aria-label="Rows per page">
                  {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
                <span>/ page</span>
              </label>

              <span className="rp-spacer" />

              <button type="button" className={`nf-panel-btn ${activeFilterCount ? "is-active" : ""}`} onClick={() => openPanel("filters")}>
                <FiFilter aria-hidden="true" /> Filters
                {activeFilterCount > 0 && <span className="nf-filter-count">{activeFilterCount}</span>}
              </button>
              <button type="button" className="nf-panel-btn" onClick={() => openPanel("columns")}>
                <FiColumns aria-hidden="true" /> Columns
              </button>
              <button type="button" className="events-dark-btn rp-submit" onClick={submitReport} disabled={reportRowsLoading}>
                <FiPlay aria-hidden="true" /> {reportRowsLoading ? "Loading…" : "Submit"}
              </button>
            </div>

            {activeTemplate === "fraud-fender" && (
              <div className="fraud-fender-panel">
                <div className="fraud-fender-toolbar">
                  <h2><span aria-hidden="true">⚙</span> Fraud Fender <span className="fraud-fender-subtitle">(Monitoring)</span></h2>
                  <div className="fraud-fender-filters">
                    <input
                      value={fraudSubAffFilter}
                      onChange={(event) => setFraudSubAffFilter(event.target.value)}
                      placeholder="Sub-Aff-ID/IP/ISP filter 0.0.0.0 verizon"
                    />
                    <select value={fraudAffiliateId} onChange={(event) => setFraudAffiliateId(event.target.value)} disabled={fraudAffiliatesLoading}>
                      <option value="">{fraudAffiliatesLoading ? "Loading affiliates…" : "Select Affiliate"}</option>
                      {fraudAffiliates.map((affiliate) => <option key={affiliate.id} value={affiliate.id}>{affiliate.id} ~ {affiliateName(affiliate)}</option>)}
                    </select>
                    <select value={fraudOfferId} onChange={(event) => setFraudOfferId(event.target.value)} disabled={fraudOffersLoading}>
                      <option value="">{fraudOffersLoading ? "Loading offers…" : "Select Offer"}</option>
                      {fraudOffers.map((offer) => <option key={offer.id} value={offer.id}>{offer.id} ~ {offer.offerName}</option>)}
                    </select>
                    <div className="fraud-fender-date-range">
                      <input type="date" value={fraudDateStart} onChange={(event) => setFraudDateStart(event.target.value)} />
                      <span>-</span>
                      <input type="date" value={fraudDateEnd} onChange={(event) => setFraudDateEnd(event.target.value)} />
                    </div>
                    <button type="button" className="events-dark-btn" onClick={() => alert("No matching records found for the selected filters.")}>
                      <span aria-hidden="true">🕐</span> Submit
                    </button>
                  </div>
                </div>

                <div className="fraud-fender-grid">
                  {FRAUD_FENDER_CARDS.map((card) => {
                    const rows = fraudFenderCardRows(card.key);
                    return (
                      <div className="fraud-fender-card" key={card.key}>
                        <h3><span aria-hidden="true">{card.icon}</span> {card.title}</h3>
                        <div className="fraud-fender-card-table-head">
                          <span>{card.column} <span aria-hidden="true" className="postback-logs-sort">↕</span></span>
                          <span>Clicks</span>
                          <span>Conversions</span>
                        </div>
                        {fraudSettingsLoading && <p className="fraud-fender-card-empty">Loading…</p>}
                        {!fraudSettingsLoading && (!rows || rows.length === 0) && (
                          <p className="fraud-fender-card-empty">No matching records found</p>
                        )}
                        {!fraudSettingsLoading && rows && rows.length > 0 && (
                          <div className="fraud-fender-card-rows">
                            {rows.map((row) => (
                              <div className="fraud-fender-card-row" key={row.key}>
                                <span>{row.value}</span>
                                <span>-</span>
                                <span>-</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTemplate !== "fraud-fender" && (
              <>
            {isTest && (
              <div className="rp-test-notice" role="note">
                <FiInfo aria-hidden="true" />
                {testAffiliate ? (
                  <span>Showing test traffic only for affiliate <strong>{testAffiliateLabel}</strong>. Test clicks and conversions are excluded from live reports and billing.</span>
                ) : (
                  <span>Select your test affiliate to see its traffic. Test clicks and conversions are excluded from live reports and billing.</span>
                )}
              </div>
            )}

            {/* totals of the rows in the table */}
            <div className="rp-metrics">
              {[
                { key: "impressions", label: "Impressions", icon: <FiEye />, value: formatNumber(totals.impressions) },
                { key: "clicks", label: "Clicks", icon: <FiMousePointer />, value: formatNumber(totals.clicks) },
                { key: "conversions", label: "Conversions", icon: <FiTarget />, value: formatNumber(totals.conversions) },
                { key: "revenue", label: "Revenue", icon: <FiDollarSign />, value: formatNumber(totals.revenue, 2), unit: "USD" },
                { key: "payout", label: "Payout", icon: <FaRegCreditCard />, value: formatNumber(totals.payout, 2), unit: "USD" },
                { key: "profit", label: "Profit", icon: <FiTrendingUp />, value: formatNumber(totals.revenue - totals.payout, 2), unit: "USD" },
              ].map((metric) => (
                <div className={`rp-metric rp-metric-${metric.key}`} key={metric.key}>
                  <span className="rp-metric-label"><span aria-hidden="true">{metric.icon}</span> {metric.label}</span>
                  <span className="rp-metric-value">{metric.value}{metric.unit && <small> {metric.unit}</small>}</span>
                </div>
              ))}
            </div>

            <div className="reports-ai-row">
              <button type="button" className="reports-ai-btn" onClick={() => alert("AI Analyze is not connected yet.")}>
                <span aria-hidden="true">✦</span> AI Analyze
              </button>
            </div>

            <div className="events-table-wrap">
              {activeTemplate === "smart-offer" ? (
                <table className="events-table automation-table reports-table">
                  <thead>
                    <tr>
                      <th rowSpan="2">OfferID <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th rowSpan="2">SubOfferID <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th rowSpan="2">Affiliate <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>GrossClicks</th>
                      <th>Conversions</th>
                      <th>AdvertiserPrice</th>
                      <th>AffiliatePayout</th>
                      <th rowSpan="2">Currency</th>
                      <th rowSpan="2">Status</th>
                    </tr>
                    <tr>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportRowsLoading && (
                      <tr><td colSpan="9" className="automation-empty-cell">Loading…</td></tr>
                    )}
                    {!reportRowsLoading && reportSubmitted && reportRows.length === 0 && (
                      <tr><td colSpan="9" className="automation-empty-cell">No data available in table</td></tr>
                    )}
                    {!reportRowsLoading && !reportSubmitted && (
                      <tr><td colSpan="9" className="automation-empty-cell">Select a Period and click Submit to load data.</td></tr>
                    )}
                    {!reportRowsLoading && pagedRows.map((row) => (
                      <tr key={row.id}>
                        <td><button type="button" className="reports-row-link" onClick={() => navigate(`/offers/${row.offerId}/edit`)}>{row.offerId}</button></td>
                        <td><button type="button" className="reports-row-link" onClick={() => navigate(`/offers/${row.subOfferId}/edit`)}>{row.subOfferId}</button></td>
                        <td>{row.affiliateLabel}</td>
                        <td>1</td>
                        <td>0</td>
                        <td>0</td>
                        <td>0</td>
                        <td>{row.currency}</td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : activeTemplate === "igaming-badge" ? (
                <table className="events-table automation-table reports-table">
                  <thead>
                    <tr>
                      <th rowSpan="2">OfferID <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th rowSpan="2">AffiliateID <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>GrossClicks</th>
                      <th>Conversions</th>
                      <th>AdvertiserPrice</th>
                      <th>AffiliatePayout</th>
                      <th rowSpan="2">Currency</th>
                      <th colSpan={IGAMING_METRICS.length}>iGaming</th>
                    </tr>
                    <tr>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      {IGAMING_METRICS.map((metric) => (
                        <th key={metric}>{metric} <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportRowsLoading && (
                      <tr><td colSpan={7 + IGAMING_METRICS.length} className="automation-empty-cell">Loading…</td></tr>
                    )}
                    {!reportRowsLoading && reportSubmitted && reportRows.length === 0 && (
                      <tr><td colSpan={7 + IGAMING_METRICS.length} className="automation-empty-cell">No data available in table</td></tr>
                    )}
                    {!reportRowsLoading && !reportSubmitted && (
                      <tr><td colSpan={7 + IGAMING_METRICS.length} className="automation-empty-cell">Select a Period and click Submit to load data.</td></tr>
                    )}
                    {!reportRowsLoading && pagedRows.map((row) => (
                      <tr key={row.id}>
                        <td><button type="button" className="reports-row-link" onClick={() => navigate(row.editPath)}>{row.label}</button></td>
                        <td>{row.affiliateId}</td>
                        <td>1</td>
                        <td>0</td>
                        <td>0</td>
                        <td>0</td>
                        <td>{row.currency}</td>
                        {IGAMING_METRICS.map((metric) => <td key={metric}>0</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : activeTemplate === "events" ? (
                <table className="events-table automation-table reports-table">
                  <thead>
                    <tr>
                      <th>Conversions</th>
                      <th>AdvertiserPrice</th>
                      <th>AffiliatePayout</th>
                      <th rowSpan="2">Currency</th>
                      <th rowSpan="2">Event <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th rowSpan="2">Status</th>
                    </tr>
                    <tr>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportRowsLoading && (
                      <tr><td colSpan="6" className="automation-empty-cell">Loading…</td></tr>
                    )}
                    {!reportRowsLoading && reportSubmitted && reportRows.length === 0 && (
                      <tr><td colSpan="6" className="automation-empty-cell">No data available in table</td></tr>
                    )}
                    {!reportRowsLoading && !reportSubmitted && (
                      <tr><td colSpan="6" className="automation-empty-cell">Select a Period and click Submit to load data.</td></tr>
                    )}
                    {!reportRowsLoading && pagedRows.map((row) => (
                      <tr key={row.id}>
                        <td>0</td>
                        <td>0</td>
                        <td>0</td>
                        <td>{row.currency}</td>
                        <td>{row.event}</td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : activeTemplate === "country" ? (
                <table className="events-table automation-table reports-table">
                  <thead>
                    <tr>
                      <th>GrossClicks</th>
                      <th>Conversions</th>
                      <th>AdvertiserPrice</th>
                      <th>AffiliatePayout</th>
                      <th rowSpan="2">Currency</th>
                      <th rowSpan="2">GeoCountry <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th rowSpan="2">Status</th>
                    </tr>
                    <tr>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportRowsLoading && (
                      <tr><td colSpan="7" className="automation-empty-cell">Loading…</td></tr>
                    )}
                    {!reportRowsLoading && reportSubmitted && reportRows.length === 0 && (
                      <tr><td colSpan="7" className="automation-empty-cell">No data available in table</td></tr>
                    )}
                    {!reportRowsLoading && !reportSubmitted && (
                      <tr><td colSpan="7" className="automation-empty-cell">Select a Period and click Submit to load data.</td></tr>
                    )}
                    {!reportRowsLoading && pagedRows.map((row) => (
                      <tr key={row.id}>
                        <td>1</td>
                        <td>0</td>
                        <td>0</td>
                        <td>0</td>
                        <td>{row.currency}</td>
                        <td className="reports-geo-cell"><span aria-hidden="true">{countryFlag(row.geoCountry)}</span> {row.geoCountry}</td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : activeTemplate === "offer" || activeTemplate === "affiliate" ? (
                <table className="events-table automation-table reports-table">
                  <thead>
                    <tr>
                      <th rowSpan="2">{activeTemplate === "offer" ? "OfferID" : "Affiliate"} <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>GrossClicks</th>
                      <th>Conversions</th>
                      {activeTemplate === "offer" && <th>AdvertiserPrice</th>}
                      <th>AffiliatePayout</th>
                      <th rowSpan="2">Currency</th>
                      <th rowSpan="2">Status</th>
                    </tr>
                    <tr>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                      {activeTemplate === "offer" && <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>}
                      <th>Total <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportRowsLoading && (
                      <tr><td colSpan={activeTemplate === "offer" ? 7 : 6} className="automation-empty-cell">Loading…</td></tr>
                    )}
                    {!reportRowsLoading && reportSubmitted && reportRows.length === 0 && (
                      <tr><td colSpan={activeTemplate === "offer" ? 7 : 6} className="automation-empty-cell">No data available in table</td></tr>
                    )}
                    {!reportRowsLoading && !reportSubmitted && (
                      <tr><td colSpan={activeTemplate === "offer" ? 7 : 6} className="automation-empty-cell">Select a Period and click Submit to load data.</td></tr>
                    )}
                    {!reportRowsLoading && pagedRows.map((row) => (
                      <tr key={row.id}>
                        <td><button type="button" className="reports-row-link" onClick={() => navigate(row.editPath)}>{row.label}</button></td>
                        <td>1</td>
                        <td>0</td>
                        {activeTemplate === "offer" && <td>0</td>}
                        <td>0</td>
                        <td>{row.currency}</td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="events-table automation-table reports-table rp-table">
                  <thead>
                    {/* header bands: Traffic / Performance / Revenue over their metric columns */}
                    <tr className="rp-band-row">
                      {basicBands.map((band, index) => (
                        <th key={`${band.band}-${index}`} colSpan={band.span} className={`rp-band rp-band-${band.band}`}>
                          {BAND_LABELS[band.band] || ""}
                        </th>
                      ))}
                    </tr>
                    <tr>
                      {basicColumns.map((column) => (
                        <th
                          key={column.key}
                          className={`${column.numeric ? "rp-num" : ""} ${column.key === "OfferID" ? "rp-sticky" : ""}`}
                          colSpan={column.key === "OfferID" ? 2 : 1}
                        >
                          <button type="button" className="rp-sort" onClick={() => toggleSort(column.key)} aria-label={`Sort by ${column.label}`}>
                            {column.key === "OfferID" ? <><span className="rp-th-offerid">Offer ID</span><span className="rp-th-offer">Offer</span></> : column.label}
                            <span aria-hidden="true" className={`rp-sort-icon ${sort?.key === column.key ? `is-${sort.dir}` : ""}`}>
                              {sort?.key === column.key ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
                            </span>
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportRowsLoading && (
                      <tr><td colSpan={basicColumns.length + 1} className="automation-empty-cell">Loading…</td></tr>
                    )}
                    {!reportRowsLoading && reportSubmitted && filteredRows.length === 0 && (
                      <tr><td colSpan={basicColumns.length + 1} className="automation-empty-cell">No data available in table</td></tr>
                    )}
                    {!reportRowsLoading && !reportSubmitted && (
                      <tr><td colSpan={basicColumns.length + 1} className="automation-empty-cell">Select a Period and click Submit to load data.</td></tr>
                    )}
                    {!reportRowsLoading && basicColumns.length === 0 && reportSubmitted && (
                      <tr><td className="automation-empty-cell">Select at least one column from Columns.</td></tr>
                    )}
                    {!reportRowsLoading && pagedRows.map((row) => (
                      <tr key={row.id}>
                        {basicColumns.map((column) => {
                          if (column.key === "OfferID") {
                            return (
                              <React.Fragment key={column.key}>
                                <td className="rp-sticky rp-offer-id">
                                  <button type="button" className="reports-row-link" onClick={() => navigate(row.editPath)}>{row.offerId}</button>
                                </td>
                                <td className="rp-offer-name">{row.offerName}</td>
                              </React.Fragment>
                            );
                          }
                          if (column.key === "Affiliate" && row.affiliateEditPath) {
                            return (
                              <td key={column.key}>
                                <button type="button" className="reports-row-link" onClick={() => navigate(row.affiliateEditPath)}>{row.affiliateName}</button>
                              </td>
                            );
                          }
                          return <td key={column.key} className={column.numeric ? "rp-num" : ""}>{cellText(column, row)}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                  {reportSubmitted && filteredRows.length > 0 && (
                    <tfoot>
                      <tr className="rp-total-row">
                        {basicColumns.map((column, index) => (
                          column.key === "OfferID"
                            ? <React.Fragment key={column.key}><td className="rp-sticky">Total</td><td /></React.Fragment>
                            : <td key={column.key} className={column.numeric ? "rp-num" : ""}>{index === 0 ? "Total" : totalText(column)}</td>
                        ))}
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}
            </div>

            <div className="pagination-container rp-pager">
              <div className="pagination-info">
                {filteredRows.length
                  ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, filteredRows.length)} of ${filteredRows.length} entries`
                  : "Showing 0 entries"}
                <button type="button" className="rp-export-btn" onClick={exportRows} disabled={!filteredRows.length}>
                  <FiDownload aria-hidden="true" /> Export CSV
                </button>
              </div>
              <div className="pagination-controls">
                <button type="button" className="pagination-nav-btn" disabled={page === 1} onClick={() => setCurrentPage(page - 1)} aria-label="Previous page">‹</button>
                <div className="pagination-numbers">
                  {Array.from({ length: totalPages }, (_, index) => index + 1)
                    .filter((number) => number === 1 || number === totalPages || Math.abs(number - page) <= 2)
                    .map((number) => (
                      <button type="button" key={number} className={`pagination-number ${number === page ? "active" : ""}`} onClick={() => setCurrentPage(number)}>{number}</button>
                    ))}
                </div>
                <button type="button" className="pagination-nav-btn" disabled={page === totalPages} onClick={() => setCurrentPage(page + 1)} aria-label="Next page">›</button>
              </div>
            </div>
              </>
            )}
          </section>
        </main>
      </div>

      {showFiltersPanel && (
        <div className="filters-panel-overlay" onClick={() => setShowFiltersPanel(false)}>
          <div className="filters-panel" data-panel-mode={panelMode} onClick={(event) => event.stopPropagation()}>
            <header className="filters-panel-header">
              <h2>{panelMode === "columns" ? <><FiColumns aria-hidden="true" /> Columns</> : <><FiFilter aria-hidden="true" /> Filters</>}</h2>
              <span className="rp-panel-head-actions">
                {panelMode === "filters" && <button type="button" className="rp-reset-link" onClick={resetFilters}>Reset all</button>}
                <button type="button" onClick={() => setShowFiltersPanel(false)} aria-label="Close"><FiX aria-hidden="true" /></button>
              </span>
            </header>

            <div className="filters-panel-body">
              {panelMode === "filters" && <>
              <button type="button" className="filters-panel-section-toggle" onClick={() => setFiltersSectionOpen((value) => !value)}>
                <span aria-hidden="true">{filtersSectionOpen ? "⌄" : "›"}</span> Filters
              </button>
              {filtersSectionOpen && (
                <div className="rp-filter-fields">
                  <label>Offer
                    <select value={draftFilters.offerId} onChange={(event) => updateDraft("offerId", event.target.value)}>
                      <option value="">All offers</option>
                      {filterLists.offers.map((offer) => <option key={offer.id} value={String(offer.id)}>{offer.id} ~ {offer.offerName}</option>)}
                    </select>
                  </label>
                  <label>Advertiser
                    <select value={draftFilters.advertiserId} onChange={(event) => updateDraft("advertiserId", event.target.value)}>
                      <option value="">All advertisers</option>
                      {filterLists.advertisers.map((advertiser) => (
                        <option key={advertiser.id} value={String(advertiser.id)}>
                          {advertiser.id} ~ {[advertiser.firstName, advertiser.lastName].filter(Boolean).join(" ") || advertiser.companyName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>Affiliate
                    <select value={draftFilters.affiliateId} onChange={(event) => updateDraft("affiliateId", event.target.value)}>
                      <option value="">All affiliates</option>
                      {filterLists.affiliates.map((affiliate) => <option key={affiliate.id} value={String(affiliate.id)}>{affiliate.id} ~ {affiliateName(affiliate)}</option>)}
                    </select>
                  </label>
                  <label>Manager
                    <select value={draftFilters.manager} onChange={(event) => updateDraft("manager", event.target.value)}>
                      <option value="">Select Employee</option>
                      {filterLists.employees.map((employee) => {
                        const name = [employee.firstName, employee.lastName].filter(Boolean).join(" ") || employee.name || employee.email || employee.tag || `Employee ${employee.id}`;
                        return <option key={employee.id} value={name}>{name}</option>;
                      })}
                    </select>
                  </label>
                  <label>Event
                    <select value={draftFilters.event} onChange={(event) => updateDraft("event", event.target.value)}>
                      <option value="">All events</option>
                      {[...new Set(filterLists.events.map((item) => item.eventName).filter(Boolean))].map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                  <label>Currency Convert
                    <select value={draftFilters.currencyConvert} onChange={(event) => updateDraft("currencyConvert", event.target.value)}>
                      <option value="">Select Currency</option>
                      {currencies.map((item) => <option key={item.code} value={item.code}>{item.code} - {item.name}</option>)}
                    </select>
                  </label>
                  <label>Sub Offer
                    <input value={draftFilters.subOffer} onChange={(event) => updateDraft("subOffer", event.target.value)} placeholder="Sub offer ID" />
                  </label>
                  <label>Log Type
                    <select value={draftFilters.logType} onChange={(event) => updateDraft("logType", event.target.value)}>
                      <option value="">Select</option>
                      <option value="clicks">Clicks</option>
                      <option value="impressions">Impressions</option>
                      <option value="conversions">Conversions</option>
                    </select>
                  </label>
                  <label>Hour Filter
                    <select value={draftFilters.hourFilter} onChange={(event) => updateDraft("hourFilter", event.target.value)}>
                      <option value="">Select</option>
                      {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={String(hour)}>{pad(hour)}:00 – {pad(hour)}:59</option>)}
                    </select>
                  </label>
                  <label>Status
                    <select value={draftFilters.status} onChange={(event) => updateDraft("status", event.target.value)}>
                      <option value="">All statuses</option>
                      {[...new Set(["Approve", "Pending", "Rejected", "End", ...reportRows.map((row) => row.status).filter((value) => value && value !== "-")])]
                        .map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <label>Search By
                    <select value={draftFilters.searchBy} onChange={(event) => updateDraft("searchBy", event.target.value)}>
                      <option value="">Select</option>
                      {SEARCH_BY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </label>
                  <label>Search Value
                    <input value={draftFilters.searchValue} onChange={(event) => updateDraft("searchValue", event.target.value)} placeholder="D-0000-SEARCH00" />
                  </label>
                  <label>Timezone
                    <select value={draftFilters.timezone} onChange={(event) => updateDraft("timezone", event.target.value)}>
                      {TIMEZONES.map((zone) => <option key={zone.value} value={zone.value}>{zone.label}</option>)}
                    </select>
                  </label>
                  <label>Order By
                    <span className="rp-filter-pair">
                      <select value={draftFilters.orderBy} onChange={(event) => updateDraft("orderBy", event.target.value)}>
                        {ORDER_BY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                      <select value={draftFilters.orderDir} onChange={(event) => updateDraft("orderDir", event.target.value)} aria-label="Order direction">
                        <option value="desc">Desc</option>
                        <option value="asc">Asc</option>
                      </select>
                    </span>
                  </label>
                  <label className="rp-filter-check">
                    <input type="checkbox" checked={draftFilters.reportExport} onChange={(event) => updateDraft("reportExport", event.target.checked)} />
                    Report Export
                  </label>
                </div>
              )}
              </>}

              {panelMode === "columns" && <>
              <button type="button" className="filters-panel-section-toggle" onClick={() => setColumnsSectionOpen((value) => !value)}>
                <span aria-hidden="true">{columnsSectionOpen ? "⌄" : "›"}</span> Columns
              </button>

              {columnsSectionOpen && (
                <div className="filters-panel-columns">
                  <label className="filters-panel-count">
                    <input type="checkbox" checked readOnly />
                    {selectedColumns.size} of {TOTAL_COLUMN_COUNT} selected
                  </label>

                  <input
                    type="text"
                    className="filters-panel-search"
                    value={columnSearch}
                    onChange={(event) => setColumnSearch(event.target.value)}
                    placeholder="Search"
                  />

                  {COLUMN_GROUPS.map((group) => {
                    const visibleColumns = group.columns.filter(columnMatchesSearch);
                    if (!visibleColumns.length) return null;
                    return (
                      <div className="filters-panel-group" key={group.title}>
                        <h3><span aria-hidden="true">▽</span> {group.title}</h3>
                        <div className="filters-panel-grid">
                          {visibleColumns.map((column) => (
                            <label className="filters-panel-checkbox" key={column}>
                              <input
                                type="checkbox"
                                checked={selectedColumns.has(column)}
                                onChange={() => toggleColumn(column)}
                              />
                              {column}
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </>}
            </div>

            <div className="filters-panel-footer">
              {panelMode === "filters" ? (
                <button type="button" className="events-dark-btn" onClick={applyFilters}>Apply</button>
              ) : (
                <button type="button" className="events-dark-btn" onClick={() => setShowFiltersPanel(false)}>
                  <span aria-hidden="true">🕐</span> Submit
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
