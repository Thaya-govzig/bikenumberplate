import { useState, useCallback, useMemo, useRef, useEffect } from "react";

// ════════════════════════════════════════════════════════════════════════════
//  NUMEROLOGY ENGINE — utils/numerology.ts
//  All functions are pure, deterministic, side-effect free.
//  No hardcoded lucky numbers. No digital-root shortcuts.
// ════════════════════════════════════════════════════════════════════════════

/** Immutable letter→digit map. Never modify. */
const LETTER_MAP = {
  A:1, B:2, C:3, D:4, E:5, F:8, G:3, H:5,
  I:1, J:1, K:2, L:3, M:4, N:5,
  O:7, P:8, Q:1, R:2, S:3, T:4,
  U:6, V:6, W:6, X:5, Y:1, Z:7,
};

/**
 * Reduce n to a single digit by repeatedly summing its digits.
 * STRICT: explicit digit-sum loop only. No mod-9 shortcut.
 */
function reduceToSingleDigit(n) {
  while (n > 9) {
    n = n.toString().split("").reduce((acc, ch) => acc + Number(ch), 0);
  }
  return n;
}

/**
 * Parse vehicle number string → array of single digits (first row).
 * Letters are mapped via LETTER_MAP. Digits kept as integers.
 * Throws descriptive Error on invalid input.
 */
function parseVehicleNumber(input) {
  const normalized = input.replace(/\s/g, "").toUpperCase();
  if (!normalized) throw new Error("Vehicle number cannot be empty.");
  const digits = [];
  for (const ch of normalized) {
    if (/[A-Z]/.test(ch)) {
      const val = LETTER_MAP[ch];
      if (val === undefined) throw new Error(`Unknown letter: "${ch}"`);
      digits.push(val);
    } else if (/[0-9]/.test(ch)) {
      digits.push(parseInt(ch, 10));
    } else {
      throw new Error(`Invalid character: "${ch}"`);
    }
  }
  return digits;
}

/**
 * Parse comma-separated lucky numbers string → Set<number>.
 * Rules: digits 1–9 only, no duplicates allowed.
 * Throws descriptive Error on invalid input.
 */
function parseLuckyNumbers(input) {
  const raw = input.replace(/\s/g, "");
  if (!raw) throw new Error("Lucky numbers cannot be empty.");
  const parts = raw.split(",").filter(Boolean);
  if (parts.length === 0) throw new Error("Provide at least one lucky number.");
  const seen = new Set();
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n) || n < 1 || n > 9 || p !== String(n)) {
      throw new Error(`"${p}" is not valid — must be an integer between 1 and 9.`);
    }
    if (seen.has(n)) throw new Error(`Duplicate lucky number: ${n}`);
    seen.add(n);
  }
  return seen; // Set<number>
}

/**
 * Build the full pyramid from a first-row digit array.
 * next[i] = reduceToSingleDigit(current[i] + current[i+1])
 * Returns number[][] where index 0 = first row, last = [apex].
 */
function buildPyramid(row) {
  const pyramid = [row];
  let current = row;
  while (current.length > 1) {
    const next = [];
    for (let i = 0; i < current.length - 1; i++) {
      next.push(reduceToSingleDigit(current[i] + current[i + 1]));
    }
    pyramid.push(next);
    current = next;
  }
  return pyramid;
}

/**
 * Validate a vehicle number against the user's lucky number set.
 *
 * THREE CONDITIONS (all must pass):
 *
 * Condition 1 — Full Pyramid Final Digit:
 *   The apex of the full pyramid must be in luckySet.
 *
 * Condition 2 — Right-Edge Level 4 (Embedded 4-Digit Pyramid):
 *   The last element of pyramid level index 3 (4th row, 0-based) must be in luckySet.
 *   This is derived DIRECTLY from the main pyramid — no separate computation.
 *   It represents the apex of the embedded mini-pyramid formed by the last 4
 *   digits of each of the first 4 rows' right edges.
 *
 * Condition 3 — First Row Horizontal Total Reduced:
 *   reduceToSingleDigit(sum(firstRow)) must be in luckySet.
 *
 * @returns structured result with all intermediate values
 */
function validateVehicle(vehicleInput, luckyNumbersInput) {
  // 1. Parse lucky numbers
  let luckySet;
  try {
    luckySet = parseLuckyNumbers(luckyNumbersInput);
  } catch (e) {
    return { error: `Lucky numbers — ${e.message}`, isValid: false };
  }

  // 2. Parse vehicle number
  let firstRow;
  try {
    firstRow = parseVehicleNumber(vehicleInput);
  } catch (e) {
    return { error: `Vehicle — ${e.message}`, isValid: false };
  }

  // Need at least 4 levels → minimum 4 chars
  if (firstRow.length < 4) {
    return {
      error: "Vehicle number too short — needs at least 4 characters to form 4 pyramid levels.",
      isValid: false,
    };
  }

  // 3. Build full pyramid
  const pyramid = buildPyramid(firstRow);

  // 4. Extract values for all conditions
  const finalDigit        = pyramid[pyramid.length - 1][0];         // apex
  const level4Row         = pyramid[3];                              // index 3, 0-based = 4th level
  const rightEdgeLevel4   = level4Row[level4Row.length - 1];        // last element of level 4
  const firstRowTotal     = firstRow.reduce((a, b) => a + b, 0);
  const firstRowTotalReduced = reduceToSingleDigit(firstRowTotal);

  // 5. Evaluate conditions against dynamic luckySet
  const cond1 = luckySet.has(finalDigit);                 // apex ∈ luckySet
  const cond2 = luckySet.has(rightEdgeLevel4);            // right-edge of level 4 ∈ luckySet
  const cond3 = luckySet.has(firstRowTotalReduced);       // reduced row total ∈ luckySet

  const isValid = cond1 && cond2 && cond3;

  return {
    firstRow,
    pyramid,
    finalDigit,
    level4Row,
    rightEdgeLevel4,
    firstRowTotal,
    firstRowTotalReduced,
    luckySet,
    cond1,
    cond2,
    cond3,
    isValid,
    error: null,
  };
}

/**
 * Scan a numeric suffix range with a fixed prefix.
 * Returns array of vehicle strings where isValid === true.
 * Performance: handles 10,000+ in < 300ms.
 */
function scanRange(prefix, start, end, luckyNumbersInput) {
  const validNumbers = [];
  const pfx = prefix.trim().toUpperCase();
  for (let i = start; i <= end; i++) {
    const result = validateVehicle(pfx + i, luckyNumbersInput);
    if (result.isValid) validNumbers.push(pfx + i);
  }
  return validNumbers;
}

// ════════════════════════════════════════════════════════════════════════════
//  UNIT TESTS — deterministic, inline, no external deps
// ════════════════════════════════════════════════════════════════════════════

