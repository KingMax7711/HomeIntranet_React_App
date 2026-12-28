import { createStore } from "zustand/vanilla";
import { apiClient } from "~/api/apiClient";
import type { FridgeItemLite, FridgeRecap, Purchase } from "~/types/fridges";

type Inventory = {
    house_id: number | null;
    fridges: (FridgeRecap & { items: FridgeItemLite[] })[];
    pending: Purchase[];
};

type Snapshot = {
    inventory: Inventory | null;
    status: "loading" | "loaded" | "recovering" | "error";
};

// One instance per authenticated page. No browser storage shared between users.
export function createFridgeStore(houseId: number | null) {
    const store = createStore<Snapshot>(() => ({ inventory: null, status: "loading" }));
    let etag: string | null = null;
    let active = false;
    let controller: AbortController | null = null;
    let flight: Promise<void> | null = null;
    let queued = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function read(signal: AbortSignal) {
        try {
            const response = await apiClient.get<Inventory>("/fridge_items_view/synchronize", {
                signal, timeout: 10000,
                headers: etag ? { "If-None-Match": etag } : {},
                validateStatus: code => code === 200 || code === 304,
            });
            if (signal.aborted) return;
            if (response.status === 304 && store.getState().inventory) {
                if (store.getState().status !== "loaded") store.setState({ status: "loaded" });
                return;
            }
            if (response.data?.house_id !== houseId || !Array.isArray(response.data?.fridges)) {
                etag = null;
                store.setState({ inventory: null, status: "error" });
                return;
            }
            etag = response.headers.etag ?? null;
            store.setState({ inventory: response.data, status: "loaded" });
        } catch (error) {
            if (signal.aborted) return;
            const code = (error as { response?: { status?: number } })?.response?.status;
            if (code === 401 || code === 403) {
                etag = null;
                store.setState({ inventory: null, status: "error" });
            } else {
                store.setState({ status: store.getState().inventory ? "recovering" : "error" });
            }
        }
    }

    function sync(afterWrite = false): Promise<void> {
        if (!active) return Promise.resolve();
        if (flight) {
            // A read started before the write may still return the old snapshot.
            if (afterWrite) queued = true;
            return flight;
        }
        clearTimeout(timer);
        controller = new AbortController();
        const signal = controller.signal;
        flight = (async () => {
            do {
                queued = false;
                await read(signal);
            } while (!signal.aborted && queued);
        })().finally(() => {
            if (signal.aborted) return;
            flight = null;
            if (!document.hidden) {
                timer = setTimeout(() => void sync(), store.getState().status === "loaded" ? 3000 : 15000);
            }
        });
        return flight;
    }

    function start() {
        active = true;
        const resume = () => {
            clearTimeout(timer);
            if (!document.hidden) void sync();
        };
        document.addEventListener("visibilitychange", resume);
        window.addEventListener("online", resume);
        window.addEventListener("focus", resume);
        resume();
        return () => {
            active = false;
            clearTimeout(timer);
            controller?.abort();
            flight = null;
            document.removeEventListener("visibilitychange", resume);
            window.removeEventListener("online", resume);
            window.removeEventListener("focus", resume);
        };
    }

    return { store, start, refresh: () => sync(true) };
}
