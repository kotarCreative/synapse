#!/bin/bash

create_session() {
  local title="$1"
  local model="$2"
  local port=$3
  local response=$(curl -X POST http://localhost:$port/session -H "Content-Type: application/json" -d "{\"title\": \"$title\"}")
  local session_id=$(echo $response | jq -r '.id')
  if [ $? -ne 0 ] || [ -z "$session_id" ] || [ "$session_id" = "null" ]; then
    echo "Failed to create session"
    exit 1
  fi
  echo $session_id
}

get_model_provider() {
  local model="$1"
  echo $model | cut -d'/' -f1
}

get_model_id() {
  local model="$1"
  echo $model | cut -d'/' -f2
}

create_plan() {
  local session_id="$1"
  local file_name="$2"
  local port=$4


  # Get the provider id for the requested model, the model string is in the format provider/model
  local providerID=$(get_model_provider "$3")
  local modelID=$(get_model_id "$3")
  
  curl -X POST http://localhost:$port/session/$session_id/message -H "Content-Type: application/json" -d "{\"parts\": [{\"type\": \"text\", \"text\": \"Using the following details $file_name, create a plan for the work item described.\"}], \"model\": {\"providerID\": \"$providerID\", \"modelID\": \"$modelID\"}, \"agent\": \"synapse-prepper\"}"
}

attempt_fix() {
  local session_id=$1
  local file_name=$2
  local providerID=$(get_model_provider "$3")
  local modelID=$(get_model_id "$3")
  local port=$4
  curl -X POST http://localhost:$port/session/$session_id/message -H "Content-Type: application/json" -d "{\"parts\": [{\"type\": \"text\", \"text\": \"Using the details from $file_name, attempt to fix the issue.\"}], \"model\": {\"providerID\": \"$providerID\", \"modelID\": \"$modelID\"}, \"agent\": \"synapse-plan-executor\"}"
}

TICKET_KEY=$1

if [ -z "$TICKET_KEY" ]; then
  echo "Usage: jira-workitem-prepper.sh <JIRA_TICKET_KEY>"
  exit 1
fi

# Fetch ticket details from JIRA
# Assuming JIRA API credentials and URL are set in environment variables
# JIRA_API_URL, JIRA_USER, JIRA_API_TOKEN

PLAN=$(acli jira workitem view $TICKET_KEY)

# For each model in the list, run opencode to create a new branch and try to fix the issue using the model
MODELS=("github-copilot/claude-sonnet-4" "github-copilot/grok-code-fast-1")

for MODEL in "${MODELS[@]}"; do
  # Create a worktree branch for the ticket
  BRANCH_NAME="${TICKET_KEY}-${MODEL//\//-}"
  git worktree add --track -b "$BRANCH_NAME" "$BRANCH_NAME" origin/dev
  mkdir -p "$BRANCH_NAME/.synapse"
  
  cd "$BRANCH_NAME" || exit
  
  # Copy the details into the worktree's .synapse directory
  FILE_NAME=".synapse/${TICKET_KEY}-details.json"
  echo "$PLAN" > "$FILE_NAME"
  
  # Start the model in the background of the worktree, then go back out and start the next model
  (
    # Randomize the port number
    PORT=$((4096 + RANDOM % 1000))
    # Start the opencode server
    opencode serve -p $PORT -h 127.0.0.1 & SERVER_PID=$!
    sleep 5 # Give the server a moment to start

    # Start a new session for the model
    echo "Starting work on $BRANCH_NAME using model $MODEL"
    SESSION_ID=$(create_session "$TICKET_KEY - $MODEL" "$MODEL" "$PORT") 

    create_plan "$SESSION_ID" "$FILE_NAME" "$MODEL" "$PORT"
    while ! ls .synapse/*.md >/dev/null 2>&1; do sleep 1; done
    attempt_fix "$SESSION_ID" "$FILE_NAME" "$MODEL" "$PORT"
    wait $SERVER_PID
    kill $SERVER_PID
  ) &
  cd .. 
done

exit 0
