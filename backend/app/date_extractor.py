import functools
import re
from typing import Tuple, Optional

MONTHS_FR = {
    1: "Janvier", 2: "Février", 3: "Mars", 4: "Avril",
    5: "Mai", 6: "Juin", 7: "Juillet", 8: "Août",
    9: "Septembre", 10: "Octobre", 11: "Novembre", 12: "Décembre"
}

MONTH_NAME_TO_INT = {
    "janvier": 1, "january": 1, "jan": 1,
    "février": 2, "fevrier": 2, "february": 2, "feb": 2,
    "mars": 3, "march": 3, "mar": 3,
    "avril": 4, "april": 4, "apr": 4,
    "mai": 5, "may": 5,
    "juin": 6, "june": 6, "jun": 6,
    "juillet": 7, "july": 7, "jul": 7,
    "août": 8, "aout": 8, "august": 8, "aug": 8,
    "septembre": 9, "september": 9, "sep": 9, "sept": 9,
    "octobre": 10, "october": 10, "oct": 10,
    "novembre": 11, "november": 11, "nov": 11,
    "décembre": 12, "decembre": 12, "december": 12, "dec": 12,
}


def add_months_to_period(month_num: int, year: int, months_to_add: int) -> Tuple[int, int]:
    total_m = month_num + months_to_add
    new_y = year + (total_m - 1) // 12
    new_m = ((total_m - 1) % 12) + 1
    return new_m, new_y


def format_period(month_num: int, year: int) -> str:
    m_str = MONTHS_FR.get(month_num, "Janvier")
    return f"{m_str} {year}"


def extract_internship_dates(title: str, text: str = "", contract_type: str = "") -> Tuple[str, str, str]:
    """
    Extracts or computes:
    - start_date (e.g. 'Janvier 2027', 'Juin 2027', 'Dès que possible')
    - end_date (e.g. 'Juin 2027', 'Août 2027', 'Décembre 2027')
    - duration_months (e.g. '6 mois', '10 semaines', '4-6 mois')
    """
    combined = f"{title} {text}".lower()

    # 1. Check Duration first (explicit 6 mois / PFE takes precedence over generic 'summer' mentions in body)
    duration = "6 mois"
    dur_match = re.search(r'(?:durée(?:\s+du\s+contrat)?|duration|pour une durée de)\s*[:\-]?\s*(\d+)\s*(mois|months|semaines|weeks)', combined)
    if dur_match:
        val, unit = dur_match.group(1), dur_match.group(2)
        if "semaine" in unit or "week" in unit:
            duration = f"{val} semaines"
        else:
            duration = f"{val} mois"
    elif any(k in combined for k in ["spring week", "spring insight", "insight week", "spring program"]):
        duration = "1-2 semaines"
    elif any(k in title.lower() for k in ["summer", "été"]) or any(k in combined for k in ["10 weeks", "10-week", "10 semaines", "8-10 weeks"]):
        duration = "10 semaines"
    elif any(k in combined for k in ["pfe", "fin d'études", "fin d'etudes", "4-6 mois", "4 à 6 mois"]):
        duration = "4-6 mois"

    # 2. Check explicitly stated month and year in title or text
    # Case: Summer 2027 / Summer Internship (only if not explicitly off-cycle 6 months)
    if ("summer" in title.lower() or "été 202" in combined) and "off-cycle" not in combined and "off cycle" not in combined:
        year = 2027
        y_match = re.search(r'202[6-8]', combined)
        if y_match:
            year = int(y_match.group(0))
        return f"Juin {year}", f"Août {year}", duration

    # Numeric DD/MM/YYYY start date
    num_start = re.search(
        r'(?:date de d[ée]but|prise de fonction|expected start date|start date|d[ée]marrage)\s*[:\-]?\s*(\d{1,2})/(\d{1,2})/(202[5-8])',
        combined,
    )
    if num_start:
        m_num = int(num_start.group(2))
        y_num = int(num_start.group(3))
        if 1 <= m_num <= 12:
            start_str = format_period(m_num, y_num)
            end_m, end_y = add_months_to_period(m_num, y_num, 6)
            return start_str, format_period(end_m, end_y), duration

    # Regex for "start / début / à partir de" or exact month mentioned with year
    pattern_start = re.search(
        r'(?:démarrage|début|commencement|à partir de|a partir de|pourvoir(?:\s+en|\s+pour|\s+à\s+partir\s+de)?|dès|start date|starting(?:\s+in|\s+from)?|from|dès le|courant)\s*[:\-]?\s*(?:le|en|de|pour)?\s*'
        r'\b(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|january|february|march|april|may|june|july|august|september|october|november|december)\b\s*'
        r'(202[6-8])?',
        combined
    )

    pattern_any_month_year = re.search(
        r'\b(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|january|february|march|april|may|june|july|august|september|october|november|december)\b\s*'
        r'(202[6-8])',
        combined
    )

    start_m = None
    start_y = None

    if pattern_start:
        m_str = pattern_start.group(1)
        y_str = pattern_start.group(2)
        start_m = MONTH_NAME_TO_INT.get(m_str)
        if y_str:
            start_y = int(y_str)
        else:
            # Look for closest year in text
            y_find = re.search(r'202[6-8]', combined)
            start_y = int(y_find.group(0)) if y_find else 2027

    elif pattern_any_month_year:
        m_str = pattern_any_month_year.group(1)
        y_str = pattern_any_month_year.group(2)
        start_m = MONTH_NAME_TO_INT.get(m_str)
        start_y = int(y_str)

    # If start month & year identified
    if start_m and start_y:
        start_str = format_period(start_m, start_y)
        # Calculate end date
        months_dur = 6
        if "semaine" in duration:
            num_w = re.search(r'\d+', duration)
            w = int(num_w.group(0)) if num_w else 10
            months_dur = 2 if w <= 10 else 3
        else:
            num_m = re.search(r'\d+', duration)
            if num_m:
                months_dur = int(num_m.group(0))

        end_m, end_y = add_months_to_period(start_m, start_y, months_dur)
        end_str = format_period(end_m, end_y)
        return start_str, end_str, duration

    # 3. Off-cycle / 2027 explicit mentions
    if "2027" in combined:
        if any(k in combined for k in ["off-cycle", "offcycle", "césure", "cesure"]):
            return "Juin 2027", "Décembre 2027", duration
        elif any(k in combined for k in ["s1", "janvier", "january", "hiver", "winter"]):
            return "Janvier 2027", "Juin 2027", duration
        elif any(k in combined for k in ["s2", "juin", "june", "printemps", "spring"]):
            return "Juin 2027", "Décembre 2027", duration
        return "Juin 2027", "Décembre 2027", duration

    # 4. Immediate / ASAP / Dès que possible (only start-date context, never 'immediate responsibility')
    if any(k in combined for k in ["dès que possible", "asap", "immédiatement", "prise de fonction immédiate", "immediate start", "starting immediately", "dès maintenant"]):
        return "Immédiat / Dès que possible", "6 mois après démarrage", duration

    # 5. If no explicit date found, mark clearly as Flexible rather than assuming June 2027
    return "Flexible / Non précisée", "6 mois", duration


