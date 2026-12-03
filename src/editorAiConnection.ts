import { TFile, type Vault, normalizePath } from 'obsidian';

import type { KanbanSettings } from './Settings';
import { t } from './lang/helpers';

export const defaultAiKeyEnv = 'OPENAI_API_KEY';
export const defaultAiUrl = 'https://api.openai.com/v1/chat/completions';

export const defaultOllamaUrl = 'http://localhost:11434/api/chat';
export const defaultAiSystemPrompt = `Reply in the user's language unless the request calls for another language.
When replying in Korean, use natural, polite Korean.

For direct questions, lead with the answer. For drafts, rewrites, summaries,
and translations, provide the requested text without a preamble unless the
user asks for one. Follow any requested format, length, or tone.

Keep simple answers to 1–3 sentences. Add context, reasoning, or next steps
when they help. Use headings, lists, and bold text when they improve readability.

Avoid generic praise, exaggerated enthusiasm, decorative symbols, and
repetition. Add emojis only when requested.`;

export function getAiHistoryTurns(settings: KanbanSettings) {
  const turns = settings['ai-history-turns'];
  return typeof turns === 'number' && Number.isSafeInteger(turns) && turns > 0 ? turns : 5;
}

export async function getAiSystemPrompt(vault: Vault, settings: KanbanSettings) {
  const sections = await Promise.all(
    [
      ['Rules', settings['ai-rule-paths']],
      ['Skills', settings['ai-skill-paths']],
    ].map(async ([title, paths]) => {
      const files = (paths ?? '')
        .split(/\r?\n/)
        .map((path) => path.trim())
        .filter(Boolean);
      const contents = await Promise.all(
        files.map(async (path) => {
          const file = vault.getAbstractFileByPath(normalizePath(path));
          if (!(file instanceof TFile) || file.extension.toLowerCase() !== 'md') {
            throw new Error(`${t('Instruction Markdown file not found in the vault.')} ${path}`);
          }
          const content = (await vault.read(file)).trim();
          return content ? `### ${file.path}\n\n${content}` : '';
        })
      );
      const content = contents.filter(Boolean).join('\n\n');
      return content ? `## ${title}\n\n${content}` : '';
    })
  );
  const instructions = settings['ai-system-prompt'] ?? defaultAiSystemPrompt;
  return [instructions.trim(), ...sections].filter(Boolean).join('\n\n');
}

export function aiProfileKey(settings: KanbanSettings) {
  return settings['ai-connection'] === 'ollama' ? 'ollama' : 'api';
}

function apiConnection(settings: KanbanSettings, chat: boolean) {
  const ollama = aiProfileKey(settings) === 'ollama';
  const url = new URL(
    ollama ? settings['ai-ollama-url'] || defaultOllamaUrl : settings['ai-api-url'] || defaultAiUrl
  );
  if (!['http:', 'https:'].includes(url.protocol))
    throw new Error('Expected an HTTP or HTTPS API endpoint');
  const transport: typeof import('http') = window.require(
    url.protocol === 'https:' ? 'https' : 'http'
  );
  const http: { validateHeaderValue(name: string, value: string): void } = window.require('http');
  const headers: Record<string, string> = Object.create(null);
  headers.accept = chat
    ? ollama
      ? 'application/x-ndjson'
      : 'text/event-stream'
    : 'application/json';
  if (chat) headers['content-type'] = 'application/json';

  const rules = settings['ai-request-headers']?.[aiProfileKey(settings)] ?? '';
  const env = window.require('process').env;
  const readEnv = (name: string) => {
    const value = env[name];
    if (!value) throw new Error('Missing environment variable: ' + name);
    return value;
  };
  let customAuthorization = false;
  for (const [index, line] of rules.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const separator = line.indexOf(':');
    const name = line.slice(0, separator).trim().toLowerCase();
    if (separator < 1 || !/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name)) {
      throw new Error(t('Invalid request header on line') + ' ' + (index + 1));
    }
    if (name === 'authorization') customAuthorization = true;
    const template = line.slice(separator + 1).trim();
    if (!template) {
      delete headers[name];
      continue;
    }
    const value = template.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, variable) =>
      readEnv(variable)
    );
    try {
      http.validateHeaderValue(name, value);
    } catch {
      throw new Error(t('Invalid request header on line') + ' ' + (index + 1));
    }
    headers[name] = value;
  }
  if (!customAuthorization) {
    const envName = ollama
      ? settings['ai-ollama-key-env']?.trim()
      : settings['ai-api-key-env']?.trim() || defaultAiKeyEnv;
    if (envName) headers.authorization = 'Bearer ' + readEnv(envName);
  }
  return { ollama, url, transport, headers };
}

