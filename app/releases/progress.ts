export type Checkpoint = { status: "paused"; step_id: string | null } | { status: "completed" };
export type Progress = {
    release_key: string;
    status: "seen" | "paused" | "completed";
    step_id: string | null;
    revision: number;
};
type Update = { status: "seen" | "read" } | (Checkpoint & { revision: number });

export function stepNumber(steps: readonly { id: string }[], stepId: string | null) {
    // Une étape retirée du catalogue renvoie au sommaire.
    return steps.findIndex(step => step.id === stepId) + 1;
}

// Une seule écriture en vol. Un balayage rapide conserve la dernière étape demandée.
export function createProgressSync(
    request: (update: Update) => Promise<Progress>,
    restore: (progress: Progress) => void,
    report: (error: unknown | null) => void,
    initial?: Progress,
) {
    let saved = initial;
    let pending: Checkpoint | undefined;
    let busy = false;

    async function flush(refresh = false) {
        if (busy) return;
        busy = true;
        let retriedCompletion = false;
        try {
            if (!saved || refresh) {
                const state = await request({ status: saved ? "read" : "seen" });
                if (!pending && state.revision !== saved?.revision) restore(state);
                saved = state;
            }
            while (pending) {
                const target: Checkpoint = pending;
                pending = undefined;
                if (saved.status === "completed" || (saved.status === target.status &&
                    target.status === "paused" && saved.step_id === target.step_id)) continue;
                try {
                    saved = await request({ ...target, revision: saved.revision });
                    if (target.status === "paused" && saved.status === "completed") restore(saved);
                } catch (error) {
                    // Un autre appareil a enregistré un choix plus récent. Relire avant toute nouvelle écriture.
                    if (error instanceof ProgressConflict) {
                        // Une validation explicite reste prioritaire, même si une étape était en vol.
                        if (target.status === "completed") pending = target;
                        const latest = await request({ status: "read" });
                        saved = latest;
                        if (latest.status === "completed" || !pending) restore(latest);
                        else if (pending.status === "completed") {
                            if (retriedCompletion) throw error;
                            retriedCompletion = true;
                        }
                    } else {
                        pending ??= target;
                        throw error;
                    }
                }
            }
            report(null);
        } catch (error) {
            report(error);
        } finally {
            busy = false;
        }
    }

    return {
        save(target: Checkpoint) {
            if (pending?.status !== "completed") pending = target;
            return flush();
        },
        refresh: () => flush(!pending),
    };
}

export class ProgressConflict extends Error {}
