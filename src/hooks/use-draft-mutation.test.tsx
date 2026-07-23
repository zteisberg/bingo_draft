import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDraftMutation } from "@/hooks/use-draft-mutation";

const refresh = vi.fn();
const rpc = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ rpc }),
}));

function Harness() {
  const { command, pending, error } = useDraftMutation(1, { timeoutMs: 50 });
  return (
    <div>
      <button
        type="button"
        disabled={pending !== null}
        onClick={() => command("pause", "pause_draft", { p_draft_id: "draft-1" })}
      >
        {pending ? "Saving" : "Save"}
      </button>
      {error ? <p>{error}</p> : null}
    </div>
  );
}

describe("useDraftMutation", () => {
  afterEach(cleanup);

  beforeEach(() => {
    rpc.mockReset();
    refresh.mockReset();
  });

  it("clears pending and advances the expected version after success", async () => {
    rpc
      .mockReturnValueOnce({
        abortSignal: vi.fn().mockResolvedValue({
          data: { state_version: 2 },
          error: null,
        }),
      })
      .mockReturnValueOnce({
        abortSignal: vi.fn().mockResolvedValue({
          data: { state_version: 3 },
          error: null,
        }),
      });

    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Save" });
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_expected_version: 1 });
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_expected_version: 2 });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("recovers from a thrown network failure", async () => {
    rpc.mockReturnValue({
      abortSignal: vi.fn().mockRejectedValue(new Error("network unavailable")),
    });

    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("network unavailable")).toBeVisible();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("prevents synchronous double submission", async () => {
    let resolveRequest: ((value: { data: null; error: null }) => void) | undefined;
    rpc.mockReturnValue({
      abortSignal: vi.fn().mockReturnValue(
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
      ),
    });

    render(<Harness />);
    const button = screen.getByRole("button", { name: "Save" });
    button.click();
    button.click();

    expect(rpc).toHaveBeenCalledOnce();
    resolveRequest?.({ data: null, error: null });
    await screen.findByRole("button", { name: "Save" });
  });
});
