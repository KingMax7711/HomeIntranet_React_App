import {
    AlignLeft, ChevronDown, Euro, FileText, Hash, LayoutGrid, MessageSquareText, RotateCcw,
    ShoppingBasket, SlidersHorizontal, Store, Tags,
} from "lucide-react";
import { ErrorNotice } from "~/components/ErrorNotice";
import { listLabel, statuses, type Options } from "./prepareShopping";
import type { useLists } from "./useShoppingExport";

type Props = {
    data: ReturnType<typeof useLists>;
    pdf: boolean;
    setPdf: (pdf: boolean) => void;
    options: Options;
    setOptions: (options: Options) => void;
    reset: () => void;
};

const flags = [
    ["quantity", "Quantités", Hash],
    ["prices", "Prix et budget estimé", Euro],
    ["comments", "Commentaires", MessageSquareText],
    ["deals", "Promotions et coupons", Tags],
] as const;
const panel = "rounded-2xl border border-base-content/10 bg-base-100 shadow-sm p-4 sm:p-5";
const title = "flex items-center gap-2 font-bold [&>svg]:text-primary";

export default function ExportSettings({ data, pdf, setPdf, options, setOptions, reset }: Props) {
    const { source, lists, selected, activeId, select } = data;
    const items = source?.items ?? [];
    const pending = items.filter(item => item.status === "pending").length;
    return (
        <div className="space-y-3 text-sm">
            <section className={panel}>
                <h3 className={title}><ShoppingBasket size={18} />Liste à exporter</h3>
                <label className="relative mt-3 flex items-center gap-3 p-3 rounded-xl border border-primary/15 bg-primary/3 focus-within:ring-2 focus-within:ring-primary">
                    <Store className="p-2 bg-primary/7 text-primary rounded-xl shrink-0" size={36} />
                    <span className="min-w-0 flex-1">
                        <strong className="block line-clamp-2 [overflow-wrap:anywhere]">{source ? listLabel(source) : "Liste n° " + selected}</strong>
                        {source && <span className="mt-1 flex items-center gap-2 text-xs">
                            <span className={source.status === "in_progress" ? "size-2 rounded-full bg-emerald-500" : "size-2 rounded-full bg-primary/60"} />
                            {statuses[source.status]} · n° {source.id}
                        </span>}
                    </span>
                    <ChevronDown className="shrink-0" size={16} />
                    <select className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base" aria-label="Liste à exporter"
                        value={selected} onChange={e => select(Number(e.target.value))}>
                        {!lists.some(list => list.id === selected) && <option value={selected}>Liste n° {selected}</option>}
                        {lists.map(list => <option key={list.id} value={list.id}>
                            {list.id === activeId ? "Actuelle" : "Terminée"} · {listLabel(list)} · n° {list.id}
                        </option>)}
                    </select>
                </label>
                {data.historyError && <ErrorNotice className="mt-2" message={data.historyError} onRetry={data.retryHistory} />}
            </section>
            <section className={panel + " space-y-4"}>
                <div className="flex items-center justify-between flex-wrap gap-1">
                    <h3 className={title}><SlidersHorizontal size={17} />Personnaliser</h3>
                    <button className="btn btn-ghost btn-sm text-primary text-xs px-1" onClick={reset}>
                        <RotateCcw size={14} />Réinitialiser
                    </button>
                </div>
                <fieldset>
                    <legend className="font-medium mb-2">Format</legend>
                    <div className="grid grid-cols-2 gap-2">
                        {[true, false].map(choice => (
                            <button key={String(choice)} aria-pressed={pdf === choice} onClick={() => setPdf(choice)}
                                className="btn h-13 bg-base-100 rounded-xl aria-pressed:bg-primary/6 aria-pressed:border-primary aria-pressed:text-primary">
                                {choice ? <><FileText size={18} />PDF</> : <><AlignLeft size={18} />Texte</>}
                            </button>
                        ))}
                    </div>
                </fieldset>
                {source?.status === "in_progress" && <fieldset>
                    <legend className="font-medium mb-2">Articles à inclure</legend>
                    <div className="grid grid-cols-2 rounded-xl bg-base-300 p-1">
                        {[false, true].map(choice => (
                            <button key={String(choice)} aria-pressed={options.remaining === choice}
                                onClick={() => setOptions({ ...options, remaining: choice })}
                                className="btn btn-ghost min-h-10 px-1 text-[13px] aria-pressed:bg-base-100 aria-pressed:text-primary aria-pressed:shadow-sm">
                                {choice ? "Restants" : "Tous"}
                                <span className="rounded-md bg-primary/7 px-1 text-xs">{choice ? pending : items.length}</span>
                            </button>
                        ))}
                    </div>
                </fieldset>}
                <label className="block font-medium">Organisation
                    <span className="relative mt-2 block">
                        <LayoutGrid className="absolute pointer-events-none z-10 left-3 top-3.5 opacity-70" size={16} />
                        <select className="select w-full rounded-xl min-h-11 pl-10" value={options.sort}
                            onChange={e => setOptions({ ...options, sort: e.target.value as Options["sort"] })}>
                            <option value="category">Par catégorie</option>
                            <option value="custom">Ordre de ma liste</option>
                            <option value="name">Ordre alphabétique</option>
                        </select>
                    </span>
                </label>
                <div className="border-t border-base-content/10 pt-4">
                    <h3 className="font-bold mb-1">Informations à afficher</h3>
                    {flags.map(([key, label, Icon]) => (
                        <label className="flex gap-2 items-center min-h-11 cursor-pointer" key={key}>
                            <Icon className="opacity-65" size={16} />{label}
                            <input type="checkbox" className="toggle toggle-sm toggle-primary ml-auto" role="switch"
                                checked={options[key]} onChange={e => setOptions({ ...options, [key]: e.target.checked })} />
                        </label>
                    ))}
                </div>
            </section>
        </div>
    );
}
