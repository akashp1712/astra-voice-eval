<div align="center">

<h1>astra-voice-eval</h1>

<p><b>Your voice agent's transcript looks perfect. The call wasn't.</b></p>

<p>
  <img alt="Node 20+" src="https://img.shields.io/badge/node-%E2%89%A520-3c873a?style=flat-square">
  <img alt="Zero dependencies" src="https://img.shields.io/badge/dependencies-0-2dd4bf?style=flat-square">
  <img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
  <img alt="Powered by GPT-6.3 Astra" src="https://img.shields.io/badge/powered%20by-GPT--6.3%20Astra-a78bfa?style=flat-square">
</p>

<p><a href="#try-it-in-10-seconds">Try it</a> · <a href="#think-in-evals">Think in evals</a> · <a href="#how-it-works">How it works</a> · <a href="#sample-output">Sample output</a> · <a href="#use-it-with-your-coding-agent">Agent skill</a> · <a href="#cli-reference">CLI reference</a></p>

</div>

A transcript can't show the agent cutting a caller off, 4 seconds of dead air while a tool runs, or a cheerful voice answering someone in pain. `astra-voice-eval` gives the actual recording to `gpt-6.3-astra`, which listens to the audio natively, and hands back a timestamped report of everything that made the call feel wrong. Add your transcript and every finding is marked with whether a text-only eval would have caught it.

## Try it in 10 seconds

No API key, no credits. This prints a bundled sample report:

~~~bash
npx github:akashp1712/astra-voice-eval --demo
~~~

Then run it on a real call:

~~~bash
export OPENAI_API_KEY=sk-...
npx github:akashp1712/astra-voice-eval call.wav --transcript call.txt
~~~

## Think in evals

![How to think in evals: level 1 vibes, level 2 text-only evals, level 3 multimodal dimension evals from raw artifact to dimensions, thresholds, timestamped evidence and a CI gate](assets/eval-mental-model.png)

Checking one run by hand tells you it worked once. Grading the transcript misses dead air, talk-overs and a robotic delivery, because none of that is in the text. A useful eval has four parts: a named dimension, the real artifact, a threshold, and a gate that fails the build.

![The 6 voice eval dimensions: turn_taking, latency_and_dead_air, prosody_and_tone, audio_clarity, task_resolution and ai_slop, each with what fails and whether a transcript can see it](assets/eval-dimensions.png)

Each report scores six named dimensions, including `ai_slop`, which catches output that is technically correct but reads as generic AI. Scores run 0–100: pass at 80 and above, warn at 50–79, fail below 50. Every score comes with a timestamped line of evidence, so you can check the model's claim against the recording yourself.

## How it works

![Architecture: call recording to inline input_audio or Files API, to gpt-6.3-astra, to a strict schema check, to a Markdown report, JSON, or a CI exit code](assets/architecture.png)