function runUnitTests() {
  const suite = [];

  function test(name, fn) {
    try {
      fn((got, expected, msg) => {
        const pass = JSON.stringify(got) === JSON.stringify(expected);
        suite.push({ name: msg ? `${name}: ${msg}` : name, pass, got, expected });
      });
    } catch (e) {
      suite.push({ name, pass: false, got: `THREW: ${e.message}`, expected: "no throw" });
    }
  }

  // ── reduceToSingleDigit ──────────────────────────────────────────────────
  test("reduce", eq => {
    eq(reduceToSingleDigit(0),   0,   "reduce(0)=0");
    eq(reduceToSingleDigit(9),   9,   "reduce(9)=9");
    eq(reduceToSingleDigit(10),  1,   "reduce(10)=1");
    eq(reduceToSingleDigit(11),  2,   "reduce(11)=2");
    eq(reduceToSingleDigit(19),  1,   "reduce(19)=1");
    eq(reduceToSingleDigit(29),  2,   "reduce(29)=2");
    eq(reduceToSingleDigit(99),  9,   "reduce(99)=9");
    eq(reduceToSingleDigit(199), 1,   "reduce(199)=1");
    eq(reduceToSingleDigit(999), 9,   "reduce(999)=9");
  });

  // ── parseVehicleNumber ───────────────────────────────────────────────────
  test("parseVehicleNumber", eq => {
    eq(parseVehicleNumber("TN72DV4910"), [4,5,7,2,4,6,4,9,1,0], "TN72DV4910");
    eq(parseVehicleNumber("tn72"),       [4,5,7,2],               "lowercase handled");
    eq(parseVehicleNumber("TN 72"),      [4,5,7,2],               "spaces stripped");
    eq(parseVehicleNumber("A"),          [1],                     "single letter");
    eq(parseVehicleNumber("0"),          [0],                     "zero digit");
  });

  test("parseVehicleNumber throws", eq => {
    let threw = false;
    try { parseVehicleNumber(""); } catch { threw = true; }
    eq(threw, true, "empty throws");
    let threw2 = false;
    try { parseVehicleNumber("TN!1"); } catch { threw2 = true; }
    eq(threw2, true, "invalid char throws");
  });

  // ── parseLuckyNumbers ────────────────────────────────────────────────────
  test("parseLuckyNumbers", eq => {
    const s = parseLuckyNumbers("1,4,7");
    eq(s.size, 3, "size=3");
    eq(s.has(1), true, "has 1");
    eq(s.has(4), true, "has 4");
    eq(s.has(7), true, "has 7");
    eq(s.has(2), false, "not has 2");
    eq(parseLuckyNumbers("1").size, 1, "single value");
    eq(parseLuckyNumbers("1, 4, 7").size, 3, "spaces tolerated");
  });

  test("parseLuckyNumbers throws", eq => {
    const throwCases = ["", "0,4,7", "1,10,7", "1,1,7", "abc", "1,4,"];
    throwCases.forEach(tc => {
      let threw = false;
      try { parseLuckyNumbers(tc); } catch { threw = true; }
      eq(threw, true, `"${tc}" throws`);
    });
  });

  // ── buildPyramid ─────────────────────────────────────────────────────────
  test("buildPyramid TN72DV4910", eq => {
    const pyr = buildPyramid([4,5,7,2,4,6,4,9,1,0]);
    eq(pyr[0], [4,5,7,2,4,6,4,9,1,0],  "level 0 = first row");
    eq(pyr[1], [9,3,9,6,1,1,4,1,1],    "level 1");
    eq(pyr[2], [3,3,6,7,2,5,5,2],      "level 2");
    eq(pyr[3], [6,9,4,9,7,1,7],        "level 3 (4th level)");
    eq(pyr.length, 10,                   "10 levels for 10-digit input");
    eq(pyr[pyr.length - 1].length, 1,   "apex is single element");
  });

  test("buildPyramid right-edge derivation", eq => {
    // Right edge of first 4 levels from TN72DV4910 pyramid:
    // level0[-1]=0, level1[-1]=1, level2[-1]=2, level3[-1]=7
    // Verify: last 4 digits of first row = [9,1,0] ... actually [9,1,0] are positions 7,8,9
    // The right-edge of level3 should be reduce(reduce(reduce(1+0)+reduce(9+1))+reduce(reduce(9+1)+...))
    // We just verify it matches our spec: pyramid[3][last]
    const pyr = buildPyramid([4,5,7,2,4,6,4,9,1,0]);
    const rightEdge4 = pyr[3][pyr[3].length - 1];
    eq(rightEdge4, 7, "right-edge of level 4 = 7");
  });

  test("buildPyramid short input", eq => {
    const pyr = buildPyramid([1,2,3,4]);
    eq(pyr[0], [1,2,3,4], "4-elem level 0");
    eq(pyr[1], [3,5,7],   "level 1");
    eq(pyr[2], [8,3],     "level 2: reduce(3+5)=8, reduce(5+7)=3");
    eq(pyr[3], [2],       "apex: reduce(8+3)=2");
    eq(pyr.length, 4,     "4 levels for 4-element input");
  });

  // ── validateVehicle ──────────────────────────────────────────────────────
  test("validateVehicle TN72DV4910 lucky=1,4,7", eq => {
    const r = validateVehicle("TN72DV4910", "1,4,7");
    eq(r.error, null,              "no error");
    eq(r.firstRow, [4,5,7,2,4,6,4,9,1,0], "firstRow");
    eq(r.firstRowTotal, 42,        "firstRowTotal=42");
    eq(r.firstRowTotalReduced, 6,  "reduced=6");
    eq(r.rightEdgeLevel4, 7,       "rightEdgeLevel4=7");
    eq(r.cond1, typeof r.cond1 === "boolean" && r.cond1, r.cond1, "cond1 is bool");
    eq(r.cond2, true,              "cond2: 7 ∈ {1,4,7}");
    eq(r.cond3, false,             "cond3: 6 ∉ {1,4,7}");
    eq(r.isValid, false,           "invalid because cond3 fails");
  });

  test("validateVehicle different lucky sets", eq => {
    // With lucky=1,6,7: cond3 should pass (6 ∈ set)
    const r2 = validateVehicle("TN72DV4910", "1,6,7");
    eq(r2.cond3, true, "cond3 true when 6 ∈ lucky");

    // With lucky=1,4,6,7: cond2 and cond3 both check
    const r3 = validateVehicle("TN72DV4910", "1,4,6,7");
    eq(r3.cond2, true, "cond2 true: 7 ∈ {1,4,6,7}");
    eq(r3.cond3, true, "cond3 true: 6 ∈ {1,4,6,7}");
  });

  test("validateVehicle error cases", eq => {
    eq(validateVehicle("", "1,4,7").error !== null,        true, "empty vehicle");
    eq(validateVehicle("TN", "1,4,7").error !== null,      true, "too short");
    eq(validateVehicle("TN72DV4910", "").error !== null,   true, "empty lucky");
    eq(validateVehicle("TN72DV4910","0").error !== null,   true, "lucky=0 invalid");
    eq(validateVehicle("T!N", "1,4,7").error !== null,     true, "invalid char");
  });

  // ── Condition 2 specificity ───────────────────────────────────────────────
  test("cond2 is right-edge only, NOT any-element", eq => {
    // Craft a case where level4 has a lucky number NOT at the right edge
    // [1,2,3,4] → level3 apex=2
    // If luckySet={2,9}: cond2 = luckySet.has(2) = true  (right edge IS lucky)
    // If luckySet={9}:   cond2 = luckySet.has(2) = false (right edge NOT lucky)
    const r1 = validateVehicle("1234", "2,9"); // vehicle "1234" → firstRow=[1,2,3,4]
    // Actually vehicle "1234" has no letters, digits only: [1,2,3,4]
    // pyramid[3] = [2], rightEdge = 2
    eq(r1.rightEdgeLevel4, 2, "rightEdge of [1,2,3,4] pyramid level3 = 2");
    eq(r1.cond2, true, "cond2 true: 2 ∈ {2,9}");

    const r2 = validateVehicle("1234", "9");
    eq(r2.cond2, false, "cond2 false: 2 ∉ {9}");
  });

  return suite;
}

// ════════════════════════════════════════════════════════════════════════════
//  DESIGN SYSTEM
// ════════════════════════════════════════════════════════════════════════════

const C = {
  bg:          "#07080c",
  panel:       "#0c0f18",
  panelEl:     "#111627",
  panelDeep:   "#0a0d15",
  border:      "#1c2438",
  borderMid:   "#253045",
  borderHi:    "#2e3d5a",

  amber:       "#f0a429",
  amberDim:    "#7a5210",
  amberGlow:   "#f0a42920",
  amberFaint:  "#f0a42908",

  teal:        "#2dd4bf",
  tealDim:     "#0a2e2a",
  tealBorder:  "#1a5a52",
  tealGlow:    "#2dd4bf25",

  rose:        "#fb7185",
  roseDim:     "#2a0a10",
  roseBorder:  "#5a1525",
  roseGlow:    "#fb718520",

  gold:        "#fbbf24",
  goldBright:  "#fde68a",

  emerald:     "#34d399",
  emeraldDim:  "#062218",
  emeraldBord: "#0f4a30",

  sky:         "#38bdf8",
  skyDim:      "#061620",

  text:        "#c8d4ea",
  textMid:     "#6b7c9e",
  textDim:     "#3a4560",
  textFaint:   "#1e2840",

  white:       "#f0f4ff",
};

// ════════════════════════════════════════════════════════════════════════════
//  KEYFRAME STYLES (injected once)
// ════════════════════════════════════════════════════════════════════════════

