import { useEffect, useRef, useState } from "react";
import { apiClient } from "~/api/apiClient";
import { apiErrorMessage } from "~/api/errors";
import type { ShoppingListRecap, ShoppingListRecapDetailed } from "~/types/shoppingHistory";
import { useShoppingListStore } from "~/stores/shopping_list";
import type { ShoppingReport, Source } from "./prepareShopping";

type SourceInfo = Pick<Source, "id" | "mall_name" | "created_at" | "closed_at">;

export function useLists(initial: Source) {
    const active = useShoppingListStore(s => s.view);
    const sync = useShoppingListStore(s => s.status);
    const [selected, select] = useState(initial.id);
    const [history, setHistory] = useState<ShoppingListRecap[]>([]);
    const [detail, setDetail] = useState<Source | null>(null);
    const [historyError, setHistoryError] = useState("");
    const [detailError, setDetailError] = useState("");
    const [retry, setRetry] = useState(0);
    const [retryDetail, setRetryDetail] = useState(0);
    const archived = initial.status === "completed" ? initial : null;
    const local = selected === active?.id ? active : selected === archived?.id ? archived : null;
    const remoteId = local ? null : selected;

    useEffect(() => {
        const controller = new AbortController();
        setHistoryError("");
        apiClient.get<ShoppingListRecap[]>("/shopping_list_history/recap_list", {
            signal: controller.signal, timeout: 10000,
        }).then(({ data }) => {
            if (!controller.signal.aborted && Array.isArray(data)) setHistory(data);
        }).catch(e => {
            if (!controller.signal.aborted) setHistoryError(apiErrorMessage(e, "Historique indisponible."));
        });
        return () => controller.abort();
    }, [retry]);

    useEffect(() => {
        setDetailError("");
        setDetail(null);
        if (!remoteId) return;
        const controller = new AbortController();
        apiClient.get<ShoppingListRecapDetailed>("/shopping_list_history/recap/" + remoteId, {
            signal: controller.signal, timeout: 10000,
        }).then(({ data }) => {
            if (controller.signal.aborted) return;
            if (data.id !== remoteId || data.status !== "completed") throw new Error();
            setDetail(data);
        }).catch(e => {
            if (!controller.signal.aborted) setDetailError(apiErrorMessage(e, "Liste indisponible."));
        });
        return () => controller.abort();
    }, [remoteId, retryDetail]);

    const unavailable = selected === active?.id && sync === "error";
    const source = unavailable ? null : local ?? (detail?.id === selected ? detail : null);
    const lists = new Map<number, SourceInfo>();
    if (active) lists.set(active.id, active);
    if (archived) lists.set(archived.id, archived);
    for (const list of history) if (!lists.has(list.id)) lists.set(list.id, list);
    if (source) lists.set(source.id, source);
    return {
        source, selected, select, lists: Array.from(lists.values()), activeId: active?.id,
        offline: selected === active?.id && sync === "recovering",
        historyError, retryHistory: () => setRetry(n => n + 1),
        detailError: unavailable ? "Impossible de vérifier les droits sur cette liste." : local ? "" : detailError,
        retryList: () => {
            if (unavailable) void useShoppingListStore.getState().ensureSync().catch(() => undefined);
            else setRetryDetail(n => n + 1);
        },
    };
}

type FileResult = { report: ShoppingReport; blob: Blob; url: string };

export function useExportFile(report: ShoppingReport | null, text: string, pdf: boolean) {
    const [result, setResult] = useState<FileResult | null>(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const queue = useRef(Promise.resolve());

    useEffect(() => {
        setResult(null);
        setFailed(false);
        if (!report?.count) return;
        let cancelled = false;
        let url: string | undefined;
        function publish(data: ShoppingReport, blob: Blob) {
            if (cancelled) return;
            url = URL.createObjectURL(blob);
            setResult({ report: data, blob, url });
        }
        const timer = window.setTimeout(() => {
            if (!pdf) {
                publish(report, new Blob([text], { type: "text/plain;charset=utf-8" }));
                return;
            }
            // Les nouveaux réglages et la synchro invalident immédiatement l'ancien fichier.
            queue.current = queue.current.then(async () => {
                if (cancelled) return;
                const { createShoppingPdf } = await import("./ShoppingDocument");
                if (!cancelled) publish(report, await createShoppingPdf(report));
            }).catch(() => { if (!cancelled) setFailed(true); });
        }, pdf ? 300 : 0);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            if (url) URL.revokeObjectURL(url);
        };
    }, [report, text, pdf, attempt]);

    const file = result && result.report === report && (result.blob.type === "application/pdf") === pdf ? result : null;
    return { file, failed: pdf && failed, retry: () => setAttempt(n => n + 1) };
}
