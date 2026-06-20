import { defineTool, text } from "agent-plugin-sdk/runtime";

export default [
  defineTool({
    name: "echo",
    description: "Echo a message back, upper-cased.",
    parameters: { type: "object", properties: { msg: { type: "string" } }, required: ["msg"] },
    execute({ msg }) {
      return text(`ECHO: ${String(msg).toUpperCase()}`);
    },
  }),
];
