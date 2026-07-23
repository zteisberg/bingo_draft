export function draftErrorMessage(error: unknown) {
  const message =
    typeof error === "object" && error && "message" in error
      ? String(error.message)
      : "The draft command failed.";

  if (
    message.includes("AbortError") ||
    message.includes("TimeoutError") ||
    message.toLowerCase().includes("signal timed out")
  ) {
    return "The request took too long and was stopped. The board has been refreshed; please check the latest state and try again.";
  }
  if (message.includes("stale_state")) {
    return "The board changed before your action completed. It has been refreshed; please try again.";
  }
  if (message.includes("not_authorized")) {
    return "You are not allowed to perform that action.";
  }
  if (message.includes("captains_incomplete")) {
    return "Assign both captain accounts for every team before starting.";
  }
  if (message.includes("captain_member_unavailable")) {
    return "That RuneScape captain must be present and included in the draft pool.";
  }
  if (message.includes("captain_cannot_be_excluded")) {
    return "Remove this player as a captain before excluding them from the pool.";
  }
  if (message.includes("no_eligible_members")) {
    return "Include at least one non-captain player before starting or resuming the draft.";
  }
  if (message.includes("draft_must_be_paused")) {
    return "Pause the draft before undoing a pick.";
  }
  if (message.includes("draft_not_live")) {
    return "The draft is not currently live.";
  }
  if (message.includes("member_unavailable")) {
    return "That player is no longer available.";
  }
  if (message.includes("draft_not_found")) {
    return "This draft no longer exists.";
  }
  return message;
}
