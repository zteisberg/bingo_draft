export function draftErrorMessage(error: unknown) {
  const message =
    typeof error === "object" && error && "message" in error
      ? String(error.message)
      : "The draft command failed.";

  if (message.includes("stale_state")) {
    return "The board changed before your action completed. It has been refreshed; please try again.";
  }
  if (message.includes("not_authorized")) {
    return "You are not allowed to perform that action.";
  }
  if (message.includes("draft_not_live")) {
    return "The draft is not currently live.";
  }
  if (message.includes("member_unavailable")) {
    return "That player is no longer available.";
  }
  return message;
}
