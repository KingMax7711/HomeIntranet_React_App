import { validInvitation, type HouseInvitation } from "~/api/houseInvitations";
import { ErrorNotice } from "~/components/ErrorNotice";
import { useLocation } from "react-router";
import type { HouseDetailed, User } from "~/types/domain";
import { apiClient } from "~/api/apiClient";
import { useState, useEffect } from "react";
import axios from "axios";
import { capitalizeAllWords } from "~/tools/formater";
import { House, Copy } from "lucide-react";

export default function HouseCard({
    user,
    onGenerateInvitation,
    onLeftHouse,
    onJoinHouse,
    onCreateHouse,
    invitation,
    isLoading,

    code,
    onChangeCode,
    NewHousename,
    onChangeName,
    houseCardError,
}: {
    user: User | null;
    onGenerateInvitation: () => void;
    onLeftHouse: () => void;
    onJoinHouse: () => void;
    onCreateHouse: () => void;
    invitation: HouseInvitation | null;
    isLoading: boolean;

    code: string;
    onChangeCode: (code: string) => void;
    NewHousename: string;
    onChangeName: (name: string) => void;
    houseCardError: string | null;
}) {
    const location = useLocation();
    const [house, setHouse] = useState<HouseDetailed | null>(null);
    const [retry, setRetry] = useState(0);
    const [houseStatus, setHouseStatus] = useState<
        "idle" | "loading" | "loaded" | "none" | "error"
    >("idle");

    useEffect(() => {
        if (location.hash === "#membres" && houseStatus === "loaded") {
            document.getElementById("membres")?.focus();
        }
    }, [location.key, location.hash, houseStatus]);

    useEffect(() => {
        if (!user?.house_id) {
            setHouse(null);
            setHouseStatus("idle");
            return;
        }

        const controller = new AbortController();
        setHouseStatus("loading");

        (async () => {
            try {
                const r = await apiClient.get<HouseDetailed>("/houses/my_house", {
                    signal: controller.signal,
                });
                setHouse(r.data);
                setHouseStatus("loaded");
            } catch (e) {
                if (axios.isAxiosError(e) && e.code === "ERR_CANCELED") return;

                const status = axios.isAxiosError(e) ? e.response?.status : undefined;
                if (status === 404) {
                    setHouse(null);
                    setHouseStatus("none");
                    return;
                }

                setHouse(null);
                setHouseStatus("error");
            }
        })();

        return () => controller.abort();
    }, [user?.id, user?.house_id, retry]);

    if (!user) {
        return (
            <div className="card bg-base-200 shadow">
                <div className="card-body p-4">
                    <p className="opacity-70">Aucun utilisateur connecté</p>
                </div>
            </div>
        );
    }

    if (!user.house_id) {
        return (
            <div className="card bg-base-200 shadow">
                <div className="card-body p-4">
                    <p className="opacity-70 text-center">
                        Vous n'êtes pas encore dans une maison.
                    </p>
                    <p className="opacity-70 text-center italic">
                        Rejoignez ou Créez une maison pour accéder au reste des
                        fonctionnalités.
                    </p>
                    <div className="flex flex-col md:flex-row w-full gap-4 mt-4">
                        <div className="form-control flex flex-col flex-1/2">
                            <label className="label" htmlFor="house-code">
                                <span className="label-text">Code d’invitation</span>
                            </label>
                            <input
                                type="text"
                                id="house-code"
                                autoComplete="off"
                                autoCapitalize="none"
                                autoCorrect="off"
                                spellCheck={false}
                                placeholder="9 lettres ou chiffres"
                                className="input input-bordered w-full"
                                value={code}
                                onChange={(e) => onChangeCode(e.target.value.trim())}
                            />
                        </div>
                        <div className="form-control flex flex-col flex-1/2">
                            <label className="label">
                                <span className="label-text">Nom de la maison</span>
                            </label>
                            <input
                                type="text"
                                placeholder="Entrez le nom de la maison"
                                className="input input-bordered w-full"
                                value={NewHousename}
                                onChange={(e) => onChangeName(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="flex gap-4 mt-4">
                        <button
                            className="btn btn-primary flex-1/2"
                            onClick={onJoinHouse}
                            disabled={!validInvitation(code) || isLoading}
                        >
                            {isLoading && (
                                <span className="loading loading-spinner loading-xs" />
                            )}
                            Rejoindre <span className="hidden md:block">une maison</span>
                        </button>
                        <button
                            className="btn btn-secondary flex-1/2"
                            onClick={onCreateHouse}
                            disabled={!NewHousename || isLoading}
                        >
                            {isLoading && (
                                <span className="loading loading-spinner loading-xs" />
                            )}
                            Créer une maison
                        </button>
                    </div>
                    {houseCardError && (
                        <ErrorNotice message={houseCardError} className="mt-2" />
                    )}
                </div>
            </div>
        );
    } else {
        return (
            <div className="card bg-base-200">
                <ErrorNotice className="m-4" message={houseCardError} />
                {houseStatus === "loading" && (
                    <div className="card-body p-4">
                        <p className="opacity-70 text-center">
                            Chargement de votre maison...
                        </p>
                    </div>
                )}
                {houseStatus === "error" && (
                    <div className="card-body p-4">
                        <ErrorNotice message="Impossible de charger ta maison." onRetry={() => setRetry(n => n + 1)} />
                    </div>
                )}
                {houseStatus === "loaded" && house && (
                    <div className="card-body p-4">
                        <div className="flex justify-between items-center gap-4 mb-4">
                            <h3 className="font-semibold text-lg">
                                {capitalizeAllWords(house.name)}
                            </h3>
                            <span className="text-sm opacity-70">ID: #{house.id}</span>
                        </div>
                        <h4 id="membres" tabIndex={-1} className="font-medium mb-2 scroll-mt-24 rounded focus:ring-2 focus:ring-primary">Membres</h4>
                        <ul className="list mb-4 bg-base-100 p-3 rounded-3xl max-h-48 overflow-y-auto">
                            {house.members.map((member) => (
                                <li
                                    key={member.id}
                                    className="list-row flex flex-col md:flex-row md:justify-between items-start"
                                >
                                    {capitalizeAllWords(
                                        `${member.first_name} ${member.last_name}`.trim(),
                                    ) || "Utilisateur"}{" "}
                                    {member.privileges === "owner" && (
                                        <span className="badge badge-primary badge-sm">
                                            Propriétaire
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                        <div className="flex gap-4">
                            <button
                                className="btn btn-error btn-outline flex-1/2"
                                onClick={onLeftHouse}
                                disabled={isLoading}
                            >
                                {isLoading && (
                                    <span className="loading loading-spinner loading-xs" />
                                )}
                                Quitter la maison
                            </button>
                            <button
                                className="btn btn-primary flex-1/2"
                                onClick={onGenerateInvitation}
                                disabled={isLoading}
                            >
                                {isLoading && (
                                    <span className="loading loading-spinner loading-xs" />
                                )}
                                {invitation ? "Renouveler le code" : "Générer une invitation"}
                            </button>
                        </div>
                        <p className="text-sm text-base-content/70">
                            Un code par personne, valable 24 h. Un nouveau code remplace le précédent pour toute la maison.
                        </p>
                        {invitation && (
                            <InvitationPanel key={invitation.invitation_code} invitation={invitation} />
                        )}
                    </div>
                )}
            </div>
        );
    }
}

export function InvitationPanel({ invitation }: { invitation: HouseInvitation }) {
    const [feedback, setFeedback] = useState("");
    const expires = new Date(invitation.expires_at);

    async function copy() {
        try {
            await navigator.clipboard.writeText(invitation.invitation_code);
            setFeedback("Code copié");
        } catch {
            setFeedback("Sélectionne le code pour le copier manuellement.");
        }
    }

    return (
        <div className="mt-2 rounded-2xl border border-primary/15 bg-primary/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="select-all font-mono text-lg tracking-wider text-primary">
                    {invitation.invitation_code}
                </strong>
                <button type="button" className="btn btn-sm btn-primary" onClick={copy}>
                    <Copy size={16} aria-hidden="true" /> Copier
                </button>
            </div>
            <p className="mt-2 text-sm">
                À utiliser une seule fois avant le{" "}
                <time dateTime={invitation.expires_at}>
                    {expires.toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
                </time>.
            </p>
            <p role="status" className="text-sm font-medium">{feedback}</p>
        </div>
    );
}
