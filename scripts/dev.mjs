import { spawn } from "node:child_process";

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const frontendCommand =
  process.platform === "win32"
    ? ["cmd.exe", ["/d", "/s", "/c", "npm.cmd run dev:frontend -- --host 0.0.0.0"]]
    : [npmCommand, ["run", "dev:frontend", "--", "--host", "0.0.0.0"]];

const processes = [
  spawn("node", ["server/server.mjs"], {
    stdio: "inherit",
    shell: false,
  }),
  spawn(frontendCommand[0], frontendCommand[1], {
    stdio: "inherit",
    shell: false,
  }),
];

function stopAll(signal) {
  for (const childProcess of processes) {
    if (!childProcess.killed) {
      childProcess.kill(signal);
    }
  }
}

for (const childProcess of processes) {
  childProcess.on("exit", (code) => {
    if (code && code !== 0) {
      stopAll("SIGTERM");
      process.exit(code);
    }
  });
}

process.on("SIGINT", () => {
  stopAll("SIGINT");
  process.exit(0);
});

process.on("SIGTERM", () => {
  stopAll("SIGTERM");
  process.exit(0);
});
