// Fastest Nested JSON Flattener to Dotted CSV — entry program.
// Node 22, standard library only, plain JavaScript. Reads the one file in
// $MAKEFUN_INPUT_DIR (fallback /input) and writes the flattened CSV table
// to the matching .out file in $MAKEFUN_OUTPUT_DIR (fallback /output).
//
// Design (least CPU wins; ~16k rows over 10 hidden tests, 0.4-2.7 MB).
// Instead of JSON.parse + a tree walk + JSON.stringify for arrays, this
// scans the input text once, leaning on the guarantees in RULES.txt:
// every number is already written exactly as JSON.stringify writes it,
// and an array's own text minus the whitespace between its tokens is its
// JSON.stringify text. So numbers and arrays are sliced out of the input
// verbatim — no object tree is built, nothing is re-serialised, and the
// only decoding done is for strings that actually contain escapes
// (handed to JSON.parse as a single token, which decodes every escape,
// including \uXXXX surrogate pairs, exactly).
//  - Recursive descent over rows/objects (nesting is at most 32 deep):
//    plain objects recurse with a dotted prefix, every other value is a
//    leaf cell. Empty objects add no column because they hold no leaf.
//  - Columns are numbered in first-seen order through a null-prototype
//    object (so "__proto__" / "constructor" keys are ordinary entries),
//    and each row is stored sparsely as a flat [columnIndex, cell, ...]
//    array — no per-cell name strings and no re-hashing of names once
//    the sorted header order is known.
//  - Cells are CSV-escaped once, at the leaf: quoted exactly when they
//    contain a comma, double quote, LF or CR, with inner quotes doubled.
//    Number/boolean/null cells can never need quoting and skip the check.
//  - Output: column names sorted with the default sort() (UTF-16 code
//    units), a permutation maps first-seen indices to header positions.
//    Wide sparse tables are assembled by repeating commas between the
//    few present cells; denser tables fill an array and join it. Lines
//    are joined with LF plus a final LF and written in one write; the
//    header line is always present, so [] yields a single LF.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const NEEDS_QUOTE = /[,"\n\r]/;

function esc(s) {
  if (!NEEDS_QUOTE.test(s)) return s;
  return s.includes('"') ? '"' + s.replaceAll('"', '""') + '"' : '"' + s + '"';
}

