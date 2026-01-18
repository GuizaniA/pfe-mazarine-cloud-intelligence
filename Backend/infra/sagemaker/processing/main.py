#chronos github repo: release of chronos 2 in 20 october 2025 enhanced model
#in this python script i will try to load chronos 2 model if fails chronos 

import os
import sys
import json
import math
import glob
import traceback
from pathlib import Path
from datetime import datetime, timedelta
from dateutil import tz
import numpy as np
import pandas as pd

# ---- Config from environment (set by your submit code) ----
RUN_ID = os.environ.get("RUN_ID", "").strip()
HORIZON_DAYS = int(os.environ.get("HORIZON_DAYS", "30"))
TZ_NAME = os.environ.get("TIMEZONE", "Africa/Tunis")

INPUT_ROOT = Path("/opt/ml/processing/input")
OUTPUT_ROOT = Path("/opt/ml/processing/output")
CODE_ROOT = Path("/opt/ml/processing/input/code")  # not used directly, but mounted by job

TUNIS_TZ = tz.gettz(TZ_NAME)

# Globals for optional Chronos usage
_CHRONOS_PIPELINE = None
_CHRONOS_MODEL = None  # "chronos2", "chronos1", or None

def log(*args):
    print("[forecast]", *args, file=sys.stderr, flush=True)

def parse_jsonl_file(p: Path) -> list[dict]:
    """Read a JSONL file (one JSON object per line) into a list of dicts."""
    rows = []
    with p.open("r", encoding="utf-8") as f:
        for line in f:
            s = line.strip()
            if not s:
                continue
            try:
                rows.append(json.loads(s))
            except Exception:
                # tolerate and skip any malformed lines
                continue
    return rows

def date_range(start_date: datetime, days: int) -> list[datetime]:
    """Return [start_date, start_date+1d, ...] for 'days' days (each as timezone-aware in Africa/Tunis)."""
    out = []
    base = start_date
    for i in range(days):
        out.append((base + timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=TUNIS_TZ))
    return out

def build_series_from_jsonl(obj: dict) -> tuple[list[float], datetime]:
    """
    Given a GluonTS-style JSONL object with fields:
      - "start": 'YYYY-MM-DD'
      - "target": [y1, y2, ...]
      - "cat": [well_id] (optional)
    Return the time series values and the start datetime.
    """
    start_str = str(obj.get("start", ""))
    target_vals = obj.get("target") or []

    # Preserve missing as NaN (do NOT coerce to 0.0)
    series = []
    for v in target_vals:
        if v is None or (isinstance(v, float) and math.isnan(v)):
            series.append(float('nan'))
        else:
            series.append(float(v))
    
    # Parse start date as timezone-aware datetime in Africa/Tunis
    start_dt = datetime.strptime(start_str, "%Y-%m-%d").replace(tzinfo=TUNIS_TZ)
    return series, start_dt

def try_load_chronos():
    """Attempt to load Chronos-2 (or fallback to Chronos) pipeline. Sets _CHRONOS_PIPELINE and _CHRONOS_MODEL."""
    global _CHRONOS_PIPELINE, _CHRONOS_MODEL
    if _CHRONOS_PIPELINE is not None:
        return  # already attempted/loaded

    # Try Chronos-2 first
    try:
        log("Loading Chronos-2 pipeline...")
        from chronos import Chronos2Pipeline  # type: ignore
        # Load Chronos-2 model (120M parameters):contentReference[oaicite:4]{index=4}
        _CHRONOS_PIPELINE = Chronos2Pipeline.from_pretrained("s3://autogluon/chronos-2")
        _CHRONOS_MODEL = "chronos2"
        log("Chronos-2 loaded successfully.")
        return
    except Exception as e:
        log("Chronos-2 not available, will try Chronos T5-small. Reason:", str(e))
        _CHRONOS_PIPELINE = None
        _CHRONOS_MODEL = None  # will attempt Chronos-1 next

    # Try Chronos (original pretrained model) as fallback
    try:
        log("Loading Chronos T5-small pipeline...")
        from chronos import ChronosPipeline  # type: ignore
        _CHRONOS_PIPELINE = ChronosPipeline.from_pretrained("amazon/chronos-t5-small")
        _CHRONOS_MODEL = "chronos1"
        log("Chronos T5-small loaded successfully.")
    except Exception as e:
        log("Chronos (T5-small) not available. No Chronos models will be used. Reason:", str(e))
        _CHRONOS_PIPELINE = None
        _CHRONOS_MODEL = None

