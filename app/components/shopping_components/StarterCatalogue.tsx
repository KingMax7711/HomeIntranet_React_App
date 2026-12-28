import { ErrorNotice } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import { useRef, useState } from "react";
import { normalizeSearchText, searchCatalog } from "~/tools/catalogSearch";
import { Check, ChevronDown, PackagePlus, Refrigerator, X } from "lucide-react";
import { apiClient } from "~/api/apiClient";

type Group = { code: string; label: string; fridge: boolean; items: string[]; existing: string[] };

export default function StarterCatalogue({ empty, refresh }: { empty: boolean; refresh: () => void }) {
    const modal = useRef<HTMLDialogElement>(null);
    const [groups, setGroups] = useState<Group[]>([]);
    const [selected, setSelected] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [expanded, setExpanded] = useState<string[]>([]);
    const [query, setQuery] = useState("");
    const count = selected.length;
    const term = normalizeSearchText(query);
    const searching = !!term;
    const direct = (name: string) => normalizeSearchText(name).includes(term);
    const hasDirect = groups.some(group => direct(group.label) || group.items.some(direct));
    const visible = groups.map(group => ({
        ...group,
        matches: !searching || direct(group.label) ? group.items
            : hasDirect ? group.items.filter(direct)
            : searchCatalog(group.items, query, item => [item, group.label]),
    })).filter(group => group.matches.length);

    function toggle(items: string[], checked: boolean) {
        setSelected(previous => checked ? [...new Set([...previous, ...items])]
            : previous.filter(item => !items.includes(item)));
    }

    async function open() {
        setError("");
        setMessage("");
        setSelected([]);
        modal.current?.showModal();
        setExpanded([]);
        setQuery("");
        setGroups([]);
        setBusy(true);
        try {
            const response = await apiClient.get<Group[]>("/catalogue/starter", { timeout: 10000 });
            setGroups(response.data);
        } catch (error) {
            setError(apiErrorMessage(error, "Impossible de charger les suggestions. Ferme cette fenêtre et réessaie."));
        } finally {
            setBusy(false);
        }
    }

    async function add() {
        if (busy || !count) return;
        setBusy(true);
        setError("");
        try {
            const { data } = await apiClient.post<{ added: number }>("/catalogue/starter",
                { items: selected }, { timeout: 15000 });
            setMessage(data.added === 0 ? "Ces articles sont déjà dans le catalogue." :
                data.added === 1 ? "1 article ajouté." : `${data.added} articles ajoutés.`);
            modal.current?.close();
            refresh();
        } catch (error) {
            setError(apiErrorMessage(error, "Impossible de confirmer l’ajout. Tu peux réessayer sans créer de doublons."));
        } finally {
            setBusy(false);
        }
    }

    return <>
        <div className={empty ? "my-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-4" : "mt-2 flex flex-wrap items-center gap-2"}>
            {empty && <div className="flex-1 min-w-44">
                <h3 className="font-semibold">Un coup de pouce pour démarrer ?</h3>
                <p className="text-sm opacity-75">Choisis des essentiels du quotidien ou ajoute tes propres articles.</p>
            </div>}
            <button type="button" className="btn btn-sm btn-soft btn-primary min-h-11" disabled={busy} onClick={open}>
                <PackagePlus size={17} /> {empty ? "Découvrir les essentiels" : "Ajouter des essentiels"}
            </button>
            <span role="status" className="text-sm">{message}</span>
        </div>
        <dialog ref={modal} className="modal" aria-labelledby="starter-title"
            onCancel={e => { if (busy && groups.length) e.preventDefault(); }}>
            <div className="modal-box flex max-h-[92dvh] max-w-xl flex-col gap-3 p-4 sm:p-6">
                <header className="flex items-center justify-between gap-2">
                    <h2 id="starter-title" className="text-xl font-bold">Les essentiels de la maison</h2>
                    <button className="btn btn-ghost btn-circle" aria-label="Fermer" disabled={busy && !!groups.length}
                        onClick={() => modal.current?.close()}><X size={20} /></button>
                </header>
                <p className="text-sm opacity-75">Ouvre une catégorie pour choisir tes articles. Ceux déjà présents gardent leurs réglages.</p>
                <input type="search" className="input w-full shrink-0" value={query} disabled={busy}
                    placeholder="Rechercher un article ou une catégorie…" aria-label="Rechercher un essentiel"
                    onChange={event => setQuery(event.target.value)} />
                <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain">
                    {!groups.length && busy && <p role="status">Chargement…</p>}
                    {!!groups.length && !visible.length && <p className="py-4 text-center text-sm">Aucun article trouvé.</p>}
                    {visible.map(g => {
                        const available = g.matches.filter(item => !g.existing.includes(item));
                        const checked = available.filter(item => selected.includes(item)).length;
                        const all = !!available.length && checked === available.length;
                        const show = searching || expanded.includes(g.code);
                        const action = searching ? "les résultats" : "la catégorie";
                        return <section key={g.code} className={`rounded-xl border ${checked ? "border-primary/40 bg-primary/5" : "border-base-300"}`}>
                            <div className="flex items-center px-1">
                                <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                                    <input type="checkbox" className="checkbox checkbox-primary checkbox-sm"
                                        aria-label={`${all ? "Désélectionner" : "Sélectionner"} ${action} · ${g.label}`}
                                        ref={el => { if (el) el.indeterminate = checked > 0 && !all; }}
                                        checked={all} disabled={busy || !available.length}
                                        onChange={event => toggle(available, event.target.checked)} />
                                </label>
                                <button type="button" className="flex min-h-14 flex-1 items-center gap-2 py-2 pr-2 text-left enabled:cursor-pointer"
                                    aria-expanded={show} disabled={searching}
                                    onClick={() => setExpanded(prev => show ? prev.filter(code => code !== g.code) : [...prev, g.code])}>
                                    <span className="flex-1 font-semibold">{g.label}
                                        {g.fridge && <span className="flex items-center gap-1 text-xs font-normal text-primary">
                                            <Refrigerator size={13} /> À ranger au frigo
                                        </span>}
                                    </span>
                                    <span className="text-xs tabular-nums text-primary">
                                        {available.length ? checked + " / " + available.length : "Déjà ajoutés"}
                                    </span>
                                    {!searching && <ChevronDown size={18} className={show ? "rotate-180" : ""} />}
                                </button>
                            </div>
                            {show && <div className="grid border-t border-base-300 p-1 sm:grid-cols-2">
                                {g.matches.map(item => {
                                    const exists = g.existing.includes(item);
                                    return <label key={item} className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm ${exists ? "opacity-60" : "cursor-pointer hover:bg-primary/5"}`}>
                                        <input type="checkbox" className="checkbox checkbox-primary checkbox-sm"
                                            checked={selected.includes(item)} disabled={busy || exists}
                                            onChange={event => toggle([item], event.target.checked)} />
                                        <span>{item}{exists && <small className="block">Déjà présent</small>}</span>
                                    </label>;
                                })}
                            </div>}
                        </section>;
                    })}
                </div>
                {count > 0 && <div className="flex items-center justify-between gap-2 text-sm">
                    <span role="status">{count} article{count > 1 ? "s" : ""} à ajouter</span>
                    <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setSelected([])}>Tout effacer</button>
                </div>}
                {error && <ErrorNotice message={error} />}
                <footer className="flex flex-wrap-reverse justify-end gap-2">
                    <button type="button" className="btn btn-ghost" disabled={busy && !!groups.length}
                        onClick={() => modal.current?.close()}>{empty ? "Commencer de zéro" : "Annuler"}</button>
                    <button type="button" className="btn btn-primary" disabled={busy || !count} onClick={add}>
                        <Check size={16}/> {busy && groups.length ? "Ajout…" : "Ajouter"}
                    </button>
                </footer>
            </div>
        </dialog>
    </>;
}
