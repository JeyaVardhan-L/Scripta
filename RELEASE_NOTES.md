Fixes failures when the AI provider has a model down.

- A model reported as DEGRADED by the provider is now treated as a temporary outage. Recordings stay queued and retry on their own, and the backup provider is used if one is set.
