# Convertify

**DocFlow interface · Express · LibreOffice**

A browser interface for document conversion with drag-and-drop uploads, per-file progress and a Node.js server that runs LibreOffice.

[Upload interface](frontend/index.html) · [Browser logic](frontend/app.js) · [Conversion endpoint](backend/server.js)

## Run locally

Install Node.js, npm and LibreOffice. Check that `soffice --version` works in the same terminal.

```sh
cd backend
npm install
npm start
```

Open [localhost on port 3000](http://localhost:3000/). Try a small disposable document and select PDF as the target. Open the downloaded file to check the result.

## Conversion flow

The browser posts multipart data to `POST /api/convert` with a `file` and a `target`. Multer receives the upload and LibreOffice performs the conversion. Supported formats depend on the installed LibreOffice filters.

Keep this demo on a trusted machine. Review input validation, file isolation and cleanup before accepting public uploads.
