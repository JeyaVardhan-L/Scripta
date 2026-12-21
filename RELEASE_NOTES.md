Keeps sorting when an AI model is down.

- If the main model fails, Scripta now tries other models on the same key, in order, before giving up. On NVIDIA the list is filled in for you; you can edit it under Settings → AI.
- A model that NVIDIA reports as DEGRADED, or that answers with nothing, is skipped instead of failing the recording.
- The backup provider is still used last.
- The connection test gives reasoning models enough room to answer.
