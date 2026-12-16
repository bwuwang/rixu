import { prepareAssistant, runAssistant } from "../../src/assistant.mjs";

const selected = {id:"openai", model:"gpt-4o", label:"OpenAI"};
const connectionId = "mock-connection";
const response = steps => ({
  model: selected.model, connectionId,
  text: steps.length ? JSON.stringify({rixu:steps}) : "模拟模型的回复"
});

// Exercise tool evaluation without enabling a local chat path in the app.
export function runTool(state, input, ...names) {
  const {command, requiredTool} = prepareAssistant(state, input, true);
  const steps = names.length ? names.map(tool => ({tool, text:command})) : [requiredTool];
  if (!steps[0]) throw new Error("测试需要明确指定工具");
  return runAssistant(state, input, {...response(steps), steps});
}

export const chatGateway = {
  info: async () => ({connectionId, models:{selected, connectionId, offline:false}}),
  reply: async ({requireLocal, tools}) => {
    if (!requireLocal) return response([]);
    const {tool, text} = tools[0].function.parameters.properties;
    return response([{tool:tool.enum[0], text:text.enum[0]}]);
  }
};