function main() {
  const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const name = readdirSync(inDir)[0];
  const s = readFileSync(inDir + "/" + name, "utf8");
  const n = s.length;
  let i = 0;

  const colIndex = Object.create(null); // column name -> first-seen index
  const colNames = [];
  const sparseRows = [];

  function skipWs() {
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 10 || c === 9 || c === 13) i++;
      else break;
    }
  }

  // s[i] is the opening quote. Unescaped strings are one slice; escaped
  // ones are rescanned for their true end and decoded by JSON.parse.
  function parseString() {
    const start = i + 1;
    const end = s.indexOf('"', start);
    const raw = s.slice(start, end);
    if (!raw.includes("\\")) {
      i = end + 1;
      return raw;
    }
    let j = start;
    for (;;) {
      const c = s.charCodeAt(j);
      if (c === 92) j += 2;
      else if (c === 34) break;
      else j++;
    }
    i = j + 1;
    return JSON.parse(s.slice(start - 1, j + 1));
  }

  function addCell(col, cell, out) {
    let idx = colIndex[col];
    if (idx === undefined) {
      idx = colNames.length;
      colIndex[col] = idx;
      colNames.push(col);
    }
    out.push(idx, cell);
  }

  // s[i] is '['. Captures the array's raw text with the whitespace
  // between tokens removed (whitespace inside strings is kept), which
  // is exactly JSON.stringify(array) for the guaranteed input form.
  function parseArrayCell() {
    const start = i;
    let depth = 0;
    let segStart = i;
    let parts = null;
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 34) {
        // Skip a string, honouring backslash escapes.
        i++;
        for (;;) {
          const d = s.charCodeAt(i);
          if (d === 92) i += 2;
          else if (d === 34) {
            i++;
            break;
          } else i++;
        }
        continue;
      }
      if (c === 91 || c === 123) depth++;
      else if (c === 93 || c === 125) {
        depth--;
        i++;
        if (depth === 0) break;
        continue;
      } else if (c === 32 || c === 10 || c === 9 || c === 13) {
        if (parts === null) parts = [];
        parts.push(s.slice(segStart, i));
        skipWs();
        segStart = i;
        continue;
      }
      i++;
    }
    if (parts === null) return esc(s.slice(start, i));
    parts.push(s.slice(segStart, i));
    return esc(parts.join(""));
  }

  // s[i] is '{'. Leaves under this object are appended to `out`.
  function parseObject(prefix, out) {
    i++;
    skipWs();
    if (s.charCodeAt(i) === 125) {
      i++;
      return;
    }
    for (;;) {
      skipWs();
      const key = parseString();
      skipWs();
      i++; // ':'
      skipWs();
      const col = prefix === "" ? key : prefix + "." + key;
      const c = s.charCodeAt(i);
      if (c === 123) parseObject(col, out);
      else if (c === 91) addCell(col, parseArrayCell(), out);
      else if (c === 34) addCell(col, esc(parseString()), out);
      else if (c === 116) {
        addCell(col, "true", out);
        i += 4;
      } else if (c === 102) {
        addCell(col, "false", out);
        i += 5;
      } else if (c === 110) {
        addCell(col, "", out); // null: empty cell, column still named
        i += 4;
      } else {
        // Number: already in JSON.stringify form, slice it verbatim.
        const st = i;
        while (i < n) {
          const d = s.charCodeAt(i);
          if (d === 44 || d === 125 || d === 93 || d === 32 || d === 10 || d === 9 || d === 13) break;
          i++;
        }
        addCell(col, s.slice(st, i), out);
      }
      skipWs();
      const d = s.charCodeAt(i);
      i++;
      if (d === 125) break; // '}' ends the object; ',' continues
    }
  }

  skipWs();
  i++; // '['
  skipWs();
  if (s.charCodeAt(i) !== 93) {
    for (;;) {
      skipWs();
      const out = [];
      parseObject("", out);
      sparseRows.push(out);
      skipWs();
      const d = s.charCodeAt(i);
      i++;
      if (d === 93) break; // ']' ends the table; ',' continues
    }
  }

  const sorted = colNames.slice().sort();
  const ncol = sorted.length;
  const perm = new Int32Array(ncol); // first-seen index -> header position
  const header = new Array(ncol);
  for (let k = 0; k < ncol; k++) {
    perm[colIndex[sorted[k]]] = k;
    header[k] = esc(sorted[k]);
  }

  const lines = new Array(sparseRows.length + 1);
  lines[0] = header.join(",");
  let totalCells = 0;
  for (const out of sparseRows) totalCells += out.length / 2;
  const avgCells = sparseRows.length ? totalCells / sparseRows.length : 0;
  if (ncol >= 64 && ncol > avgCells * 3) {
    // Wide and sparse: sort each row's few cells by header position and
    // repeat commas across the empty stretches.
    for (let r = 0; r < sparseRows.length; r++) {
      const out = sparseRows[r];
      const ent = [];
      for (let j = 0; j < out.length; j += 2) ent.push([perm[out[j]], out[j + 1]]);
      ent.sort((a, b) => a[0] - b[0]);
      let str = "";
      let prev = -1;
      for (const [p, cell] of ent) {
        str += ",".repeat(p - prev - 1) + (prev < 0 ? "" : ",") + cell;
        prev = p;
      }
      str += ",".repeat(prev < 0 ? Math.max(0, ncol - 1) : ncol - 1 - prev);
      lines[r + 1] = str;
    }
  } else {
    for (let r = 0; r < sparseRows.length; r++) {
      const cells = new Array(ncol).fill("");
      const out = sparseRows[r];
      for (let j = 0; j < out.length; j += 2) cells[perm[out[j]]] = out[j + 1];
      lines[r + 1] = cells.join(",");
    }
  }

  mkdirSync(outDir, { recursive: true });
  const outName = name.endsWith(".in") ? name.slice(0, -3) + ".out" : name + ".out";
  writeFileSync(outDir + "/" + outName, lines.join("\n") + "\n");
}

main();