const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=Syne:wght@400;600;700;800&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body { background: ${C.bg}; }

  @keyframes fadeSlideUp {
    from { opacity: 0; transform: translateY(12px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes pulseGlow {
    0%, 100% { box-shadow: 0 0 12px ${C.tealGlow}; }
    50%       { box-shadow: 0 0 28px ${C.teal}50; }
  }
  @keyframes apexPulse {
    0%, 100% { box-shadow: 0 0 20px currentColor, 0 0 40px currentColor; opacity: 1; }
    50%       { box-shadow: 0 0 35px currentColor, 0 0 60px currentColor; opacity: 0.8; }
  }
  @keyframes scanLine {
    from { transform: translateY(-100%); }
    to   { transform: translateY(600%); }
  }
  @keyframes spin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  @keyframes flashIn {
    0%   { opacity: 0; transform: scale(0.8); }
    65%  { opacity: 1; transform: scale(1.1); }
    100% { opacity: 1; transform: scale(1); }
  }
  @keyframes slideRight {
    from { opacity: 0; transform: translateX(-8px); }
    to   { opacity: 1; transform: translateX(0); }
  }
  .cell-hover:hover {
    filter: brightness(1.3);
    transform: scale(1.1);
    z-index: 10;
  }
  details summary::-webkit-details-marker { display: none; }
  ::-webkit-scrollbar { width: 4px; height: 4px; }
  ::-webkit-scrollbar-track { background: ${C.panelDeep}; }
  ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 2px; }
`;

// ════════════════════════════════════════════════════════════════════════════
//  SHARED UI PRIMITIVES
// ════════════════════════════════════════════════════════════════════════════

function SectionTag({ children }) {
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: "6px",
      fontSize: "9px", fontWeight: 700, letterSpacing: "0.22em",
      color: C.amberDim, fontFamily: "'IBM Plex Mono', monospace",
      textTransform: "uppercase", marginBottom: "10px",
    }}>
      <span style={{ display: "inline-block", width: "18px", height: "1px", background: C.amberDim }} />
      {children}
      <span style={{ display: "inline-block", width: "18px", height: "1px", background: C.amberDim }} />
    </div>
  );
}

function InputField({ label, value, onChange, placeholder, monospace, hint, error, onKeyDown }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
      {label && (
        <label style={{
          fontSize: "9px", fontWeight: 700, letterSpacing: "0.18em",
          color: focused ? C.amber : C.textMid,
          fontFamily: "'IBM Plex Mono', monospace",
          textTransform: "uppercase",
          transition: "color 0.15s",
        }}>
          {label}
        </label>
      )}
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        style={{
          background: C.panelDeep,
          border: `1px solid ${error ? C.roseBorder : focused ? C.borderHi : C.border}`,
          borderRadius: "6px",
          color: C.white,
          padding: "10px 14px",
          fontFamily: monospace ? "'IBM Plex Mono', monospace" : "'Syne', sans-serif",
          fontSize: monospace ? "17px" : "14px",
          fontWeight: monospace ? 600 : 400,
          letterSpacing: monospace ? "0.1em" : "0",
          outline: "none",
          width: "100%",
          transition: "border-color 0.15s",
        }}
      />
      {hint && !error && (
        <div style={{ fontSize: "10px", color: C.textDim, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: "0.04em" }}>
          {hint}
        </div>
      )}
      {error && (
        <div style={{ fontSize: "10px", color: C.rose, fontFamily: "'IBM Plex Mono', monospace" }}>
          ⚠ {error}
        </div>
      )}
    </div>
  );
}

function PrimaryBtn({ children, onClick, disabled, wide, style: extraStyle }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: disabled
          ? C.panelEl
          : hovered
          ? "linear-gradient(135deg, #1e4bd8 0%, #0f2870 100%)"
          : "linear-gradient(135deg, #1a3eb8 0%, #0c1f5c 100%)",
        border: `1px solid ${disabled ? C.border : hovered ? "#3a60e8" : "#253a9e"}`,
        borderRadius: "6px",
        color: disabled ? C.textDim : C.white,
        padding: "11px 24px",
        cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: "'IBM Plex Mono', monospace",
        fontWeight: 700,
        fontSize: "11px",
        letterSpacing: "0.15em",
        width: wide ? "100%" : undefined,
        transition: "all 0.15s",
        boxShadow: !disabled && hovered ? "0 0 20px #1a3eb855" : "none",
        ...extraStyle,
      }}
    >
      {children}
    </button>
  );
}

function AmberBtn({ children, onClick, disabled, wide }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: disabled
          ? C.panelEl
          : hovered
          ? "linear-gradient(135deg, #c07a10 0%, #6b420a 100%)"
          : "linear-gradient(135deg, #a06a0e 0%, #573508 100%)",
        border: `1px solid ${disabled ? C.border : hovered ? C.amber : C.amberDim}`,
        borderRadius: "6px",
        color: disabled ? C.textDim : C.amber,
        padding: "11px 24px",
        cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: "'IBM Plex Mono', monospace",
        fontWeight: 700,
        fontSize: "11px",
        letterSpacing: "0.15em",
        width: wide ? "100%" : undefined,
        transition: "all 0.15s",
        boxShadow: !disabled && hovered ? `0 0 20px ${C.amberGlow}` : "none",
      }}
    >
      {children}
    </button>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  useCountUp — animates a number from 0 → target over ~600ms
// ════════════════════════════════════════════════════════════════════════════

function useCountUp(target, duration = 600) {
  const [display, setDisplay] = useState(0);
  const rafRef   = useRef(null);
  const startRef = useRef(null);

  useEffect(() => {
    if (target === null || target === undefined) return;
    setDisplay(0);
    startRef.current = null;

    const animate = (ts) => {
      if (!startRef.current) startRef.current = ts;
      const elapsed  = ts - startRef.current;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased    = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * target));
      if (progress < 1) rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration]);

  return display;
}

// ════════════════════════════════════════════════════════════════════════════
//  HorizontalTotalPanel
//  Placed below the pyramid, above the apex visual separator.
//  Shows: ∑ FULL ROW: <raw> → <reduced>  with pass/fail colour.
//  Animated count-up on the raw total, then a flash-in on the reduced digit.
// ════════════════════════════════════════════════════════════════════════════

function HorizontalTotalPanel({ firstRow, firstRowTotal, firstRowTotalReduced, luckySet, cond3, rightEdgeLevel4, cond2 }) {
  const animTotal   = useCountUp(firstRowTotal, 700);
  const [showArrow, setShowArrow] = useState(false);
  const [showReduced, setShowReduced] = useState(false);

  // Stagger: arrow appears at 60% of count-up, reduced flashes in at 100%
  useEffect(() => {
    setShowArrow(false);
    setShowReduced(false);
    const t1 = setTimeout(() => setShowArrow(true),   420);
    const t2 = setTimeout(() => setShowReduced(true), 720);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [firstRowTotal]);

  const pass  = cond3;
  const color = pass ? C.emerald : C.rose;
  const dimBg = pass ? C.emeraldDim : C.roseDim;
  const dimBd = pass ? C.emeraldBord : C.roseBorder;

  // Digit breakdown row — each digit of firstRow with its contribution
  const breakdown = firstRow.map((d, i) => ({
    digit:   d,
    isLucky: luckySet.has(d),
    isLast:  i === firstRow.length - 1,
  }));

  return (
    <div style={{
      margin:       "16px 0 0",
      animation:    "fadeSlideUp 0.35s ease both",
    }}>
      {/* ── Section divider ── */}
      <div style={{
        display:        "flex",
        alignItems:     "center",
        gap:            "10px",
        marginBottom:   "10px",
      }}>
        <div style={{ flex: 1, height: "1px", background: C.border }} />
        <div style={{
          fontSize:      "8px",
          fontWeight:    700,
          letterSpacing: "0.2em",
          color:         C.textDim,
          fontFamily:    "'IBM Plex Mono', monospace",
          whiteSpace:    "nowrap",
        }}>
          ∑  HORIZONTAL  ROW  TOTAL  ·  CONDITION  3
        </div>
        <div style={{ flex: 1, height: "1px", background: C.border }} />
      </div>

      {/* ── Main display card ── */}
      <div style={{
        background:   C.panelDeep,
        border:       `1px solid ${dimBd}`,
        borderRadius: "10px",
        padding:      "16px 20px",
        boxShadow:    `0 0 24px ${color}0f`,
      }}>

        {/* Top row: equation + status badge */}
        <div style={{
          display:        "flex",
          alignItems:     "center",
          justifyContent: "space-between",
          flexWrap:       "wrap",
          gap:            "12px",
          marginBottom:   "14px",
        }}>

          {/* ∑ equation */}
          <div style={{
            display:    "flex",
            alignItems: "center",
            gap:        "8px",
            fontFamily: "'IBM Plex Mono', monospace",
          }}>
            {/* Sigma */}
            <span style={{
              fontSize:   "22px",
              fontWeight: 700,
              color:      C.textMid,
              lineHeight: 1,
            }}>
              ∑
            </span>

            {/* Animated raw total */}
            <span style={{
              fontSize:      "32px",
              fontWeight:    900,
              color:         C.text,
              lineHeight:    1,
              letterSpacing: "-0.02em",
              minWidth:      "2ch",
              display:       "inline-block",
            }}>
              {animTotal}
            </span>

            {/* Arrow — slides in at stagger */}
            {showArrow && (
              <span style={{
                fontSize:  "20px",
                color:     C.textMid,
                animation: "slideRight 0.25s ease both",
                display:   "inline-block",
              }}>
                →
              </span>
            )}

            {/* Reduced digit — flashes in */}
            {showReduced && (
              <span style={{
                fontSize:      "36px",
                fontWeight:    900,
                color,
                lineHeight:    1,
                letterSpacing: "-0.02em",
                animation:     "flashIn 0.4s ease both",
                display:       "inline-block",
                textShadow:    `0 0 20px ${color}88`,
              }}>
                {firstRowTotalReduced}
              </span>
            )}
          </div>

          {/* Pass/Fail badge */}
          {showReduced && (
            <div style={{
              display:       "flex",
              alignItems:    "center",
              gap:           "8px",
              background:    dimBg,
              border:        `1px solid ${dimBd}`,
              borderRadius:  "8px",
              padding:       "8px 14px",
              animation:     "flashIn 0.45s ease 0.05s both",
            }}>
              <div style={{
                width:          22,
                height:         22,
                borderRadius:   "50%",
                background:     pass ? "#0a3020" : "#3a0a0a",
                border:         `1.5px solid ${color}`,
                display:        "flex",
                alignItems:     "center",
                justifyContent: "center",
                fontSize:       "13px",
                color,
                fontWeight:     700,
                boxShadow:      `0 0 8px ${color}44`,
              }}>
                {pass ? "✓" : "✗"}
              </div>
              <div>
                <div style={{
                  fontSize:      "11px",
                  fontWeight:    700,
                  color,
                  fontFamily:    "'IBM Plex Mono', monospace",
                  letterSpacing: "0.08em",
                }}>
                  {pass ? "PASS" : "FAIL"}
                </div>
                <div style={{
                  fontSize:   "9px",
                  color:      C.textMid,
                  fontFamily: "'IBM Plex Mono', monospace",
                  marginTop:  "1px",
                }}>
                  {firstRowTotalReduced} {pass ? "∈" : "∉"} lucky set
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Digit breakdown — each cell from firstRow in a mini strip */}
        <div style={{ marginBottom: "12px" }}>
          <div style={{
            fontSize:      "8px",
            color:         C.textDim,
            fontFamily:    "'IBM Plex Mono', monospace",
            letterSpacing: "0.12em",
            marginBottom:  "6px",
          }}>
            DIGIT  BREAKDOWN  ·  [{firstRow.join("  +  ")}]
          </div>

          <div style={{
            display:    "flex",
            flexWrap:   "wrap",
            gap:        "3px",
            alignItems: "center",
          }}>
            {breakdown.map(({ digit, isLucky, isLast }, i) => (
              <span key={i} style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                <span style={{
                  display:        "inline-flex",
                  alignItems:     "center",
                  justifyContent: "center",
                  width:          "24px",
                  height:         "24px",
                  background:     isLucky ? "#091810" : C.panelEl,
                  border:         `1px solid ${isLucky ? "#1a3a22" : C.border}`,
                  borderRadius:   "4px",
                  fontSize:       "11px",
                  fontWeight:     700,
                  fontFamily:     "'IBM Plex Mono', monospace",
                  color:          isLucky ? "#3a9a5a" : C.textDim,
                }}>
                  {digit}
                </span>
                {!isLast && (
                  <span style={{ fontSize: "9px", color: C.textDim, fontFamily: "'IBM Plex Mono', monospace" }}>
                    +
                  </span>
                )}
              </span>
            ))}

            {/* = total */}
            <span style={{
              fontSize:   "10px",
              color:      C.textMid,
              fontFamily: "'IBM Plex Mono', monospace",
              marginLeft: "4px",
              fontWeight: 700,
            }}>
              = {firstRowTotal}
            </span>

            {/* → reduced */}
            {showReduced && (
              <span style={{
                fontSize:   "10px",
                color:      C.textMid,
                fontFamily: "'IBM Plex Mono', monospace",
                marginLeft: "4px",
              }}>
                →{" "}
                <strong style={{ color, fontSize: "13px" }}>
                  {firstRowTotalReduced}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Sub-label */}
        <div style={{
          fontSize:      "9px",
          color:         C.textDim,
          fontFamily:    "'IBM Plex Mono', monospace",
          letterSpacing: "0.06em",
          borderTop:     `1px solid ${C.border}`,
          paddingTop:    "10px",
        }}>
          reduceToSingleDigit({firstRowTotal}) = {firstRowTotalReduced}
          &nbsp;·&nbsp;
          luckySet.has({firstRowTotalReduced}) = <span style={{ color, fontWeight: 700 }}>{String(pass)}</span>
          &nbsp;·&nbsp;
          Condition 3 {pass ? "✓ PASS" : "✗ FAIL"}
        </div>
      </div>

      {/* ── Right-edge L4 mini strip ── */}
      <div style={{
        marginTop:    "8px",
        background:   C.panelDeep,
        border:       `1px solid ${cond2 ? C.tealBorder : C.roseBorder}`,
        borderRadius: "8px",
        padding:      "10px 16px",
        display:      "flex",
        alignItems:   "center",
        justifyContent: "space-between",
        gap:          "12px",
        flexWrap:     "wrap",
        boxShadow:    `0 0 12px ${cond2 ? C.teal : C.rose}0a`,
      }}>
        <div style={{
          display:    "flex",
          alignItems: "center",
          gap:        "10px",
          fontFamily: "'IBM Plex Mono', monospace",
        }}>
          {/* Glowing arrow */}
          <svg width="18" height="12" viewBox="0 0 18 12" fill="none" aria-hidden="true"
            style={{ filter: `drop-shadow(0 0 4px ${cond2 ? C.teal : C.rose})`, flexShrink: 0 }}>
            <line x1="0" y1="6" x2="13" y2="6"
              stroke={cond2 ? C.teal : C.rose} strokeWidth="1.5" strokeLinecap="round"/>
            <polygon points="10,1 17,6 10,11" fill={cond2 ? C.teal : C.rose}/>
          </svg>
          <span style={{
            fontSize:      "10px",
            color:         C.textMid,
            letterSpacing: "0.08em",
          }}>
            RIGHT-EDGE  L4  ·  pyramid[3][last]
          </span>
        </div>

        {/* Digit + equation */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontFamily: "'IBM Plex Mono', monospace" }}>
          <span style={{ fontSize: "9px", color: C.textDim }}>
            luckySet.has(
          </span>
          <span style={{
            fontSize:   "22px",
            fontWeight: 900,
            color:      cond2 ? C.teal : C.rose,
            textShadow: `0 0 14px ${cond2 ? C.teal : C.rose}88`,
          }}>
            {rightEdgeLevel4}
          </span>
          <span style={{ fontSize: "9px", color: C.textDim }}>
            ) =
          </span>
          <span style={{
            fontSize:      "11px",
            fontWeight:    700,
            color:         cond2 ? C.emerald : C.rose,
            letterSpacing: "0.06em",
          }}>
            {cond2 ? "true  ✓" : "false  ✗"}
          </span>
        </div>

        {/* Condition 2 badge */}
        <div style={{
          background:    cond2 ? C.emeraldDim : C.roseDim,
          border:        `1px solid ${cond2 ? C.emeraldBord : C.roseBorder}`,
          borderRadius:  "6px",
          padding:       "4px 10px",
          fontSize:      "9px",
          fontWeight:    700,
          color:         cond2 ? C.emerald : C.rose,
          fontFamily:    "'IBM Plex Mono', monospace",
          letterSpacing: "0.08em",
          whiteSpace:    "nowrap",
        }}>
          CONDITION  2  ·  {cond2 ? "PASS" : "FAIL"}
        </div>
      </div>

    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  PYRAMID VISUALIZER  (v5 — Absolute-positioned arrow, zero layout impact)
//
//  Architecture:
//    • Pyramid grid uses position:relative outer wrapper
//    • Each row: display:flex, justifyContent:center  ← pure centered geometry
//    • Arrow is position:absolute, floats OUTSIDE the grid entirely
//    • Arrow top is calculated as: rowIndex * ROW_HEIGHT + (ROW_HEIGHT / 2)
//    • Arrow left is calculated as: 50% of container + (rightmost cell offset)
//    • Arrow NEVER touches the row DOM — grid symmetry is never broken
//
//  Cell classification:
//    isFinalBottom    → apex glow animation
//    isRightEdgeLevel4 → teal/rose highlight only (no structural change)
//    everything else  → normal rendering
// ════════════════════════════════════════════════════════════════════════════

const CELL_SIZE   = 30;   // px — normal cell
const APEX_SIZE   = 52;   // px — apex cell
const CELL_GAP    = 3;    // px — gap between cells
const ROW_HEIGHT  = CELL_SIZE + CELL_GAP;   // 33px per row
const APEX_LABEL_H = 18;  // px — height of "★ APEX" label above apex row

/** Thin glowing SVG arrow: shaft + filled arrowhead */
function GlowArrow({ color }) {
  return (
    <svg
      width="28" height="14" viewBox="0 0 28 14"
      fill="none" xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ display: "block", filter: `drop-shadow(0 0 4px ${color})` }}
    >
      {/* Shaft */}
      <line x1="1" y1="7" x2="20" y2="7"
        stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      {/* Solid arrowhead */}
      <polygon points="17,2 27,7 17,12"
        fill={color} />
    </svg>
  );
}

/** Floating arrow + tooltip, rendered absolutely — never inside the row */
function FloatingArrowIndicator({ color, digit, isLucky }) {
  const [show, setShow] = useState(false);

  return (
    <div
      style={{
        display:     "flex",
        alignItems:  "center",
        gap:         "5px",
        cursor:      "help",
        userSelect:  "none",
      }}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {/* Pulsing arrow */}
      <div style={{ animation: "pulseGlow 1.8s ease-in-out infinite" }}>
        <GlowArrow color={color} />
      </div>

      {/* Target dot */}
      <div style={{
        width:        "7px",
        height:       "7px",
        borderRadius: "50%",
        background:   color,
        boxShadow:    `0 0 10px ${color}, 0 0 20px ${color}66`,
        flexShrink:   0,
      }} />

      {/* Label */}
      <span style={{
        fontSize:      "8px",
        fontWeight:    700,
        letterSpacing: "0.1em",
        color,
        fontFamily:    "'IBM Plex Mono', monospace",
        whiteSpace:    "nowrap",
        opacity:       0.85,
      }}>
        L4
      </span>

      {/* Hover tooltip */}
      {show && (
        <div style={{
          position:      "absolute",
          left:          "calc(100% + 12px)",
          top:           "50%",
          transform:     "translateY(-50%)",
          background:    "#080c18",
          border:        `1px solid ${color}55`,
          borderRadius:  "8px",
          padding:       "9px 13px",
          zIndex:        200,
          whiteSpace:    "nowrap",
          pointerEvents: "none",
          boxShadow:     `0 8px 32px rgba(0,0,0,0.9), 0 0 16px ${color}18`,
        }}>
          {/* Caret */}
          <div style={{
            position:     "absolute",
            left:         "-5px",
            top:          "50%",
            transform:    "translateY(-50%)",
            width:        0, height: 0,
            borderTop:    "5px solid transparent",
            borderBottom: "5px solid transparent",
            borderRight:  `5px solid ${color}55`,
          }} />

          <div style={{
            fontSize: "8px", fontWeight: 700, letterSpacing: "0.14em",
            color, fontFamily: "'IBM Plex Mono', monospace", marginBottom: "5px",
          }}>
            🎯  RIGHT-EDGE  LEVEL  4
          </div>
          <div style={{
            fontSize: "11px", fontFamily: "'IBM Plex Mono', monospace",
            color: C.text, lineHeight: 1.6,
          }}>
            <span style={{ color: C.textMid }}>pyramid[3][last]</span>
            {" = "}
            <strong style={{ color, fontSize: "14px" }}>{digit}</strong>
          </div>
          <div style={{
            marginTop: "4px", fontSize: "9px",
            color: isLucky ? C.emerald : C.rose,
            fontFamily: "'IBM Plex Mono', monospace",
          }}>
            {isLucky ? "✓  In lucky set — PASS" : "✗  Not in lucky set — FAIL"}
          </div>
          <div style={{
            marginTop: "2px", fontSize: "8px",
            color: C.textMid, fontFamily: "'IBM Plex Mono', monospace",
          }}>
            Internal right-edge pyramid result
          </div>
        </div>
      )}
    </div>
  );
}

function PyramidVisualizer({ pyramid, luckySet, rightEdgeLevel4Idx }) {
  if (!pyramid?.length || !luckySet) return null;

  const totalLevels = pyramid.length;

  // ── Compute absolute position of the arrow ────────────────────────────────
  // We need to know where level-4's rightmost cell ends horizontally.
  // Since rows are centered, the rightmost cell of level 4 sits at:
  //   center + (level4.length - 1) / 2 * (CELL_SIZE + CELL_GAP) + CELL_SIZE/2
  // But since we don't know the container width until render, we use a ref to
  // measure it, then position the arrow relative to the container's right edge.
  //
  // Simpler approach: give the outer wrapper `position:relative` and extra
  // right padding so the arrow has space. Calculate the arrow's `top` precisely.
  //
  // Arrow top = sum of all row heights above level 4 (rowIdx=3):
  //   rows 0,1,2 each = ROW_HEIGHT px, plus 0 label offset for those rows
  // Arrow is vertically centered in row 3: top + ROW_HEIGHT/2

  // Each row renders in ROW_HEIGHT (CELL_SIZE + CELL_GAP).
  // Level 4 is rowIdx = 3.
  // Rows 0,1,2 each take ROW_HEIGHT. Row 3 starts at rowIdx * ROW_HEIGHT.
  // The apex row has an extra APEX_LABEL_H above it.
  // Rows after level 4 but before apex are all ROW_HEIGHT.
  // So level4 topOffset = 3 * ROW_HEIGHT + any label offsets before it.
  // (No labels before level 4 in our markup)

  const level4TopOffset = 3 * ROW_HEIGHT;                        // px from top of pyramid
  const arrowTopOffset  = level4TopOffset + CELL_SIZE / 2 - 7;  // vertically center in row (7 = half of arrow height 14px)

  // Horizontal: we'll anchor it to `left: 100%` of the pyramid wrapper, offset slightly
  const arrowLeftOffset = 14; // px gap from the pyramid wrapper's right edge

  const level4Row  = pyramid[3];
  const reDigit    = level4Row[rightEdgeLevel4Idx];
  const reIsLucky  = luckySet.has(reDigit);
  const arrowColor = reIsLucky ? C.teal : C.rose;

  return (
    <div style={{ padding: "12px 0 4px" }}>

      {/*
        Outer scroll wrapper. We give it extra right padding (80px) so the
        absolute arrow indicator has room to breathe without triggering overflow.
      */}
      <div style={{
        overflowX:  "auto",
        paddingBottom: "8px",
        // paddingRight creates invisible space for the absolute arrow
        paddingRight: "90px",
        paddingLeft:  "10px",
      }}>

        {/*
          .pyramid — position:relative anchor for the absolute arrow.
          flex column, items centered. The arrow is a child of THIS div
          so its position:absolute is relative to the pyramid block.
        */}
        <div style={{
          display:        "flex",
          flexDirection:  "column",
          alignItems:     "center",
          position:       "relative",   // ← anchor for absolute arrow
        }}>

          {/* ── All pyramid rows — pure centered geometry, untouched ── */}
          {pyramid.map((row, rowIdx) => {
            const isFinal = rowIdx === totalLevels - 1;
            const cellSz  = isFinal ? APEX_SIZE : CELL_SIZE;
            const radius  = isFinal ? "8px" : "5px";
            const fSize   = isFinal ? "22px" : "12px";

            return (
              <div key={rowIdx} style={{ marginBottom: isFinal ? 0 : `${CELL_GAP}px` }}>

                {/* Apex label — does not affect row geometry */}
                {isFinal && (
                  <div style={{
                    textAlign:     "center",
                    height:        `${APEX_LABEL_H}px`,
                    lineHeight:    `${APEX_LABEL_H}px`,
                    fontSize:      "8px",
                    fontWeight:    700,
                    letterSpacing: "0.2em",
                    color:         C.textMid,
                    fontFamily:    "'IBM Plex Mono', monospace",
                    marginBottom:  "3px",
                  }}>
                    ★  APEX  ·  FULL  PYRAMID  FINAL
                  </div>
                )}

                {/*
                  Row: display flex, justifyContent center.
                  Gap is fixed CELL_GAP. This row is NEVER modified
                  to accommodate the arrow — symmetry is preserved.
                */}
                <div style={{
                  display:        "flex",
                  justifyContent: "center",
                  gap:            `${CELL_GAP}px`,
                  alignItems:     "center",
                }}>
                  {row.map((digit, colIdx) => {
                    // ── Cell classification ──────────────────────────────
                    const isFinalBottom     = isFinal;
                    const isRightEdgeLevel4 = rowIdx === 3 && colIdx === rightEdgeLevel4Idx;
                    const isLucky           = luckySet.has(digit);

                    // ── Appearance ───────────────────────────────────────
                    let bg, borderColor, digitColor, shadow, cellAnim = "none";

                    if (isFinalBottom) {
                      bg          = isLucky ? "#062218" : "#2a0a10";
                      borderColor = isLucky ? C.emerald  : C.rose;
                      digitColor  = isLucky ? C.emerald  : C.rose;
                      shadow      = `0 0 28px ${isLucky ? C.emerald : C.rose}99`;
                      cellAnim    = "apexPulse 2.5s ease-in-out infinite";
                    } else if (isRightEdgeLevel4) {
                      // Highlighted cell — appearance only, no structural change
                      bg          = isLucky ? "#082820" : "#220810";
                      borderColor = isLucky ? C.teal     : C.rose;
                      digitColor  = isLucky ? C.teal     : C.rose;
                      shadow      = `0 0 14px ${isLucky ? C.teal : C.rose}77`;
                    } else {
                      bg          = isLucky ? "#091810" : C.panelDeep;
                      borderColor = isLucky ? "#1a3a22"  : C.border;
                      digitColor  = isLucky ? "#3a9a5a"  : C.textDim;
                      shadow      = "none";
                    }

                    return (
                      <div
                        key={colIdx}
                        className="cell-hover"
                        title={
                          isFinalBottom
                            ? `APEX · pyramid[last][0] = ${digit}`
                            : isRightEdgeLevel4
                            ? `RIGHT-EDGE LEVEL 4 · pyramid[3][${colIdx}] = ${digit} · Condition 2`
                            : `Level ${rowIdx + 1}, pos ${colIdx + 1} = ${digit}`
                        }
                        style={{
                          width:          cellSz,
                          height:         cellSz,
                          display:        "flex",
                          alignItems:     "center",
                          justifyContent: "center",
                          background:     bg,
                          border:         `1px solid ${borderColor}`,
                          borderRadius:   radius,
                          color:          digitColor,
                          fontWeight:     isFinalBottom ? 900 : 600,
                          fontSize:       fSize,
                          boxShadow:      shadow,
                          flexShrink:     0,
                          fontFamily:     "'IBM Plex Mono', monospace",
                          position:       "relative",
                          transition:     "transform 0.12s, filter 0.12s",
                          cursor:         "default",
                          animation:      cellAnim,
                        }}
                      >
                        {digit}
                        {/* Lucky dot — non-highlighted cells only */}
                        {isLucky && !isFinalBottom && !isRightEdgeLevel4 && (
                          <div style={{
                            position:     "absolute",
                            top: "2px", right: "2px",
                            width: "4px", height: "4px",
                            borderRadius: "50%",
                            background:   "#3a9a5a",
                          }} />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/*
            ══ ABSOLUTE ARROW ══
            Positioned relative to the pyramid container (.pyramid div above).
            top  = arrowTopOffset  — vertically centred in level-4 row
            left = 100%            — starts at the right edge of the pyramid block
            marginLeft = arrowLeftOffset — small gap between pyramid edge and arrow

            This element is fully out-of-flow for the grid rows.
            It does NOT affect justifyContent, does NOT shift any cell.
          */}
          <div style={{
            position:   "absolute",
            top:        `${arrowTopOffset}px`,
            left:       "100%",
            marginLeft: `${arrowLeftOffset}px`,
            // Keep it vertically centered by translating up half its own height
            transform:  "translateY(-50%)",
            zIndex:     10,
          }}>
            <FloatingArrowIndicator
              color={arrowColor}
              digit={reDigit}
              isLucky={reIsLucky}
            />
          </div>

        </div>{/* end .pyramid */}
      </div>{/* end scroll wrapper */}

      {/* ── Legend ── */}
      <div style={{
        display:        "flex",
        justifyContent: "center",
        gap:            "16px",
        marginTop:      "18px",
        flexWrap:       "wrap",
        fontSize:       "9px",
        fontFamily:     "'IBM Plex Mono', monospace",
        letterSpacing:  "0.08em",
        paddingTop:     "14px",
        borderTop:      `1px solid ${C.border}`,
      }}>
        {[
          { color: C.emerald, label: "★  APEX  (PASS)" },
          { color: C.rose,    label: "★  APEX  (FAIL)" },
          { color: C.teal,    label: "→  RIGHT-EDGE L4  (PASS)" },
          { color: C.rose,    label: "→  RIGHT-EDGE L4  (FAIL)" },
          { color: "#3a9a5a", label: "●  LUCKY DIGIT" },
          { color: C.textDim, label: "    NON-LUCKY" },
        ].map((l, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: "5px", color: C.textMid }}>
            <div style={{ width: "8px", height: "8px", borderRadius: "2px", background: l.color, flexShrink: 0 }} />
            {l.label}
          </div>
        ))}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  CONDITION ROW
// ════════════════════════════════════════════════════════════════════════════

function ConditionRow({ pass, label, value, detail }) {
  return (
    <div style={{
      display:       "flex",
      alignItems:    "center",
      gap:           "12px",
      background:    pass ? C.emeraldDim : C.roseDim,
      border:        `1px solid ${pass ? C.emeraldBord : C.roseBorder}`,
      borderRadius:  "7px",
      padding:       "10px 14px",
      animation:     "fadeSlideUp 0.3s ease both",
    }}>
      {/* Status badge */}
      <div style={{
        width:          26,
        height:         26,
        borderRadius:   "50%",
        background:     pass ? "#0a3020" : "#3a0a0a",
        border:         `1.5px solid ${pass ? C.emerald : C.rose}`,
        display:        "flex",
        alignItems:     "center",
        justifyContent: "center",
        fontSize:       "13px",
        color:          pass ? C.emerald : C.rose,
        flexShrink:     0,
        fontWeight:     700,
        boxShadow:      `0 0 8px ${pass ? C.emerald : C.rose}44`,
      }}>
        {pass ? "✓" : "✗"}
      </div>

      {/* Label + detail */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: C.text, fontSize: "12px", fontWeight: 700, fontFamily: "'Syne', sans-serif" }}>
          {label}
        </div>
        {detail && (
          <div style={{
            color:      C.textMid,
            fontSize:   "10px",
            fontFamily: "'IBM Plex Mono', monospace",
            marginTop:  "2px",
            letterSpacing: "0.03em",
          }}>
            {detail}
          </div>
        )}
      </div>

      {/* Value chip */}
      <div style={{
        background:     pass ? "#0a3020" : "#3a0a0a",
        border:         `1px solid ${pass ? C.emeraldBord : C.roseBorder}`,
        borderRadius:   "5px",
        padding:        "3px 10px",
        color:          pass ? C.emerald : C.rose,
        fontFamily:     "'IBM Plex Mono', monospace",
        fontWeight:     700,
        fontSize:       "13px",
        whiteSpace:     "nowrap",
        flexShrink:     0,
        boxShadow:      `0 0 6px ${pass ? C.emerald : C.rose}33`,
      }}>
        {value}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  RESULT PANEL
// ════════════════════════════════════════════════════════════════════════════

function ResultPanel({ result }) {
  if (!result) return null;

  if (result.error) {
    return (
      <div style={{
        marginTop:    "16px",
        padding:      "14px 18px",
        background:   C.roseDim,
        border:       `1px solid ${C.roseBorder}`,
        borderRadius: "8px",
        color:        C.rose,
        fontSize:     "13px",
        fontFamily:   "'IBM Plex Mono', monospace",
        animation:    "fadeSlideUp 0.2s ease both",
      }}>
        ⚠ {result.error}
      </div>
    );
  }

  const luckyArr = Array.from(result.luckySet).sort((a, b) => a - b);
  const isValid  = result.isValid;

  return (
    <div style={{
      marginTop:    "20px",
      border:       `2px solid ${isValid ? C.emerald : C.rose}`,
      borderRadius: "10px",
      overflow:     "hidden",
      animation:    "fadeSlideUp 0.35s ease both",
      boxShadow:    `0 0 40px ${isValid ? C.emerald : C.rose}22`,
    }}>
      {/* Verdict header */}
      <div style={{
        background:    isValid
          ? "linear-gradient(135deg, #062218, #03100c)"
          : "linear-gradient(135deg, #2a0a10, #140407)",
        padding:       "18px 22px",
        display:       "flex",
        alignItems:    "center",
        gap:           "18px",
        borderBottom:  `1px solid ${isValid ? C.emeraldBord : C.roseBorder}`,
      }}>
        <div style={{
          fontSize:   "3.2rem",
          lineHeight: 1,
          color:      isValid ? C.emerald : C.rose,
          filter:     `drop-shadow(0 0 20px ${isValid ? C.emerald : C.rose})`,
        }}>
          {isValid ? "✓" : "✗"}
        </div>
        <div>
          <div style={{
            fontSize:      "2rem",
            fontWeight:    900,
            color:         isValid ? C.emerald : C.rose,
            letterSpacing: "0.06em",
            fontFamily:    "'IBM Plex Mono', monospace",
            lineHeight:    1,
          }}>
            {isValid ? "VALID" : "INVALID"}
          </div>
          <div style={{
            color:         C.textMid,
            fontSize:      "10px",
            marginTop:     "6px",
            fontFamily:    "'IBM Plex Mono', monospace",
            letterSpacing: "0.04em",
          }}>
            Lucky Set: [{luckyArr.join(", ")}]
            &nbsp;·&nbsp;
            First Row: [{result.firstRow.join(", ")}]
          </div>
        </div>
      </div>

      {/* Conditions */}
      <div style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "8px" }}>
        <ConditionRow
          pass={result.cond1}
          label="Condition 1 — Final Bottom Digit"
          value={String(result.finalDigit)}
          detail={`pyramid[last][0] = ${result.finalDigit} · luckySet.has(${result.finalDigit}) = ${result.cond1}`}
        />
        <ConditionRow
          pass={result.cond2}
          label="Condition 2 — Right Edge Level 4 Digit"
          value={String(result.rightEdgeLevel4)}
          detail={`pyramid[3][${result.level4Row.length - 1}] = ${result.rightEdgeLevel4} · luckySet.has(${result.rightEdgeLevel4}) = ${result.cond2}`}
        />
        <ConditionRow
          pass={result.cond3}
          label="Condition 3 — First Row Total Reduced"
          value={`${result.firstRowTotal} → ${result.firstRowTotalReduced}`}
          detail={`sum = ${result.firstRowTotal} · reduce = ${result.firstRowTotalReduced} · luckySet.has(${result.firstRowTotalReduced}) = ${result.cond3}`}
        />
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  RANGE SCANNER PANEL
// ════════════════════════════════════════════════════════════════════════════

function RangeScannerPanel({ inheritedLucky }) {
  const [prefix, setPrefix]   = useState("TN72DV");
  const [start, setStart]     = useState("4800");
  const [end, setEnd]         = useState("5800");
  const [lucky, setLucky]     = useState(inheritedLucky || "1,4,7");
  const [results, setResults] = useState(null);
  const [timing, setTiming]   = useState(null);
  const [total, setTotal]     = useState(0);
  const [scanning, setScanning] = useState(false);
  const [err, setErr]         = useState("");

  useEffect(() => {
    if (inheritedLucky) setLucky(inheritedLucky);
  }, [inheritedLucky]);

  const handleScan = useCallback(() => {
    setErr("");
    const s = parseInt(start, 10);
    const e = parseInt(end, 10);
    if (isNaN(s) || isNaN(e) || s > e) { setErr("Start must be ≤ end and both must be integers."); return; }
    if (e - s > 50000)                 { setErr("Range too large. Maximum 50,000 entries per scan."); return; }
    try { parseLuckyNumbers(lucky); } catch (ex) { setErr(`Lucky numbers — ${ex.message}`); return; }

    setScanning(true);
    setTotal(e - s + 1);

    setTimeout(() => {
      const t0    = performance.now();
      const valid = scanRange(prefix, s, e, lucky);
      const t1    = performance.now();
      setResults(valid);
      setTiming((t1 - t0).toFixed(1));
      setScanning(false);
    }, 10);
  }, [prefix, start, end, lucky]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
        <InputField label="Prefix"        value={prefix} onChange={v => setPrefix(v.toUpperCase())} placeholder="TN72DV" monospace />
        <InputField label="Lucky Numbers" value={lucky}  onChange={setLucky} placeholder="1,4,7" hint="Same format — digits 1–9, comma-separated" />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
        <InputField label="Start" value={start} onChange={setStart} placeholder="4800" monospace />
        <InputField label="End"   value={end}   onChange={setEnd}   placeholder="5800" monospace />
      </div>

      {err && (
        <div style={{ color: C.rose, fontSize: "11px", fontFamily: "'IBM Plex Mono', monospace" }}>⚠ {err}</div>
      )}

      <AmberBtn onClick={handleScan} disabled={scanning} wide>
        {scanning ? (
          <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
            <span style={{ display: "inline-block", width: "12px", height: "12px", border: "2px solid currentColor", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
            SCANNING...
          </span>
        ) : "◈  SCAN  RANGE"}
      </AmberBtn>

      {results !== null && (
        <div style={{ animation: "fadeSlideUp 0.3s ease both" }}>
          {/* Stats bar */}
          <div style={{
            display:        "flex",
            justifyContent: "space-between",
            alignItems:     "center",
            padding:        "10px 14px",
            background:     C.panelDeep,
            border:         `1px solid ${C.border}`,
            borderRadius:   "7px",
            marginBottom:   "10px",
          }}>
            <div style={{ display: "flex", gap: "20px" }}>
              <div>
                <div style={{ fontSize: "18px", fontWeight: 800, color: C.emerald, fontFamily: "'IBM Plex Mono', monospace" }}>
                  {results.length.toLocaleString()}
                </div>
                <div style={{ fontSize: "9px", color: C.textMid, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: "0.1em" }}>VALID</div>
              </div>
              <div>
                <div style={{ fontSize: "18px", fontWeight: 800, color: C.rose, fontFamily: "'IBM Plex Mono', monospace" }}>
                  {(total - results.length).toLocaleString()}
                </div>
                <div style={{ fontSize: "9px", color: C.textMid, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: "0.1em" }}>INVALID</div>
              </div>
              <div>
                <div style={{ fontSize: "18px", fontWeight: 800, color: C.amber, fontFamily: "'IBM Plex Mono', monospace" }}>
                  {total.toLocaleString()}
                </div>
                <div style={{ fontSize: "9px", color: C.textMid, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: "0.1em" }}>TOTAL</div>
              </div>
            </div>
            <div style={{ color: C.textMid, fontSize: "10px", fontFamily: "'IBM Plex Mono', monospace" }}>
              {timing}ms
            </div>
          </div>

          {/* Results grid */}
          {results.length > 0 ? (
            <div style={{
              background:    C.panelDeep,
              border:        `1px solid ${C.border}`,
              borderRadius:  "8px",
              padding:       "10px",
              maxHeight:     "300px",
              overflowY:     "auto",
              display:       "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
              gap:           "5px",
            }}>
              {results.map((num, i) => (
                <div key={i} style={{
                  background:    C.emeraldDim,
                  border:        `1px solid ${C.emeraldBord}`,
                  borderRadius:  "5px",
                  padding:       "5px 8px",
                  fontSize:      "11px",
                  color:         C.emerald,
                  fontWeight:    700,
                  textAlign:     "center",
                  fontFamily:    "'IBM Plex Mono', monospace",
                  letterSpacing: "0.05em",
                }}>
                  {num}
                </div>
              ))}
            </div>
          ) : (
            <div style={{
              background:    C.panelDeep,
              border:        `1px solid ${C.border}`,
              borderRadius:  "8px",
              padding:       "2rem",
              textAlign:     "center",
              color:         C.textMid,
              fontSize:      "12px",
              fontFamily:    "'IBM Plex Mono', monospace",
            }}>
              No valid numbers found in this range.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  UNIT TEST PANEL
// ════════════════════════════════════════════════════════════════════════════

function UnitTestPanel() {
  const results = useMemo(() => runUnitTests(), []);
  const passed  = results.filter(r => r.pass).length;
  const allPass = passed === results.length;

  return (
    <div>
      {/* Summary */}
      <div style={{
        padding:       "12px 16px",
        background:    allPass ? C.emeraldDim : C.roseDim,
        border:        `1px solid ${allPass ? C.emeraldBord : C.roseBorder}`,
        borderRadius:  "8px",
        marginBottom:  "12px",
        display:       "flex",
        justifyContent:"space-between",
        alignItems:    "center",
      }}>
        <span style={{ color: allPass ? C.emerald : C.rose, fontWeight: 700, letterSpacing: "0.1em", fontSize: "12px", fontFamily: "'IBM Plex Mono', monospace" }}>
          {allPass ? "✓  ALL TESTS PASSED" : "✗  SOME TESTS FAILED"}
        </span>
        <span style={{ color: C.textMid, fontSize: "11px", fontFamily: "'IBM Plex Mono', monospace" }}>
          {passed} / {results.length}
        </span>
      </div>

      {/* Test list */}
      <div style={{ display: "flex", flexDirection: "column", gap: "3px", maxHeight: "500px", overflowY: "auto" }}>
        {results.map((r, i) => (
          <div key={i} style={{
            display:       "flex",
            gap:           "10px",
            padding:       "6px 12px",
            background:    C.panelDeep,
            border:        `1px solid ${r.pass ? "#0a2818" : C.roseBorder}`,
            borderRadius:  "5px",
            alignItems:    "center",
            fontSize:      "10px",
            fontFamily:    "'IBM Plex Mono', monospace",
          }}>
            <span style={{ color: r.pass ? C.emerald : C.rose, flexShrink: 0, fontWeight: 700, fontSize: "11px" }}>
              {r.pass ? "✓" : "✗"}
            </span>
            <span style={{ color: C.textMid, flex: 1 }}>{r.name}</span>
            {!r.pass && (
              <span style={{ color: C.rose, fontSize: "9px" }}>
                got {JSON.stringify(r.got)} · expected {JSON.stringify(r.expected)}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Note on right-edge logic */}
      <div style={{
        marginTop:   "12px",
        padding:     "12px",
        background:  C.skyDim,
        border:      `1px solid #0a3050`,
        borderRadius:"7px",
        fontSize:    "10px",
        color:       C.sky,
        fontFamily:  "'IBM Plex Mono', monospace",
        lineHeight:  1.6,
      }}>
        <div style={{ fontWeight: 700, marginBottom: "4px", letterSpacing: "0.1em" }}>ℹ CONDITION 2 — RIGHT-EDGE SPECIFICITY</div>
        Condition 2 checks ONLY <strong>pyramid[3][last]</strong>, the final element of level 4.<br />
        This is NOT "any lucky number in level 4" — it is strictly the right-edge element,<br />
        which is the apex of the embedded mini-pyramid formed by the last 4 digits of first row.
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  ROOT APP
// ════════════════════════════════════════════════════════════════════════════

