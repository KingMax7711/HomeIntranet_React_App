import { Document, Font, Image, Page, Path, Svg, Text, View, pdf } from "@react-pdf/renderer";
import regular from "@fontsource/inter/files/inter-latin-400-normal.woff?url";
import bold from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import logo from "~/resources/logo.ico?url";
import type { FridgeExportData } from "./prepareInventory";
import { inventoryPages } from "./inventoryPages";
import { expiryLabel } from "./inventory";

Font.register({ family: "Inter", fonts: [
    { src: regular, fontWeight: 400 },
    { src: bold, fontWeight: 700 },
] });

const blue = "#0c1c8c";
const muted = "#606980";
const line = "#dfe3ed";
const navy = "#161e43";
const soft = "#eef1fa";
const warning = { color: "#884600", backgroundColor: "#fff1d9" };
const danger = { color: "#a42437", backgroundColor: "#ffeaed" };
const green = { color: "#086046", backgroundColor: "#dff7eb" };
const neutral = { color: navy, backgroundColor: soft };
const tones = { full: green, opened: warning, low: danger, mixed: neutral };
const states = { full: "Neuf", opened: "Entamé", low: "Presque fini", mixed: "États variés" };
const filters = { all: "Tous les produits", soon: "À consommer sous 3 jours", expired: "Date dépassée" };
const date = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const horizontal = { flexDirection: "row", alignItems: "center", justifyContent: "space-between" } as const;
const plural = (n: number, label: string) => n + " " + label + (n > 1 ? "s" : "");
type Block = ReturnType<typeof inventoryPages>[number][number];

