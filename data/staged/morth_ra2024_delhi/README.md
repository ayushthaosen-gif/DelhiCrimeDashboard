# Delhi national-highway road figures, 2021 to 2024 (Ministry of Road Transport and Highways)

`delhi_national_highways_2021_2024.json` holds Delhi's row of Annexures 9 to 12 of *Road Accidents in India 2024* (national highways: crashes, persons killed, persons injured, fatal crashes), with the report's URL, size and SHA-256. The PDF is not in the repository.

## How it was read
The annexures are scanned images with no text layer. Each Delhi row was read from the rendered page (PDF pages 174 to 177) and checked a second time against the page image.

## Checks (repeated by `test/morth_ra2024_delhi.test.js`)
- Delhi all-roads crashes, deaths and fatal crashes in the report equal the Traffic Police series used on the site for 2021 to 2024; injured equals it for 2023 and 2024.
- National-highway figures never exceed the all-roads figures; fatal crashes never exceed crashes or deaths.

## What this is, and is not
- The ministry classifies Delhi's roads differently from NCRB. It shows no state highways for Delhi at all and counts expressways with national highways; NCRB's Table 1A.7 has its own state-highway and expressway rows. Its national-highway counts differ from NCRB's in both size and direction (2021: 457 against 565; 2022: 799 against 517). The two series are shown apart and never added or joined.
- Everything that is not a national highway is shown as "all other roads", worked out as all roads less national highways.
- No time-of-day or place tables for Delhi were found in this report.