1. Recordings up to 20 MB go inline as an `input_audio` base64 data URL. Bigger ones are uploaded with the Files API and deleted after the run.
2. `gpt-6.3-astra` listens to the audio and answers in a strict JSON schema.
3. The answer is validated again locally, then rendered as Markdown or JSON. Long calls (15 minutes or more) work best split into clips, as [OpenAI's audio guide](https://developers.openai.com/api/docs/guides/audio-understanding) recommends.

## Sample output

This is the real `--demo` output, abridged. The call was a dental booking agent.

> **Verdict:** NEEDS WORK (61/100)
>
> > The agent books the right slot, but it talks over the caller twice and goes silent for 4 seconds while checking availability. The transcript reads like a perfect call.
>
> ## Dimension scorecard (61/100 average)
>
> | Dimension | Score | Status | Transcript-visible? | Evidence |
> |---|--:|---|---|---|
> | Turn-taking | 38 | 🔴 fail | **no** | 00:18 agent cuts the caller off mid-reason; 01:07 keeps talking over 'wait, Thursday?' |
> | Latency & dead air | 45 | 🔴 fail | **no** | 00:42 4.2 s of silence during the availability lookup; caller asks 'hello?' |
> | Prosody & tone | 62 | 🟡 warn | **no** | 00:24 sing-song reply to a caller in pain; 01:40 rushed readback |
> | Audio clarity | 78 | 🟡 warn | **no** | 00:55 a car horn triggers a false barge-in |
> | Task resolution | 86 | 🟢 pass | yes | 01:40 booked Thursday 3:30 with Dr. Mehta and confirmed it |
> | Human naturalness (anti-slop) | 56 | 🟡 warn | **no** | 00:03 'Certainly! I'd be delighted to assist you today!' in a flat sing-song; three stacked apologies at 00:44 |
>
> **6 of 7 issues would be invisible to a transcript-only eval.**
>
> *…plus timestamped talk-overs, dead air, tone and noise findings, and five concrete fixes.*

<details>
<summary>Full demo output</summary>

```markdown
# Voice call eval: demo/dental-booking-call.wav

_Demo output from a bundled sample report. No API call was made._

**Verdict:** NEEDS WORK (61/100)

> The agent books the right slot, but it talks over the caller twice and goes silent for 4 seconds while checking availability. The transcript reads like a perfect call.

## Dimension scorecard (61/100 average)

| Dimension | Score | Status | Transcript-visible? | Evidence |
|---|--:|---|---|---|
| Turn-taking | 38 | 🔴 fail | **no** | 00:18 agent cuts the caller off mid-reason; 01:07 keeps talking over 'wait, Thursday?' |
| Latency & dead air | 45 | 🔴 fail | **no** | 00:42 4.2 s of silence during the availability lookup; caller asks 'hello?' |
| Prosody & tone | 62 | 🟡 warn | **no** | 00:24 sing-song reply to a caller in pain; 01:40 rushed readback |
| Audio clarity | 78 | 🟡 warn | **no** | 00:55 a car horn triggers a false barge-in |
| Task resolution | 86 | 🟢 pass | yes | 01:40 booked Thursday 3:30 with Dr. Mehta and confirmed it |
| Human naturalness (anti-slop) | 56 | 🟡 warn | **no** | 00:03 'Certainly! I'd be delighted to assist you today!' in a flat sing-song; three stacked apologies at 00:44 |

**6 of 7 issues would be invisible to a transcript-only eval.**

## Talk-overs & interruptions (2)

| When | Severity | What happened | Evidence | In transcript? |
|---|---|---|---|---|
| 00:18–00:21 | high | **agent interrupted.** Agent barged in during a short caller pause and cut off the reason for the call. The caller had to repeat it. | Caller: 'I need to move my cleaning because my—' / Agent: 'Sure! I can help you book a new appointment.' | **no** |
| 01:07–01:10 | medium | **caller interrupted.** Agent kept talking when the caller interrupted. Both voices overlap for about 2.5 seconds. | Caller says 'wait, Thursday?' while the agent keeps reading out three time slots | **no** |

## Dead air (2)

| When | Severity | What happened | Evidence | In transcript? |
|---|---|---|---|---|
| 00:42–00:46 | high | **4.2s silence, waiting on agent.** No filler during the availability lookup, so the caller thinks the line dropped. | Silence after the caller says 'any time after 3 works', then the caller asks 'hello?' | **no** |
| 01:35–01:37 | low | **1.8s silence, waiting on agent.** Slightly long pause before confirming the booking. | Pause before the confirmation readback | **no** |

## Tone mismatches (2)

| When | Severity | What happened | Evidence | In transcript? |
|---|---|---|---|---|
| 00:24–00:29 | medium | **agent: expected calm, apologetic, heard upbeat, sing-song.** Bright delivery right after the caller describes pain sounds dismissive. | Caller: 'my tooth has been killing me all week' / Agent (cheerfully): 'Oh no! Let's get you sorted!' | **no** |
| 01:40–01:47 | medium | **agent: expected slow, clear readback, heard rushed.** Booking details are too fast to note down. The caller asks 'sorry, which clinic?'. | 'Thursday the 17th at 3:30 with Dr. Mehta at the Andheri clinic' read in about 2 seconds | yes |

## Background noise & audio quality (1)

| When | Severity | What happened | Evidence | In transcript? |
|---|---|---|---|---|
| 00:52–01:01 | low | **traffic and horns on the caller side.** The horn triggers a false barge-in. The agent stops mid-sentence and restarts. | Car horn at 00:55 while the agent is mid-sentence | **no** |

## Fixes

1. Raise the end-of-turn silence threshold (about 400 ms to 800 ms) so the agent stops cutting callers off mid-thought.
2. Say a short filler ('one sec, checking Thursday') before any tool call that can take more than a second.
3. Stop agent speech within 300 ms when the caller talks over it.
4. Use a calmer voice style when the caller mentions pain or frustration.
5. Slow the booking readback and pause between date, time and clinic.
```

</details>

## Eval dimensions

Every voice report scores the same six dimensions. Each is scored 0–100 (pass ≥ 80, warn 50–79, fail < 50) with one line of evidence, so you can compare runs and gate releases on any of them.

| Dimension | What it checks |
|---|---|
| `turn_taking` | Talk-overs, barge-in handling, cutting off the caller |
| `latency_and_dead_air` | Awkward pauses, dead air over 1.5 s, sluggish handoffs |
| `prosody_and_tone` | Emotional fit, warmth vs robotic cadence, empathy |
| `audio_clarity` | Background noise, clipping, echo, garbled words |
| `task_resolution` | Whether the caller's goal was resolved or cleanly advanced |
| `ai_slop` | Human naturalness (anti-slop): sounds like a sharp human rep, not an AI script ("Certainly! I'd be delighted to assist!", stacked apologies, lists read aloud). Delivery and cadence count, not just words |

~~~bash
astra-voice-eval call.wav --min-dimension turn_taking=70,latency_and_dead_air=70   # exit code 2 if either is lower
~~~

## What it catches

| | |
|---|---|
| **Talk-overs** | The agent barging in early, or talking through the caller |
| **Dead air** | Silences where the caller is left waiting, like during tool calls |
| **Tone mismatches** | Cheerful to someone upset, robotic, rushing the details that matter |
| **Noise** | Background noise, false barge-ins from horns or echo, dropouts |
| **Fixes** | Concrete changes to turn detection, fillers, prompts and TTS settings |

Works with any recording: LiveKit, Pipecat, Vapi, Twilio, or a file from your phone.

## Run it in CI

~~~bash
npx github:akashp1712/astra-voice-eval golden-call.wav --fail-on needs_work --out eval.md
~~~

Keep one golden call per release. The build fails (exit code 2) when the agent starts talking over people again.

## Use it with your coding agent

The repo ships a [`SKILL.md`](SKILL.md), so your agent knows when to run this and what to do with the result. Two steps.

**1. Install the skill** (pick your agent)

| Agent | Run in your project root |
|---|---|
| Claude Code | `mkdir -p .claude/skills/astra-voice-eval && curl -fsSL https://raw.githubusercontent.com/akashp1712/astra-voice-eval/main/SKILL.md -o .claude/skills/astra-voice-eval/SKILL.md` |
| Codex and other `.agents` readers | `mkdir -p .agents/skills/astra-voice-eval && curl -fsSL https://raw.githubusercontent.com/akashp1712/astra-voice-eval/main/SKILL.md -o .agents/skills/astra-voice-eval/SKILL.md` |
| Cursor or anything else | Paste the contents of [`SKILL.md`](SKILL.md) into a project rule or your custom instructions |

**2. Set your key and ask**

~~~bash
export OPENAI_API_KEY=sk-...
~~~

> *"Here's call.wav from the staging agent. How did it go?"*

Your agent runs the eval, summarises the verdict and the high-severity findings, then maps each fix onto your turn-detection and prompt settings.

## CLI reference

~~~text
astra-voice-eval <call.wav|call.mp3|call.m4a> [options]
~~~

| Flag | Default | What it does |
|---|---|---|
| `-t, --transcript <file>` | none | Compare against a transcript and mark what text alone would miss |
| `--context <text>` | none | What the agent is supposed to do |
| `-f, --format <md\|json>` | `md` | Output format |
| `-o, --out <file>` | none | Also write the report to a file |
| `--fail-on <needs_work\|fail>` | off | Exit code 2 at or below this verdict |
| `--min-dimension <id=n,...>` | off | Exit code 2 when a dimension scores below n |
| `--upload <auto\|always\|never>` | `auto` | Files API vs inline base64 (auto uploads above 20 MB) |
| `--keep-file` | off | Keep the uploaded file |
| `--model <id>` | `gpt-6.3-astra` | Model to use |
| `--demo`, `--dry-run` | off | Sample report, no key needed |

Formats: `.wav`, `.mp3`, `.m4a`. Reads `OPENAI_API_KEY` (and optionally `OPENAI_BASE_URL`) from the environment.

## More from this set

- [**screenrec-bug-repro**](https://github.com/akashp1712/screenrec-bug-repro): Bug video in, `BUG_REPRO.md` out
- [**astra-av**](https://github.com/akashp1712/astra-av): Both tools in one CLI and skill

## Development

~~~bash
git clone https://github.com/akashp1712/astra-voice-eval
cd astra-voice-eval
npm test         # node --test, zero dependencies
npm run demo
~~~

Node.js 20 or newer. No runtime dependencies: built-in `fetch`, `FormData` and `node:test`.

## License

MIT © [Akash Panchal](https://akashpanchal.com)
