import PrintInventory from "./PrintInventory";
import InventoryPreview from "./InventoryPreview";
import { capitalizeAllWords } from "~/tools/formater";
import { FileDown, LayoutList, List, Refrigerator, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "~/api/apiClient";
import { inventoryFilename, prepareInventory, productCategories, type ExportOptions, type ExportFridge } from "./prepareInventory";
import FridgeDialog from "./FridgeDialog";
import { expiryLabel } from "./inventory";

type Props = {
    fridges: ExportFridge[];
    houseId: number | null;
    active: number | null;
    fromNotification: boolean;
    today: number;
    offline: boolean;
};

const formats = [
    { id: "detailed", label: "Détaillée", icon: LayoutList },
    { id: "compact", label: "Compacte", icon: List },
] as const;
const options = [
    ["summary", "Résumé et alertes"],
    ["lots", "Détail des lots"],
    ["checks", "Cases à cocher sur papier"],
] as const;
const defaults = { summary: true, lots: true, checks: false };
const choice = "flex min-h-11 items-center gap-3 cursor-pointer";
const checkbox = "checkbox checkbox-primary checkbox-sm shrink-0";
const plural = (n: number, label: string) => n + " " + label + (n > 1 ? "s" : "");

export default function FridgeExport({ fridges, houseId, active, fromNotification, today, offline }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);
    const [format, setFormat] = useState<typeof formats[number]["id"]>("detailed");
    const [filter, setFilter] = useState<ExportOptions["filter"]>("all");
    const [sort, setSort] = useState<ExportOptions["sort"]>("expiry");
    const [flags, setFlags] = useState(defaults);
    const [ids, setIds] = useState<number[] | null>(null);

    const [house, setHouse] = useState("");
    const [labels, setLabels] = useState(new Map<number, string>());
    const [catalog, setCatalog] = useState<"loading" | "ready" | "error">("loading");
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!open || offline) return;
        const controller = new AbortController();
        const config = { signal: controller.signal, timeout: 10000 };
        setCatalog("loading");
        Promise.all([
            apiClient.get<{ id: number; category_id: number | null }[]>("/products/all", config),
            apiClient.get<{ id: number; name: string }[]>("/categories/all", config),
            apiClient.get<{ id: number; name: string }>("/houses/my_house", config),
        ]).then(([products, categories, home]) => {
            if (controller.signal.aborted) return;
            if (home.data.id !== houseId) throw new Error("Maison modifiée");
            setHouse(capitalizeAllWords(home.data.name));
            setLabels(productCategories(products.data, categories.data));
            setCatalog("ready");
        }).catch(() => {
            if (!controller.signal.aborted) setCatalog("error");
        });
        return () => controller.abort();
    }, [open, offline, retry, houseId]);

    const selected = useMemo(() => open
        ? fridges.filter(f => ids === null || ids.includes(f.fridge_id))
        : [], [fridges, ids, open]);
    const all = selected.length === fridges.length;
    const report = useMemo(() => prepareInventory(
        selected, { format, filter, sort, fromNotification, ...flags }, today, labels,
    ), [selected, format, filter, sort, fromNotification, flags, today, labels]);
    const { counts } = report;

    const [preview, setPreview] = useState(false);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [file, setFile] = useState<{ report: typeof report; url: string; blob: Blob } | null>(null);
    const queue = useRef(Promise.resolve());
    const ready = open && !offline && counts.rows > 0 && catalog === "ready";
    const current = ready && file?.report === report ? file : null;

    useEffect(() => {
        setFile(null);
        setFailed(false);
        if (!ready) return;
        let cancelled = false;
        let url: string | undefined;
        // Coalesce rapid edits and never render two reports concurrently.
        const timer = window.setTimeout(() => {
            queue.current = queue.current.then(async () => {
                if (cancelled) return;
                const renderer = await import("./InventoryDocument");
                if (cancelled) return;
                const blob = await renderer.createInventoryPdf(report, house);
                if (cancelled) return;
                url = URL.createObjectURL(blob);
                setFile({ report, blob, url });
            }).catch(() => { if (!cancelled) setFailed(true); });
        }, 350);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            if (url) URL.revokeObjectURL(url);
        };
    }, [ready, report, house, attempt]);

    const message = offline ? "Synchronisation interrompue."
        : !counts.rows ? "Aucun produit à afficher."
        : catalog === "error" ? "Données indisponibles."
        : failed ? "Impossible de générer le PDF." : "Préparation du PDF…";

    function close() {
        setOpen(false);
        setHouse("");
        setLabels(new Map());
        setCatalog("loading");
    }

    function reset() {
        setFormat("detailed");
        setFilter("all");
        setSort("expiry");
        setFlags(defaults);
        setIds(null);
    }

    return (
        <>
            <button type="button" className="btn btn-sm min-h-10 btn-primary btn-soft"
                aria-haspopup="dialog" onClick={() => {
                    setIds(active === null ? null : [active]);
                    setPreview(false);
                    setOpen(true);
                    dialog.current?.showModal();
                }}>
                <FileDown size={17} /> Exporter
            </button>
            <FridgeDialog wide dialog={dialog} title="Exporter mes frigos" onClose={close}>
                {open && (
                    <div className="grid h-[calc(88dvh-7rem)] grid-rows-[minmax(0,1fr)_auto] gap-3 lg:grid-cols-[21rem_minmax(0,1fr)]">
                        <div className={`${preview ? "hidden" : "block"} lg:block space-y-3 min-w-0 overflow-y-auto overscroll-contain lg:pr-2`}>
                            {fromNotification && (
                                <p className="rounded-xl bg-primary/10 p-3 text-sm">
                                    Seuls les lots de la notification sont inclus. Pour tout exporter,
                                    ferme cette fenêtre et choisis « Voir tout le stock ».
                                </p>
                            )}
                            <div className="divide-y divide-base-content/10 rounded-2xl bg-base-100 px-4 shadow-sm">
                                <section className="py-4">
                                    <h3 className="font-semibold mb-3">Présentation</h3>
                                    <div role="group" aria-label="Présentation" className="grid grid-cols-2 gap-2">
                                        {formats.map(({ id, label, icon: Icon }) => (
                                            <button key={id} type="button" aria-pressed={format === id}
                                                className="btn bg-base-100 min-h-12 h-auto py-2 px-1 text-sm aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                                                onClick={() => setFormat(id)}>
                                                <Icon size={17} /> {label}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="mt-2 text-sm opacity-75">
                                        {format === "detailed" ? "Catégories, états et barres de stock."
                                            : "Sans aplats de couleur, avec des pourcentages à la place des barres."}
                                    </p>
                                </section>
                                <section className="py-3">
                                    <h3 className="flex items-center gap-2 font-semibold">
                                        <Refrigerator size={18} className="text-primary" /> Frigos à inclure
                                    </h3>
                                    <label className={choice}>
                                        <input type="checkbox" className={checkbox} checked={all}
                                            ref={el => { if (el) el.indeterminate = !all && selected.length > 0; }}
                                            onChange={e => setIds(e.target.checked ? null : [])} />
                                        <strong>Tous les frigos</strong>
                                    </label>
                                    {fridges.map(f => (
                                        <label key={f.fridge_id} className={choice}>
                                            <input type="checkbox" className={checkbox}
                                                checked={selected.includes(f)}
                                                onChange={e => setIds(e.target.checked
                                                    ? [...selected.map(s => s.fridge_id), f.fridge_id]
                                                    : selected.filter(s => s !== f).map(s => s.fridge_id))} />
                                            <span className="min-w-0 flex-1">{f.fridge_name}</span>
                                            <span className="text-xs opacity-70">{plural(f.items.length, "lot")}</span>
                                        </label>
                                    ))}
                                </section>
                                <section className="py-3">
                                    <h3 className="flex items-center gap-2 font-semibold mb-3">
                                        <SlidersHorizontal size={18} className="text-primary" /> Contenu
                                    </h3>
                                    <div className="grid gap-3 sm:max-lg:grid-cols-2 text-sm mb-2">
                                        <label>Produits à inclure
                                            <select className="select w-full mt-1 min-h-11" value={filter}
                                                onChange={e => setFilter(e.target.value as ExportOptions["filter"])}>
                                                <option value="all">Tous les produits</option>
                                                <option value="soon">Sous 3 jours</option>
                                                <option value="expired">Date dépassée</option>
                                            </select>
                                        </label>
                                        <label>Trier par
                                            <select className="select w-full mt-1 min-h-11" value={sort}
                                                onChange={e => setSort(e.target.value as ExportOptions["sort"])}>
                                                <option value="expiry">Date de péremption</option>
                                                <option value="category">Catégorie</option>
                                                <option value="name">Ordre alphabétique</option>
                                            </select>
                                        </label>
                                    </div>
                                    {options.map(([key, label]) => (
                                        <label className={choice} key={key}>
                                            <input className={checkbox} type="checkbox" checked={flags[key]}
                                                onChange={e => setFlags({ ...flags, [key]: e.target.checked })} />
                                            {label}
                                        </label>
                                    ))}
                                </section>
                            </div>
                            {!offline && catalog === "error" && (
                                <div role="alert" className="flex items-center justify-between flex-wrap gap-2 text-sm">
                                    Données indisponibles.
                                    <button type="button" className="btn btn-sm min-h-11" onClick={() => setRetry(n => n + 1)}>
                                        Réessayer
                                    </button>
                                </div>
                            )}
                            {!offline && catalog === "loading" && <p className="text-sm">Chargement des données…</p>}
                            {counts.rows > 0 && (sort !== "category" || catalog === "ready") && (
                                <details className="rounded-2xl bg-base-100 px-4 text-sm">
                                    <summary className="py-3 cursor-pointer font-semibold">
                                        Vérifier la sélection · {plural(counts.rows, "ligne")}
                                    </summary>
                                    {report.sections.map(section => (
                                        <div key={section.id} className="pb-3">
                                            <h4 className="text-primary font-semibold">{section.name}</h4>
                                            <ul className="divide-y divide-base-content/10">
                                                {section.rows.map(row => (
                                                    <li key={row.id} className="py-2">
                                                        <div className="flex justify-between gap-2">
                                                            <span>{row.name}</span>
                                                            <strong className="shrink-0">× {row.quantity}</strong>
                                                        </div>
                                                        <p className="text-xs opacity-75">
                                                            {catalog === "ready" && (row.category ?? "Sans catégorie") + " · "}
                                                            {row.lotCount > 1 && plural(row.lotCount, "lot") + " · "}
                                                            {expiryLabel(row.expiry, today)}
                                                        </p>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    ))}
                                </details>
                            )}
                            <div className="sticky bottom-0 bg-base-200 py-2 space-y-2">
                                {offline && <p role="alert" className="text-sm">Synchronisation interrompue. Le stock peut avoir changé.</p>}
                                <p role="status" className="rounded-xl bg-primary/10 text-primary p-3 text-center font-semibold text-sm">
                                    {!selected.length ? "Sélectionne au moins un frigo."
                                        : !counts.lots ? "Aucun produit dans cette sélection."
                                        : [plural(counts.fridges, "frigo"), plural(counts.products, "produit"),
                                            plural(counts.lots, "lot")].join(" · ")}
                                </p>
                                <button type="button" className="btn btn-ghost w-full min-h-11" onClick={reset}>Réinitialiser</button>
                            </div>
                        </div>
                        <div className={`${preview ? "block" : "hidden"} lg:block min-w-0 min-h-0 h-full`}>
                            {current ? <InventoryPreview key={current.url} blob={current.blob} /> : (
                                <div className="h-full flex flex-col gap-3 justify-center items-center rounded-2xl bg-base-100 p-4 text-center">
                                    {ready && !failed && <span className="loading loading-spinner text-primary" />}
                                    <p role="status">{message}</p>
                                </div>
                            )}
                        </div>
                        <div className="lg:col-span-2 flex flex-wrap items-center justify-between gap-2">
                            <button type="button" className="btn min-h-11 lg:hidden" onClick={() => setPreview(!preview)}>
                                {preview ? "Réglages" : "Aperçu"}
                            </button>
                            {failed && ready && (
                                <button type="button" className="btn min-h-11" onClick={() => setAttempt(n => n + 1)}>Réessayer</button>
                            )}
                            {current ? (
                                <>
                                    <PrintInventory key={current.url} url={current.url} />
                                    <a className="btn btn-primary min-h-11 flex-1 lg:flex-none px-2"
                                        aria-label="Télécharger le PDF" href={current.url} download={inventoryFilename(report)}>
                                        <FileDown size={17} /> Télécharger<span className="hidden sm:inline">le PDF</span>
                                    </a>
                                </>
                            ) : (
                                <span className="text-sm flex-1 text-right" role="status">{message}</span>
                            )}
                        </div>
                    </div>
                )}
            </FridgeDialog>
        </>
    );
}
