import assert from "node:assert/strict";
import test from "node:test";
import { validateSupportAttachment } from "./supportAttachmentService.js";

test("support attachments enforce approved MIME types", () => {
  assert.equal(
    validateSupportAttachment({ mimetype: "text/html", buffer: Buffer.from("<script>bad</script>"), size: 19 }),
    "Use a JPG, PNG, WEBP, PDF, TXT, DOCX or XLSX file."
  );
});

test("support attachments enforce the 8 MB limit", () => {
  assert.match(
    validateSupportAttachment({ mimetype: "application/pdf", buffer: Buffer.alloc(8 * 1024 * 1024 + 1), size: 8 * 1024 * 1024 + 1 }),
    /8 MB/
  );
});
