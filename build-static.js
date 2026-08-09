const fs = require("fs");
const path = require("path");

const projectDirectory = __dirname;
const outputDirectory = path.join(projectDirectory, "dist");
const staticExtensions = new Set([".html", ".css", ".js", ".png"]);
const excludedFiles = new Set(["build-static.js"]);

fs.rmSync(outputDirectory, { recursive: true, force: true });
fs.mkdirSync(outputDirectory, { recursive: true });

for (const fileName of fs.readdirSync(projectDirectory)) {
  const sourcePath = path.join(projectDirectory, fileName);
  const extension = path.extname(fileName).toLowerCase();

  if (
    !excludedFiles.has(fileName) &&
    staticExtensions.has(extension) &&
    fs.statSync(sourcePath).isFile()
  ) {
    fs.copyFileSync(sourcePath, path.join(outputDirectory, fileName));
  }
}

console.log(`Static website built in ${outputDirectory}`);
