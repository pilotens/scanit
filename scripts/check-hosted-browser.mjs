// Keep local type and signal checks independent of a browser installation.
import { existsSync } from "node:fs";
if (process.env.GITHUB_ACTIONS==="true" && process.platform==="linux") {
  if(!existsSync("/usr/bin/google-chrome")) throw Error("Expected the hosted Ubuntu runner's Chrome installation");
  await import("./check-browser.mjs");
} else {
  console.log("Run npm run test:browser separately for local browser coverage.");
}
