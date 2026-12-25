import React, { useEffect, useRef, useState } from "react";
import { FiCalendar, FiChevronDown, FiColumns, FiFilter, FiPlay, FiSettings } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import "../css/ReportsPage.css";
import "../css/ConversionLogsPage.css";

const pad = (number) => String(number).padStart(2, "0");
const localDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const days = (start, end = start) => ({ start: localDate(start), end: localDate(end) });

// quick ranges for the date picker
const DATE_PRESETS = [
  { label: "Today", range: () => days(new Date()) },
  { label: "Yesterday", range: () => { const d = new Date(); d.setDate(d.getDate() - 1); return days(d); } },
  { label: "Last 7 Days", range: () => { const d = new Date(); d.setDate(d.getDate() - 6); return days(d, new Date()); } },
  { label: "This Month", range: () => { const n = new Date(); return days(new Date(n.getFullYear(), n.getMonth(), 1), new Date(n.getFullYear(), n.getMonth() + 1, 0)); } },
  { label: "Last Month", range: () => { const n = new Date(); return days(new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 0)); } },
];

const CONVERSION_LOG_COLUMNS = [
  "Select", "TID", "Total", "Type",
  "OfferID", "SubOfferID", "AdvertiserID", "Advertiser",
  "AffiliateID", "Affiliate", "AdvertiserModel", "AdvertiserRevenue",
  "AffiliateModel", "Sale", "AffiliatePayout", "Currency",
  "Event", "PostbackIP", "ClickIP", "ConversionTime",
  "LandingPage", "Delay", "Date", "AffPostbackStatus",
  "ShortURL", "CreativeID", "ProductID", "SubAffiliate",
  "AffSub1", "AffSub2", "AffSub3", "AffSub4",
  "AffSub5", "AffSub6", "AffSub7", "AffSub8",
  "AffSub9", "AffSub10", "AffClickID", "AdvSub1",
  "AdvSub2", "AdvSub3", "AdvSub4", "AdvSub5",
  "AdvSub6", "AdvSub7", "AdvSub8", "AdvSub9", "AdvSub10",
  "Source", "DeviceID", "iosIDFA",
  "GoogleAID", "AndroidID", "FraudDetection", "UserJourney",
  "DepositsAmount", "BetsAmount", "WinsAmount", "WithdrawalsAmount",
  "BonusesAmount", "UserID", "Status", "Note",
  "PrivateNote", "Coupon", "PayoutRule",
];

const DEFAULT_SELECTED_COLUMNS = [
  "Select", "OfferID", "TID", "AffiliateID",
  "Total", "AffiliateModel", "Affiliate", "AffiliatePayout",
  "Event", "AdvertiserRevenue", "Type", "ConversionTime",
  "Status", "Note",
  "Sale", "Currency",
  "AdvSub1", "AdvSub2", "AdvSub3", "AdvSub4", "AdvSub5", "AdvSub6", "AdvSub7", "AdvSub8", "AdvSub9", "AdvSub10",
];

const CONVERSIONS_API = "https://localhost:7150/api/Tracking/conversions";

const formatTime = (value) => (value
  ? new Date(value.endsWith?.("Z") ? value : `${value}Z`).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })
  : "-");
const money = (value) => Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