@functools.lru_cache(maxsize=8192)
def classify_programme_type(
    title: str,
    description: str = "",
    contract_type: str = "",
    duration_months: str = "",
) -> str:
    """
    Classifies an internship offer into:
      - 'spring': Spring Week / Spring Insight / Discovery Week (1-2 weeks)
      - 'summer': Summer Internship / Summer Analyst (8-12 weeks, May-Aug)
      - 'offcycle': 6-month Off-Cycle / Stage Césure / Industrial Placement (12m) / Flexible
    """
    t = (title or "").lower()
    d = (description or "")[:900].lower()
    ct = (contract_type or "").lower()
    dur = (duration_months or "").lower()

    if any(k in t for k in ["spring week", "spring insight", "insight week", "spring intern", "spring program", "discover "]):
        return "spring"
    if any(k in d for k in ["spring week", "spring insight", "insight week", "spring insight programme"]):
        return "spring"

    if "off-cycle" in t or "off cycle" in t or "industrial placement" in t or "12 months" in t or "6 months" in t or "6 mois" in t:
        return "offcycle"
    if "summer" not in t and ("6 mois" in d or "6 months" in d):
        return "offcycle"
    if "summer" in t or "summer analyst" in ct or "10 semaines" in dur or "10 weeks" in d or "8-10 weeks" in d:
        return "summer"
    return "offcycle"


@functools.lru_cache(maxsize=8192)
def is_before_may_2027(
    start_date: Optional[str],
    title: str = "",
    description: str = "",
    contract_type: str = "",
) -> bool:
    """
    Returns True if the offer explicitly starts before May 2027
    (e.g. 2025, 2026, Jan-Apr 2027, Q1 2027, or Immediate/ASAP unless Summer 2027 cohort).
    Flexible / Non précisée offers without an explicit pre-May 2027 date return False.
    """
    sd = (start_date or "").strip().lower()
    t = (title or "").lower()
    d = (description or "").lower()
    prog = classify_programme_type(title, description, contract_type)

    if any(y in sd for y in ("2024", "2025", "2026")):
        return True

    if prog == "spring":
        if re.search(r"\b(2024|2025|2026)\b", t) and "2027" not in t and "2028" not in t:
            return True
        return False

    if any(m in sd for m in ("janvier 2027", "février 2027", "fevrier 2027", "mars 2027", "avril 2027")):
        return True

    if "immédiat" in sd or "dès que possible" in sd:
        # Keep Summer 2027 cohorts whose recruiting mentions "immediate"
        if prog == "summer" or ("graduat" in d and ("december 2027" in d or "2028" in d)):
            return False
        return True

    if re.search(r"\b(janvier|f[ée]vrier|mars|avril|january|february|march|april)\s*202[567]\b", t):
        return True

    if re.search(r"\b(2024|2025|2026)\b", t) and "2027" not in t and "2028" not in t:
        return True

    # Multi-cycle rolling programmes (e.g. Q1, Q2, Q3 and Q4) stay valid for May/June 2027+
    if re.search(r"\b(q2|q3|q4)\b", d) and "quarterly" in d:
        return False

    if re.search(
        r"(?:démarrage|début|prise de fonction|expected start date|start date|à partir de|a partir de|starting(?:\s+in|\s+from)?|pourvoir(?:\s+en|\s+pour|\s+à\s+partir\s+de)?)\s*[:\-]?\s*(?:le|en|de|pour)?\s*(?:janvier|f[ée]vrier|mars|avril|january|february|march|april)\s*202[567]\b",
        d,
    ):
        return True

    if re.search(
        r"(?:démarrage|début|prise de fonction|expected start date|date de d[ée]but)\s*[:\-]?\s*0?\d/0[1-4]/202[567]\b",
        d,
    ):
        return True

    if re.search(r"\b(q1\s*2027|janvier\s*2027|january\s*2027|f[ée]vrier\s*2027|mars\s*2027|march\s*2027|avril\s*2027)\b", d[:600]) and prog == "offcycle":
        return True

    return False
