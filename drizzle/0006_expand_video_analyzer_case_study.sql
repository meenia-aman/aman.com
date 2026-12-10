WITH "case_study" ("summary", "label", "body") AS (
  VALUES (
    'A local video coach that gives timestamped feedback on technical interviews, tutorials, and YouTube explainers.',
    'Personal project in development',
    $case_study$## Make the next take clearer.

I’m building Video Analyzer to help me see what I said, how I said it, and what to try in the next take. It turns the moments worth replaying into concrete changes I can practice.

[See an example review](#heading-example-review) · [How it works](#heading-from-recording-to-review) · [Build plan](#heading-build-plan)

## Example review

**Database indexing tutorial · 00:18–00:32**

> “We’ll add an index on the orders table. It makes the query faster.”

**The fix arrives before the problem.**

A beginner can hear the solution without knowing which query is slow or why. Show the query that filters orders by customer before you introduce the index.

### Try in the next take

> “When I filter orders by customer, this query scans the whole table. Indexing `customer_id` gives the database a way to look up that customer’s orders directly.”

## What one review covers

Watching a whole recording again can leave me with a vague feeling that it dragged. I want three changes I can act on, each with a timestamp, a reason it matters to the viewer, and a concrete edit or rehearsal prompt.

### Communication

Find where I use jargon too early, skip a step, rush a section, or lean on filler words. Use pace and pauses to identify moments worth replaying.

### Video content

Check whether the opening says what the viewer will learn, the example earns its place, and the ending delivers on the opening. Suggest where to cut a tangent or show the example sooner.

### Practice

Rewrite the weakest section, record just that part again, and compare the new take against the original issue.

The first review mode is a solo coding walkthrough. Suspected technical errors appear as claims for me to verify.

## From recording to review

Voca runs transcription and speaker tagging locally and uses timestamps to show who spoke when. That inspired me to use the recording itself as evidence for coaching. [Voca case study](https://ramx.in/projects/voca)

1. **Open a recording.** I choose a local MP4 and set the intended audience. FastAPI creates a job, and a local worker processes the recording while the browser checks its status.
2. **Build a transcript with timestamps.** BetterWispr’s Parakeet adapter transcribes the recording locally, with FFmpeg available to normalize the audio. SQLite stores the transcript and timestamps so feedback and playback share the same timeline.
3. **Review against a rubric.** Python calculates pace, pauses, and other delivery metrics where the transcript timing supports them. A local Qwen model running through `llama-server` reviews the explanation and returns structured feedback. Each finding needs a source segment so I can replay it and judge the suggestion myself.
4. **Compare the next take.** The review links each suggestion to video playback. After recording a shorter rewrite, I can check whether it fixes the specific issue I was practicing.

## Build plan

1. Start with one solo coding walkthrough and save a transcript with timestamps alongside the original video.
2. Verify that the three highest-priority findings each open the right moment, explain what may confuse the viewer, and suggest a specific change.
3. Review a revised section against the original finding, then add criteria tailored to system design explanations, behavioral interviews, and tutorials.$case_study$
  )
)
UPDATE "entries" AS "entry"
SET "summary" = "case_study"."summary",
    "label" = "case_study"."label",
    "body" = "case_study"."body",
    "version" = "entry"."version" + 1,
    "updated_at" = now()
FROM "case_study"
WHERE "entry"."kind" = 'project'
  AND "entry"."slug" = 'video-analyzer'
  AND ("entry"."summary", "entry"."label", "entry"."body")
    IS DISTINCT FROM ("case_study"."summary", "case_study"."label", "case_study"."body");