export default function ConversionLogsPage() {
  const navigate = useNavigate();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [offers, setOffers] = useState([]);
  const [offersLoading, setOffersLoading] = useState(true);
  const [conversionLogsOfferId, setConversionLogsOfferId] = useState("");
  const [dateStart, setDateStart] = useState(() => localDate(new Date()));
  const [dateEnd, setDateEnd] = useState(() => localDate(new Date()));
  const [showEntries, setShowEntries] = useState(10);
  const [showGrossSummary, setShowGrossSummary] = useState(false);
  const [periodOpen, setPeriodOpen] = useState(false);
  const periodRef = useRef(null);

  // close the date picker on an outside click
  useEffect(() => {
    if (!periodOpen) return undefined;
    const close = (event) => { if (periodRef.current && !periodRef.current.contains(event.target)) setPeriodOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [periodOpen]);

  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  // the drawer shows either the Filters or the Columns section

  const [panelMode, setPanelMode] = useState("filters");
  const [filtersSectionOpen, setFiltersSectionOpen] = useState(true);
  const [columnsSectionOpen, setColumnsSectionOpen] = useState(false);
  const [columnSearch, setColumnSearch] = useState("");
  const [selectedColumns, setSelectedColumns] = useState(() => new Set(DEFAULT_SELECTED_COLUMNS));

  const [filterSubOffer, setFilterSubOffer] = useState("");
  const [filterAdvertiser, setFilterAdvertiser] = useState("");
  const [filterAffiliate, setFilterAffiliate] = useState("");
  const [filterEvent, setFilterEvent] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterNote, setFilterNote] = useState("All");
  const [filterTid, setFilterTid] = useState("");
  const [filterSubType, setFilterSubType] = useState("");
  const [filterSubValue, setFilterSubValue] = useState("");

  const [advertisers, setAdvertisers] = useState([]);
  const [advertisersLoading, setAdvertisersLoading] = useState(false);
  const [affiliates, setAffiliates] = useState([]);
  const [affiliatesLoading, setAffiliatesLoading] = useState(false);
  const [eventGoals, setEventGoals] = useState([]);
  const [eventGoalsLoading, setEventGoalsLoading] = useState(false);

  const [logsLoading, setLogsLoading] = useState(false);
  const [logRows, setLogRows] = useState([]);
  const [logsSubmitted, setLogsSubmitted] = useState(false);

  useEffect(() => {
    if (!showFiltersPanel) return undefined;
    const controller = new AbortController();

    const loadAdvertisers = async () => {
      try {
        setAdvertisersLoading(true);
        const response = await fetch("https://localhost:7129/api/Advertisers", { headers: { accept: "*/*" }, signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load advertisers");
        const data = await response.json();
        setAdvertisers(Array.isArray(data) ? data : data.items || data.data || []);
      } catch (error) {
        if (error.name !== "AbortError") setAdvertisers([]);
      } finally {
        if (!controller.signal.aborted) setAdvertisersLoading(false);
      }
    };

    loadAdvertisers();
    return () => controller.abort();
  }, [showFiltersPanel]);

  useEffect(() => {
    if (!showFiltersPanel) return undefined;
    const controller = new AbortController();

    const loadAffiliates = async () => {
      try {
        setAffiliatesLoading(true);
        const response = await fetch("https://localhost:7029/api/Affiliates", { headers: { accept: "*/*" }, signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load affiliates");
        const data = await response.json();
        setAffiliates(Array.isArray(data) ? data : data.items || data.data || []);
      } catch (error) {
        if (error.name !== "AbortError") setAffiliates([]);
      } finally {
        if (!controller.signal.aborted) setAffiliatesLoading(false);
      }
    };

    loadAffiliates();
    return () => controller.abort();
  }, [showFiltersPanel]);

  useEffect(() => {
    if (!showFiltersPanel) return undefined;
    const controller = new AbortController();

    const loadEventGoals = async () => {
      try {
        setEventGoalsLoading(true);
        const response = await fetch("https://localhost:7150/api/EventGoals", { headers: { accept: "*/*" }, signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load event goals");
        const data = await response.json();
        setEventGoals(Array.isArray(data) ? data : data.items || data.data || []);
      } catch (error) {
        if (error.name !== "AbortError") setEventGoals([]);
      } finally {
        if (!controller.signal.aborted) setEventGoalsLoading(false);
      }
    };

    loadEventGoals();
    return () => controller.abort();
  }, [showFiltersPanel]);

  const affiliateName = (affiliate) =>
    [affiliate.firstName, affiliate.lastName].filter(Boolean).join(" ") || affiliate.companyName || "Unnamed Affiliate";

  const advertiserName = (advertiser) =>
    [advertiser.firstName, advertiser.lastName].filter(Boolean).join(" ") || advertiser.companyName || "Unnamed Advertiser";

  // (replaced by the from / to filter of the conversions API)
  // const isWithinPeriod = (value) => {
//     if (!value) return true;
//     const date = new Date(value);
//     if (Number.isNaN(date.getTime())) return true;
//     const start = dateStart ? new Date(`${dateStart}T00:00:00`) : null;
//     const end = dateEnd ? new Date(`${dateEnd}T23:59:59`) : null;
//     if (start && date < start) return false;
//     if (end && date > end) return false;
//     return true;
//   };

  const visibleLogColumns = CONVERSION_LOG_COLUMNS.filter((column) => selectedColumns.has(column));

  const logCell = (column, row) => {
    const c = row.conversion || {};
    const sub = column.match(/^AdvSub(\d+)$/);
    if (sub) return c[`advSub${sub[1]}`] || "-";
    const affSub = column.match(/^AffSub(\d+)$/);
    if (affSub) return row.affSubs?.[Number(affSub[1]) - 1] || "-";
    switch (column) {
      case "Select": return <input type="checkbox" aria-label={`Select conversion ${row.tid}`} />;
      case "TID": return <code className="clog-tid">{row.tid}</code>;
      case "Total": return 1;
      case "Type": return row.type;
      case "OfferID": return row.offerEditPath ? <button type="button" className="reports-row-link" onClick={() => navigate(row.offerEditPath)}>{row.offerLabel}</button> : row.offerLabel;
      case "AdvertiserID": return c.advertiserId ?? "-";
      case "Advertiser": return row.advertiserLabel;
      case "AffiliateID": return row.affiliateId;
      case "Affiliate": return row.affiliateLabel;
      case "AdvertiserModel": return row.offer?.advertiserModel ? String(row.offer.advertiserModel).toUpperCase() : "-";
      case "AdvertiserRevenue": return row.advertiserRevenue;
      case "AffiliateModel": return row.offer?.affiliateModel ? String(row.offer.affiliateModel).toUpperCase() : "-";
      case "Sale": return c.sale != null ? money(c.sale) : "-";
      case "AffiliatePayout": return row.affiliatePayout;
      case "Currency": return c.currency || "-";
      case "Event": return row.event;
      case "PostbackIP": return c.ip || "-";
      case "ClickIP": return row.clickIp || "-";
      case "ConversionTime": return row.conversionTime;
      case "Date": return c.createdOn ? c.createdOn.slice(0, 10) : "-";
      case "Delay": return row.clickTime && c.createdOn ? `${Math.max(0, Math.round((new Date(`${c.createdOn}Z`) - new Date(`${row.clickTime}Z`)) / 1000))}s` : "-";
      case "CreativeID": return row.creativeId || "-";
      case "SubAffiliate": return row.subAffId || "-";
      case "AffClickID": return row.affClickId || "-";
      case "Source": return row.source || "-";
      case "DeviceID": return row.deviceId || "-";
      case "iosIDFA": return row.iosId || "-";
      case "GoogleAID": return row.gaidId || "-";
      case "AndroidID": return row.aoId || "-";
      case "Status": return row.status;
      case "Note": return c.note || "-";
      default: return "-";
    }
  };

  const submitConversionLogs = async () => {
    try {
      setLogsLoading(true);
      const [offersData, advertisersData, affiliatesData, eventGoalsData, _linkingRulesData] = await Promise.all([
        fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" } }).then((response) => response.ok ? response.json() : []),
        fetch("https://localhost:7129/api/Advertisers", { headers: { accept: "*/*" } }).then((response) => response.ok ? response.json() : []),
        fetch("https://localhost:7029/api/Affiliates", { headers: { accept: "*/*" } }).then((response) => response.ok ? response.json() : []),
        fetch("https://localhost:7150/api/EventGoals", { headers: { accept: "*/*" } }).then((response) => response.ok ? response.json() : []),
        fetch("https://localhost:7150/api/OfferLinkingRules", { headers: { accept: "*/*" } }).then((response) => response.ok ? response.json() : []),
      ]);

      const offerItems = Array.isArray(offersData) ? offersData : offersData.items || offersData.data || [];
      const advertiserItems = Array.isArray(advertisersData) ? advertisersData : advertisersData.items || advertisersData.data || [];
      const affiliateItems = Array.isArray(affiliatesData) ? affiliatesData : affiliatesData.items || affiliatesData.data || [];
      const eventItems = Array.isArray(eventGoalsData) ? eventGoalsData : eventGoalsData.items || eventGoalsData.data || [];
      // (no longer needed: conversions come from the postback endpoint)
      // const linkingRules = Array.isArray(linkingRulesData) ? linkingRulesData : linkingRulesData.items || linkingRulesData.data || [];

      setOffers(offerItems);
      setAdvertisers(advertiserItems);
      setAffiliates(affiliateItems);
      setEventGoals(eventItems);

      const selectedEvent = eventItems.find((row) => String(row.id) === String(filterEvent));

      // conversions recorded by the postback endpoint (/p) for the period, with their click details
      const params = new URLSearchParams();
      if (dateStart) params.set("from", new Date(`${dateStart}T00:00:00`).toISOString());
      if (dateEnd) params.set("to", new Date(`${dateEnd}T23:59:59`).toISOString());
      if (conversionLogsOfferId) params.set("offerId", conversionLogsOfferId);
      if (filterAdvertiser) params.set("advertiserId", filterAdvertiser);
      if (filterAffiliate) params.set("affiliateId", filterAffiliate);
      const conversionsResponse = await fetch(`${CONVERSIONS_API}?${params}`, { headers: { accept: "*/*" } });
      const conversionItems = conversionsResponse.ok ? await conversionsResponse.json() : [];

      const rows = conversionItems
        .filter((item) => !filterSubOffer || String(item.conversion.offerId) === String(filterSubOffer))
        .filter((item) => !filterStatus || String(item.conversion.status || "").toLowerCase() === filterStatus.toLowerCase())
        .filter((item) => !selectedEvent || item.conversion.event === (selectedEvent.eventName || selectedEvent.token) || item.conversion.event === selectedEvent.token)
        .filter((item) => !filterTid.trim() || item.conversion.clickId.includes(filterTid.trim()))
        .map((item) => {
          const conversion = item.conversion;
          const offer = offerItems.find((row) => String(row.id) === String(conversion.offerId));
          const affiliate = affiliateItems.find((row) => String(row.id) === String(conversion.affiliateId));
          const advertiser = advertiserItems.find((row) => String(row.id) === String(conversion.advertiserId));
          return {
            ...item,
            id: conversion.id,
            tid: conversion.clickId,
            offerLabel: offer ? `${offer.id} ~ ${offer.offerName}` : (conversion.offerId ?? "-"),
            offerEditPath: conversion.offerId ? `/offers/${conversion.offerId}/edit` : null,
            offer,
            advertiserLabel: advertiser ? `${advertiser.id} ~ ${advertiserName(advertiser)}` : (conversion.advertiserId ?? "-"),
            affiliateId: conversion.affiliateId ?? "-",
            affiliateLabel: affiliate ? `${affiliate.id} ~ ${affiliateName(affiliate)}` : (conversion.affiliateId ?? "-"),
            type: conversion.postbackType || "-",
            advertiserRevenue: `${money(conversion.revenue)} ${conversion.currency}`,
            affiliatePayout: `${money(conversion.payout)} ${conversion.currency}`,
            event: conversion.event || "-",
            conversionTime: formatTime(conversion.createdOn),
            status: conversion.status || "-",
          };
        });

      setLogRows(rows);
      setLogsSubmitted(true);
    } finally {
      setLogsLoading(false);
      setShowFiltersPanel(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadOffers = async () => {
      try {
        setOffersLoading(true);
        const response = await fetch("https://localhost:7150/api/Offers", { headers: { accept: "*/*" }, signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load offers");
        const data = await response.json();
        setOffers(Array.isArray(data) ? data : data.items || data.data || []);
      } catch (error) {
        if (error.name !== "AbortError") setOffers([]);
      } finally {
        if (!controller.signal.aborted) setOffersLoading(false);
      }
    };

    loadOffers();
    return () => controller.abort();
  }, []);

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

  const visibleColumns = CONVERSION_LOG_COLUMNS.filter(columnMatchesSearch);


  return (
    <div className="of-layout">
      <Sidebar isCollapsed={isSidebarCollapsed} />
      <div className="of-main">
        <Header
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed((value) => !value)}
        />

        <main className="conversion-logs-page">
          <section className="conversion-logs-page-card">
            {/* toolbar: Gross Conversions summary switch, period, page size, Filters, Columns, Submit, Action */}
            <div className="clg-toolbar">
              <label className="clg-switch">
                <input type="checkbox" checked={showGrossSummary} onChange={(event) => setShowGrossSummary(event.target.checked)} />
                <span className="clg-switch-track" aria-hidden="true" />
                Gross Conversions
              </label>

              <span className="clg-spacer" />

              <div className="clg-period" ref={periodRef}>
                <button type="button" className="clg-period-btn" onClick={() => setPeriodOpen((open) => !open)} aria-expanded={periodOpen}>
                  <FiCalendar aria-hidden="true" />
                  <span>{dateStart || "—"}</span>
                  <span className="clg-period-dash">–</span>
                  <span>{dateEnd || "—"}</span>
                </button>
                {periodOpen && (
                  <div className="clg-period-menu">
                    <div className="clg-period-presets">
                      {DATE_PRESETS.map((preset) => (
                        <button
                          type="button"
                          key={preset.label}
                          onClick={() => {
                            const { start, end } = preset.range();
                            setDateStart(start);
                            setDateEnd(end);
                          }}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <label>From
                      <input type="date" value={dateStart} onChange={(event) => setDateStart(event.target.value)} />
                    </label>
                    <label>To
                      <input type="date" value={dateEnd} onChange={(event) => setDateEnd(event.target.value)} />
                    </label>
                    <div className="clg-period-foot">
                      <button type="button" className="clg-period-done" onClick={() => setPeriodOpen(false)}>Done</button>
                    </div>
                  </div>
                )}
              </div>

              <label className="clg-pagesize">
                <select value={showEntries} onChange={(event) => setShowEntries(Number(event.target.value))} aria-label="Rows per page">
                  {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
                <span>/ page</span>
              </label>

              <button type="button" className="nf-panel-btn" onClick={() => { setPanelMode("filters"); setFiltersSectionOpen(true); setShowFiltersPanel(true); }}>
                <FiFilter aria-hidden="true" /> Filters
                {conversionLogsOfferId && <span className="nf-filter-count">1</span>}
              </button>
              <button type="button" className="nf-panel-btn" onClick={() => { setPanelMode("columns"); setColumnsSectionOpen(true); setShowFiltersPanel(true); }}>
                <FiColumns aria-hidden="true" /> Columns
              </button>
              <button type="button" className="events-dark-btn clg-submit" onClick={submitConversionLogs} disabled={logsLoading}>
                <FiPlay aria-hidden="true" /> {logsLoading ? "Loading…" : "Submit"}
              </button>
              <button type="button" className="nf-panel-btn clg-action" onClick={() => alert("Actions are not connected yet.")}>
                <FiSettings aria-hidden="true" /> Action <FiChevronDown aria-hidden="true" />
              </button>
            </div>

            {showGrossSummary && (
              <div className="clg-summary">
                <span>Gross Conversions</span>
                <strong>{logsSubmitted ? logRows.length.toLocaleString("en-US") : "—"}</strong>
                {!logsSubmitted && <small>Click Submit to load the period.</small>}
              </div>
            )}

            <div className="events-table-wrap">
              <table className="events-table automation-table">
                <thead>
                  <tr>
                    {visibleLogColumns.map((column) => (
                      <th key={column}>{column} <span aria-hidden="true" className="postback-logs-sort">↕</span></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {logsLoading && (
                    <tr><td colSpan={visibleLogColumns.length || 1} className="automation-empty-cell">Loading…</td></tr>
                  )}
                  {!logsLoading && logsSubmitted && logRows.length === 0 && (
                    <tr><td colSpan={visibleLogColumns.length || 1} className="automation-empty-cell">No conversions in this period</td></tr>
                  )}
                  {!logsLoading && !logsSubmitted && (
                    <tr><td colSpan={visibleLogColumns.length || 1} className="automation-empty-cell">Click Submit to load data.</td></tr>
                  )}
                  {!logsLoading && logRows.slice(0, Number(showEntries) || logRows.length).map((row) => (
                    <tr key={row.id}>
                      {visibleLogColumns.map((column) => <td key={column}>{logCell(column, row)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>

      {showFiltersPanel && (
        <div className="filters-panel-overlay" onClick={() => setShowFiltersPanel(false)}>
          <div className="filters-panel" data-panel-mode={panelMode} onClick={(event) => event.stopPropagation()}>
            <header className="filters-panel-header">
              <h2>{panelMode === "columns" ? <><FiColumns aria-hidden="true" /> Columns</> : <><FiFilter aria-hidden="true" /> Filters</>}</h2>
              <button type="button" onClick={() => setShowFiltersPanel(false)} aria-label="Close">×</button>
            </header>

            <div className="filters-panel-body">
              {panelMode === "filters" && <>
              <button type="button" className="filters-panel-section-toggle" onClick={() => setFiltersSectionOpen((value) => !value)}>
                <span aria-hidden="true">{filtersSectionOpen ? "⌄" : "›"}</span> Filters
              </button>

              {filtersSectionOpen && (
                <div className="conversion-filters-grid">
                  {/* moved here from the page header */}
                  <div className="conversion-filter-field">
                    <label>Offer</label>
                    <select value={conversionLogsOfferId} onChange={(event) => setConversionLogsOfferId(event.target.value)} disabled={offersLoading}>
                      <option value="">{offersLoading ? "Loading offers…" : "All offers"}</option>
                      {offers.map((offer) => <option key={offer.id} value={offer.id}>{offer.id} ~ {offer.offerName}</option>)}
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>Sub Offer</label>
                    <select value={filterSubOffer} onChange={(event) => setFilterSubOffer(event.target.value)} disabled={offersLoading}>
                      <option value="">{offersLoading ? "Loading offers…" : "Select Offer"}</option>
                      {offers.map((offer) => <option key={offer.id} value={offer.id}>{offer.id} ~ {offer.offerName}</option>)}
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>Advertiser</label>
                    <select value={filterAdvertiser} onChange={(event) => setFilterAdvertiser(event.target.value)} disabled={advertisersLoading}>
                      <option value="">{advertisersLoading ? "Loading advertisers…" : "Select Advertiser"}</option>
                      {advertisers.map((advertiser) => <option key={advertiser.id} value={advertiser.id}>{advertiser.id} ~ {advertiserName(advertiser)}</option>)}
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>Affiliate</label>
                    <select value={filterAffiliate} onChange={(event) => setFilterAffiliate(event.target.value)} disabled={affiliatesLoading}>
                      <option value="">{affiliatesLoading ? "Loading affiliates…" : "Select Affiliate"}</option>
                      {affiliates.map((affiliate) => <option key={affiliate.id} value={affiliate.id}>{affiliate.id} ~ {affiliateName(affiliate)}</option>)}
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>Event</label>
                    <select value={filterEvent} onChange={(event) => setFilterEvent(event.target.value)} disabled={eventGoalsLoading}>
                      <option value="">{eventGoalsLoading ? "Loading events…" : "Select Event"}</option>
                      {eventGoals.map((row) => <option key={row.id} value={row.id}>{row.eventName || row.token || `Event ${row.id}`}</option>)}
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>Status</label>
                    <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}>
                      <option value="">Select Status</option>
                      <option>Approved</option>
                      <option>Pending</option>
                      <option>Rejected</option>
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>Note Filter</label>
                    <select value={filterNote} onChange={(event) => setFilterNote(event.target.value)}>
                      <option>All</option>
                      <option>With Note</option>
                      <option>Without Note</option>
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>TID Search</label>
                    <input value={filterTid} onChange={(event) => setFilterTid(event.target.value)} placeholder="TID Search" />
                  </div>
                  <div className="conversion-filter-field">
                    <label>Sub* Filters</label>
                    <select value={filterSubType} onChange={(event) => setFilterSubType(event.target.value)}>
                      <option value="">Select</option>
                      <option>AffSub1</option>
                      <option>AffSub2</option>
                      <option>AffSub3</option>
                      <option>AffSub4</option>
                      <option>AffSub5</option>
                      <option>AdvSub1</option>
                      <option>AdvSub2</option>
                    </select>
                  </div>
                  <div className="conversion-filter-field">
                    <label>Value</label>
                    <input value={filterSubValue} onChange={(event) => setFilterSubValue(event.target.value)} placeholder="Value" disabled={!filterSubType} />
                  </div>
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
                    {selectedColumns.size} of {CONVERSION_LOG_COLUMNS.length} selected
                  </label>

                  <input
                    type="text"
                    className="filters-panel-search"
                    value={columnSearch}
                    onChange={(event) => setColumnSearch(event.target.value)}
                    placeholder="Search"
                  />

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
              )}
              </>}
            </div>

            <div className="filters-panel-footer">
              <button type="button" className="events-dark-btn" onClick={submitConversionLogs} disabled={logsLoading}>
                <span aria-hidden="true">🕐</span> {logsLoading ? "Loading…" : "Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
