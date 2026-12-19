import { Logs } from "@ubiquity-os/ubiquity-os-logger";
import { describe, expect, it, mock } from "bun:test";
import { watchUserActivity } from "../src/handlers/watch-user-activity";
import { ContextPlugin } from "../src/types/plugin-input";

const ISSUE_URL = "https://github.com/ubiquity-os-marketplace/daemon-disqualifier/issues/135";

function buildContext(eventName: string, assignees: { login: string }[]) {
  const postComment = mock(() => Promise.resolve({ id: 1 }));
  const addIssue = mock(() => Promise.resolve());
  const removeIssue = mock(() => Promise.resolve());
  const context = {
    eventName,
    logger: new Logs("debug"),
    config: {
      pullRequestRequired: true,
      followUpInterval: 86_400_000,
      negligenceThreshold: 604_800_000,
    },
    payload: {
      issue: {
        number: 135,
        html_url: ISSUE_URL,
        state: "open",
        draft: false,
        locked: false,
        labels: [{ name: "Price: 75 USD" }, { name: "Priority: 1 (Normal)" }],
        assignees,
        assignee: assignees[0] ?? null,
      },
      repository: {
        name: "daemon-disqualifier",
        html_url: "https://github.com/ubiquity-os-marketplace/daemon-disqualifier",
        owner: { login: "ubiquity-os-marketplace" },
      },
    },
    commentHandler: { postComment },
    adapters: {
      issueStore: {
        addIssue,
        removeIssue,
        hasData: mock(() => Promise.resolve(false)),
      },
    },
    octokit: {},
  } as unknown as ContextPlugin;
  return { context, postComment, addIssue, removeIssue };
}

describe("watchUserActivity reopen handling", () => {
  it("does not post a reminder notice when an issue is reopened with no assignee", async () => {
    const { context, postComment, addIssue, removeIssue } = buildContext("issues.reopened", []);

    const result = await watchUserActivity(context);

    expect(result.message).toBe("OK");
    expect(postComment).not.toHaveBeenCalled();
    expect(addIssue).not.toHaveBeenCalled();
    expect(removeIssue).toHaveBeenCalledWith(ISSUE_URL);
  });

  it("posts the reminder notice when an issue is reopened with an assignee", async () => {
    const { context, postComment, addIssue, removeIssue } = buildContext("issues.reopened", [{ login: "alice" }]);

    const result = await watchUserActivity(context);

    expect(result.message).toBe("OK");
    expect(postComment).toHaveBeenCalledTimes(1);
    expect(addIssue).toHaveBeenCalledWith(ISSUE_URL);
    expect(removeIssue).not.toHaveBeenCalled();
  });

  it("still posts the reminder notice on assignment", async () => {
    const { context, postComment, addIssue } = buildContext("issues.assigned", [{ login: "alice" }]);

    const result = await watchUserActivity(context);

    expect(result.message).toBe("OK");
    expect(postComment).toHaveBeenCalledTimes(1);
    expect(addIssue).toHaveBeenCalledWith(ISSUE_URL);
  });
});
