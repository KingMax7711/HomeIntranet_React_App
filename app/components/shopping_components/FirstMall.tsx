import { Store } from "lucide-react";

export default function FirstMall({ onAdd }: { onAdd: () => void }) {
    return (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
            <div className="flex min-w-0 flex-1 basis-60 items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Store size={21} aria-hidden="true" />
                </span>
                <div>
                    <h3 className="font-semibold">Où fais-tu tes courses ?</h3>
                    <p className="mt-1 text-sm opacity-75">
                        Ajoute ton premier magasin pour préparer ta liste. Toute la maison pourra le retrouver.
                    </p>
                </div>
            </div>
            <button type="button" className="btn btn-primary min-h-11 w-full sm:w-auto" onClick={onAdd}>
                Ajouter un magasin
            </button>
        </div>
    );
}
