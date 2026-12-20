import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  BrainCircuit,
  Building2,
  CalendarClock,
  CreditCard,
  Hash,
  Info,
  MapPin,
  RefreshCw,
  ScanSearch,
  Smartphone,
  Store,
  Wallet,
} from "lucide-react";
import Input, { Checkbox, Select } from "../components/Input";
import Button from "../components/Button";
import Loading from "../components/Loading";
import ChartCard from "../components/ChartCard";
import { SpotlightLayer } from "../components/PointerField";
import ErrorState from "../components/ErrorState";
import {
  DEVICE_TYPES,
  LOCATIONS,
  MERCHANT_CATEGORIES,
  TRANSACTION_TYPES,
} from "../constants/transactionOptions";
import { analyzeTransaction } from "../services/fraudApi";
import { ERROR_KIND } from "../services/httpClient";
import { cn } from "../utils/cn";

/**
 * Generate a genuinely unique client-side reference for this submission.
 * Uses crypto.randomUUID (not Math.random) — this is a real identifier for the
 * transaction the user is about to submit, not fabricated application data.
 */
const genId = () => {
  const uuid =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now());
  return `TXN-${uuid.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
};

const freshEmpty = () => ({
  transactionId: genId(),
  amount: "",
  transactionType: "Transfer",
  merchantCategory: "Retail",
  merchantName: "",
  accountAge: "",
  location: "Mumbai, IN",
  deviceType: "Mobile App",
  transactionDate: new Date().toISOString().slice(0, 10),
  transactionTime: new Date().toTimeString().slice(0, 5),
  transactionCount: "",
  previousAmount: "",
  accountBalance: "",
  ipAddress: "",
  cardPresent: false,
  internationalTransfer: false,
  newRecipient: false,
  newDevice: false,
});

/** One-click test templates for rapid analyst / demo verification. */
const PRESETS = [
  {
    id: "low",
    label: "Safe sample",
    tone: "border-lime-400/30 text-lime-300 hover:border-lime-400/60 hover:bg-lime-400/10",
    values: {
      amount: "2450",
      transactionType: "Payment",
      merchantCategory: "Food & Delivery",
      merchantName: "Swiggy Instamart",
      accountAge: "42",
      transactionCount: "2",
      previousAmount: "1980",
      accountBalance: "145000",
      location: "Mumbai, IN",
      deviceType: "Mobile App",
      transactionTime: "14:20",
      ipAddress: "49.36.212.10",
      cardPresent: false,
      internationalTransfer: false,
      newRecipient: false,
      newDevice: false,
    },
  },
  {
    id: "medium",
    label: "Suspicious sample",
    tone: "border-amber-400/30 text-amber-300 hover:border-amber-400/60 hover:bg-amber-400/10",
    values: {
      amount: "95000",
      transactionType: "Online Purchase",
      merchantCategory: "Electronics",
      merchantName: "ElectroHub Global",
      accountAge: "5",
      transactionCount: "7",
      previousAmount: "6500",
      accountBalance: "110000",
      location: "Dubai, AE",
      deviceType: "Web Browser",
      transactionTime: "01:45",
      ipAddress: "195.229.241.18",
      cardPresent: false,
      internationalTransfer: true,
      newRecipient: true,
      newDevice: false,
    },
  },
  {
    id: "high",
    label: "High-risk sample",
    tone: "border-rose-500/35 text-rose-300 hover:border-rose-500/60 hover:bg-rose-500/10",
    values: {
      amount: "485000",
      transactionType: "Crypto Exchange",
      merchantCategory: "Crypto",
      merchantName: "BitVault OTC",
      accountAge: "1",
      transactionCount: "14",
      previousAmount: "1200",
      accountBalance: "500000",
      location: "Unknown / VPN",
      deviceType: "API / Bot",
      transactionTime: "02:30",
      ipAddress: "185.220.101.42",
      cardPresent: false,
      internationalTransfer: true,
      newRecipient: true,
      newDevice: true,
    },
  },
];

export default function TransactionCheck() {
  const navigate = useNavigate();
  const [form, setForm] = useState(freshEmpty);
  const [errors, setErrors] = useState({});
  const [analyzing, setAnalyzing] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((err) => ({ ...err, [key]: undefined }));
  };

  const applyPreset = (preset) => {
    setForm({
      ...freshEmpty(),
      ...preset.values,
      transactionId: genId(),
    });
    setErrors({});
    setSubmitError(null);
  };

  /* Frontend validation aligned with backend/ML schema constraints */
  const validate = () => {
    const next = {};
    if (!form.transactionId.trim()) next.transactionId = "Transaction ID is required";

    if (form.amount === "") next.amount = "Amount is required";
    else if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0)
      next.amount = "Amount must be greater than 0";

    if (form.accountAge === "") next.accountAge = "Account age is required";
    else if (!Number.isFinite(Number(form.accountAge)) || Number(form.accountAge) < 0)
      next.accountAge = "Cannot be negative";

    if (form.transactionCount === "") next.transactionCount = "Enter number of transactions";
    else if (!Number.isInteger(Number(form.transactionCount)) || Number(form.transactionCount) < 0)
      next.transactionCount = "Must be a whole number (0 or more)";

    if (form.previousAmount === "") next.previousAmount = "Enter previous amount";
    else if (!Number.isFinite(Number(form.previousAmount)) || Number(form.previousAmount) < 0)
      next.previousAmount = "Cannot be negative";

    if (form.accountBalance !== "" && Number(form.accountBalance) < 0)
      next.accountBalance = "Cannot be negative";

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;
    setAnalyzing(true);

    try {
      const result = await analyzeTransaction(form);
      navigate("/fraud-result", { state: { result } });
    } catch (err) {
      setSubmitError(err);
      if (err?.kind === ERROR_KIND.VALIDATION && Array.isArray(err.details)) {
        const fieldErrors = {};
        err.details.forEach((d) => {
          const loc = Array.isArray(d.loc) ? d.loc.filter((p) => p !== "body") : [];
          const key = loc[loc.length - 1];
          if (key) fieldErrors[key] = d.msg;
        });
        if (Object.keys(fieldErrors).length) setErrors((prev) => ({ ...prev, ...fieldErrors }));
      }
    } finally {
      setAnalyzing(false);
    }
  };

  /* Deterministic rule flags that will trigger in ml-service RuleEngine */
  const activeFlags = [
    Number(form.amount) > 200000 && "HIGH_AMOUNT",
    Number(form.transactionCount) > 8 && "HIGH_FREQUENCY",
    form.internationalTransfer && "INTERNATIONAL_TRANSFER",
    form.newRecipient && "NEW_RECIPIENT",
    form.newDevice && "NEW_DEVICE",
  ].filter(Boolean);

  if (analyzing) {
    return (
      <div className="glass-card animate-fade-up">
        <SpotlightLayer />
        <Loading
          title="Analyzing transaction…"
          message={`Sending ${form.transactionId} to the TrustLens ML service`}
          steps={[
            "Posting transaction to the backend",
            "Validating the request payload",
            "Running the fraud detection model",
            "Generating Explainable AI attributions",
          ]}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Intro + quick presets */}
      <section className="glass-card tl-static-panel animate-fade-up flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between lg:p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-lime-400/15 text-lime-400">
            <BrainCircuit className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">
              Real-time <span className="text-lime-400">Transaction Screening</span>
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Fill in the transaction attributes below. The risk engine returns a 0–100 score plus a
              human-readable explanation of every contributing factor.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Presets</span>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={cn(
                "rounded-[3px] border bg-[#050506]/60 px-2.5 py-1.5 font-mono text-[11px] font-medium transition-colors",
                p.tone
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </section>

      {/* Real backend error — no fabricated result is ever shown */}
      {submitError && (
        <ErrorState
          error={submitError}
          onRetry={() => setSubmitError(null)}
          title={
            submitError.kind === ERROR_KIND.VALIDATION
              ? "The backend rejected this transaction"
              : undefined
          }
        />
      )}

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="flex flex-col gap-4 xl:col-span-2">
          {/* Core details */}
          <ChartCard
            title="Transaction Details"
            subtitle="Core attributes of the payment"
            spotlight={false}
            className="tl-border-hover-only"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Transaction ID"
                name="transactionId"
                icon={Hash}
                value={form.transactionId}
                onChange={set("transactionId")}
                error={errors.transactionId}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, transactionId: genId() }))}
                    className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/5 hover:text-lime-400"
                    aria-label="Regenerate ID"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                }
              />
              <Input
                label="Transaction Amount (₹)"
                name="amount"
                type="number"
                min="0"
                icon={Wallet}
                placeholder="e.g. 45000"
                value={form.amount}
                onChange={set("amount")}
                error={errors.amount}
              />
              <Select label="Transaction Type" name="transactionType" value={form.transactionType} onChange={set("transactionType")}>
                {TRANSACTION_TYPES.map((t) => (
                  <option key={t} value={t} className="bg-[#0b1120]">
                    {t}
                  </option>
                ))}
              </Select>
              <Select label="Merchant Category" name="merchantCategory" value={form.merchantCategory} onChange={set("merchantCategory")}>
                {MERCHANT_CATEGORIES.map((t) => (
                  <option key={t} value={t} className="bg-[#0b1120]">
                    {t}
                  </option>
                ))}
              </Select>
              <Input
                label="Merchant Name (optional)"
                name="merchantName"
                icon={Store}
                placeholder="e.g. Amazon Pay, BitVault OTC"
                value={form.merchantName}
                onChange={set("merchantName")}
                containerClassName="sm:col-span-2"
              />
              <Input
                label="Transaction Date"
                name="transactionDate"
                type="date"
                icon={CalendarClock}
                value={form.transactionDate}
                onChange={set("transactionDate")}
              />
              <Input
                label="Transaction Time"
                name="transactionTime"
                type="time"
                icon={CalendarClock}
                value={form.transactionTime}
                onChange={set("transactionTime")}
                hint="Saved with the transaction and used for History and time-of-day analytics"
              />
            </div>
          </ChartCard>

          {/* Account & behaviour */}
          <ChartCard
            title="Account & Behaviour"
            subtitle="Historical context used by the model"
            spotlight={false}
            className="tl-border-hover-only"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Account Age (months)"
                name="accountAge"
                type="number"
                min="0"
                icon={Building2}
                placeholder="e.g. 24"
                value={form.accountAge}
                onChange={set("accountAge")}
                error={errors.accountAge}
              />
              <Input
                label="Transactions (last 24 h)"
                name="transactionCount"
                type="number"
                min="0"
                step="1"
                icon={CreditCard}
                placeholder="e.g. 5"
                value={form.transactionCount}
                onChange={set("transactionCount")}
                error={errors.transactionCount}
              />
              <Input
                label="Previous Transaction Amount (₹)"
                name="previousAmount"
                type="number"
                min="0"
                icon={Wallet}
                placeholder="e.g. 3500"
                value={form.previousAmount}
                onChange={set("previousAmount")}
                error={errors.previousAmount}
              />
              <Input
                label="Account Balance (₹)"
                name="accountBalance"
                type="number"
                min="0"
                icon={Wallet}
                placeholder="e.g. 120000"
                value={form.accountBalance}
                onChange={set("accountBalance")}
                error={errors.accountBalance}
              />
            </div>
          </ChartCard>

          {/* Device & location */}
          <ChartCard
            title="Device & Location"
            subtitle="Origin fingerprint signals"
            spotlight={false}
            className="tl-border-hover-only"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select label="Transaction Location" name="location" value={form.location} onChange={set("location")}>
                {LOCATIONS.map((l) => (
                  <option key={l} value={l} className="bg-[#0b1120]">
                    {l}
                  </option>
                ))}
              </Select>
              <Select label="Device Type" name="deviceType" value={form.deviceType} onChange={set("deviceType")}>
                {DEVICE_TYPES.map((d) => (
                  <option key={d} value={d} className="bg-[#0b1120]">
                    {d}
                  </option>
                ))}
              </Select>
              <Input
                label="IP Address (optional)"
                name="ipAddress"
                icon={MapPin}
                placeholder="e.g. 49.36.212.10"
                value={form.ipAddress}
                onChange={set("ipAddress")}
                containerClassName="sm:col-span-2"
              />
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-4 sm:grid-cols-2">
              <Checkbox label="New / unrecognized device" checked={form.newDevice} onChange={set("newDevice")} />
              <Checkbox label="First-time recipient" checked={form.newRecipient} onChange={set("newRecipient")} />
              <Checkbox
                label="International transfer"
                checked={form.internationalTransfer}
                onChange={set("internationalTransfer")}
              />
              <Checkbox label="Card physically present" checked={form.cardPresent} onChange={set("cardPresent")} />
            </div>
          </ChartCard>
        </div>

        {/* Sidebar summary + submit */}
        <aside className="flex flex-col gap-5 xl:sticky xl:top-24 xl:self-start">
          <div className="glass-card p-5 lg:p-6">
            <SpotlightLayer />
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Smartphone className="h-4 w-4 text-lime-400" /> Input Summary
            </h3>
            <dl className="mt-4 divide-y divide-white/[0.06] text-xs">
              {[
                ["Transaction ID", form.transactionId],
                ["Amount", form.amount ? `₹${Number(form.amount).toLocaleString("en-IN")}` : "—"],
                ["Type", form.transactionType],
                ["Merchant", form.merchantName || form.merchantCategory],
                ["Location", form.location],
                ["Device", form.deviceType],
                ["Time", form.transactionTime || "—"],
                ["Account age", form.accountAge !== "" ? `${form.accountAge} months` : "—"],
                ["24 h count", form.transactionCount !== "" ? form.transactionCount : "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="truncate text-right font-mono font-medium text-slate-200">{v}</dd>
                </div>
              ))}
            </dl>

            {activeFlags.length > 0 && (
              <div className="mt-3 border-t border-white/[0.06] pt-3">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
                  Active rule signals
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeFlags.map((flag) => (
                    <span
                      key={flag}
                      className="rounded-[3px] border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] text-amber-300"
                    >
                      {flag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              icon={ScanSearch}
              className="mt-5 w-full"
              loading={analyzing}
              disabled={analyzing}
            >
              {analyzing ? "Analyzing transaction…" : "Check Transaction"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-2 w-full"
              disabled={analyzing}
              onClick={() => {
                setForm(freshEmpty());
                setErrors({});
                setSubmitError(null);
              }}
            >
              Reset form
            </Button>

            {Object.keys(errors).length > 0 && (
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-rose-400">
                <AlertCircle className="h-3.5 w-3.5" /> Please fix the highlighted fields.
              </p>
            )}
          </div>

          <div className="glass-card p-5 lg:p-6">
            <SpotlightLayer />
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Info className="h-4 w-4 text-lime-400" /> How scoring works
            </h3>
            <ol className="mt-3 space-y-2.5 text-xs text-slate-400">
              {[
                "Features are normalised and enriched with account history.",
                "The gradient-boosted classifier outputs a fraud probability.",
                "Explainable AI converts feature attributions into plain English.",
                "You receive a 0–100 risk score and recommended action.",
              ].map((step, i) => (
                <li key={step} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime-400/15 text-[10px] font-bold text-lime-400">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-lg border border-lime-400/20 bg-lime-400/[0.07] px-3.5 py-2.5 text-[11px] leading-relaxed text-lime-400">
              Live mode: every prediction is produced by the TrustLens backend and its trained
              model. No results are generated in the browser.
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
