export type PrerequisiteConfirmation = { crn: string; codes: string[] };

export type PrerequisiteDraft = { token: string; ownerId: number };

export function storePrerequisiteDraft(draft: PrerequisiteDraft, confirmations: PrerequisiteConfirmation[]) {
  window.sessionStorage.setItem(`schedule-prerequisites:${draft.token}`, JSON.stringify({ ownerId: draft.ownerId, confirmations }));
}

export function readPrerequisiteDraft(draft: PrerequisiteDraft): PrerequisiteConfirmation[] {
  try {
    const data = JSON.parse(window.sessionStorage.getItem(`schedule-prerequisites:${draft.token}`) ?? 'null');
    return data?.ownerId === draft.ownerId && Array.isArray(data.confirmations) ? data.confirmations : [];
  } catch {
    return [];
  }
}
