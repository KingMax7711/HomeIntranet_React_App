import { apiClient } from "~/api/apiClient";

export type HouseInvitation = {
    invitation_code: string;
    expires_at: string;
};

export function validInvitation(code: string) {
    return /^[A-Za-z0-9]{9}$/.test(code.trim());
}

export async function joinHouse(code: string) {
    await apiClient.post("/houses/join", { invitation_code: code.trim() });
}

export async function generateInvitation(): Promise<HouseInvitation> {
    const { data } = await apiClient.post<HouseInvitation>("/houses/generate_invitation_code");
    if (!data || !validInvitation(data.invitation_code ?? "") || !Number.isFinite(Date.parse(data.expires_at))) {
        throw new Error("Invitation indisponible");
    }
    return data;
}
