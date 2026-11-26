# AI export renderers

These document model, DOCX and vector PDF renderers come from the local 星阙
reference application's `astrostudyui/src/utils` (`aiExportDocModel.js`,
`aiExportDocRender.js`, `aiExportPdfVector.js`, `docxCommon.js` and
`mdTableParse.js`). The PDF renderer uses Vite asset URLs for the bundled font
and rejects unsupported characters so the caller can use the print fallback
instead of silently dropping text. The calling application supplies only the
current locally stored export text.

The modified Noto Sans CJK subset font license and attribution are distributed
in `web/public/fonts/HorosaCJK-OFL.txt` and `HorosaCJK-NOTICE.txt`.
