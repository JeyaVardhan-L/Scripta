/** Step-by-step key guides shown in Settings → AI → "How to get a key". Plain data so it can be tested. */
export interface ProviderGuide {
  id: string;
  name: string;
  /** one line: what it costs and what it is good for */
  summary: string;
  site: string;
  siteLabel: string;
  baseUrl: string;
  model: string;
  steps: string[];
}

export const PROVIDER_GUIDES: ProviderGuide[] = [
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    summary: 'Free to start. Many models behind one key, which makes it the best main provider.',
    site: 'https://build.nvidia.com',
    siteLabel: 'Open build.nvidia.com',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    model: 'nvidia/nemotron-3-ultra-550b-a55b',
    steps: [
      'Open build.nvidia.com and tap Login. Create a free NVIDIA account with your email and confirm it from the email NVIDIA sends.',
      'NVIDIA may ask you to verify a phone number the first time. This is normal for the free tier.',
      'Open any model from the list, for example the first one under "Models".',
      'Tap "Get API Key" (on some pages it is "Build with this NIM" and then "Generate API Key"). Tap "Generate Key".',
      'Copy the key. It begins with the letters nvapi and a dash. Copy all of it, with no spaces before or after.',
      'In Scripta: Settings → AI provider, tap the NVIDIA NIM preset, paste the key under API key, tap Test connection, then Save.',
      'The key is shown once. If you lose it, generate a new one and replace it in the app.',
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    summary: 'Free tier with daily limits. Very fast. A good backup because it is a different company from NVIDIA.',
    site: 'https://console.groq.com/keys',
    siteLabel: 'Open console.groq.com',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    steps: [
      'Open console.groq.com and sign up with Google, GitHub or your email.',
      'Open the API Keys page from the menu on the left (or use the button below).',
      'Tap "Create API Key", give it any name such as "Scripta", and tap Submit.',
      'Copy the key right away. It starts with gsk_ and is shown only once.',
      'In Scripta: Settings → AI provider, scroll to Backup provider, tap the Groq preset, paste the key, tap Test connection, then Save.',
      'If Groq says you hit a limit, wait a few minutes. Scripta keeps the recording and tries again later.',
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    summary: 'One key for hundreds of models from many companies. Models whose name ends in :free cost nothing.',
    site: 'https://openrouter.ai/settings/keys',
    siteLabel: 'Open openrouter.ai',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemma-4-31b-it:free',
    steps: [
      'Open openrouter.ai and tap Sign In. Sign up with Google, GitHub or your email.',
      'Open Settings → Keys (or use the button below) and tap "Create Key".',
      'Name it "Scripta". Leave the credit limit empty or set a small one, then tap Create.',
      'Copy the key. It starts with sk-or- and is shown only once.',
      'In Scripta: Settings → AI provider, tap the OpenRouter preset, paste the key, tap Test connection, then Save.',
      'Free models change from time to time. To pick another, open openrouter.ai/models, filter by "Free", and paste the model name into the Model field. A name that ends in :free is free to use.',
      'Free models have a daily request limit. You do not need to add money to use them.',
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    summary:
      'Free tier with a Google account. Reliable, and Google runs it, so it fails at different times than NVIDIA.',
    site: 'https://aistudio.google.com/apikey',
    siteLabel: 'Open Google AI Studio',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    steps: [
      'Open aistudio.google.com/apikey and sign in with any Google account.',
      'Accept the terms if it asks.',
      'Tap "Create API key". If it asks for a project, choose "Create API key in new project".',
      'Copy the key. It starts with AIza.',
      'In Scripta: Settings → AI provider, tap the Gemini preset, paste the key, tap Test connection, then Save.',
      'Free-tier requests may be used by Google to improve its products. If that matters to you, choose Groq or NVIDIA instead.',
    ],
  },
];

export const KEY_TROUBLESHOOTING: { problem: string; meaning: string }[] = [
  {
    problem: 'API key rejected (HTTP 401 or 403)',
    meaning:
      'The key is wrong, was cut off when copied, or was deleted. Make a new key and paste it again. Check there is no space at the start or end.',
  },
  {
    problem: 'HTTP 400 with DEGRADED, or "model not found" (404)',
    meaning:
      'Your key is fine. That one model is down or was retired on the provider’s side. Scripta tries your other models next. You can also pick another model name in the Model field.',
  },
  {
    problem: 'HTTP 429, or "rate limit"',
    meaning: 'You used up the free allowance for now. Wait, or add a second provider as backup so work continues.',
  },
  {
    problem: '"Network error" or "timed out"',
    meaning: 'No internet, or the provider is slow. Recordings wait in the queue and retry by themselves.',
  },
  {
    problem: '"Response had no message content"',
    meaning:
      'The model spent its whole answer thinking. Choose a different model, or leave it: Scripta tries your other models automatically.',
  },
];
