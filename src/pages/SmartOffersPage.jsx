import React, { useEffect, useMemo, useState } from "react";
import { FaChevronDown, FaEdit, FaExchangeAlt, FaGlobe, FaPuzzlePiece, FaSearch, FaSortAmountDown } from "react-icons/fa";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import { browserCountryNames } from "../data/countries";
import "../css/SmartOffersPage.css";

// A smart offer is stored as an offer linking rule in "Smart" mode: the first offer id is the
// main offer, the rest are its sub offers (the Reports "Smart Offer" template reads them the same way).
const LINKING_RULES_API = "https://localhost:7150/api/OfferLinkingRules";
const OFFERS_API = "https://localhost:7150/api/Offers";
const MAX_SUB_OFFERS = 50;

const toList = (data) => (Array.isArray(data) ? data : data?.items || data?.data || []);
const splitIds = (value) => String(value || "").split(",").map((id) => id.trim()).filter(Boolean);

const EMPTY_FORM = { name: "", mainOfferId: "", subOfferIds: [], country: "All Countries", status: "Active" };

const toSmartOffer = (rule) => {
  const [mainOfferId = "", ...subOfferIds] = splitIds(rule.offerIds);
  return {
    id: rule.id,
    offerId: mainOfferId,
    name: rule.ruleName || `Smart Offer ${rule.id}`,
    status: String(rule.status || "").toLowerCase() === "active" ? "active" : "expired",
    sorting: "Random",
    country: rule.country || "All Countries",
    subOfferIds,
    subOffers: subOfferIds.length,
    rule,
  };
};

