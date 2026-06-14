"""
Prediction Service — Time-Series Forecasting for KPI Decline Detection

Uses exponential smoothing (Holt-Winters) to forecast metrics and alert
when a KPI is projected to breach a warning threshold within N days.

Production upgrade path: replace with Meta Prophet or AWS Forecast.
"""

import logging
import math
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger("nexamind.prediction")


@dataclass
class ForecastResult:
    metric: str
    current: float
    forecast_7d: float
    forecast_30d: float
    trend: str  # 'improving' | 'stable' | 'declining' | 'critical'
    change_pct_7d: float
    change_pct_30d: float
    alert: bool
    alert_message: str | None = None


def _holt_winters_forecast(
    values: list[float],
    alpha: float = 0.3,   # level smoothing
    beta: float = 0.1,    # trend smoothing
    horizon: int = 7,
) -> list[float]:
    """
    Double exponential smoothing (Holt's method) for trend-aware forecasting.
    Returns `horizon` future values.
    """
    if len(values) < 2:
        return [values[-1]] * horizon if values else [0.0] * horizon

    level = values[0]
    trend = values[1] - values[0]

    for v in values[1:]:
        prev_level = level
        level = alpha * v + (1 - alpha) * (level + trend)
        trend = beta * (level - prev_level) + (1 - beta) * trend

    return [level + trend * (i + 1) for i in range(horizon)]


# Thresholds that define "critical" direction per metric
METRIC_CONFIG: dict[str, dict[str, Any]] = {
    "conversion_rate": {"higher_is_better": True, "warning_drop_pct": 10, "critical_drop_pct": 20},
    "lcp_ms": {"higher_is_better": False, "warning_rise_pct": 15, "critical_rise_pct": 30},
    "bounce_rate": {"higher_is_better": False, "warning_rise_pct": 10, "critical_rise_pct": 20},
    "revenue_per_session": {"higher_is_better": True, "warning_drop_pct": 8, "critical_drop_pct": 15},
    "error_rate": {"higher_is_better": False, "warning_rise_pct": 20, "critical_rise_pct": 50},
    "organic_traffic": {"higher_is_better": True, "warning_drop_pct": 12, "critical_drop_pct": 25},
    "page_views": {"higher_is_better": True, "warning_drop_pct": 10, "critical_drop_pct": 20},
    "session_duration_s": {"higher_is_better": True, "warning_drop_pct": 8, "critical_drop_pct": 15},
}


def forecast_metric(
    metric: str,
    historical_values: list[float],  # ordered oldest → newest, daily data points
) -> ForecastResult:
    if not historical_values:
        return ForecastResult(
            metric=metric, current=0, forecast_7d=0, forecast_30d=0,
            trend="stable", change_pct_7d=0, change_pct_30d=0, alert=False,
        )

    current = historical_values[-1]
    forecast_7 = _holt_winters_forecast(historical_values, horizon=7)
    forecast_30 = _holt_winters_forecast(historical_values, horizon=30)

    f7 = forecast_7[-1]
    f30 = forecast_30[-1]

    change_7 = ((f7 - current) / current * 100) if current != 0 else 0
    change_30 = ((f30 - current) / current * 100) if current != 0 else 0

    config = METRIC_CONFIG.get(metric, {"higher_is_better": True, "warning_drop_pct": 10, "critical_drop_pct": 20})
    higher_is_better: bool = config["higher_is_better"]

    # Determine trend
    if abs(change_7) < 2:
        trend = "stable"
    elif (higher_is_better and change_7 > 0) or (not higher_is_better and change_7 < 0):
        trend = "improving"
    elif abs(change_30) >= config.get("critical_drop_pct", 20):
        trend = "critical"
    else:
        trend = "declining"

    # Alert logic
    warning_threshold = config.get("warning_drop_pct", 10)
    alert = False
    alert_message = None

    degradation_30 = -change_30 if higher_is_better else change_30
    if degradation_30 >= warning_threshold:
        alert = True
        direction = "drop" if higher_is_better else "rise"
        alert_message = (
            f"{metric} is projected to {direction} {abs(change_30):.1f}% over the next 30 days "
            f"(current: {current:.2f}, forecast: {f30:.2f}). "
            "Consider investigating the root cause."
        )

    return ForecastResult(
        metric=metric,
        current=round(current, 4),
        forecast_7d=round(f7, 4),
        forecast_30d=round(f30, 4),
        trend=trend,
        change_pct_7d=round(change_7, 2),
        change_pct_30d=round(change_30, 2),
        alert=alert,
        alert_message=alert_message,
    )


def forecast_all(metrics_history: dict[str, list[float]]) -> list[dict[str, Any]]:
    """Forecast all tracked metrics and return sorted by alert priority."""
    results = [forecast_metric(m, v) for m, v in metrics_history.items()]
    # Sort: alerts first, then by absolute 30d change magnitude
    results.sort(key=lambda r: (not r.alert, -abs(r.change_pct_30d)))
    return [
        {
            "metric": r.metric,
            "current": r.current,
            "forecast_7d": r.forecast_7d,
            "forecast_30d": r.forecast_30d,
            "trend": r.trend,
            "change_pct_7d": r.change_pct_7d,
            "change_pct_30d": r.change_pct_30d,
            "alert": r.alert,
            "alert_message": r.alert_message,
        }
        for r in results
    ]
