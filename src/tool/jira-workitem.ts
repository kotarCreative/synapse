import type { Tool } from "./index.ts";
import { JiraAuth } from "../auth/jira-auth.ts";
import type { Version3Models } from "jira.js";

/**
 * Arguments for fetching a Jira workitem
 */
export interface FetchJiraWorkitemArgs {
  /** The Jira issue key (e.g., "PROJ-123") */
  issueKey: string;
}

/**
 * Tool for fetching a Jira workitem by issue key
 */
export const fetchJiraWorkitemTool: Tool<FetchJiraWorkitemArgs, Version3Models.Issue> = {
  description: "Fetch a Jira workitem by issue key",

  async run(args: FetchJiraWorkitemArgs): Promise<Version3Models.Issue> {
    const client = await JiraAuth.createClient();
    if (!client) {
      throw new Error("Failed to create Jira client. Please ensure you are logged in.");
    }

    try {
      const issue = await client.issues.getIssue({
        issueIdOrKey: args.issueKey,
      });

      return issue;
    } catch (error) {
      throw new Error(`Failed to fetch Jira workitem ${args.issueKey}: ${error}`);
    }
  },
};