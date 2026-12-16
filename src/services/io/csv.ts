/** Quoting alone does not stop spreadsheet formula execution. */
const FORMULA_PREFIX = "=+@-";
const SPACE_CHARACTER = /^\s$/;
/** Leading whitespace or C0 control characters can hide a formula trigger from a spreadsheet importer. */
const hidesFormula = (value: string): boolean => {
  for (const character of value) {
    if ((character.codePointAt(0) ?? 0) <= 0x1f || SPACE_CHARACTER.test(character)) continue;
    return FORMULA_PREFIX.includes(character);
  }
  return false;
};
export function csvCell(value: string): string {
  const safe = hidesFormula(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function encodeCsvRows(rows: readonly (readonly string[])[]): string {
  return `\uFEFF${rows.map(row => row.map(csvCell).join(",")).join("\r\n")}`;
}

declare global {
  interface Window {
    encodeFpbCsvRows: typeof encodeCsvRows;
  }
}
if (typeof window !== "undefined") window.encodeFpbCsvRows = encodeCsvRows;
