"""
TrustLens AI ML service
=======================
A small, stateless FastAPI app. It knows NOTHING about users, auth or the
database - the Express backend owns all of that. Its only job:

    transaction features  ->  ML model + business rules + hybrid score
                          ->  explainable fraud decision (JSON)

Run:  uvicorn app.main:app --port 8000 --reload
"""
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from app.hybrid_scoring import HybridScorer
from app.ml_service import MLService
from app.rule_engine import RuleEngine

app = FastAPI(
    title="TrustLens AI ML Service",
    description="XGBoost + SHAP + rule engine, exposed as an internal HTTP API.",
    version="2.0.0",
)

ml_service = MLService()
rule_engine = RuleEngine()
hybrid_scorer = HybridScorer()
ml_service.initialize()


class TransactionIn(BaseModel):
    transaction_id: Optional[str] = None
    amount: float = Field(..., gt=0)
    currency: str = "INR"
    transaction_type: Optional[str] = None
    merchant_category: Optional[str] = None
    merchant_name: Optional[str] = None
    account_age: float = Field(..., ge=0)
    previous_amount: float = Field(..., ge=0)
    location: Optional[str] = None
    ip_address: Optional[str] = None
    device_type: Optional[str] = None
    international_transfer: bool = False
    new_recipient: bool = False
    transaction_frequency: int = Field(..., ge=0)
    is_new_device: bool = False


class RiskFactor(BaseModel):
    feature: str
    impact: float
    direction: str
    explanation: str


class TriggeredRule(BaseModel):
    rule: str
    impact: float
    reason: str


class AnalysisOut(BaseModel):
    risk_score: int
    risk_level: str
    verdict: str
    confidence: float
    recommended_action: str
    ml_risk_score: float
    rule_score: float
    risk_factors: List[RiskFactor]
    triggered_rules: List[TriggeredRule]
    model_version: str
    evaluated_at: str


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "trustlens-ml-service",
        "model": "heuristic-fallback" if ml_service.using_fallback else "xgboost",
        **ml_service.model_info(),
    }


@app.post("/analyze", response_model=AnalysisOut)
def analyze(transaction: TransactionIn):
    data = transaction.model_dump()
    try:
        ml_result = ml_service.predict(data)
        rule_result = rule_engine.evaluate(data)
        hybrid = hybrid_scorer.score(
            ml_risk_score=ml_result["ml_risk_score"],
            rule_score=rule_result["rule_score"],
        )
    except Exception as exc:  # surface a clear 500 to the Node backend
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}")

    # SHAP values are log-odds, which mean nothing to an analyst. Express each factor as its
    # share (%) of the total attribution so the UI can rank and colour them consistently.
    raw_explanations = ml_result.get("explanations", [])
    total_impact = sum(abs(float(e["impact_points"])) for e in raw_explanations) or 1.0

    risk_factors = [
        {
            "feature": e["feature"],
            "impact": round(abs(float(e["impact_points"])) / total_impact * 100, 1),
            "direction": e["direction"],
            "explanation": e["explanation"],
        }
        for e in raw_explanations
    ]

    return {
        "risk_score": int(round(hybrid["final_risk_score"])),
        "risk_level": hybrid["risk_level"],
        "verdict": hybrid["verdict"],
        "confidence": float(ml_result["fraud_probability"]),
        "recommended_action": hybrid["recommended_action"],
        "ml_risk_score": hybrid["ml_risk_score"],
        "rule_score": hybrid["rule_score"],
        "risk_factors": risk_factors,
        "triggered_rules": rule_result["triggered_rules"],
        "model_version": ml_result["model_version"],
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
    }
