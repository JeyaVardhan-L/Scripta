Keeps sorting when an AI model is down, and explains how to get a key.

- New screen: Settings → AI provider → "How to get a key, step by step". It walks through NVIDIA, Groq, OpenRouter and Google Gemini, with the exact settings to paste and what common errors mean.
- If the main model fails, Scripta tries other models on the same key, in order, before giving up. On NVIDIA the list is filled in for you and can be edited in Settings → AI.
- A model that NVIDIA reports as DEGRADED, or that answers with nothing, is skipped instead of failing the recording.
- The backup provider is still used last.
- The connection test gives reasoning models enough room to answer.
- With no key, recordings are kept as plain notes and sorted once a key is added.
