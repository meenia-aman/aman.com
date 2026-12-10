INSERT INTO "entries" ("kind", "slug", "title", "summary", "body", "status", "visual", "tags", "sort_order")
VALUES (
  'project',
  'video-analyzer',
  'Video Analyzer',
  'A local communication coach that turns practice recordings into timestamped feedback for technical videos and interviews.',
  $case_study$## The problem

When I rewatch a coding walkthrough or a practice interview, I can usually tell that a section feels rushed or confusing. It takes longer to work out where I lost the viewer, what context was missing, and what I should say in the next take. For technical videos, that can be as specific as introducing a data structure before the viewer understands the problem it solves.

Video Analyzer turns that review into a short practice session. It identifies three moments worth replaying, explains how each one affects the intended audience, and suggests a concrete edit or a line to try.

## How a recording becomes a review

1. **Choose the recording and audience.** I open a local video and set the audience, such as a beginner learning a concept or an interviewer evaluating a trade-off. The review uses criteria that fit the format, from the order of a tutorial to the reasoning in an interview answer.
2. **Transcribe in the background.** FastAPI starts a local analysis job and exposes its progress to the React interface. The worker produces timestamped transcript segments and stores the transcript and review in SQLite. The original video and feedback use the same timeline.
3. **Review the explanation and delivery.** Python derives signals such as pace and filler-word frequency from the transcript. A local language model outlines the talk, reviews sections against a rubric, and prioritizes issues such as undefined terms, missing examples, and tangents. Possible technical inaccuracies appear as claims to verify.
4. **Show the evidence.** Each finding cites a transcript segment and links to the relevant moment in the video. The review checks those references before displaying the findings, so I can replay the passage and judge whether the recommendation fits.

## Example feedback

Consider a database tutorial for someone who has written SQL but has never used an index.

> **00:18 to 00:32 · The index comes before the slow query.** The viewer hears how an index works before seeing why the orders query is slow. Show the query filtering by `customer_id` first, then explain how an index helps the database find matching rows.

That feedback suggests a specific edit. I can record the opening again with the query on screen, explain the problem in one sentence, and introduce the index after the viewer knows what it solves.

## Compare the next take

I can record just the section I want to improve and link it to the original review. The comparison revisits the same issue. In the database example, it checks whether the revised explanation establishes the slow query before introducing the index. That gives me a concrete way to practice clearer explanations and make better edits before publishing a video.

Voca’s local, timestamped transcription inspired the use of the recording as a reference for each finding. [Voca case study](https://ramx.in/projects/voca)$case_study$,
  'published',
  'messages',
  ARRAY['Python', 'FastAPI', 'React', 'SQLite'],
  5
)
ON CONFLICT ("kind", "slug") DO NOTHING;