export default function SmartOffersPage() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  const [smartOffers, setSmartOffers] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // New / Edit smart offer popup
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [subOfferSearch, setSubOfferSearch] = useState("");
  const countries = useMemo(() => browserCountryNames(), []);

  const loadSmartOffers = async () => {
    try {
      setLoading(true);
      setLoadError("");
      const [rulesResponse, offersResponse] = await Promise.all([
        fetch(LINKING_RULES_API, { headers: { accept: "*/*" } }),
        fetch(OFFERS_API, { headers: { accept: "*/*" } }),
      ]);
      if (!rulesResponse.ok) throw new Error("Unable to load smart offers");
      const rules = toList(await rulesResponse.json());
      setOffers(offersResponse.ok ? toList(await offersResponse.json()) : []);
      setSmartOffers(rules
        .filter((rule) => String(rule.offersMode || "").toLowerCase() === "smart")
        .map(toSmartOffer)
        .sort((a, b) => b.id - a.id));
    } catch {
      setSmartOffers([]);
      setLoadError("Unable to load smart offers. Please check the API and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSmartOffers();
  }, []);

  const offerLabel = (id) => {
    const offer = offers.find((item) => String(item.id) === String(id));
    return offer ? `${offer.id} ~ ${offer.offerName}` : `#${id}`;
  };

  const filteredOffers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return smartOffers.filter((offer) => {
      if (activeTab === "active" && offer.status !== "active") return false;
      if (activeTab === "expired" && offer.status !== "expired") return false;
      if (!term) return true;
      return [offer.name, offer.offerId, offer.id].some((value) => String(value).toLowerCase().includes(term));
    });
  }, [search, activeTab, smartOffers]);

  const selectedOffer = smartOffers.find((offer) => offer.id === selectedId) || smartOffers[0] || null;

  const counts = {
    all: smartOffers.length,
    active: smartOffers.filter((offer) => offer.status === "active").length,
    expired: smartOffers.filter((offer) => offer.status === "expired").length,
  };

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormErrors([]);
    setSaveError("");
    setSubOfferSearch("");
    setShowForm(true);
  };

  const openEdit = (smartOffer) => {
    setEditingId(smartOffer.id);
    setForm({
      name: smartOffer.name,
      mainOfferId: smartOffer.offerId,
      subOfferIds: smartOffer.subOfferIds,
      country: smartOffer.country,
      status: smartOffer.status === "active" ? "Active" : "Inactive",
    });
    setFormErrors([]);
    setSaveError("");
    setSubOfferSearch("");
    setShowForm(true);
  };

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (formErrors.includes(field)) setFormErrors((fields) => fields.filter((item) => item !== field));
  };

  const toggleSubOffer = (id) => {
    setForm((current) => {
      const has = current.subOfferIds.includes(id);
      if (!has && current.subOfferIds.length >= MAX_SUB_OFFERS) return current;
      return { ...current, subOfferIds: has ? current.subOfferIds.filter((item) => item !== id) : [...current.subOfferIds, id] };
    });
  };

  const saveSmartOffer = async () => {
    const missing = [!form.name.trim() && "name", !form.mainOfferId && "mainOfferId"].filter(Boolean);
    setFormErrors(missing);
    if (missing.length) return;
    try {
      setSaving(true);
      setSaveError("");
      const now = new Date().toISOString();
      const user = (() => { try { return JSON.parse(localStorage.getItem("user")); } catch { return null; } })();
      const existing = smartOffers.find((offer) => offer.id === editingId)?.rule;
      const body = {
        ...(existing || {}),
        id: editingId || 0,
        ruleName: form.name.trim(),
        offersMode: "Smart",
        offerIds: [form.mainOfferId, ...form.subOfferIds.filter((id) => id !== form.mainOfferId)].join(","),
        affiliatesMode: existing?.affiliatesMode || "Include",
        affiliateIds: existing?.affiliateIds || "",
        country: form.country,
        status: form.status,
        createdOn: existing?.createdOn || now,
        createdBy: existing?.createdBy || user?.email || "Admin",
        modifiedOn: now,
        modifiedBy: user?.email || "Admin",
        isActive: true,
      };
      const response = await fetch(editingId ? `${LINKING_RULES_API}/${editingId}` : LINKING_RULES_API, {
        method: editingId ? "PUT" : "POST",
        headers: { accept: "*/*", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error("Unable to save smart offer");
      const saved = await response.json().catch(() => null);
      setShowForm(false);
      await loadSmartOffers();
      if (saved?.id) setSelectedId(saved.id);
      else if (editingId) setSelectedId(editingId);
    } catch {
      setSaveError("Unable to save the smart offer. Please check the API and try again.");
    } finally {
      setSaving(false);
    }
  };

  const subOfferChoices = offers
    .filter((offer) => String(offer.id) !== String(form.mainOfferId))
    .filter((offer) => !subOfferSearch.trim() || `${offer.id} ${offer.offerName}`.toLowerCase().includes(subOfferSearch.trim().toLowerCase()));

  return (
    <div className="of-layout">
      <Sidebar isCollapsed={isSidebarCollapsed} />
      <div className="of-main">
        <Header
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed((value) => !value)}
        />

        <main className="smart-offers-page">
          <section className="smart-offers-list-card">
            <div className="smart-offers-list-header">
              <h1><span className="smart-offers-icon" aria-hidden="true">◆</span> Smart Offers <span className="smart-offers-count">{smartOffers.length}</span></h1>
              <button type="button" className="smart-offers-new-btn" onClick={openNew}>
                + New <FaChevronDown />
              </button>
            </div>

            <div className="smart-offers-search">
              <FaSearch aria-hidden="true" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search Offers or IDs" aria-label="Search smart offers" />
            </div>

            <div className="smart-offers-tabs">
              <button type="button" className={activeTab === "all" ? "active" : ""} onClick={() => setActiveTab("all")}>All {counts.all}</button>
              <button type="button" className={activeTab === "active" ? "active" : ""} onClick={() => setActiveTab("active")}>Active {counts.active}</button>
              <button type="button" className={activeTab === "expired" ? "active" : ""} onClick={() => setActiveTab("expired")}>Expired {counts.expired}</button>
            </div>

            <div className="smart-offers-items">
              {loading && <p className="smart-offers-empty">Loading smart offers…</p>}
              {!loading && loadError && <p className="smart-offers-empty">{loadError}</p>}
              {!loading && !loadError && filteredOffers.length === 0 && (
                <p className="smart-offers-empty">{smartOffers.length ? "No smart offers found." : "No smart offers yet. Click + New to create one."}</p>
              )}
              {!loading && filteredOffers.map((offer) => (
                <button
                  type="button"
                  key={offer.id}
                  className={`smart-offer-item${selectedOffer && offer.id === selectedOffer.id ? " selected" : ""}`}
                  onClick={() => setSelectedId(offer.id)}
                >
                  <span className={`smart-offer-dot ${offer.status}`} aria-hidden="true" />
                  <span className="smart-offer-item-body">
                    <span className="smart-offer-item-title">{offer.name}</span>
                    <span className="smart-offer-item-tags">
                      <span className="smart-offer-tag">#{offer.offerId}</span>
                      <span className="smart-offer-tag"><FaExchangeAlt /> {offer.sorting}</span>
                      <span className="smart-offer-tag"><FaPuzzlePiece /> {offer.subOffers} sub</span>
                      {offer.status === "expired" && <span className="smart-offer-badge">Expired</span>}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="smart-offer-detail-card">
            {!selectedOffer ? (
              <p className="smart-offer-routing-empty">{loading ? "Loading…" : "Create a smart offer to see its routing and sub offers here."}</p>
            ) : (
              <>
                <div className="smart-offer-detail-header">
                  <div className="smart-offer-breadcrumb">
                    <span>Smart Offer</span>
                    <span aria-hidden="true">›</span>
                    <span className="smart-offer-breadcrumb-id">#{selectedOffer.offerId}</span>
                  </div>
                  <button type="button" className="smart-offer-options-btn">
                    <span aria-hidden="true">☰</span> Options
                  </button>
                </div>

                <div className="smart-offer-metrics">
                  {[
                    { label: "Today Clicks", value: "0" },
                    { label: "Today Conv", value: "0" },
                    { label: "CR", value: "0.00%" },
                    { label: "EPC", value: "USD 0.00" },
                    { label: "Sub Offers", value: `${selectedOffer.subOffers}/${MAX_SUB_OFFERS}` },
                  ].map((metric) => (
                    <div className="smart-offer-metric" key={metric.label}>
                      <span className="smart-offer-metric-label">{metric.label.toUpperCase()}</span>
                      <span className="smart-offer-metric-value">{metric.value}</span>
                    </div>
                  ))}
                </div>

                <div className="smart-offer-routing-card">
                  <div className="smart-offer-routing-header">
                    <div>
                      <h2>Routing &amp; Sub Offers</h2>
                      <p>Traffic split &amp; live performance</p>
                    </div>
                    <button type="button" className="smart-offer-edit-btn" onClick={() => openEdit(selectedOffer)}>
                      <FaEdit /> Edit
                    </button>
                  </div>

                  <div className="smart-offer-routing-filters">
                    <span><FaSortAmountDown /> Sorting</span>
                    <span className="smart-offer-filter-pill">{selectedOffer.sorting}</span>
                    <span><FaGlobe /> Target Geo</span>
                    <span className="smart-offer-filter-pill">{selectedOffer.country}</span>
                  </div>

                  <div className="smart-offer-routing-body">
                    <p className="smart-offer-main-offer">Main offer: <strong>{offerLabel(selectedOffer.offerId)}</strong></p>
                    {selectedOffer.subOffers === 0 ? (
                      <p className="smart-offer-routing-empty">No sub Offers configured yet.</p>
                    ) : (
                      <ul className="smart-offer-sub-list">
                        {selectedOffer.subOfferIds.map((id) => (
                          <li key={id}>
                            <span>{offerLabel(id)}</span>
                            <span className="smart-offer-sub-share">{(100 / selectedOffer.subOffers).toFixed(1)}%</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="smart-offer-routing-footer">
                    <span>{selectedOffer.country} · {selectedOffer.subOffers} active sub Offers</span>
                    <span className="smart-offer-routing-total">Traffic totals 100%</span>
                  </div>
                </div>
              </>
            )}
          </section>
        </main>
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <section className="smart-offer-form" role="dialog" aria-label={editingId ? "Edit smart offer" : "New smart offer"} onClick={(event) => event.stopPropagation()}>
            <header className="smart-offer-form-head">
              <h3>{editingId ? "Edit Smart Offer" : "New Smart Offer"}</h3>
              <button type="button" className="smart-offer-form-close" onClick={() => setShowForm(false)} aria-label="Close">×</button>
            </header>

            <div className="smart-offer-form-body">
              <label>Smart Offer Name *
                <input className={formErrors.includes("name") ? "is-invalid" : undefined} value={form.name} onChange={(event) => updateForm("name", event.target.value)} placeholder="e.g. Summer Smart Offer" />
              </label>
              <label>Main Offer *
                <select className={formErrors.includes("mainOfferId") ? "is-invalid" : undefined} value={form.mainOfferId} onChange={(event) => updateForm("mainOfferId", event.target.value)}>
                  <option value="">Select Offer</option>
                  {offers.map((offer) => <option key={offer.id} value={String(offer.id)}>{offer.id} ~ {offer.offerName}</option>)}
                </select>
              </label>
              <div className="smart-offer-form-field">
                <span>Sub Offers ({form.subOfferIds.length}/{MAX_SUB_OFFERS})</span>
                <input value={subOfferSearch} onChange={(event) => setSubOfferSearch(event.target.value)} placeholder="Search offers…" />
                <div className="smart-offer-sub-choices">
                  {subOfferChoices.length === 0 && <span className="smart-offer-sub-empty">No other offers to add.</span>}
                  {subOfferChoices.map((offer) => (
                    <label key={offer.id} className="smart-offer-sub-choice">
                      <input type="checkbox" checked={form.subOfferIds.includes(String(offer.id))} onChange={() => toggleSubOffer(String(offer.id))} />
                      {offer.id} ~ {offer.offerName}
                    </label>
                  ))}
                </div>
              </div>
              <div className="smart-offer-form-row">
                <label>Target Geo
                  <select value={form.country} onChange={(event) => updateForm("country", event.target.value)}>
                    <option value="All Countries">All Countries</option>
                    {countries.map((country) => <option key={country} value={country}>{country}</option>)}
                  </select>
                </label>
                <label>Status
                  <select value={form.status} onChange={(event) => updateForm("status", event.target.value)}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </label>
              </div>
            </div>

            <footer className="smart-offer-form-foot">
              {(formErrors.length > 0 || saveError) && (
                <span className="smart-offer-form-error" role="alert">{saveError || "Please fill in the highlighted fields."}</span>
              )}
              <button type="button" className="smart-offer-form-cancel" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="button" className="smart-offer-form-save" onClick={saveSmartOffer} disabled={saving}>
                {saving ? "Saving…" : editingId ? "Update" : "Create"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