function Intro({ data }: { data: FridgeExportData }) {
    const { counts: c, options } = data;
    const compact = options.format === "compact";
    const stats = [
        ["Frigos", c.fridges, neutral], ["Produits", c.products, neutral],
        ["Sous 3 jours", c.soon, warning], ["Date dépassée", c.expired, danger],
    ] as const;
    return (
        <View>
            <Text style={{ color: navy, fontSize: compact ? 17 : 23, fontWeight: 700 }}>Inventaire des frigos</Text>
            <Text style={{ color: muted, marginTop: 4 }}>
                {options.fromNotification
                    ? options.filter === "all" ? "Lots de la notification" : "Notification · " + filters[options.filter]
                    : filters[options.filter]}   ·   {plural(c.fridges, "frigo")}   ·   {plural(c.products, "produit")}   ·   {plural(c.lots, "lot")}
            </Text>
            {options.summary && (
                <View style={{ ...horizontal, marginTop: compact ? 8 : 14 }}>
                    {stats.map(([label, count, tone]) => (
                        <View key={label} style={{ width: "23.5%", borderRadius: 10, padding: compact ? 2 : 10,
                            ...(compact ? { color: navy } : tone) }}>
                            <Text style={{ fontSize: 9 }}>{label}</Text>
                            <Text style={{ fontWeight: 700, fontSize: compact ? 13 : 18, marginTop: 3 }}>{count}</Text>
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
}

function Content({ block, data }: { block: Block; data: FridgeExportData }) {
    const { options, today } = data;
    const compact = options.format === "compact";
    const columns = compact ? [199, 85, 91, 132] : [199, 85, 108, 115];
    const rule = compact ? "#a3aab9" : line;
    if (block.kind === "intro") return <Intro data={data} />;
    if (block.kind === "alertTitle") return (
        <View style={{ ...horizontal, padding: 7, borderTopLeftRadius: 8, borderTopRightRadius: 8,
            ...(compact ? { color: navy } : warning) }}>
            <Text style={{ fontWeight: 700 }}>À surveiller en priorité{block.continued ? " (suite)" : ""}</Text>
            <Text style={{ fontSize: 8 }}>Échéance par lot</Text>
        </View>
    );
    if (block.kind === "alert") return (
        <View style={{ ...horizontal, paddingHorizontal: 8, height: block.height, borderBottom: "0.5 solid " + rule, fontSize: 9 }}>
            <Text>{block.lines.join("\n")}</Text>
            <Text style={{ fontWeight: 700, color: compact ? navy : block.alert.urgency === "expired" ? danger.color : warning.color }}>
                {expiryLabel(block.alert.expiry, today)}
            </Text>
        </View>
    );
    if (block.kind === "heading") return (
        <View style={{ height: block.height, justifyContent: "flex-end" }}>
            <View style={{ ...horizontal, color: blue, marginBottom: 6 }}>
                <Svg width={16} height={16} viewBox="0 0 24 24">
                    <Path d="M5 10H19 M8 6V7 M8 13V15 M6 21H18Q19 21 19 20V4Q19 2 17 2H7Q5 2 5 4V20Q5 21 6 21 M8 21V22 M16 21V22"
                        fill="none" stroke={blue} strokeWidth={2} strokeLinecap="round" />
                </Svg>
                <Text style={{ flexGrow: 1, marginLeft: 6, fontSize: 13, fontWeight: 700 }}>{block.lines.join("\n")}</Text>
                <Text style={{ color: muted, fontSize: 9 }}>{plural(block.count, options.lots ? "lot" : "ligne")}</Text>
            </View>
            <View style={{ ...horizontal, paddingHorizontal: 8, height: compact ? 18 : 23, color: navy,
                backgroundColor: compact ? "white" : soft, borderRadius: 5, borderBottom: "0.6 solid " + rule }}>
                {["Produit", "Stock", "État", options.lots ? "Péremption" : "Prochaine date"].map((label, i) =>
                    <Text key={label} style={{ width: columns[i], fontWeight: 700, fontSize: 9 }}>{label}</Text>)}
            </View>
        </View>
    );

    const { row } = block;
    const percent = row.initial ? Math.min(100, Math.round(100 * row.quantity / row.initial)) : null;
    const tone = row.urgency === "expired" ? danger : row.urgency === "soon" ? warning : null;
    return (
        <View style={{ ...horizontal, height: block.height, paddingHorizontal: 8, borderBottom: "0.5 solid " + rule }}>
            <View style={{ width: columns[0], flexDirection: "row", alignItems: "center" }}>
                {options.checks && <View style={{ width: 12, height: 12, border: "0.9 solid " + navy, marginRight: 5 }} />}
                <View>
                    <Text style={{ fontWeight: 700, fontSize: compact ? 9 : 10 }}>{block.lines.join("\n")}</Text>
                    {!!block.caption.length && <Text style={{ fontSize: 8, color: muted, marginTop: 2 }}>{block.caption.join("\n")}</Text>}
                </View>
            </View>
            <Text style={{ width: columns[1], fontSize: 9 }}>
                {row.initial ? row.quantity + " / " + row.initial + (row.originRecorded ? "" : "*") : "× " + row.quantity}
            </Text>
            <View style={{ width: columns[2], alignItems: "flex-start" }}>
                {percent !== null && !compact ? (
                    <View style={{ width: 83, height: 6, backgroundColor: soft, borderRadius: 3 }}>
                        <View style={{ width: percent + "%", height: 6, backgroundColor: blue, borderRadius: 3 }} />
                    </View>
                ) : (
                    <Text style={{ fontSize: compact ? 9 : 8, fontWeight: 700, borderRadius: 9, padding: compact ? 0 : 4,
                        ...(row.state && !compact ? tones[row.state] : {}) }}>
                        {percent !== null ? percent + " %" : row.state ? states[row.state] : "Non renseigné"}
                    </Text>
                )}
            </View>
            <View style={{ width: columns[3], alignItems: "flex-start" }}>
                {compact && row.expiry ? (
                    <Text style={{ fontSize: 9, color: navy }}>
                        {row.expiry.split("-").reverse().join("/")}
                        {tone && <Text style={{ fontWeight: 700 }}>{"  ·  "}
                            {row.urgency === "expired" ? "Dépassée" : expiryLabel(row.expiry, today)}
                        </Text>}
                    </Text>
                ) : (
                    <>
                        <Text style={{ fontSize: 9, fontWeight: tone ? 700 : 400, color: tone?.color ?? navy }}>
                            {row.expiry ? date.format(Date.parse(row.expiry)) : "Sans date"}
                        </Text>
                        {tone && row.expiry && <Text style={{ fontSize: 8, color: tone.color }}>{expiryLabel(row.expiry, today)}</Text>}
                    </>
                )}
            </View>
        </View>
    );
}

// The browser decodes the existing ICO; the PDF renderer accepts PNG.
async function logoPng() {
    const image = new window.Image();
    image.src = logo;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return canvas.toDataURL("image/png");
}

export async function createInventoryPdf(data: FridgeExportData, house: string) {
    if (!data.counts.rows) throw new Error("Inventaire vide");
    const [icon, normal, strong] = await Promise.all([
        logoPng(), new FontFace("Inventory", `url("${regular}")`).load(),
        new FontFace("Inventory", `url("${bold}")`, { weight: "700" }).load(),
    ]);
    document.fonts.add(normal);
    document.fonts.add(strong);
    try {
        const ctx = document.createElement("canvas").getContext("2d")!;
        const pages = inventoryPages(data, (text, size, isBold) => {
            ctx.font = (isBold ? "700 " : "400 ") + size + "px Inventory";
            return ctx.measureText(text).width;
        });
        return await pdf(
            <Document title="Inventaire des frigos" author="NestBoard" language="fr">
                {pages.map((blocks, i) => (
                    <Page key={i} size="A4" wrap={false} style={{ minHeight: 841.89, fontFamily: "Inter", color: "#202330", fontSize: 10, paddingHorizontal: 36, paddingTop: 29 }}>
                        <View style={{ ...horizontal, borderBottom: "1.5 solid " + blue, paddingBottom: 10, marginBottom: 15 }}>
                            <Image src={icon} style={{ width: 23, height: 22 }} />
                            <Text style={{ flexGrow: 1, fontWeight: 700, color: blue, fontSize: 15, marginLeft: 7 }}>NestBoard</Text>
                            <Text style={{ color: muted, fontSize: 9, maxWidth: 330, maxLines: 1 }}>{house}</Text>
                            <Text style={{ color: muted, fontSize: 9 }}>    ·    {date.format(data.today)}</Text>
                        </View>
                        {blocks.map((block, j) => (
                            <View key={j} style={{ height: block.height }}>
                                <Content data={data} block={block} />
                            </View>
                        ))}
                        <View style={{ position: "absolute", bottom: 26, left: 36, right: 36, color: muted, fontSize: 8 }}>
                            {blocks.some(b => b.kind === "row" && b.row.initial && !b.row.originRecorded) &&
                                <Text style={{ marginBottom: 5 }}>* Quantité de référence basée sur le premier relevé.</Text>}
                            <View style={{ ...horizontal, borderTop: "0.6 solid " + line, paddingTop: 7 }}>
                                <Text>NestBoard   ·   Inventaire des frigos</Text>
                                <Text>Page {i + 1} / {pages.length}</Text>
                            </View>
                        </View>
                    </Page>
                ))}
            </Document>,
        ).toBlob();
    } finally {
        document.fonts.delete(normal);
        document.fonts.delete(strong);
    }
}
