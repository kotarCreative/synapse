import { createOpencodeClient, createOpencodeServer } from "@opencode-ai/sdk"

const client = createOpencodeClient({
  baseUrl: "http://localhost:4096",
  responseStyle: "data",
})

const server = await createOpencodeServer({
  hostname: "127.0.0.1",
  port: 4096,
})

const projects = await client.project.list()
console.log(projects)
// Get current project
const currentProject = await client.project.current()

server.close()
