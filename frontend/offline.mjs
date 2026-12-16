import { readFileSync, writeFileSync } from "node:fs";
const read = file => readFileSync(new URL("./dist/" + file,import.meta.url),"utf8");
const page = read("index.html")
  .replace(/<script type="module" crossorigin src="\/(assets\/[\w.-]+\.js)"><\/script>/,
    (_, file) => '<script type="module">' + read(file).replace(/<\/script/gi, "<\\/script") + "</script>")
  .replace(/<link rel="stylesheet" crossorigin href="\/(assets\/[\w.-]+\.css)">/,
    (_, file) => "<style>" + read(file) + "</style>");
if (!page.includes("<style>") || !page.includes('<script type="module">')) throw Error("Unexpected Vite output");
writeFileSync(new URL("./dist/Tixora-Shield.html", import.meta.url),page);