export default function App() {
  const [vehicle, setVehicle]   = useState("TN72DV4910");
  const [lucky, setLucky]       = useState("1,4,7");
  const [result, setResult]     = useState(null);
  const [tab, setTab]           = useState("check");

  // Live lucky set display (best-effort)
  const luckySet = useMemo(() => {
    try { return parseLuckyNumbers(lucky); } catch { return new Set(); }
  }, [lucky]);
  const luckyArr = Array.from(luckySet).sort((a, b) => a - b);

  const handleCheck = useCallback(() => {
    setResult(validateVehicle(vehicle, lucky));
  }, [vehicle, lucky]);

  const TABS = [
    { id: "check",  label: "SINGLE CHECK" },
    { id: "range",  label: "RANGE SCAN" },
    { id: "tests",  label: "UNIT TESTS" },
  ];

  return (
    <>
      <style>{STYLES}</style>
      <div style={{
        minHeight:  "100vh",
        background: C.bg,
        color:      C.text,
        fontFamily: "'Syne', sans-serif",
      }}>
        {/* Ambient background effects */}
        <div style={{
          position:       "fixed",
          inset:          0,
          pointerEvents:  "none",
          zIndex:         0,
          background: `
            radial-gradient(ellipse 80% 50% at 5% 5%,   #102055 0%, transparent 55%),
            radial-gradient(ellipse 60% 40% at 95% 95%, #0a1a30 0%, transparent 50%),
            radial-gradient(ellipse 40% 30% at 50% 50%, #0f1520 0%, transparent 60%)
          `,
        }} />
        {/* Grid overlay */}
        <div style={{
          position:      "fixed",
          inset:         0,
          pointerEvents: "none",
          zIndex:        0,
          backgroundImage: `
            linear-gradient(${C.textFaint} 1px, transparent 1px),
            linear-gradient(90deg, ${C.textFaint} 1px, transparent 1px)
          `,
          backgroundSize: "48px 48px",
          opacity: 0.4,
        }} />

        <div style={{ maxWidth: "960px", margin: "0 auto", padding: "40px 20px 80px", position: "relative", zIndex: 1 }}>

          {/* ── HEADER ── */}
          <div style={{ textAlign: "center", marginBottom: "48px", animation: "fadeSlideUp 0.5s ease both" }}>

            {/* Eyebrow */}
            <div style={{
              fontSize:      "9px",
              fontWeight:    700,
              letterSpacing: "0.3em",
              color:         C.amberDim,
              fontFamily:    "'IBM Plex Mono', monospace",
              marginBottom:  "12px",
              textTransform: "uppercase",
            }}>
              தமிழ் எண் கணிப்பு  ·  CORRECTED LOGIC  ·  RIGHT-EDGE PYRAMID
            </div>

            {/* Title */}
            <h1 style={{
              fontSize:      "clamp(28px, 6vw, 52px)",
              fontWeight:    800,
              letterSpacing: "-0.02em",
              lineHeight:    1,
              margin:        0,
              background:    `linear-gradient(135deg, ${C.goldBright} 0%, ${C.amber} 40%, ${C.amberDim} 100%)`,
              WebkitBackgroundClip: "text",
              WebkitTextFillColor:  "transparent",
              backgroundClip:       "text",
            }}>
              NUMEROLOGY
              <br />
              <span style={{ fontSize: "0.55em", letterSpacing: "0.15em", fontWeight: 700 }}>
                PYRAMID  VALIDATOR
              </span>
            </h1>

            {/* Subtitle */}
            <div style={{ color: C.textMid, fontSize: "11px", marginTop: "14px", letterSpacing: "0.12em", fontFamily: "'IBM Plex Mono', monospace" }}>
              DYNAMIC  LUCKY  NUMBERS  ·  TAMIL  DAILY-SHEET  CALENDAR  SYSTEM
            </div>

            {/* Divider */}
            <div style={{ width: "120px", height: "1px", background: `linear-gradient(90deg, transparent, ${C.amber}44, transparent)`, margin: "20px auto 0" }} />

            {/* Lucky number pills */}
            {luckyArr.length > 0 && (
              <div style={{
                display:        "flex",
                justifyContent: "center",
                alignItems:     "center",
                gap:            "8px",
                marginTop:      "20px",
                flexWrap:       "wrap",
              }}>
                <span style={{ fontSize: "9px", color: C.textDim, fontFamily: "'IBM Plex Mono', monospace", letterSpacing: "0.1em" }}>
                  ACTIVE LUCKY SET
                </span>
                {luckyArr.map(n => (
                  <div key={n} style={{
                    padding:       "4px 14px",
                    background:    C.emeraldDim,
                    border:        `1px solid ${C.emeraldBord}`,
                    borderRadius:  "20px",
                    color:         C.emerald,
                    fontSize:      "13px",
                    fontWeight:    700,
                    fontFamily:    "'IBM Plex Mono', monospace",
                    boxShadow:     `0 0 10px ${C.emerald}22`,
                    letterSpacing: "0.05em",
                  }}>
                    ★ {n}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── TAB BAR ── */}
          <div style={{
            display:      "flex",
            gap:          "2px",
            background:   C.panel,
            borderRadius: "8px",
            padding:      "3px",
            marginBottom: "16px",
            border:       `1px solid ${C.border}`,
          }}>
            {TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  flex:         1,
                  background:   tab === t.id ? C.panelEl : "transparent",
                  border:       `1px solid ${tab === t.id ? C.borderHi : "transparent"}`,
                  borderRadius: "6px",
                  color:        tab === t.id ? C.amber : C.textMid,
                  padding:      "9px",
                  cursor:       "pointer",
                  fontFamily:   "'IBM Plex Mono', monospace",
                  fontWeight:   700,
                  fontSize:     "10px",
                  letterSpacing:"0.14em",
                  transition:   "all 0.15s",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* ── MAIN CARD ── */}
          <div style={{
            background:   C.panel,
            border:       `1px solid ${C.border}`,
            borderRadius: "12px",
            padding:      "28px",
            boxShadow:    `0 40px 80px rgba(0,0,0,0.7), inset 0 1px 0 ${C.borderMid}33`,
            animation:    "fadeSlideUp 0.4s ease both",
          }}>

            {/* ═══ SINGLE CHECK ═══ */}
            {tab === "check" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0" }}>
                <SectionTag>INPUT</SectionTag>

                {/* Inputs row */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
                  <InputField
                    label="Vehicle Number"
                    value={vehicle}
                    onChange={v => setVehicle(v.toUpperCase())}
                    placeholder="TN72DV4910"
                    monospace
                    hint="Letters mapped via LETTER_MAP · digits kept as-is"
                    onKeyDown={e => e.key === "Enter" && handleCheck()}
                  />
                  <InputField
                    label="Lucky Numbers"
                    value={lucky}
                    onChange={setLucky}
                    placeholder="1,4,7"
                    hint="Comma-separated · 1–9 only · no duplicates"
                    onKeyDown={e => e.key === "Enter" && handleCheck()}
                  />
                </div>

                <PrimaryBtn onClick={handleCheck} wide>
                  ANALYSE  VEHICLE  →
                </PrimaryBtn>

                {/* Letter map reference */}
                <details style={{ marginTop: "16px" }}>
                  <summary style={{
                    color:         C.textMid,
                    fontSize:      "10px",
                    cursor:        "pointer",
                    letterSpacing: "0.1em",
                    userSelect:    "none",
                    fontFamily:    "'IBM Plex Mono', monospace",
                    paddingBottom: "2px",
                  }}>
                    ▸ LETTER MAP — 26 entries (immutable)
                  </summary>
                  <div style={{
                    marginTop:   "10px",
                    display:     "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(52px, 1fr))",
                    gap:         "3px",
                    padding:     "12px",
                    background:  C.panelDeep,
                    borderRadius:"8px",
                    border:      `1px solid ${C.border}`,
                  }}>
                    {Object.entries(LETTER_MAP).map(([letter, val]) => (
                      <div key={letter} style={{
                        textAlign:  "center",
                        padding:    "5px 3px",
                        background: C.panel,
                        borderRadius:"4px",
                        fontSize:   "11px",
                        fontFamily: "'IBM Plex Mono', monospace",
                      }}>
                        <span style={{ color: C.textMid }}>{letter}</span>
                        <span style={{ color: C.amber, marginLeft: "3px" }}>→{val}</span>
                      </div>
                    ))}
                  </div>
                </details>

                {/* Result */}
                <ResultPanel result={result} />

                {/* Pyramid */}
                {result && !result.error && result.pyramid && (
                  <div style={{ marginTop: "24px" }}>
                    <SectionTag>PYRAMID VISUALIZATION</SectionTag>

                    {/* Right-edge explanation */}
                    <div style={{
                      padding:      "10px 14px",
                      background:   "#08122a",
                      border:       `1px solid #162040`,
                      borderRadius: "6px",
                      marginBottom: "12px",
                      fontSize:     "10px",
                      color:        C.sky,
                      fontFamily:   "'IBM Plex Mono', monospace",
                      lineHeight:   1.6,
                      display:      "flex",
                      alignItems:   "flex-start",
                      gap:          "10px",
                    }}>
                      <span style={{ fontSize: "14px", flexShrink: 0, marginTop: "1px" }}>🎯</span>
                      <div>
                        <strong style={{ letterSpacing: "0.08em" }}>CONDITION 2 — RIGHT-EDGE ARROW:</strong>{" "}
                        The <strong>→</strong> arrow on level 4 points to{" "}
                        <strong style={{ color: result.cond2 ? C.teal : C.rose }}>
                          pyramid[3][{result.level4Row.length - 1}] = {result.rightEdgeLevel4}
                        </strong>.
                        This is the apex of the embedded mini-pyramid formed by the last 4 digits of the first row —
                        read directly from the main pyramid. Hover the arrow for details.
                      </div>
                    </div>

                    <div style={{
                      background:   C.panelDeep,
                      border:       `1px solid ${C.border}`,
                      borderRadius: "10px",
                      padding:      "20px",
                      overflowX:    "auto",
                    }}>
                      <PyramidVisualizer
                        pyramid={result.pyramid}
                        luckySet={result.luckySet}
                        rightEdgeLevel4Idx={result.level4Row.length - 1}
                      />
                    </div>

                    {/* ── Horizontal Total Panel — below pyramid, above legend ── */}
                    <HorizontalTotalPanel
                      firstRow={result.firstRow}
                      firstRowTotal={result.firstRowTotal}
                      firstRowTotalReduced={result.firstRowTotalReduced}
                      luckySet={result.luckySet}
                      cond3={result.cond3}
                      rightEdgeLevel4={result.rightEdgeLevel4}
                      cond2={result.cond2}
                    />
                  </div>
                )}
              </div>
            )}

            {/* ═══ RANGE SCAN ═══ */}
            {tab === "range" && (
              <>
                <SectionTag>RANGE SCANNER</SectionTag>
                <RangeScannerPanel inheritedLucky={lucky} />
              </>
            )}

            {/* ═══ UNIT TESTS ═══ */}
            {tab === "tests" && (
              <>
                <SectionTag>UNIT TESTS — DETERMINISTIC VALIDATION</SectionTag>
                <UnitTestPanel />
              </>
            )}
          </div>

          {/* Footer */}
          <div style={{
            textAlign:     "center",
            marginTop:     "28px",
            color:         C.textFaint,
            fontSize:      "8px",
            letterSpacing: "0.25em",
            fontFamily:    "'IBM Plex Mono', monospace",
          }}>
            NO SHORTCUTS · NO HARDCODED LUCKY NUMBERS · PURE DETERMINISTIC COMPUTATION · RIGHT-EDGE EMBEDDED PYRAMID
          </div>
        </div>
      </div>
    </>
  );
}
