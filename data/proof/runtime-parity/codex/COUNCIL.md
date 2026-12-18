# Three readings of The Watchmaker's Daughter

On 2026-12-18 a coordinator used the project-installed 5.0 candidate in a full Codex profile to open a book review on a disposable copy of the bundled demo. This was a separate test from the [no-worker exercise](TRANSCRIPT.md).

## What ran

- Codex CLI 0.171.0, GPT-6.2 Sol, high effort. The coordinator launched three fresh read-only sessions sequentially with no shared chat history. Each received only its own role instructions, a common response format, the same question about repair and chronology, and the same input text. No other reader's report was supplied. No debate ran.
- The coordinator used the installed Council helper to freeze the scope, supply text and accept each JSON chunk and final reading. The input block measured 49,575 JavaScript string units for every reader. Its SHA-256 was `a8625860837a994566194296c083aaa972368f26b26b7a0a8f7d9e305433b1ac`. The run revision was `732f36645755b8dac65107f01ca787105aa89fa816cc67e05a88f60101494dce`.
- The resulting manifest reported complete. Critic, Advocate and Editor each covered four of four draft files in a single chunk and supplied a whole-book reading. Scene 5 was undrafted. The coordinator recorded six groups of findings. No edit or author decision was applied.

## Reading the result

All three readers questioned the calendar. By Thursday the letter has been on the workbench for two days. On Friday the narrator recalls the descent as two days earlier. Check the intended day before changing the passage.

| Reading | What the reader noticed in Scene 4 |
| --- | --- |
| Strict critic | The frozen clock was previously wound tight. Check when the tension was released. Preserve the counted turns and the quiet before the wheel moves. |
| Permissive advocate | Keep the half-turn count. The long repair lets the reader feel how much work Elias has done for Petra before he knows she will come. |
| Moderate editor | Resolve the Friday cues first. Then try trimming the explicit explanation of what the repaired clock proves. The cracked face and first tick carry much of that meaning. |

These are editorial judgments. The shared model can repeat an assumption across all three readings. A challenge without an opposing vote is a qualification. The synthetic workflow fixture separately tests an explicit split and a writer who protects the passage. This was a partial, manually coordinated host exercise. Each session had a different temporary working directory and received its role and inputs on standard input. The instructions prohibited tools and the logs show no tool calls. The read-only sandbox limited writes. It did not establish a host-enforced read boundary. The resulting readings demonstrate common inputs and coverage. To qualify a host for automatic Council runs, verify disabled tools or a separate read boundary for each reviewer. Native shortcut dispatch, automatic spawning, a human editorial verdict and performance on a full-length book remain unverified.
