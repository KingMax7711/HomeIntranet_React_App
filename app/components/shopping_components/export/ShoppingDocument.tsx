import { Document, Image, Page, Path, Svg, Text, View, pdf } from "@react-pdf/renderer";
import { logoPng, toPng } from "../../pdf/assets";
import { foldText } from "~/tools/catalogSearch";
import basket from "~/resources/shopping-bag.svg?url";
import { countLabel, type Line, type ShoppingReport } from "./prepareShopping";

const blue = "#0c1c8c";
const muted = "#606980";
const border = "0.7 solid #dfe5f1";
const horizontal = { flexDirection: "row", alignItems: "center" } as const;
const quantity = { width: 58, textAlign: "center" } as const;
const price = { width: 79, textAlign: "right" } as const;
const colors = [
    ["#08765a", "#e4f8ef"], ["#245bac", "#e8f1ff"], ["#9a5c14", "#fff2da"], ["#784eb3", "#f3ecfd"],
];

function sectionIcon(name: string, index: number) {
    const category = foldText(name);
    if (/fruit|legume/.test(category)) return {
        tone: colors[0], path: "M12 7C1 1 1 17 7 21Q9 23 12 21Q15 23 17 21C23 17 23 1 12 7M12 7Q11 3 16 2",
    };
    if (/lait|frais|cremerie/.test(category)) return {
        tone: colors[1], path: "M9 3H15V7L17 11V21H7V11L9 7ZM9 6H15M7 13Q10 11 12 13T17 13",
    };
    if (/pain|boulanger/.test(category)) return {
        tone: colors[2], path: "M5 10C-2 4 7 1 12 3C17 1 26 4 19 10V20H5ZM9 7L8 10M13 7L12 10M17 7L16 10",
    };
    return {
        tone: colors[index % colors.length],
        path: "M3 10H21L19 20H5L3 10M2 10H22M6 10L10 4M18 10L14 4M10 14V16M14 14V16",
    };
}

function Heading({ name, index, report }: { name: string; index: number; report: ShoppingReport }) {
    const { tone: [color, backgroundColor], path } = sectionIcon(name, index);
    return (
        <View style={{ ...horizontal, paddingTop: 11, paddingBottom: 6, borderBottom: border }}>
            <View style={{ backgroundColor, padding: 5, borderRadius: 7, marginRight: 8 }}>
                <Svg width={14} height={14} viewBox="0 0 24 24">
                    <Path d={path} fill="none"
                        stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
            </View>
            <Text style={{ flex: 1, fontWeight: 700, fontSize: 13 }}>{name}</Text>
            {report.showQuantity && <Text style={{ ...quantity, fontSize: 8, color: muted }}>QTÉ</Text>}
            {report.showPrices && <Text style={{ ...price, fontSize: 8, color: muted }}>PRIX ESTIMÉ</Text>}
        </View>
    );
}

function Article({ item, showPrices }: { item: Line; showPrices: boolean }) {
    const found = item.status === "found";
    const tag = { fontSize: 8, fontWeight: 700, padding: "3 5", borderRadius: 4, marginLeft: 4 } as const;
    return (
        <View style={{ ...horizontal, paddingVertical: 6, minHeight: 31, borderBottom: border }}>
            <View style={{ width: 12, height: 12, borderRadius: 3, marginLeft: 5, marginRight: 14,
                border: found ? "1 solid #2aa988" : "1 solid #9da8be", backgroundColor: found ? "#d7f6ec" : "#ffffff" }}>
                {item.state && <Svg viewBox="0 0 12 12" width={10} height={10}>
                    <Path d={found ? "M2 6L5 9L10 3" : "M3 6H9"} stroke={found ? "#08765a" : muted}
                        strokeWidth={1.6} strokeLinecap="round" fill="none" />
                </Svg>}
            </View>
            <View style={{ flex: 1, paddingRight: 6 }}>
                <Text style={{ fontWeight: 700, color: item.state ? muted : "#161e43" }}>{item.name}</Text>
                {item.note && <Text style={{ fontSize: 9.5, marginTop: 3, color: muted }}>{item.note}</Text>}
            </View>
            {item.promo && <Text style={{ ...tag, color: "#087352", backgroundColor: "#dcf6ec" }}>Promo</Text>}
            {item.coupon && <Text style={{ ...tag, color: "#865207", backgroundColor: "#fff1d6" }}>Coupon</Text>}
            {item.state && <Text style={{ width: 68, fontSize: 9, textAlign: "right", color: found ? "#08765a" : muted }}>{item.state}</Text>}
            {item.quantity !== null && <View style={{ width: quantity.width, alignItems: "center" }}>
                <Text style={{ fontSize: 10, padding: "3 5", minWidth: 32, textAlign: "center", fontWeight: 700,
                    borderRadius: 6, backgroundColor: "#f1f3f8" }}>× {item.quantity}</Text>
            </View>}
            {showPrices && <Text style={{ ...price, fontWeight: 700 }}>{item.price || "—"}</Text>}
        </View>
    );
}

export async function createShoppingPdf(report: ShoppingReport) {
    const [icon, art] = await Promise.all([logoPng(), toPng(basket, 3)]);
    return pdf(
        <Document title="Liste de courses" author="NestBoard" language="fr">
            <Page size="A4" style={{ fontFamily: "Inter", color: "#161e43", fontSize: 10.5,
                paddingHorizontal: 36, paddingTop: 29, paddingBottom: 55 }}>
                <View fixed style={{ ...horizontal, marginBottom: 9 }}>
                    <Image src={icon} style={{ width: 22, height: 22 }} />
                    <Text style={{ fontWeight: 700, color: blue, fontSize: 15, marginLeft: 7 }}>NestBoard</Text>
                </View>
                <View wrap={false}>
                    <Image src={art} style={{ position: "absolute", right: 0, top: -49, width: 154, height: 102 }} />
                    <Text style={{ fontSize: 23, fontWeight: 700 }}>Liste de courses</Text>
                    <Text style={{ marginTop: 6, width: 355, color: muted }}>{report.label}</Text>
                    <View style={{ ...horizontal, backgroundColor: "#eef1ff", color: blue, padding: "12 14",
                        borderRadius: 9, marginTop: 15, marginBottom: 4 }}>
                        <Text style={{ fontWeight: 700, fontSize: 12 }}>{countLabel(report.count)}</Text>
                        <Text style={{ flex: 1, marginLeft: 12, color: muted }}>·  {report.description}</Text>
                        {report.showPrices && <>
                            <Text style={{ color: muted, fontSize: 10 }}>{report.totalLabel}</Text>
                            <Text style={{ marginLeft: 12, fontWeight: 700, fontSize: 14 }}>{report.total}</Text>
                        </>}
                    </View>
                </View>
                {report.sections.map(({ name, rows }, index) => (
                    <View key={name}>
                        {rows.map((item, i) => (
                            <View key={i} wrap={item.name.length + item.note.length > 700}>
                                {i === 0 && <Heading name={name} index={index} report={report} />}
                                <Article item={item} showPrices={report.showPrices} />
                            </View>
                        ))}
                    </View>
                ))}
                <View fixed style={{ ...horizontal, position: "absolute", bottom: 23, left: 36, right: 36,
                    fontSize: 8.5, color: muted, paddingTop: 9, borderTop: border }}>
                    <Text style={{ flex: 1 }}>{report.footnote || "NestBoard  ·  Liste de courses"}</Text>
                    <Text render={({ pageNumber, totalPages }) => pageNumber + " / " + totalPages} />
                </View>
            </Page>
        </Document>,
    ).toBlob();
}
