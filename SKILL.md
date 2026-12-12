---
name: astra-voice-eval
description: Evaluates a voice-agent call recording (.wav, .mp3, .m4a) with gpt-6.3-astra listening to the audio itself, and reports talk-overs, dead air, tone mismatches and noise that a transcript cannot show. Use when the user shares a call recording, asks how a voice agent call went, or wants a voice regression check in CI. Needs OPENAI_API_KEY.
license: MIT
metadata:
  author: akashp1712
  version: "0.1.0"
---

# astra-voice-eval

Hear what the transcript hides.

## When to use

- The user gives you a call recording from a voice agent (LiveKit, Pipecat, Vapi, Twilio, or any other).
- The user asks "how did this call go?" or wants to tune turn detection, fillers or tone.
- The user wants a CI check that fails when a voice agent regresses.

Do not use it for text-only chat logs. Read those directly.

## Steps

1. Check that `OPENAI_API_KEY` is set. If it isn't, ask the user to set it. Never print or write the key.
2. Run:

   ~~~bash
   npx -y github:akashp1712/astra-voice-eval <call-file> --transcript <transcript-file> --context "<what the agent is supposed to do>"
   ~~~

   Leave out `--transcript` if there isn't one. Add `--format json` if you need to process the result.
3. Summarise the verdict, the high-severity findings with their timestamps, and how many issues a transcript would not have shown.
4. Map each fix to the user's stack (end-of-turn or endpointing thresholds, filler phrases before tool calls, prompt changes, TTS voice settings) and offer to make the change.
5. For CI, add `--fail-on needs_work`. It exits with code 2 when the call is not good enough.

## Notes

- Every report scores 6 dimensions 0-100 (pass >= 80, warn 50-79, fail < 50): turn_taking, latency_and_dead_air, prosody_and_tone, audio_clarity, task_resolution, ai_slop (human naturalness: scripted AI tells like 'Certainly! I'd be delighted to assist!'). Gate one with --min-dimension id=n (exit 2 when below).
- The recording is sent to OpenAI. Files over 20 MB are uploaded and deleted after the run unless `--keep-file`.
- `--demo` shows sample output without an API key.
- For calls longer than about 15 minutes, split the recording into clips first.
