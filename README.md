# Synapse

Synapse is a TUI for managing agents that can automatically complete JIRA workitems using multiple LLMs and testing the results to propose the best option to submit in a pull request. Start new tasks from a JIRA workitem number or just by describing what you want to achieve.

## How it works
Synapse uses git worktrees to separate tasks into isolated environments. It then starts an opencode server to handle all the agent management and LLM interactions. You can then review the proposed changes from the selected models and submit the best option in a pull request. There is also support for Synapse to choose the best option and automatically create the pull request when it feels that it is ready for human review.

## Features
- Start new tasks from a JIRA workitem number or by describing what you want to achieve.
- Use multiple LLMs to propose changes and test the results.
- Review proposed changes and submit the best option in a pull request.

