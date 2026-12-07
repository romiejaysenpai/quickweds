import type { RSVP } from '@/types/wedding';

export const GUEST_GROUP_OPTIONS = [
    { value: 'bride_family', label: "Bride's Family" },
    { value: 'groom_family', label: "Groom's Family" },
    { value: 'bride_friends', label: "Bride's Friends" },
    { value: 'groom_friends', label: "Groom's Friends" },
    { value: 'mutual', label: 'Mutual Friends' },
    { value: 'coworkers', label: 'Coworkers' },
    { value: 'vip', label: 'VIP' },
    { value: 'vendors', label: 'Vendors' },
] as const;

export type GuestGroup = string;

export const PLUS_ONE_STATUS_OPTIONS = [
    { value: 'not_invited', label: 'Not Invited' },
    { value: 'invited', label: 'Invited' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'declined', label: 'Declined' },
] as const;

export type PlusOneRsvpStatus = (typeof PLUS_ONE_STATUS_OPTIONS)[number]['value'];

export type EnhancedRSVP = RSVP & {
    rsvp_status?: string | null;
    manual_entry?: boolean | null;
    guest_group?: GuestGroup | null;
    table_assignment?: string | null;
    invitation_sent?: boolean | null;
    invitation_sent_at?: string | null;
    plus_one_allowed?: boolean | null;
    plus_one_name?: string | null;
    plus_one_email?: string | null;
    plus_one_rsvp_status?: PlusOneRsvpStatus | null;
};

export type ImportedGuestRow = {
    id?: string;
    guest_name: string;
} & Partial<{
    guest_email: string | null;
    rsvp_status: 'pending' | 'confirmed' | 'declined';
    attendance: 'Yes' | 'No' | null;
    num_guests: number;
    guest_group: GuestGroup | null;
    table_assignment: string | null;
    invitation_sent: boolean;
    invitation_sent_at: string | null;
    plus_one_allowed: boolean;
    plus_one_name: string | null;
    plus_one_email: string | null;
    plus_one_rsvp_status: PlusOneRsvpStatus;
    manual_entry: boolean;
}>;

const headerAliases: Record<string, string[]> = {
    id: ['guest id', 'id', 'rsvp id'],
    guest_name: ['guest name', 'name', 'full name', 'guest'],
    guest_email: ['guest email', 'email', 'email address'],
    rsvp_status: ['status', 'rsvp status', 'attendance status', 'response'],
    attendance: ['attendance', 'will attend'],
    num_guests: ['guests', 'party size', 'number of guests', 'guest count'],
    guest_group: ['group', 'guest group', 'side'],
    table_assignment: ['table', 'table assignment', 'table name', 'seat table'],
    invitation_sent: ['invitation sent', 'invite sent', 'sent'],
    invitation_sent_at: ['invitation sent at', 'sent at', 'invite sent at'],
    plus_one_allowed: ['plus one allowed', 'plus one', '+1 allowed'],
    plus_one_name: ['plus one name', '+1 name', 'guest companion'],
    plus_one_email: ['plus one email', '+1 email'],
    plus_one_rsvp_status: ['plus one status', '+1 status', 'companion status'],
};

export function getGuestGroupLabel(group?: string | null) {
    if (!group) return 'Ungrouped';
    return GUEST_GROUP_OPTIONS.find((option) => option.value === group)?.label || group;
}

export function getPlusOneStatusLabel(status?: string | null) {
    if (!status) return 'Not Invited';
    return PLUS_ONE_STATUS_OPTIONS.find((option) => option.value === status)?.label || status;
}

