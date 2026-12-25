import assert from "node:assert/strict";
import test from "node:test";
import { activation } from "../../tools/editions/activation.ts";

const changes = [
  { merged: "2026-03-26T14:00:00Z", edition: 0 },
  // Monday in Berlin, still Sunday in UTC.
  { merged: "2026-03-29T22:00:00Z", edition: 1 },
  { merged: "2026-03-30T21:59:59Z", edition: 3 },
];

test("only edition 1 starts early on December 25 in Berlin", () => {
  const launch = [
    { merged: "2026-12-23T20:00:08Z", edition: 0 },
    { merged: "2026-12-25T11:39:02Z", edition: 1 },
  ];
  assert.deepEqual(activation(launch, "2026-12-25"), { active: 1 });
  const later = [...launch, { merged: "2026-12-25T22:59:00Z", edition: 2 }];
  assert.deepEqual(activation(later, "2026-12-25"), {
    active: 1,
    pending: { edition: 2, from: "2026-12-26" },
  });
  assert.deepEqual(activation(later, "2026-12-26"), { active: 2 });
});

test("Monday stays on the active edition through both merges and a visual change", () => {
  const visual = { merged: "2026-03-30T21:59:59Z", edition: 3 };
  assert.deepEqual(activation([...changes, visual], "2026-03-30"), {
    active: 0,
    pending: { edition: 3, from: "2026-03-31" },
  });
});

test("late publication, retries and later visual changes keep Tuesday eligible", () => {
  assert.deepEqual(
    activation(
      [...changes, { merged: "2026-03-31T02:00:00Z", edition: 3 }],
      "2026-03-31",
    ),
    { active: 3 },
  );
});

test("reusing Monday's edition cancels a pending change, and a later revert waits a day", () => {
  const revert = { merged: "2026-03-30T21:59:59Z", edition: 0 };
  assert.deepEqual(activation([...changes, revert], "2026-03-30"), {
    active: 0,
  });
  assert.deepEqual(
    activation(
      [...changes, { ...revert, merged: "2026-03-30T22:00:00Z" }],
      "2026-03-31",
    ),
    {
      active: 3,
      pending: { edition: 0, from: "2026-04-01" },
    },
  );
});