def forecast_with_chronos(history: list[float], start_dt: datetime, horizon: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Generate a probabilistic forecast using Chronos (Chronos-2 or Chronos-1 depending on availability).
    Returns (forecast_mean, p10, p90) for the specified horizon.
    """
    if _CHRONOS_PIPELINE is None or _CHRONOS_MODEL is None:
        raise RuntimeError("Chronos pipeline not initialized")
    if _CHRONOS_MODEL == "chronos2":
        # Prepare a context DataFrame for Chronos-2 (+ optional past-only covariates)
        df_dict = {
            "id": ["series"] * len(history),
            "timestamp": date_range(start_dt, len(history)),
            "target": history,
        }
        # attach extra columns if caller provided them on the function object
        extra = getattr(forecast_with_chronos, "_extra_cols", None)
        if isinstance(extra, dict) and len(history) > 0:
            for name, arr in extra.items():
                vals = (arr or [])[:len(history)]
                if len(vals) < len(history):
                    # pad to align safely
                    vals = vals + [float("nan")] * (len(history) - len(vals))
                df_dict[name] = vals
        df = pd.DataFrame(df_dict)
        # Predict quantiles with Chronos-2 (0.1, 0.5, 0.9)
        # The 'predictions' column will correspond to the median (0.5 quantile):contentReference[oaicite:5]{index=5}:contentReference[oaicite:6]{index=6}.
        pred_df = _CHRONOS_PIPELINE.predict_df(
            df,
            future_df=None,  
            prediction_length=horizon,
            quantile_levels=[0.1, 0.5, 0.9],
            id_column="id",
            timestamp_column="timestamp",
            target="target"
        )
        # Extract predicted median and quantiles
        mean_pred = pred_df["predictions"].to_numpy()      # median predictions
        p10_pred  = pred_df["0.1"].to_numpy()
        p90_pred  = pred_df["0.9"].to_numpy()
        return mean_pred, p10_pred, p90_pred

    elif _CHRONOS_MODEL == "chronos1":
        # Chronos original: sample trajectories and compute mean/p10/p90
        samples = _CHRONOS_PIPELINE.predict(
            context=np.array(history, dtype=np.float32),
            prediction_length=int(horizon),
            num_samples=100
        )
        mean_pred = samples.mean(axis=0)
        p10_pred  = np.percentile(samples, 10, axis=0)
        p90_pred  = np.percentile(samples, 90, axis=0)
        return mean_pred, p10_pred, p90_pred

    else:
        raise RuntimeError("Unknown Chronos model type")

def forecast_with_moving_average(history: list[float], horizon: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Simple moving-average forecast as a fallback (always succeeds).
    Forecast is a constant mean; prediction interval is mean ± 1 std dev of recent history.
    """
    if len(history) == 0:
        base = 0.0
        std = 0.0
    else:
        W = max(1, min(14, len(history)))  # window of last up to 14 days
        arr = np.array(history[-W:], dtype=float)
        mask = np.isfinite(arr) & (arr > 0.0)
        if mask.any():
            base = float(np.mean(arr[mask]))
            std  = float(np.std(arr[mask]))
        else:
            base = 0.0
            std  = 0.0
    mean_pred = np.full(horizon, base, dtype=np.float32)
    # Lower bound: mean - std (clamped to 0), Upper bound: mean + std
    p10_pred = np.maximum(0.0, mean_pred - std)
    p90_pred = mean_pred + std
    return mean_pred, p10_pred, p90_pred

def ensure_non_negative(arr: np.ndarray) -> np.ndarray:
    """Clamp negative values to 0.0 (no negative production)."""
    return np.maximum(0.0, np.asarray(arr, dtype=np.float32))

def discover_inputs(run_id: str) -> dict:
    """
    Traverse /opt/ml/processing/input/<RUN_ID>/ to load all oil/gas/water JSONL series.
    Returns a dict mapping well_id -> { "oil": {...}, "gas": {...}, "water": {...} } with series data.
    """
    base = INPUT_ROOT / run_id
    if not base.exists():
        raise FileNotFoundError(f"Input path not found: {base}")
    well_map: dict[str, dict] = {}

    for path in base.rglob("*.jsonl"):
        # Determine target type from filename
        fname = path.name.lower()
        if "oil" in fname:
            target_key = "oil"
        elif "gas" in fname:
            target_key = "gas"
        elif "water" in fname:
            target_key = "water"
        else:
            continue  # skip unknown file types

        rows = parse_jsonl_file(path)
        for obj in rows:
            # Determine well_id from "cat" field or use directory name as fallback
            cat = obj.get("cat") or []
            well_id = str(cat[0]) if cat else path.parent.name
            values, start_dt = build_series_from_jsonl(obj)
            slot = well_map.setdefault(well_id, {})
            slot[target_key] = {"start": start_dt, "values": values}
            # capture dynamic_feat once from oil.jsonl (same alignment as targets)
            if target_key == "oil":
                dyn = obj.get("dynamic_feat")
                # expected: [ [hours_ratio...], [in_intervention...] ]
                if isinstance(dyn, list) and len(dyn) >= 2:
                    slot["dyn"] = {
                        "hours_ratio": dyn[0],
                        "in_intervention": dyn[1],
                    }
    return well_map

def align_series(series_dict: dict) -> tuple[list[datetime], dict[str, list[float]]]:
    """
    Align oil, gas, water series on a common daily timeline (union of all dates).
    Missing days in any series are filled with 0.0.
    Returns (index_dates, aligned_values) where:
      - index_dates: list of daily datetimes covering the union date range
      - aligned_values: dict with keys "oil","gas","water" -> aligned list of values.
    """
    per_key_dates: dict[str, list[datetime]] = {}
    per_key_vals: dict[str, list[float]] = {}
    for key in ("oil", "gas", "water"):
        info = series_dict.get(key)
        if not info:
            per_key_dates[key] = []
            per_key_vals[key] = []
            continue
        start = info["start"]
        vals = info["values"]
        dates = date_range(start, len(vals))
        per_key_dates[key] = dates
        per_key_vals[key] = vals

    # Build the union of all dates present across oil/gas/water
    all_dates = set()
    for key, dates in per_key_dates.items():
        for d in dates:
            all_dates.add(d.date())  # use date part only for uniqueness
    if not all_dates:
        return [], {"oil": [], "gas": [], "water": []}
    index = sorted(all_dates)  # all unique dates (as date objects)

    #  Align each series to the union index, keeping missing as NaN
    aligned = {"oil": [], "gas": [], "water": []}
    for d in index:
        for key in ("oil", "gas", "water"):
            series_vals = per_key_vals[key]
            series_dates = per_key_dates[key]
            val = float('nan')
            for i, dt in enumerate(series_dates):
                if dt.date() == d:
                    val = float(series_vals[i])
                    break
            aligned[key].append(val)
    # Convert index (date objects) back to aware datetimes at midnight
    index_datetimes = [datetime(d.year, d.month, d.day, tzinfo=TUNIS_TZ) for d in index]
    return index_datetimes, aligned

def main():
    if not RUN_ID:
        log("ERROR: RUN_ID not provided. Set RUN_ID in the job environment.")
        sys.exit(2)
    log(f"Starting forecast processing job for RUN_ID={RUN_ID}, HORIZON_DAYS={HORIZON_DAYS}")

    # Load input time series from JSONL files
    try:
        well_series = discover_inputs(RUN_ID)
    except Exception as e:
        log("Failed to load input series:", e)
        traceback.print_exc()
        sys.exit(2)
    if not well_series:
        log("No input data found for run_id; writing empty output.")
        OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
        (OUTPUT_ROOT / "predictions.csv").write_text("well_id,date,oil,gas,water,lower,upper,gas_lower,gas_upper,water_lower,water_upper\n", encoding="utf-8")
        return

    # Initialize Chronos model(s) if available
    try_load_chronos()

    output_rows = []
    for well_id, series_dict in well_series.items():
        # Align oil/gas/water series for this well to a common timeline
        idx_dates, aligned = align_series(series_dict)
        if not idx_dates:
            continue
        # Trim trailing NaNs using OIL as primary reference
        oil_arr = np.asarray(aligned["oil"], dtype=float)
        finite_idx = np.where(np.isfinite(oil_arr))[0]
        if finite_idx.size == 0:
            # nothing usable; skip this well
            continue
        last_idx = int(finite_idx[-1])
        for key in ("oil", "gas", "water"):
            aligned[key] = aligned[key][: last_idx + 1]
        idx_dates = idx_dates[: last_idx + 1]
 
        # Forecast start = next day after last finite date
        last_date = idx_dates[-1].date()
        start_fc_date = datetime(last_date.year, last_date.month, last_date.day, tzinfo=TUNIS_TZ) + timedelta(days=1)
        forecast_dates = date_range(start_fc_date, HORIZON_DAYS)

        # Forecast each target (oil, gas, water) for this well
        forecasts = {}   # mean forecast for each target
        bands = {
            "oil":   {"p10": None, "p90": None},
            "gas":   {"p10": None, "p90": None},
            "water": {"p10": None, "p90": None},
        }       
        for key in ("oil", "gas", "water"):
            history = aligned[key]
            if len(history) == 0:
                # If a series is completely missing, forecast zeros
                mean_pred = np.zeros(HORIZON_DAYS, dtype=np.float32)
                p10_pred = np.zeros(HORIZON_DAYS, dtype=np.float32)
                p90_pred = np.zeros(HORIZON_DAYS, dtype=np.float32)
            else:
                try:
                    if _CHRONOS_PIPELINE and _CHRONOS_MODEL:
                        # inject past-only covariates if present (read from oil.jsonl)
                        cov = series_dict.get("dyn") or {}
                        setattr(forecast_with_chronos, "_extra_cols", {
                            **({"hours_ratio": cov["hours_ratio"]} if "hours_ratio" in cov else {}),
                            **({"in_intervention": cov["in_intervention"]} if "in_intervention" in cov else {}),
                        })
                        mean_pred, p10_pred, p90_pred = forecast_with_chronos(
                            history, idx_dates[0], HORIZON_DAYS
                        )
                    else:
                        raise RuntimeError("No Chronos model loaded")
                except Exception as ex:
                    # If Chronos pipeline fails (or not loaded), use moving average fallback
                    log(f"[{well_id}] {key}: Chronos forecast failed, using moving-average. Reason: {ex}")
                    mean_pred, p10_pred, p90_pred = forecast_with_moving_average(history, HORIZON_DAYS)
            # Clamp negatives to zero
            mean_pred = ensure_non_negative(mean_pred)
            p10_pred  = ensure_non_negative(p10_pred)
            p90_pred  = ensure_non_negative(p90_pred)
            forecasts[key]     = mean_pred
            bands[key]["p10"]  = p10_pred
            bands[key]["p90"]  = p90_pred

        # ensure bands are concrete arrays (no None) to avoid indexing errors
        def nz(arr): 
            return arr if isinstance(arr, np.ndarray) and arr.size == HORIZON_DAYS else np.zeros(HORIZON_DAYS, dtype=np.float32)
        oil_p10,   oil_p90   = nz(bands["oil"]["p10"]),   nz(bands["oil"]["p90"])
        gas_p10,   gas_p90   = nz(bands["gas"]["p10"]),   nz(bands["gas"]["p90"])
        water_p10, water_p90 = nz(bands["water"]["p10"]), nz(bands["water"]["p90"])

        # Collect forecast rows for each date in horizon
        for i, d in enumerate(forecast_dates):
            output_rows.append({
                "well_id": str(well_id),
                "date": d.strftime("%Y-%m-%d"),
                "oil":   float(forecasts["oil"][i]),
                "gas":   float(forecasts["gas"][i]),
                "water": float(forecasts["water"][i]),             
                "lower": float(oil_p10[i]),
                "upper": float(oil_p90[i]),
                "gas_lower":   float(gas_p10[i]),
                "gas_upper":   float(gas_p90[i]),
                "water_lower": float(water_p10[i]),
                "water_upper": float(water_p90[i]),
            })

    # Write output CSV
    df_out = pd.DataFrame( output_rows,columns=[ "well_id","date","oil","gas","water","lower","upper","gas_lower","gas_upper","water_lower","water_upper",])
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    output_path = OUTPUT_ROOT / "predictions.csv"
    df_out.to_csv(output_path, index=False)
    log(f"Wrote {len(df_out)} rows to {output_path}")
    log("Forecast job completed successfully.")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        log("FATAL ERROR:", e)
        traceback.print_exc()
        sys.exit(2)
