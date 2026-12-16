import type { KanbanSettings } from './Settings';

const profiles = {
  api: {
    key: 'api',
    urlKey: 'ai-api-url',
    envKey: 'ai-api-key-env',
    defaultUrl: 'https://api.openai.com/v1/chat/completions',
    defaultEnv: 'OPENAI_API_KEY',
  },
  ollama: {
    key: 'ollama',
    urlKey: 'ai-ollama-url',
    envKey: 'ai-ollama-key-env',
    defaultUrl: 'http://localhost:11434/api/chat',
    defaultEnv: undefined as string | undefined,
  },
} as const;

export function getAiProfile(settings: KanbanSettings) {
  const profile = settings['ai-connection'] === 'ollama' ? profiles.ollama : profiles.api;
  const url = settings[profile.urlKey];
  const envName = settings[profile.envKey];
  const savedEnvName = typeof envName === 'string' ? envName : '';
  const headerRules = settings['ai-request-headers']?.[profile.key];
  return {
    ...profile,
    url: url || profile.defaultUrl,
    savedEnvName,
    envName: savedEnvName.trim() || profile.defaultEnv,
    headerRules: headerRules ?? '',
    // Existing conversations distinguish an unset field from an explicit default.
    connection: JSON.stringify([profile.key, url, envName, headerRules]),
  };
}
