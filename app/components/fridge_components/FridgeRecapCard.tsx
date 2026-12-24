import { capitalizeAllWords } from "~/tools/formater";
import { RestockSettings } from "./RestockSettings";
import type { StockExit } from "~/types/fridges";
import { LotControls, StockMeter } from "./LotControls";
import FridgeDialog from "./FridgeDialog";
import { useEffect, useRef, useState } from "react";
import { category, expiryLabel, quickLot } from "./inventory";
import { CalendarDays, CalendarX, ChevronRight, EllipsisVertical } from "lucide-react";
import type { FridgeItemLite, FridgeRecap } from "~/types/fridges";
import FridgeProductCard from "~/components/fridge_components/FridgeProductCard";

export default function FridgeRecapCard({
    openDetails,
    onOpened,
    today,
    fridgeRecap,
    products,
    loadProducts,
    onEditProduct,
    onDeleteProduct,
    availableFridges,
    onMoveProduct,
    onExit,
}: {
    openDetails?: boolean;
    onOpened?: () => void;
    today: number;
    fridgeRecap: FridgeRecap;
    products: FridgeItemLite[];
    loadProducts: () => Promise<void>;
    onEditProduct: (fridgeId: number, item: FridgeItemLite) => Promise<FridgeItemLite | null>;
    onDeleteProduct: (fridgeId: number, item: FridgeItemLite) => Promise<boolean>;
    availableFridges: FridgeRecap[];
    onMoveProduct: (item: FridgeItemLite, newFridgeId: number) => Promise<void>;
    onExit: (event: StockExit) => void;
}) {
    const [activeProductId, setActiveProductId] = useState<number | null>(null);
    const handleEditProduct = async (item: FridgeItemLite) => {
        setActiveProductId(item.id);

        try {
            const updatedItem = await onEditProduct(fridgeRecap.fridge_id, item);
            if (!updatedItem) return;

            await loadProducts();
        } finally {
            setActiveProductId(null);
        }
    };

    const handleDeleteProduct = async (item: FridgeItemLite) => {
        setActiveProductId(item.id);

        try {
            const deleted = await onDeleteProduct(fridgeRecap.fridge_id, item);
            if (!deleted) return;

            await loadProducts();
        } finally {
            setActiveProductId(null);
        }
    };

    const [expanded, setExpanded] = useState(false);
    const target = quickLot(products, today);
    const name = capitalizeAllWords(products[0].product_name);
    const multi = products.length > 1;
    const dialog = useRef<HTMLDialogElement>(null);
    const open = () => setExpanded(true);
    useEffect(() => {
        if (openDetails) {
            setExpanded(true);
            onOpened?.();
        }
    }, [openDetails, onOpened]);
    useEffect(() => {
        if (expanded) dialog.current?.showModal();
    }, [expanded]);
    return (
        <article className="flex min-w-0 flex-col gap-3 rounded-2xl border border-base-content/10 bg-base-100 p-3 sm:p-4 shadow-sm">
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <h3 className="font-bold [overflow-wrap:anywhere]">{name}</h3>
                    <p className="text-sm text-base-content/70 [overflow-wrap:anywhere]">
                        {fridgeRecap.fridge_name}
                        {multi && ` · ${products.length} lots`}
                    </p>
                </div>
                <span className="rounded-lg bg-base-200 px-2 py-1 font-semibold tabular-nums">
                    × {products.reduce((sum, lot) => sum + lot.quantity, 0)}
                </span>
                <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`Gérer les lots de ${name}`}
                    onClick={open}
                    className="btn btn-ghost btn-circle -mr-1 -mt-1 min-h-11 min-w-11"
                >
                    <EllipsisVertical size={18} />
                </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
                {products.map((lot) => (
                    <Expiry key={lot.id} lot={lot} multi={multi} today={today} />
                ))}
            </div>
            {!target && products[0].tracking_mode === "unit" && (
                <StockMeter lot={products[0]} grouped={multi} />
            )}
            {!target && (
                <div className="flex flex-wrap justify-between gap-2">
                    <button className="btn btn-primary btn-soft min-h-11 px-3" onClick={open}>
                        Vérifier le lot
                    </button>
                    <button className="btn bg-base-100 min-h-11 px-3" onClick={open}>
                        Détails <ChevronRight size={16} />
                    </button>
                </div>
            )}
            {target && (
                <LotControls
                    grouped={multi}
                    key={target.id}
                    lot={target}
                    onExit={onExit}
                    reload={loadProducts}
                    onDetails={open}
                />
            )}
            {expanded && (
                <FridgeDialog dialog={dialog} title={name} onClose={() => setExpanded(false)}>
                    <div className="space-y-3">
                        <p className="text-sm text-base-content/75">
                            {fridgeRecap.fridge_name} · {products.length} lot{multi ? "s" : ""}
                        </p>
                        {products.map((product, index) => (
                            <section
                                key={product.id}
                                className="space-y-3 rounded-2xl bg-base-100 p-3 sm:p-4 shadow-sm border border-base-content/10"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="font-bold">
                                        Lot {index + 1} · × {product.quantity}
                                    </h3>
                                    <Expiry lot={product} today={today} multi={false} />
                                </div>
                                {multi && product.consume_first && (
                                    <span className="text-sm text-primary">En priorité</span>
                                )}
                                <LotControls
                                    lot={product}
                                    reload={loadProducts}
                                    onExit={(event) => {
                                        dialog.current?.close();
                                        onExit(event);
                                    }}
                                />
                                <FridgeProductCard
                                    item={product}
                                    onEdit={handleEditProduct}
                                    onDelete={handleDeleteProduct}
                                    onMove={onMoveProduct}
                                    availableFridges={availableFridges}
                                    isBusy={activeProductId === product.id}
                                />
                            </section>
                        ))}
                        {products[0].product_id ? (
                            <RestockSettings productId={products[0].product_id} />
                        ) : null}
                    </div>
                </FridgeDialog>
            )}
        </article>
    );
}

const tones = {
    expired: "bg-error/15 text-base-content",
    soon: "bg-warning/20 text-base-content",
    stock: "bg-success/15 text-base-content",
    undated: "bg-base-200 text-base-content/75",
};

function Expiry({ lot, today, multi }: { lot: FridgeItemLite; today: number; multi: boolean }) {
    const date = lot.expiration_date;
    const kind = category(date, today);
    const Icon = kind === "expired" ? CalendarX : CalendarDays;
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${tones[kind]}`}
        >
            <Icon size={14} aria-hidden="true" />
            {multi && `${lot.quantity} × · `}
            {date ? (
                <time dateTime={date} title={date.split("-").reverse().join("/")}>
                    {expiryLabel(date, today)}
                </time>
            ) : (
                "Sans date"
            )}
        </span>
    );
}
