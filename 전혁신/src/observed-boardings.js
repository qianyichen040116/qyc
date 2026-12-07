// Verified passenger boarding counts for the night shown on the site.
// Keys are official district names or "서울 전체" for a verified citywide total.
// Each transport key has six entries in timeline order, with null for missing data.
// Taxi entries require passenger counts. Trip counts must not be stored here.
const observedBoardings = new Map();

// Seoul Metro OA-12921, 2025-10-31, boarding rows. The last column is the source’s unsplit 24시이후 bucket.
const observedStationSamples = {
  "마포구": [
    "홍대입구 · 2호선",
    [
      8136,
      9024,
      7058
    ]
  ],
  "강남구": [
    "강남 · 2호선",
    [
      6891,
      6752,
      4188
    ]
  ],
  "광진구": [
    "건대입구 · 2·7호선",
    [
      3834,
      3988,
      2677
    ]
  ],
  "종로구": [
    "종로3가 · 1·3·5호선",
    [
      4502,
      4322,
      2800
    ]
  ],
  "영등포구": [
    "여의도 · 5호선",
    [
      1671,
      1043,
      347
    ]
  ]
};

