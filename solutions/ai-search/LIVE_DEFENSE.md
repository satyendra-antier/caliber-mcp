# Follow-ups

## Q1 schema
category null|enum, maxPriceGbp, keywords. Prompt lists Electronics/Audio/Accessories. Unknown theme → keywords.

## Q2 LLM down
catch → keywordFallback, 200. Never throw to the client.

## Q3 gaming query
category=gaming is not in catalogue → 0 rows if AND. relaxUnknownCategory demotes to keyword, keep £100. Pulse Gaming Headset (Audio) hits.
