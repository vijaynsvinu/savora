-- Focus mode (decision 142): a device may open straight into it. Kitchen and token screens do by
-- default, also the ones already paired. Added as a column, so the CHECK on "kind" stays.
ALTER TABLE "Device" ADD COLUMN "startsInFocus" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Device" SET "startsInFocus" = true WHERE "kind" IN ('kitchen', 'token_screen');
