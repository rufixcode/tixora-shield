# Local Qwen setup

Shield uses the Qwen3-4B Q4_K_M model from Jarvis-prototype/models. Keep the copied directory at the project root. Shield reads the stored model blob directly. It does not start the Jarvis desktop app or use its memory, logs, actions or personality.

1. Run .\Setup-AI.cmd in the project root. If llama.cpp is missing, the script offers the Windows Package Manager installation. Alternatively, put the Windows build of llama-server.exe and its companion DLLs in Jarvis-prototype/llama. You can also set SHIELD_LLAMA_SERVER in backend/.env to an absolute executable path.
2. Look for a live response to the short synthetic test. If PATH has changed, reopen PowerShell and retry. Run npm.cmd --prefix backend run ai:check to repeat the test with Shield stopped.
3. Run .\Start-Shield.cmd local and sign in. Settings shows the AI provider and status. AI Analysis offers finding explanations and prioritized remediation. Reports can draft a summary from aggregate counts. Review the text and explicitly approve the summary before exporting.
4. A nonempty SHIELD_OLLAMA_MODEL selects the previous Ollama integration. Leave it blank for Qwen via llama.cpp.

The server starts on demand on loopback port 18081 and stops after two idle minutes. Allow extra time for the first response. The default uses CPU, a 2,048-token context, one request at a time and up to 400 generated tokens. Close memory-heavy apps if loading stalls. SHIELD_GPU_LAYERS can be set with a compatible GPU build. The standalone HTML copy has no model connection. Keep the project files private. Never commit model weights or personal Jarvis files.

Official installation instructions are available at https://github.com/ggml-org/llama.vscode/wiki/Windows.
