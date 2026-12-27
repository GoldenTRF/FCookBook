// Router location state between the «Группы» list and the group page (docs/ui-specs/groups-page.md UI-019, UI-033). Both
// kinds are consumed once and then cleared with a replace, like the create dialog's state (create-recipe-navigation.ts).

/** The group page path. */
export const groupPath = (id: string) => `/groups/${id}`;

/** Folder menu «Переименовать»: the group page opens with its title in edit mode (groups-page-v2 UI-019). */
export const groupRenameState = { renameGroup: true } as const;

export function isGroupRenameRequest(state: unknown): boolean {
    return typeof state === 'object' && state !== null && 'renameGroup' in state && state.renameGroup === true;
}

/** A success toast for the «Группы» list, e.g. after deleting a group on its page (UI-033). */
export function groupNoticeState(notice: string) {
    return { groupNotice: notice };
}

export function groupNotice(state: unknown): string | undefined {
    return typeof state === 'object' && state !== null && 'groupNotice' in state && typeof state.groupNotice === 'string'
        ? state.groupNotice : undefined;
}
