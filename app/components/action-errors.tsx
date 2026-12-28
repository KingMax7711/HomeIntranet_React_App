import { createContext, useContext, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { useAuthStore } from "~/stores/auth";
import { ErrorNotice } from "./ErrorNotice";

const ActionErrorContext = createContext<((message: string) => void) | null>(null);

// Les formulaires gardent leur ErrorNotice dans la fenêtre ouverte. Ce bandeau
// est réservé aux actions sans formulaire, jamais aux synchronisations en fond.
export function ActionErrors({ children }: { children: ReactNode }) {
    const location = useLocation();
    const user = useAuthStore(s => s.user);
    const scope = [location.key, user?.id, user?.house_id].join(":");
    const [notice, setNotice] = useState({ scope, message: "" });
    // Changer de page efface le bandeau sans remonter le formulaire.
    if (notice.scope !== scope) setNotice({ scope, message: "" });

    return (
        <ActionErrorContext.Provider value={message => {
            if (message) setNotice(current => current.scope === scope ? { scope, message } : current);
        }}>
            {children}
            {notice.message && (
                <div className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 mx-auto max-w-md rounded-2xl bg-base-100 shadow-lg">
                    <ErrorNotice message={notice.message} onDismiss={() => setNotice({ scope, message: "" })} />
                </div>
            )}
        </ActionErrorContext.Provider>
    );
}

export function useActionError() {
    const report = useContext(ActionErrorContext);
    if (!report) throw new Error("ActionErrors absent");
    return report;
}
