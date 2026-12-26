export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

export function extractErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "data" in err) {
    const data = (err as { data: unknown }).data;
    if (typeof data === "string") {
      const map: Record<string, string> = {
        FORBIDDEN: "You do not have permission to perform this action.",
        UNAUTHENTICATED: "Please sign in to continue.",
        TOOL_NOT_FOUND: "This tool listing is no longer available.",
        TOOL_ON_ACTIVE_LOAN:
          "Cannot remove a tool while it is out on an approved loan. Mark it returned first.",
        TOOL_CURRENTLY_ON_LOAN:
          "This tool is currently out on an approved loan.",
        CANNOT_BORROW_OWN_TOOL: "You cannot request to borrow your own tool.",
        DUPLICATE_PENDING_REQUEST:
          "You already have an open pending request for this tool.",
        INVALID_LOAN_TRANSITION:
          "This loan status can no longer be changed that way.",
        LOAN_NOT_FOUND: "Loan record not found.",
      };
      return map[data] ?? data;
    }
  }
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}
