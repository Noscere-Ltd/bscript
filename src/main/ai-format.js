// The renderer keeps one chat history for every provider. Turns are:
//   { role: 'user', content }
//   { role: 'assistant', content, toolCalls: [{ id, name, input }] }
//   { role: 'tool', results: [{ id, content, isError }] }
// Tools are { name, description, schema }. These functions turn that into
// each API's request shape, and each API's reply into { text, toolCalls }.

function toClaude(messages) {
  return messages.map((m) => {
    if (m.role === 'tool') {
      return {
        role: 'user',
        content: m.results.map((r) => ({
          type: 'tool_result', tool_use_id: r.id, content: r.content, is_error: !!r.isError
        }))
      };
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: [
          ...(m.content ? [{ type: 'text', text: m.content }] : []),
          ...m.toolCalls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.input ?? {} }))
        ]
      };
    }
    return { role: m.role, content: m.content };
  });
}

function toChatCompletions(messages) {
  return messages.flatMap((m) => {
    if (m.role === 'tool') {
      return m.results.map((r) => ({ role: 'tool', tool_call_id: r.id, content: r.content }));
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return [{
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((c) => ({
          id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) }
        }))
      }];
    }
    return [{ role: m.role, content: m.content }];
  });
}

const claudeTools = (tools) => tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }));

const chatCompletionsTools = (tools) => tools.map((t) => ({
  type: 'function', function: { name: t.name, description: t.description, parameters: t.schema }
}));

function fromClaude(result) {
  const blocks = result.content || [];
  return {
    text: blocks.filter((b) => b.type === 'text').map((b) => b.text).join(''),
    toolCalls: blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, input: b.input }))
  };
}

// arguments is a JSON string the model wrote, so it can be malformed. Such a
// call keeps input null and the renderer answers it with an error result.
function fromChatCompletions(result) {
  const message = result.choices?.[0]?.message || {};
  return {
    text: message.content || '',
    toolCalls: (message.tool_calls || []).map((c) => {
      let input = null;
      try { input = JSON.parse(c.function.arguments || '{}'); } catch { /* left null */ }
      return { id: c.id, name: c.function.name, input };
    })
  };
}

module.exports = { toClaude, toChatCompletions, claudeTools, chatCompletionsTools, fromClaude, fromChatCompletions };
