"""
ML inference service for TrustLens AI.

Wraps the existing FraudPredictor so the API layer
does not directly depend on the ML implementation.
"""

try:
    from ml.predictor import FraudPredictor
except ImportError:
    # The trained artifacts are optional for the hackathon demo. Keeping this
    # import lazy lets the API run in a clean environment with the deterministic
    # scoring fallback below.
    FraudPredictor = None


class MLService:
    """Service layer for ML-based fraud detection."""

    def __init__(self):
        self.predictor = FraudPredictor() if FraudPredictor else None
        self.initialized = False
        self.using_fallback = FraudPredictor is None

    def initialize(self) -> bool:
        """Load ML model and supporting artifacts."""
        if self.using_fallback:
            self.initialized = True
            return True
        if not self.predictor.initialize():
            # Model files / ML libraries unavailable -> use the built-in scorer.
            self.using_fallback = True
        self.initialized = True
        return True

    def model_info(self) -> dict:
        """Version / metrics of the loaded model (None values when running the fallback scorer)."""
        meta = {}
        if not self.using_fallback and self.predictor is not None:
            meta = getattr(self.predictor.loader, "metadata", None) or {}
        return {
            "model_version": meta.get("model_version"),
            "roc_auc": (meta.get("metrics") or {}).get("roc_auc"),
            "trained_at": meta.get("training_date"),
        }

    def predict(self, transaction: dict) -> dict:
        """Analyze a transaction using the trained ML model."""
        if not self.initialized:
            if not self.initialize():
                raise RuntimeError("ML model could not be initialized")

        if self.using_fallback:
            return self._fallback_analysis(transaction)

        return self.predictor.analyze(transaction)

    @staticmethod
    def _fallback_analysis(transaction: dict) -> dict:
        """Small deterministic scorer used when optional ML wheels are absent."""
        score = 8.0
        factors = []

        amount = float(transaction.get("amount", 0))
        previous = float(transaction.get("previous_amount", 0))
        if previous and amount > previous * 3:
            score += 28
            factors.append(("amount", 28, "Transaction amount is much higher than the previous amount."))
        if transaction.get("international_transfer"):
            score += 18
            factors.append(("is_international", 18, "International transfer adds a risk signal."))
        if transaction.get("new_recipient"):
            score += 16
            factors.append(("is_new_recipient", 16, "The recipient is new."))
        if transaction.get("is_new_device"):
            score += 16
            factors.append(("is_new_device", 16, "The device is new or unrecognized."))
        if int(transaction.get("transaction_frequency", 0)) >= 10:
            score += 12
            factors.append(("transaction_frequency", 12, "Transaction frequency is unusually high."))
        if float(transaction.get("account_age", 0)) < 3:
            score += 10
            factors.append(("account_age", 10, "The account is recently created."))

        score = min(round(score), 100)
        probability = score / 100
        explanations = [
            {
                "feature": name,
                "feature_label": name.replace("_", " ").title(),
                "shap_value": impact / 100,
                "impact_points": impact,
                "direction": "increases_risk",
                "explanation": reason,
            }
            for name, impact, reason in factors
        ]
        return {
            "fraud_probability": probability,
            "ml_risk_score": score,
            "model_version": "hackathon-heuristic-v1",
            "explanations": explanations,
        }
