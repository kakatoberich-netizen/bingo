# BingoJob CV Salary Mini App MVP

This is a from-scratch Telegram Mini App MVP for gray-testing CV salary estimation.

## What it includes

- `POST /submissions` for `pdf`, `image`, `word`, and `plain_text`
- async processing pipeline with parsing, scoring, low-confidence warning, and Khmer report output
- `GET /submissions/:id/status` and `GET /submissions/:id/report`
- `POST /submissions/:id/share-poster` for SVG share posters and referral links
- `/admin` internal view for raw CV content, parse summary, report status, and referral events

## Run locally

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000) for the user flow and [http://localhost:3000/admin](http://localhost:3000/admin) for the review console.

## Notes

- OCR uses `tesseract.js`. Set `DISABLE_TESSERACT=1` if you want to skip OCR locally.
- Storage is file-based and lives under `storage/`.
- The share poster is generated as SVG so it can be previewed immediately without extra image tooling.
