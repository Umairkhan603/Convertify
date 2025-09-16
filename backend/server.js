const express = require("express");
const multer = require("multer");
const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = 3000;

// Serve frontend from "frontend" folder
app.use(express.static(path.join(__dirname, "../frontend")));

// Multer setup (save uploads to /uploads)
const upload = multer({ dest: "uploads/" });

// Convert endpoint (matches frontend: /api/convert)
app.post("/api/convert", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).send("No file uploaded");

  const inputPath = path.resolve(req.file.path);
  const target = req.body.target || "pdf"; // default convert to pdf
  const outputDir = path.resolve("converted");

  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);

  // Run LibreOffice conversion
  const command = `soffice --headless --convert-to ${target} "${inputPath}" --outdir "${outputDir}"`;

  exec(command, (err, stdout, stderr) => {
    if (err) {
      console.error("Conversion error:", stderr);
      return res.status(500).send("Conversion failed");
    }

    // Get the latest converted file
    const files = fs.readdirSync(outputDir)
      .map(file => path.join(outputDir, file))
      .sort((a, b) => fs.statSync(b).mtime - fs.statSync(a).mtime);

    const convertedFile = files[0];
    if (!convertedFile) {
      return res.status(500).send("No output file generated");
    }

    res.download(convertedFile, path.basename(convertedFile), (downloadErr) => {
      if (downloadErr) console.error("Download error:", downloadErr);

      // Cleanup after 5s
      setTimeout(() => {
        fs.unlink(inputPath, () => {});
        fs.unlink(convertedFile, () => {});
      }, 5000);
    });
  });
});

// Start server
app.listen(PORT, () => console.log(`✅ Server running at http://localhost:${PORT}`));