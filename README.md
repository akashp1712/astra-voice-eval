# astra-voice-eval

**Your voice agent's transcript looks perfect. The call wasn't.**

Transcript evals can't hear the agent cut a caller off, sit in 4 seconds of dead air while a tool runs, or sound cheerful to someone in pain. `astra-voice-eval` hands the actual recording to `gpt-6.3-astra`, which listens to the audio natively, and gives you a timestamped report of everything that made the call feel wrong.

~~~bash
npx github:akashp1712/astra-voice-eval --demo
~~~

The demo prints a sample report, with no API key and no credits spent.

## Quickstart

~~~bash
export OPENAI_API_KEY=sk-...

npx github:akashp1712/astra-voice-eval call.wav
npx github:akashp1712/astra-voice-eval call.mp3 --transcript call.txt --context "Dental clinic booking agent"
npx github:akashp1712/astra-voice-eval call.wav --format json --out eval.json
~~~

Pass `--transcript` and every finding is marked with whether a text-only eval would have caught it.

## What it catches

- **Talk-overs and interruptions:** the agent barging in early, or talking through the caller
- **Dead air:** silences where the caller is left waiting, for example during tool calls
- **Tone mismatches:** cheerful when the caller is upset, robotic, or rushing important details
- **Noise and audio quality:** background noise, false barge-ins, echo, dropouts
- **Fixes:** concrete changes to turn detection, fillers, prompts and TTS settings

## Example output

**Verdict:** NEEDS WORK (61/100)

> The agent books the right slot, but it talks over the caller twice and goes silent for 4 seconds while checking availability. The transcript reads like a perfect call.

**6 of 7 issues would be invisible to a transcript-only eval.**

## Dead air (2)

| When | Severity | What happened | Evidence | In transcript? |
|---|---|---|---|---|
| 00:42–00:46 | high | **4.2s silence, waiting on agent.** No filler during the availability lookup, so the caller thinks the line dropped. | Silence after the caller says 'any time after 3 works', then the caller asks 'hello?' | **no** |

## Tone mismatches (2)

| When | Severity | What happened | Evidence | In transcript? |
|---|---|---|---|---|
| 00:24–00:29 | medium | **agent: expected calm, apologetic, heard upbeat, sing-song.** Bright delivery right after the caller describes pain sounds dismissive. | Caller: 'my tooth has been killing me all week' / Agent (cheerfully): 'Oh no! Let's get you sorted!' | **no** |

## Fixes

1. Raise the end-of-turn silence threshold (about 400 ms to 800 ms) so the agent stops cutting callers off mid-thought.
2. Say a short filler ('one sec, checking Thursday') before any tool call that can take more than a second.
...

## Options

| Flag | What it does |
|---|---|
| `-t, --transcript <file>` | Compare against a transcript and mark what text alone would miss |
| `--context <text>` | What the agent is supposed to do |
| `-f, --format md\|json` | Markdown (default) or JSON |
| `-o, --out <file>` | Also write the report to a file |
| `--fail-on needs_work\|fail` | Exit code 2 when the verdict is at or below this level (for CI) |
| `--upload auto\|always\|never` | Files API upload vs inline base64 (default: auto, uploads above 20 MB) |
| `--keep-file` | Don't delete the uploaded file |
| `--model <id>` | Defaults to `gpt-6.3-astra` |
| `--demo`, `--dry-run` | Sample output, no key needed |

Supported formats: `.wav`, `.mp3`, `.m4a`.

## Run it in CI

~~~bash
npx github:akashp1712/astra-voice-eval regression-call.wav --fail-on needs_work --out eval.md
~~~

Record one golden call per release (LiveKit, Pipecat, Vapi, Twilio, anything that gives you a recording), and the build fails when the agent starts talking over people again.

## How it works

1. Your recording goes to the [Responses API](https://developers.openai.com/api/docs/guides/audio-understanding) as an `input_audio` item: inline as a base64 data URL for files up to 20 MB, or through the Files API (`purpose: user_data`) for bigger ones. Uploaded files are deleted afterwards unless you pass `--keep-file`.
2. `gpt-6.3-astra` listens to the audio itself and answers in a strict JSON schema (`text.format.type: json_schema`).
3. The output is validated again locally and rendered as Markdown or JSON.

For calls longer than about 15 minutes, split the recording into clips first, as the OpenAI audio guide recommends.

## Also see

- [screenrec-bug-repro](https://github.com/akashp1712/screenrec-bug-repro): screen recording of a UI bug → `BUG_REPRO.md` for your coding agent
- [astra-av](https://github.com/akashp1712/astra-av): both tools in one CLI and agent skill

## Development

~~~bash
git clone https://github.com/akashp1712/astra-voice-eval
cd astra-voice-eval
npm test        # node --test, zero dependencies
npm run demo
~~~

Requires Node.js 20 or newer. No runtime dependencies: built-in `fetch`, `FormData` and `node:test`.

## License

MIT © Akash Panchal
