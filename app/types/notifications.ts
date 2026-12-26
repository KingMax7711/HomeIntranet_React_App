export type InboxItem = {
    id: number;
    module: string;
    type: string;
    title: string;
    message: string;
    target: string | null;
    payload: Record<string, number | number[]>;
    created_at: string;
    read_at: string | null;
};

export type UnreadCount = {
    unread_count: number;
    latest_id: number | null;
    latest_unread_id: number | null;
    toast_enabled: boolean;
};
export type InboxPage = UnreadCount & { items: InboxItem[]; has_more: boolean };
export type InboxQuery = { limit: number; offset: number; unread_only: boolean; module?: "house" | "fridge" | "shopping" | "release" };

export const digestEndpoint = "/notifications/preferences?include_schedule=true";
export type DigestSettings = {
    digest_time: string;
    "fridge.expiry": boolean;
    "fridge.expired": boolean;
};
export function isDigestTime(value: unknown): value is string {
    return typeof value === "string" && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
}
