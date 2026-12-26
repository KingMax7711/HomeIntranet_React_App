import { ErrorNotice } from "~/components/ErrorNotice";
import { apiErrorMessage } from "~/api/errors";
import type { Route } from "./+types/home";
import type { shoppingRecap } from "~/types/shoppingRecap";
import { useAuthStore } from "../../stores/auth";
import { useState, useEffect } from "react";
import { ReleaseWelcome } from "~/components/releases/ReleaseWelcome";
import UserCard from "~/components/home_components/UserCard";
import HouseCard from "~/components/home_components/HouseCard";
import ShoppingRecapCard from "~/components/home_components/ShoppingRecapCard";
import FridgeHomeCard from "~/components/home_components/FridgeHomeCard";
import { apiClient } from "~/api/apiClient";
import axios from "axios";

export function meta({}: Route.MetaArgs) {
    return [
        { title: "NestBoard - Page d'acceuil" },
        { name: "description", content: "Page d'aceuil" },
    ];
}

export default function Home() {
    const user = useAuthStore((s) => s.user);
    const ensureSession = useAuthStore((s) => s.ensureSession);
    const [localShoppingRecap, setLocalShoppingRecap] = useState<shoppingRecap | null>(
        null,
    );
    const [houseCode, setHouseCode] = useState("");
    const [newHouseName, setNewHouseName] = useState("");
    const [houseCardError, setHouseCardError] = useState<string | null>(null);
    const [invitationCode, setInvitationCode] = useState<string | null>(null);
    const [isHouseActionLoading, setIsHouseActionLoading] = useState(false);

    const [canAnnounce, setCanAnnounce] = useState(false);
    const [retry, setRetry] = useState(0);
    const [recapError, setRecapError] = useState("");
    useEffect(() => {
        const controller = new AbortController();
        setRecapError("");
        setCanAnnounce(false);
        const fetchShoppingRecap = async () => {
            try {
                const r = await apiClient.get<shoppingRecap>(
                    "/shopping_list_view/shopping_list/recap",
                    { signal: controller.signal },
                );
                if (!controller.signal.aborted) {
                    setLocalShoppingRecap(r.data);
                    setCanAnnounce(r.data?.status === "preparation" || r.data?.status === "completed");
                }
            } catch (e) {
                if (!controller.signal.aborted) {
                    setLocalShoppingRecap(null);
                    if (axios.isAxiosError(e) && e.response?.status === 404) setCanAnnounce(true);
                    else {
                        setRecapError(apiErrorMessage(e, "Impossible de charger le résumé des courses."));
                    }
                }
            }
        };

        if (user?.house_id) {
            fetchShoppingRecap();
        } else {
            setLocalShoppingRecap(null);
        }
        return () => controller.abort();
    }, [user, user?.house_id, retry]);

    const handleJoinHouse = async () => {
        if (isHouseActionLoading) return;
        setHouseCardError(null);
        setIsHouseActionLoading(true);

        try {
            const r = await apiClient.post(`/houses/join/${houseCode}`);
            await ensureSession();
        } catch (e) {
            setHouseCardError(apiErrorMessage(e, "Impossible de rejoindre cette maison."));
        } finally {
            setIsHouseActionLoading(false);
        }
    };

    const handleCreateHouse = async () => {
        if (isHouseActionLoading) return;
        setHouseCardError(null);
        setIsHouseActionLoading(true);

        try {
            const r = await apiClient.post(`/houses/create`, {
                name: newHouseName,
            });
            await ensureSession();
        } catch (e) {
            setHouseCardError(apiErrorMessage(e, "Impossible de créer la maison."));
        } finally {
            setIsHouseActionLoading(false);
        }
    };

    const handleGenerateInvitation = async () => {
        if (isHouseActionLoading) return;
        setHouseCardError(null);
        setIsHouseActionLoading(true);

        try {
            const r = await apiClient.post(`/houses/generate_invitation_code`);
            setInvitationCode(r.data.invitation_code);
        } catch (e) {
            setHouseCardError(apiErrorMessage(e, "Impossible de générer le code d’invitation."));
        } finally {
            setIsHouseActionLoading(false);
        }
    };

    const handleLeftHouse = async () => {
        if (isHouseActionLoading) return;
        setHouseCardError(null);
        setIsHouseActionLoading(true);

        try {
            const r = await apiClient.post(`/houses/leave`);
            await ensureSession();
        } catch (e) {
            setHouseCardError(apiErrorMessage(e, "Impossible de quitter la maison."));
        } finally {
            setIsHouseActionLoading(false);
        }
    };

    return (
        <>
        <ReleaseWelcome available={!user?.house_id || canAnnounce} />
        <div className="grid md:grid-cols-3 gap-6 md:px-10 flex-1">
            <div className="order-last md:order-none flex flex-col gap-8">
                <UserCard user={user} />
                <HouseCard
                    user={user}
                    onJoinHouse={handleJoinHouse}
                    onGenerateInvitation={handleGenerateInvitation}
                    onLeftHouse={handleLeftHouse}
                    onCreateHouse={handleCreateHouse}
                    invitationCode={invitationCode}
                    isLoading={isHouseActionLoading}
                    code={houseCode}
                    onChangeCode={setHouseCode}
                    NewHousename={newHouseName}
                    onChangeName={setNewHouseName}
                    houseCardError={houseCardError}
                />
            </div>
            {recapError ? (
                <ErrorNotice message={recapError} onRetry={() => setRetry(n => n + 1)} className="self-start" />
            ) : <ShoppingRecapCard shoppingRecap={localShoppingRecap} />}
            {user && <FridgeHomeCard key={`${user.id}:${user.house_id}`} houseId={user.house_id} />}
        </div>
        </>
    );
}
