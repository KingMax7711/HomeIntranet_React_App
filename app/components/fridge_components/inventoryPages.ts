import type { FridgeExportData } from "./prepareInventory";

type Section = FridgeExportData["sections"][number];
type Row = Section["rows"][number];
type Alert = FridgeExportData["alerts"][number];
type Block =
    | { kind: "intro"; height: number }
    | { kind: "alertTitle"; height: number; continued: boolean }
    | { kind: "alert"; height: number; alert: Alert; lines: string[] }
    | { kind: "heading"; height: number; lines: string[]; count: number }
    | { kind: "row"; height: number; row: Row; lines: string[]; caption: string[] };

export type Measure = (text: string, size: number, bold: boolean) => number;

// Break at word boundaries where possible, including for names without spaces.
function wrap(text: string, width: number, size: number, bold: boolean, measure: Measure) {
    const lines: string[] = [];
    let line = "";
    for (const word of text.trim().split(/\s+/)) {
        const candidate = line ? line + " " + word : word;
        if (measure(candidate, size, bold) <= width) {
            line = candidate;
            continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const char of word) {
            if (line && measure(line + char, size, bold) > width) {
                lines.push(line);
                line = "";
            }
            line += char;
        }
    }
    if (line) lines.push(line);
    return lines;
}

export const contentHeight = 704;
export function inventoryPages(data: FridgeExportData, measure: Measure) {
    const { options } = data;
    const compact = options.format === "compact";
    const pages: Block[][] = [[]];
    let remaining = contentHeight;
    function reserve(height: number) {
        if (height > contentHeight) throw new Error("Un libellé dépasse la hauteur de la page.");
        if (height <= remaining) return false;
        pages.push([]);
        remaining = contentHeight;
        return true;
    }
    function add(block: Block) {
        pages[pages.length - 1].push(block);
        remaining -= block.height;
    }

    add({ kind: "intro", height: (compact ? 49 : 62) + (options.summary ? (compact ? 43 : 73) : 0) });
    data.alerts.forEach((alert, index) => {
        const lines = wrap(alert.name + "  ·  " + alert.fridge, 345, 9, false, measure);
        const height = 6 + lines.length * 12;
        const heading = index === 0 || remaining < height;
        if (heading) {
            reserve(30 + height);
            add({ kind: "alertTitle", continued: index > 0, height: 30 });
        }
        add({ kind: "alert", lines, alert, height });
    });

    for (const section of data.sections) {
        const rows = section.rows.map(row => {
            const width = options.checks ? 161 : 177;
            const lines = wrap(row.name, width, compact ? 9 : 10, true, measure);
            const caption = compact && options.sort !== "category" ? []
                : wrap(row.category || "Sans catégorie", width, 8, false, measure);
            const height = Math.max(compact ? 22 : 34,
                lines.length * 13 + caption.length * 11 + (compact ? 7 : 10));
            return { kind: "row" as const, height, row, lines, caption };
        });
        rows.forEach((block, index) => {
            if (!index || remaining < block.height) {
                const title = wrap(section.name + (index ? " (suite)" : ""), 384, 13, true, measure);
                const headerHeight = (compact ? 33 : 41) + title.length * 17;
                // Keep the first two lines of a compact section together when possible.
                const minimum = headerHeight + block.height;
                const pair = minimum + (rows[index + 1]?.height ?? 0);
                reserve(compact && pair <= contentHeight ? pair : minimum);
                add({ kind: "heading", lines: title, count: section.rows.length, height: headerHeight });
            }
            add(block);
        });
    }
    return pages;
}
