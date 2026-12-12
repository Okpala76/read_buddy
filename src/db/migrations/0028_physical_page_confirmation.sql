ALTER TABLE "books" ADD COLUMN "physical_pages_confirmed" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
-- Only upload-first books share an ID with a finalized digital upload.
-- A different total is evidence that the reader already supplied a print count.
UPDATE books b
SET physical_pages_confirmed = false
FROM digital_book_uploads u
WHERE u.id = b.id AND u.user_id = b.user_id
  AND u.completed_at IS NOT NULL AND u.content_type = 'application/pdf'
  AND u.page_count = b.total_pages
  AND EXISTS (SELECT 1 FROM book_documents d
              WHERE d.book_id = b.id AND d.user_id = b.user_id AND d.format = 'PDF');