export interface ApiModel {
  id: string;
  efforts: string[];
}

export function listApiModels(settings: KanbanSettings, signal: AbortSignal): Promise<ApiModel[]> {
  const { ollama, url, transport, headers } = apiConnection(settings, false);
  const suffix = ollama ? /\/api\/chat\/?$/ : /\/chat\/completions\/?$/;
  if (!suffix.test(url.pathname)) throw new Error('Unexpected chat endpoint path');
  url.pathname = url.pathname.replace(suffix, ollama ? '/api/tags' : '/models');
  return new Promise((resolve, reject) => {
    const request = transport.get(url, { headers }, async (response) => {
      try {
        if (response.statusCode < 200 || response.statusCode >= 300)
          throw new Error('HTTP ' + response.statusCode);
        response.setEncoding('utf8');
        let body = '';
        for await (const chunk of response) body += chunk;
        const listing = JSON.parse(body);
        const data = ollama ? listing.models : listing.data;
        if (!Array.isArray(data)) throw new Error('Invalid model list');
        const models: ApiModel[] = [];
        for (const entry of data) {
          const id = ollama ? entry?.name : entry?.id;
          if (typeof id !== 'string' || !id) continue;
          const values =
            entry.supported_reasoning_efforts ??
            entry.reasoning_efforts ??
            entry.supported_reasoning_levels;
          const efforts = Array.isArray(values)
            ? values
                .map((v) => (typeof v === 'string' ? v : v?.effort))
                .filter((v) => typeof v === 'string' && v)
            : [];
          models.push({ id, efforts });
        }
        resolve(models);
      } catch (error) {
        reject(error);
      } finally {
        request.destroy();
      }
    });
    const abort = () => request.destroy(new Error('Request cancelled'));
    request.on('error', reject);
    request.on('close', () => signal.removeEventListener('abort', abort));
    signal.addEventListener('abort', abort);
    if (signal.aborted) abort();
  });
}

export interface AiMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function streamAi(
  settings: KanbanSettings,
  prompt: string,
  onText: (text: string) => void,
  onDone: (error?: Error) => void,
  {
    history = [],
    systemPrompt = '',
  }: { history?: readonly AiMessage[]; systemPrompt?: string } = {}
) {
  const { model, effort } = settings['ai-profiles']?.[aiProfileKey(settings)] ?? {};
  if (!model) throw new Error('API model required');
  const { ollama, url, transport, headers } = apiConnection(settings, true);
  const readline: typeof import('readline') = window.require('readline');
  let finished = false;
  const finish = (error?: Error) => {
    if (finished) return;
    finished = true;
    request.destroy();
    onDone(error);
  };
  const request = transport.request(
    url,
    {
      method: 'POST',
      headers,
    },
    async (response) => {
      try {
        if (response.statusCode < 200 || response.statusCode >= 300)
          throw new Error('HTTP ' + response.statusCode + ' ' + response.statusMessage);
        const lines = readline.createInterface({ input: response, crlfDelay: Infinity });
        let data: string[] = [];
        let completed = false;
        for await (const line of lines) {
          if (finished) return;
          if (ollama) {
            if (!line.trim()) continue;
            const event = JSON.parse(line);
            if (event.error) throw new Error(event.error);
            if (typeof event.message?.content === 'string') onText(event.message.content);
            if (event.done) {
              completed = true;
              break;
            }
            continue;
          }
          if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
          if (line || !data.length) continue;
          const payload = data.join('\n');
          data = [];
          if (payload === '[DONE]') {
            completed = true;
            break;
          }
          const event = JSON.parse(payload);
          if (event.error) throw new Error(event.error.message || 'API request failed');
          const choice = event.choices?.[0];
          if (typeof choice?.delta?.content === 'string') onText(choice.delta.content);
          if (choice?.finish_reason) completed = true;
        }
        if (!completed && !finished) throw new Error('Incomplete API stream');
        finish();
      } catch (error) {
        finish(error);
      }
    }
  );
  request.on('error', finish);
  request.setTimeout(120000, () => finish(new Error('API request timed out')));
  request.end(
    JSON.stringify({
      model,
      stream: true,
      reasoning_effort: ollama ? undefined : effort || undefined,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...history,
        { role: 'user', content: prompt },
      ],
    })
  );
  return () => {
    finished = true;
    request.destroy();
  };
}
