export function prepareAiRequest(
  input: string,
  selectedText: string,
  readSelection: () => string,
  readNote: () => string
) {
  const text = input.trim();
  const attachment = text.match(/^@(note|selection)(?:\s|$)/);
  const prompt = attachment ? text.slice(attachment[0].length).trimStart() : text;
  if (!prompt) return { kind: 'empty' } as const;

  const kind = attachment?.[1] ?? (selectedText ? 'selection' : undefined);
  if (!kind) return { kind: 'ready', prompt, request: prompt } as const;
  const note = kind === 'note';
  const reference = note ? readNote() : selectedText || readSelection();
  if (!note && !reference) return { kind: 'missing-selection' } as const;
  const source = note ? 'Obsidian Markdown note' : 'selected Obsidian Markdown text';
  const request = `Use the following ${source} as reference for the user's request.\n\n<${kind}>\n${reference}\n</${kind}>\n\nUser request:\n${prompt}`;
  return { kind: 'ready', prompt, request } as const;
}