export function normalizeGuestGroup(value: string | null | undefined): GuestGroup | null {
    if (!value) return null;
    const option = GUEST_GROUP_OPTIONS.find((entry) => entry.label.toLowerCase() === value.trim().toLowerCase());
    if (option) return option.value;
    const normalized = value.trim().toLowerCase().replace(/[\s'-]+/g, '_');
    if (GUEST_GROUP_OPTIONS.some((option) => option.value === normalized)) {
        return normalized as GuestGroup;
    }
    const label = value.trim();
    return label.length <= 80 ? label : null;
}

export function normalizePlusOneStatus(value: string | null | undefined): PlusOneRsvpStatus {
    if (!value) return 'not_invited';
    const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (PLUS_ONE_STATUS_OPTIONS.some((option) => option.value === normalized)) {
        return normalized as PlusOneRsvpStatus;
    }
    return 'not_invited';
}

export function normalizeRsvpStatus(value: string | null | undefined): 'pending' | 'confirmed' | 'declined' {
    const normalized = value?.trim().toLowerCase() || '';
    if (['yes', 'confirmed', 'confirmed_manual', 'attending', 'going'].includes(normalized)) return 'confirmed';
    if (['no', 'declined', 'not attending', 'cannot attend'].includes(normalized)) return 'declined';
    return 'pending';
}

export function statusToAttendance(status: 'pending' | 'confirmed' | 'declined'): 'Yes' | 'No' | null {
    if (status === 'confirmed') return 'Yes';
    if (status === 'declined') return 'No';
    return null;
}

export function parseBoolean(value: string | null | undefined) {
    const normalized = value?.trim().toLowerCase() || '';
    return ['true', 'yes', '1', 'sent', 'y'].includes(normalized);
}

export function parseInteger(value: string | null | undefined, fallback = 1) {
    const parsed = Number.parseInt(value || '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function escapeCsvCell(value: unknown) {
    const raw = value == null ? '' : String(value);
    const safe = /^[\s]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
}

export function parseCsv(rawText: string) {
    const text = rawText.replace(/^\uFEFF/, '');
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
        const char = text[i];
        const nextChar = text[i + 1];

        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                currentCell += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
            continue;
        }

        if (char === ',' && !inQuotes) {
            currentRow.push(currentCell.trim());
            currentCell = '';
            continue;
        }

        if ((char === '\n' || char === '\r') && !inQuotes) {
            if (char === '\r' && nextChar === '\n') {
                i += 1;
            }
            currentRow.push(currentCell.trim());
            if (currentRow.some((cell) => cell.length > 0)) {
                rows.push(currentRow);
            }
            currentRow = [];
            currentCell = '';
            continue;
        }

        currentCell += char;
    }

    if (currentCell.length > 0 || currentRow.length > 0) {
        currentRow.push(currentCell.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
            rows.push(currentRow);
        }
    }

    return rows;
}

export function inferGuestImportMapping(headers: string[]) {
    const normalizedHeaders = headers.map((header) => header.trim().toLowerCase().replace(/-/g, ' '));
    const mapping: Record<string, string> = {};

    Object.entries(headerAliases).forEach(([field, aliases]) => {
        const matchIndex = normalizedHeaders.findIndex((header) => aliases.includes(header));
        if (matchIndex >= 0) {
            mapping[field] = headers[matchIndex];
        }
    });

    return mapping;
}

export function buildImportedGuestRows(headers: string[], rows: string[][], mapping: Record<string, string>) {
    const indexMap = new Map(headers.map((header, index) => [header, index]));

    return rows
        .map((row) => {
            const read = (field: string) => {
                const header = mapping[field];
                if (!header) return '';
                const index = indexMap.get(header);
                return typeof index === 'number' ? row[index] || '' : '';
            };

            const guest_name = read('guest_name').trim();
            if (!guest_name) return null;

            const explicitAttendance = read('attendance').trim();
            const status = normalizeRsvpStatus(read('rsvp_status') || explicitAttendance);
            const invitationSent = parseBoolean(read('invitation_sent'));
            const invitationSentAtRaw = read('invitation_sent_at').trim();
            const parsedGuests = Number(read('num_guests'));
            const numGuests = read('num_guests').trim() && Number.isInteger(parsedGuests) && parsedGuests >= 0 ? parsedGuests : 1;
            const plusOneName = read('plus_one_name').trim();
            const plusOneEmail = read('plus_one_email').trim();
            const plusOneAllowed = mapping.plus_one_allowed ? parseBoolean(read('plus_one_allowed')) : Boolean(plusOneName || plusOneEmail || numGuests > 1);

            const imported: Record<string, unknown> = {
                id: read('id').trim() || undefined,
                guest_name,
                guest_email: read('guest_email').trim() || null,
                rsvp_status: status,
                attendance: explicitAttendance
                    ? explicitAttendance.toLowerCase() === 'yes'
                        ? 'Yes'
                        : explicitAttendance.toLowerCase() === 'no'
                            ? 'No'
                            : statusToAttendance(status)
                    : statusToAttendance(status),
                num_guests: numGuests,
                guest_group: normalizeGuestGroup(read('guest_group')),
                table_assignment: read('table_assignment').trim() || null,
                invitation_sent: invitationSent,
                invitation_sent_at: invitationSent
                    ? invitationSentAtRaw || new Date().toISOString()
                    : null,
                plus_one_allowed: plusOneAllowed,
                plus_one_name: plusOneName || null,
                plus_one_email: plusOneEmail || null,
                plus_one_rsvp_status: normalizePlusOneStatus(read('plus_one_rsvp_status')),
                manual_entry: true,
            };
            // Skipped columns must not clear existing RSVP or planner data.
            for (const field of Object.keys(imported)) {
                if (field !== 'guest_name' && !mapping[field]) delete imported[field];
            }
            if (mapping.rsvp_status && !mapping.attendance) imported.attendance = statusToAttendance(status);
            if (mapping.attendance && !mapping.rsvp_status) imported.rsvp_status = status;
            return imported as ImportedGuestRow;
        })
        .filter((row): row is NonNullable<typeof row> => row !== null) as ImportedGuestRow[];
}

// Resolve every row before any writes. IDs are accepted only from this wedding's
// loaded records; legacy spreadsheets can match an unambiguous name/email pair.
export function planGuestImport<T extends { id: string; guest_name: string; guest_email?: string | null }>(rows: ImportedGuestRow[], existing: T[]) {
    const normalize = (value?: string | null) => (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const seen = new Set<string>();
    return rows.map((row, index) => {
        let matches;
        if (row.id) {
            matches = existing.filter((guest) => guest.id === row.id);
            if (!matches.length) throw new Error(`Row ${index + 1}: Guest ID was not found in this wedding. Use a fresh export.`);
        } else {
            matches = existing.filter((guest) => normalize(guest.guest_name) === normalize(row.guest_name)
                && (!row.guest_email || normalize(guest.guest_email) === normalize(row.guest_email)));
        }
        if (!row.id && !matches.length && existing.some((guest) => normalize(guest.guest_name) === normalize(row.guest_name))) {
            throw new Error(`Row ${index + 1}: A guest with this name already exists with different details. Use Guest IDs from a fresh export.`);
        }
        if (matches.length > 1) throw new Error(`Row ${index + 1}: Multiple guests match. Use a fresh export with Guest IDs.`);
        const match = matches[0];
        const key = match ? match.id : `new:${normalize(row.guest_name)}:${normalize(row.guest_email)}`;
        if (seen.has(key)) throw new Error(`Row ${index + 1}: The same guest appears more than once in this file.`);
        seen.add(key);
        return { row, existing: match };
    });
}
